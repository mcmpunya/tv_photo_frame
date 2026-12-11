package com.zai.tvphotoframe;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.Map;

/**
 * TV Photo Frame — a fullscreen WebView shell for the gallery web app.
 *
 * Designed for Android TV / Xiaomi TV (PatchWall):
 *  - The gallery URL is entered once on the setup screen (a self-hosted
 *    gallery on the same Wi-Fi, e.g. http://192.168.1.20:3000); the address
 *    is remembered and MENU on the remote reopens the setup screen.
 *  - Temporary chat-sandbox preview gateways require an "x-session-id"
 *    header; when such a host is configured, the main frame gets it via
 *    loadUrl(url, headers) and every GET/HEAD to that host is relayed
 *    through shouldInterceptRequest, which adds the header. Self-hosted
 *    galleries are loaded natively, untouched.
 *  - A tiny LAN HTTP server (UploadServer, port 8123) lets the phone upload
 *    photos over Wi-Fi after scanning the QR shown on the TV — photos are
 *    relayed to the gallery server with the required header.
 *  - Immersive fullscreen, screen stays on (photo frame use case)
 *  - BACK navigates the WebView history, or moves the app to background
 */
public class MainActivity extends Activity {

    private static final String PREFS = "tv_photo_frame";
    private static final String KEY_URL = "server_url";
    private static final int FILE_CHOOSER_CODE = 4242;
    private static final int UPLOAD_PORT = 8123;

    private FrameLayout root;
    private WebView webView;
    private LinearLayout setupView;
    private FrameLayout splashView;
    private EditText urlInput;
    private TextView splashStatus;
    private SharedPreferences prefs;
    private String serverUrl;
    private ValueCallback<Uri[]> filePathCallback;
    private UploadServer uploadServer;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        // v3: the baked-in sandbox preview URL was retired (session-bound
        // and dead) — wipe the saved address so the setup screen asks for
        // the user's own gallery address.
        if (prefs.getInt("prefs_version", 1) < 3) {
            prefs.edit().clear().putInt("prefs_version", 3).apply();
        }

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0b0b0e"));

        buildWebView();
        buildSplash();
        buildSetupView();

        setContentView(root);

