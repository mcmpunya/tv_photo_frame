package com.zai.tvphotoframe;

import android.content.res.AssetManager;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Tiny LAN HTTP server that runs on the TV.
 *
 * The TV shows a QR code with http://&lt;tv-lan-ip&gt;:8123/ — the phone scans
 * it, this server hands over the upload page (upload.html asset) and then
 * relays each received photo to the gallery server through the Forwarder
 * (which adds the x-session-id header the preview gateway requires).
 *
 * Only meant for the user's home Wi-Fi; no auth by design.
 */
public class UploadServer {

    /** Relays one photo to the gallery server; returns the response body (JSON). */
    public interface Forwarder {
        String forward(String fileName, String mime, byte[] data);
    }

    private final int port;
    private final Forwarder forwarder;
    private final AssetManager assets;
    private volatile ServerSocket serverSocket;
    private volatile boolean running = false;
    private final ExecutorService pool = Executors.newFixedThreadPool(3);

    public UploadServer(int port, AssetManager assets, Forwarder forwarder) {
        this.port = port;
        this.assets = assets;
        this.forwarder = forwarder;
    }

    /** Binds in the background; {@link #isRunning} flips true once bound. */
    public void start() {
        if (running) return;
        Thread t = new Thread(() -> {
            try {
                serverSocket = new ServerSocket(port);
                running = true;
                acceptLoop();
            } catch (IOException e) {
                running = false; // port busy or no network — QR falls back
            }
        }, "upload-server");
        t.setDaemon(true);
        t.start();
    }

    public void stop() {
        running = false;
        ServerSocket ss = serverSocket;
        if (ss != null) {
            try {
                ss.close();
            } catch (IOException ignored) {
            }
        }
        serverSocket = null;
    }

    public boolean isRunning() {
        return running;
    }

    private void acceptLoop() {
        while (running) {
            final Socket sock;
            try {
                sock = serverSocket.accept();
            } catch (IOException e) {
                break; // stopped
            }
            pool.execute(() -> handle(sock));
        }
    }

    private void handle(Socket sock) {
        try (Socket s = sock) {
            s.setSoTimeout(120_000);
            InputStream in = s.getInputStream();
            OutputStream out = s.getOutputStream();

            String requestLine = readLine(in);
            if (requestLine == null || requestLine.isEmpty()) return;
            String[] parts = requestLine.split(" ");
            String method = parts[0];
            String target = parts.length > 1 ? parts[1] : "/";

            int contentLength = 0;
            String line;
            while ((line = readLine(in)) != null && !line.isEmpty()) {
                int colon = line.indexOf(':');
                if (colon <= 0) continue;
                String k = line.substring(0, colon).trim();
                String v = line.substring(colon + 1).trim();
                if ("content-length".equalsIgnoreCase(k)) {
                    try {
                        contentLength = Integer.parseInt(v);
                    } catch (NumberFormatException ignored) {
                    }
                }
            }

            if ("GET".equals(method) && (target.equals("/") || target.startsWith("/index"))) {
                respond(out, 200, "text/html; charset=utf-8", readAsset("upload.html"));
            } else if ("GET".equals(method) && target.startsWith("/ping")) {
                respond(out, 200, "application/json", "{\"ok\":true}".getBytes(StandardCharsets.UTF_8));
            } else if ("POST".equals(method) && target.startsWith("/upload")) {
                String name = "photo.jpg";
                String mime = "image/jpeg";
                int q = target.indexOf('?');
                if (q >= 0) {
                    for (String kv : target.substring(q + 1).split("&")) {
                        int eq = kv.indexOf('=');
                        if (eq < 0) continue;
                        String k = kv.substring(0, eq);
                        String v = URLDecoder.decode(kv.substring(eq + 1), "UTF-8");
                        if ("name".equals(k)) {
                            name = v.isEmpty() ? name : v;
                        } else if ("type".equals(k) && v.startsWith("image/")) {
                            mime = v;
                        }
                    }
                }
                byte[] data = readFully(in, contentLength);
                if (data.length == 0) {
                    respond(out, 400, "application/json",
                            "{\"error\":\"empty body\"}".getBytes(StandardCharsets.UTF_8));
                } else {
                    String result = forwarder.forward(sanitize(name), mime, data);
                    respond(out, 200, "application/json",
                            result.getBytes(StandardCharsets.UTF_8));
                }
            } else {
                respond(out, 404, "text/plain", "not found".getBytes(StandardCharsets.UTF_8));
            }
        } catch (Exception ignored) {
            // one bad request must never kill the server
        }
    }

    private void respond(OutputStream out, int code, String type, byte[] body) throws IOException {
        String head = "HTTP/1.1 " + code + " OK\r\n"
                + "Content-Type: " + type + "\r\n"
                + "Content-Length: " + body.length + "\r\n"
                + "Connection: close\r\n\r\n";
        out.write(head.getBytes(StandardCharsets.UTF_8));
        out.write(body);
        out.flush();
    }

    private static String readLine(InputStream in) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream(128);
        int prev = -1;
        int b;
        while ((b = in.read()) != -1) {
            if (prev == '\r' && b == '\n') {
                byte[] raw = buf.toByteArray();
                return new String(raw, 0, raw.length - 1, StandardCharsets.UTF_8);
            }
            buf.write(b);
            prev = b;
            if (buf.size() > 16 * 1024) break; // header line cap
        }
        return buf.size() == 0 ? null : new String(buf.toByteArray(), StandardCharsets.UTF_8);
    }

    private static byte[] readFully(InputStream in, int len) throws IOException {
        if (len <= 0) return new byte[0];
        ByteArrayOutputStream buf = new ByteArrayOutputStream(Math.min(len, 8 * 1024 * 1024));
        byte[] chunk = new byte[64 * 1024];
        int remaining = len;
        int n;
        while (remaining > 0 && (n = in.read(chunk, 0, Math.min(chunk.length, remaining))) != -1) {
            buf.write(chunk, 0, n);
            remaining -= n;
        }
        return buf.toByteArray();
    }

    private byte[] readAsset(String name) throws IOException {
        try (InputStream is = assets.open(name)) {
            if (is == null) return "<h1>missing asset</h1>".getBytes(StandardCharsets.UTF_8);
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] chunk = new byte[16 * 1024];
            int n;
            while ((n = is.read(chunk)) != -1) buf.write(chunk, 0, n);
            return buf.toByteArray();
        }
    }

    private static String sanitize(String name) {
        String cleaned = name.replaceAll("[\\r\\n\"\\\\]", " ").trim();
        return cleaned.isEmpty() ? "photo.jpg" : cleaned;
    }
}
