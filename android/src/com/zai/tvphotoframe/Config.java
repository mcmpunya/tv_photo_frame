package com.zai.tvphotoframe;

/** Static configuration for the TV Photo Frame wrapper. */
public final class Config {
    /**
     * Default gallery URL, auto-loaded on first launch. The temporary
     * sandbox preview URL that used to live here has been retired (it was
     * session-bound and died) — self-hosting the gallery on the same
     * Wi-Fi as the TV is the primary path now, so the app starts on the
     * setup screen and asks for the address once, e.g.
     * http://192.168.1.20:3000
     */
    public static final String DEFAULT_URL = "";

    /**
     * The temporary preview gateway (chat sandbox) requires a
     * session-affinity header on every request. Any non-empty value is
     * accepted. It is only sent when the configured host actually is a
     * gateway host — self-hosted servers never see it.
     */
    public static final String SESSION_ID = "tv-photo-frame";

    /**
     * True when the given host is the temporary preview gateway. Those
     * hosts get the x-session-id header injected and their GET/HEAD
     * requests relayed through the proxy client; everything else (a
     * self-hosted gallery) is loaded natively by the WebView.
     */
    public static boolean isGatewayHost(String host) {
        if (host == null) return false;
        String h = host.toLowerCase();
        return h.contains("fcapp.run") || h.endsWith(".space-z.ai");
    }

    private Config() {}
}