        String saved = prefs.getString(KEY_URL, Config.DEFAULT_URL);
        if (saved != null && saved.trim().length() > 0) {
            loadServer(saved.trim());
        } else {
            showSetup();
        }
    }

    // ------------------------------------------------------------------ UI

    private void buildWebView() {
        webView = new WebView(this);
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        webView.setBackgroundColor(Color.BLACK);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view,
                                             ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                // Bridge <input type="file"> to the system picker so photos
                // can be sent from TV storage or a USB drive when a file
                // manager / media picker is installed.
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("image/*");
                    if (params.getAcceptTypes() != null
                            && params.getAcceptTypes().length > 0
                            && params.getAcceptTypes()[0] != null
                            && params.getAcceptTypes()[0].length() > 0) {
                        intent.setType(params.getAcceptTypes()[0]);
                    }
                    intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                    startActivityForResult(
                            Intent.createChooser(intent, "Select photos"),
                            FILE_CHOOSER_CODE);
                } catch (android.content.ActivityNotFoundException e) {
                    filePathCallback = null;
                    return false;
                }
                return true;
            }
        });

        webView.setWebViewClient(new WebViewClient() {

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view,
                                                              WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();
                if (!"http".equals(scheme) && !"https".equals(scheme)) return null;

                // Local endpoint: tells the web app where phones should upload
                if ("/api/my-tv-info".equals(uri.getPath())) {
                    int code = 404;
                    String json = "{\"error\":\"no-tv-server\"}";
                    if (uploadServer != null && uploadServer.isRunning()) {
                        String ip = lanIp();
                        if (ip != null) {
                            code = 200;
                            json = "{\"tvUrl\":\"http://" + ip + ":" + UPLOAD_PORT
                                    + "/\",\"ip\":\"" + ip + "\"}";
                        }
                    }
                    return new WebResourceResponse("application/json", "utf-8", code,
                            code == 200 ? "OK" : "Not Found",
                            new HashMap<String, String>(),
                            new ByteArrayInputStream(json.getBytes(StandardCharsets.UTF_8)));
                }

                // Relay GET/HEAD to the gallery host with the gateway header
                // (only preview gateways need it — self-hosted galleries are
                // loaded natively by the WebView)
                String method = request.getMethod();
                if (!"GET".equals(method) && !"HEAD".equals(method)) return null;
                if (serverUrl == null) return null;
                String ourHost = hostOf(serverUrl);
                if (ourHost == null || !ourHost.equalsIgnoreCase(uri.getHost())) return null;
                if (!Config.isGatewayHost(ourHost)) return null;

                HttpURLConnection conn = null;
                try {
                    conn = (HttpURLConnection) new URL(uri.toString()).openConnection();
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(60000);
                    conn.setRequestMethod(method);
                    conn.setUseCaches(false);

                    Map<String, String> rh = request.getRequestHeaders();
                    if (rh != null) {
                        for (Map.Entry<String, String> e : rh.entrySet()) {
                            String k = e.getKey();
                            if (k == null || e.getValue() == null) continue;
                            String lk = k.toLowerCase();
                            if (lk.equals("host") || lk.equals("accept-encoding")
                                    || lk.equals("x-session-id")) {
                                continue;
                            }
                            conn.setRequestProperty(k, e.getValue());
                        }
                    }
                    conn.setRequestProperty("Accept-Encoding", "identity");
                    conn.setRequestProperty("x-session-id", Config.SESSION_ID);

                    int status = conn.getResponseCode();
                    InputStream data = status < 400
                            ? conn.getInputStream()
                            : conn.getErrorStream();
                    if (data == null) data = new ByteArrayInputStream(new byte[0]);

                    String mime = conn.getContentType();
                    String encoding = null;
                    if (mime != null) {
                        int semi = mime.indexOf(';');
                        if (semi >= 0) {
                            String params = mime.substring(semi + 1);
                            mime = mime.substring(0, semi).trim();
                            int eq = params.toLowerCase().indexOf("charset=");
                            if (eq >= 0) {
                                encoding = params.substring(eq + 8).trim().replace("\"", "");
                            }
                        }
                        if (mime.isEmpty()) mime = "application/octet-stream";
                    } else {
                        mime = "application/octet-stream";
                    }

                    Map<String, String> out = new HashMap<String, String>();
                    String[] pass = {"Content-Range", "Accept-Ranges",
                            "Cache-Control", "Content-Disposition"};
                    for (String h : pass) {
                        String v = conn.getHeaderField(h);
                        if (v != null) out.put(h, v);
                    }
                    return new WebResourceResponse(mime, encoding, status,
                            status < 400 ? "OK" : "Error", out, data);
                } catch (Exception e) {
                    if (request.isForMainFrame()) {
                        return new WebResourceResponse("text/html", "utf-8", 200, "OK",
                                new HashMap<String, String>(),
                                new ByteArrayInputStream(errorHtml().getBytes(StandardCharsets.UTF_8)));
                    }
                    return new WebResourceResponse("text/plain", "utf-8", 503, "Proxy Error",
                            new HashMap<String, String>(),
                            new ByteArrayInputStream(new byte[0]));
                }
                // no disconnect(): the WebView still needs the stream open
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                splashView.setVisibility(View.GONE);
            }

            @Override
            public void onReceivedError(WebView view, int errorCode,
                                        String description, String failingUrl) {
                // Only react to main-frame failures
                if (failingUrl != null && serverUrl != null
                        && failingUrl.startsWith(serverUrl)) {
                    view.loadDataWithBaseURL(null, errorHtml(),
                            "text/html", "utf-8", null);
                    splashView.setVisibility(View.GONE);
                }
            }
        });

        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));
    }

    private void buildSplash() {
        splashView = new FrameLayout(this);
        splashView.setBackgroundColor(Color.parseColor("#0b0b0e"));

        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);

        TextView title = new TextView(this);
        title.setText("TV Photo Frame");
        title.setTextColor(Color.WHITE);
        title.setTextSize(34);
        title.setGravity(Gravity.CENTER);

        splashStatus = new TextView(this);
        splashStatus.setText("Loading gallery…");
        splashStatus.setTextColor(Color.parseColor("#8a8a95"));
        splashStatus.setTextSize(16);
        splashStatus.setGravity(Gravity.CENTER);
        splashStatus.setPadding(0, 24, 0, 0);

        ProgressBar bar = new ProgressBar(this);
        FrameLayout.LayoutParams barLp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER_HORIZONTAL);
        barLp.topMargin = 48;
        box.addView(title);
        box.addView(splashStatus);
        box.addView(bar, barLp);

        FrameLayout.LayoutParams boxLp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER);
        splashView.addView(box, boxLp);

        root.addView(splashView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));
    }

    private void buildSetupView() {
        setupView = new LinearLayout(this);
        setupView.setOrientation(LinearLayout.VERTICAL);
        setupView.setBackgroundColor(Color.parseColor("#17171d"));
        int pad = dp(48);
        setupView.setPadding(pad, pad * 2, pad, pad);

        TextView title = new TextView(this);
        title.setText("TV Photo Frame — Setup");
        title.setTextColor(Color.WHITE);
        title.setTextSize(26);
        title.setPadding(0, 0, 0, dp(8));

        TextView sub = new TextView(this);
        sub.setText("Enter the address of your photo gallery.\n"
                + "Self-hosting on a computer in your Wi-Fi? It looks like:\n"
                + "http://192.168.1.20:3000   (http:// is added automatically)\n"
                + "See SELF-HOST.md in the downloaded project for details.");
        sub.setTextColor(Color.parseColor("#9d9da8"));
        sub.setTextSize(15);
        sub.setPadding(0, 0, 0, dp(24));

        urlInput = new EditText(this);
        urlInput.setSingleLine(true);
        urlInput.setHint("http://192.168.1.20:3000");
        urlInput.setTextSize(17);
        urlInput.setTextColor(Color.WHITE);
        urlInput.setHintTextColor(Color.parseColor("#5a5a66"));
        urlInput.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        urlInput.setImeOptions(EditorInfo.IME_ACTION_DONE);
        urlInput.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_DONE
                    || actionId == EditorInfo.IME_ACTION_GO) {
                connect();
                return true;
            }
            return false;
        });
        String saved = prefs.getString(KEY_URL, Config.DEFAULT_URL);
        urlInput.setText(saved == null ? "" : saved);

        Button connect = new Button(this);
        connect.setText("Connect");
        connect.setTextSize(18);
        connect.setOnClickListener(v -> connect());

        TextView hint = new TextView(this);
        hint.setText("If you ever need to type (the remote has no letters):\n"
                + "· Press OK on the address field — the TV's on-screen\n"
                + "   keyboard opens. Move with the D-pad, pick a letter\n"
                + "   with OK, Back closes the keyboard.\n"
                + "· Or use the Mi Remote app's keyboard on your phone,\n"
                + "   or plug in any USB keyboard.\n"
                + "· Photos from your phone: My Photos -> Add photos ->\n"
                + "   scan the QR with the phone (same Wi-Fi).");
        hint.setTextColor(Color.parseColor("#77777f"));
        hint.setTextSize(14);
        hint.setPadding(0, dp(24), 0, 0);

        setupView.addView(title);
        setupView.addView(sub);
        setupView.addView(urlInput,
                new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT));
        setupView.addView(connect,
                new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT));
        setupView.addView(hint);

        root.addView(setupView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));
    }

    // -------------------------------------------------------------- Actions

    private void connect() {
        String url = urlInput.getText().toString().trim();
        if (url.length() == 0) return;
        if (url.matches("(?i)^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")) {
            // Just the preview id was entered — wrap it into the standard host.
            url = "https://preview-" + url.toLowerCase() + ".space-z.ai/";
        } else if (!url.startsWith("http://") && !url.startsWith("https://")) {
            // Home-network hosts have no TLS — use http:// for them so a
            // bare "192.168.1.20:3000" just works; everything else https://.
            url = (isLanAddress(url) ? "http://" : "https://") + url;
        }
        prefs.edit().putString(KEY_URL, url).apply();
        loadServer(url);
    }

    private void loadServer(String url) {
        serverUrl = url;
        if (!serverUrl.endsWith("/")) serverUrl = serverUrl + "/";
        InputMethodManager imm = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
        if (imm != null) imm.hideSoftInputFromWindow(urlInput.getWindowToken(), 0);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_UNSPECIFIED);
        setupView.setVisibility(View.GONE);
        splashView.setVisibility(View.VISIBLE);
        splashStatus.setText("Connecting to " + serverUrl);
        Map<String, String> headers = new HashMap<String, String>();
        if (Config.isGatewayHost(hostOf(serverUrl))) {
            headers.put("x-session-id", Config.SESSION_ID);
        }
        webView.loadUrl(serverUrl, headers);
        webView.requestFocus();
        startUploadServer();
    }

    private void showSetup() {
        setupView.setVisibility(View.VISIBLE);
        splashView.setVisibility(View.GONE);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE);
        urlInput.requestFocus();
        urlInput.postDelayed(() -> {
            InputMethodManager imm = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
            if (imm != null) imm.showSoftInput(urlInput, InputMethodManager.SHOW_IMPLICIT);
        }, 300);
    }

    // ----------------------------------------------------- LAN upload relay

    private void startUploadServer() {
        if (uploadServer != null) return;
        uploadServer = new UploadServer(UPLOAD_PORT, getAssets(),
                (name, mime, data) -> forwardUpload(name, mime, data));
        uploadServer.start();
    }

    /** Relays one phone photo to the gallery server (adds the gateway header). */
    private String forwardUpload(String fileName, String mime, byte[] data) {
        if (serverUrl == null) return "{\"error\":\"no server configured\"}";
        String boundary = "----tvphotoframe7d9a";
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(serverUrl + "api/my-photos").openConnection();
            conn.setRequestMethod("POST");
            conn.setDoOutput(true);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(120000);
            if (Config.isGatewayHost(hostOf(serverUrl))) {
                conn.setRequestProperty("x-session-id", Config.SESSION_ID);
            }
            conn.setRequestProperty("Content-Type",
                    "multipart/form-data; boundary=" + boundary);
            OutputStream os = conn.getOutputStream();
            String pre = "--" + boundary + "\r\n"
                    + "Content-Disposition: form-data; name=\"files\"; filename=\""
                    + fileName + "\"\r\n"
                    + "Content-Type: " + mime + "\r\n\r\n";
            os.write(pre.getBytes(StandardCharsets.UTF_8));
            os.write(data);
            os.write(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
            os.close();
            int status = conn.getResponseCode();
            InputStream in = status < 400 ? conn.getInputStream() : conn.getErrorStream();
            if (in == null) return "{\"error\":\"HTTP " + status + "\"}";
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] chunk = new byte[16 * 1024];
            int n;
            while ((n = in.read(chunk)) != -1) buf.write(chunk, 0, n);
            return buf.toString("UTF-8");
        } catch (Exception e) {
            return "{\"error\":\"" + e.getClass().getSimpleName() + "\"}";
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static String hostOf(String url) {
        try {
            return Uri.parse(url).getHost();
        } catch (Exception e) {
            return null;
        }
    }

    /**
     * True for addresses that are almost certainly on the user's home
     * network (where there is no TLS): LAN IPs, localhost, single-label
     * host names and mDNS-style names like "mypc.local".
     */
    private static boolean isLanAddress(String input) {
        String h = input;
        int slash = h.indexOf('/');
        if (slash >= 0) h = h.substring(0, slash);
        int colon = h.indexOf(':');
        if (colon >= 0) h = h.substring(0, colon);
        h = h.toLowerCase().trim();
        if (h.length() == 0) return false;
        if (h.equals("localhost")) return true;
        if (h.startsWith("10.") || h.startsWith("192.168.")
                || h.startsWith("127.")) return true;
        if (h.matches("^172\\.(1[6-9]|2[0-9]|3[01])\\..*")) return true;
        if (!h.contains(".")) return true; // single-label name, e.g. "livingroom-pc"
        return h.endsWith(".local") || h.endsWith(".lan")
                || h.endsWith(".home") || h.endsWith(".internal");
    }

    private static String lanIp() {
        try {
            Enumeration<NetworkInterface> nis = NetworkInterface.getNetworkInterfaces();
            while (nis != null && nis.hasMoreElements()) {
                NetworkInterface ni = nis.nextElement();
                if (!ni.isUp() || ni.isLoopback()) continue;
                Enumeration<InetAddress> addrs = ni.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress a = addrs.nextElement();
                    if (a instanceof Inet4Address && a.isSiteLocalAddress()) {
                        return a.getHostAddress();
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private String errorHtml() {
        return "<html><body style='background:#0b0b0e;color:#fff;"
                + "font-family:sans-serif;padding:60px;text-align:center'>"
                + "<h1 style='font-size:30px'>Can't reach the gallery</h1>"
                + "<p style='color:#9d9da8;font-size:18px'>Check the TV's internet"
                + " connection and the server address.</p>"
                + "<p style='color:#9d9da8;font-size:16px'>Self-hosting? Make sure the"
                + " gallery is still running on the computer"
                + " (npm run host:start) and allowed through its firewall.</p>"
                + "<p style='color:#77777f;font-size:16px'>Press MENU on the remote"
                + " to edit the address.</p></body></html>";
    }

    // ---------------------------------------------------------- File picker

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_CHOOSER_CODE) {
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int n = data.getClipData().getItemCount();
                    results = new Uri[n];
                    for (int i = 0; i < n; i++) {
                        results[i] = data.getClipData().getItemAt(i).getUri();
                    }
                } else if (data.getData() != null) {
                    results = new Uri[]{data.getData()};
                }
            }
            if (filePathCallback != null) {
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    // ---------------------------------------------------------------- Keys

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_MENU) {
            showSetup();
            return true;
        }
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            if (setupView.getVisibility() == View.VISIBLE
                    && serverUrl != null && serverUrl.length() > 0) {
                loadServer(serverUrl);
                return true;
            }
            if (webView.canGoBack()) {
                webView.goBack();
                return true;
            }
            moveTaskToBack(true);
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    // ----------------------------------------------------------- Immersive

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_FULLSCREEN);
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (webView != null) webView.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
    }

    @Override
    protected void onDestroy() {
        if (uploadServer != null) uploadServer.stop();
        if (webView != null) webView.destroy();
        super.onDestroy();
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
