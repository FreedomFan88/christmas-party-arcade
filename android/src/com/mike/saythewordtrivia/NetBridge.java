package com.mike.saythewordtrivia;

import android.app.Activity;
import android.content.Context;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URL;
import java.net.URLDecoder;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Random;

/**
 * Wi-Fi play for two TVs on one LAN.
 * Host: tiny HTTP server (port 47820..47829) + NSD advertisement (_trivtrouble._tcp). The page publishes a full JSON
 * snapshot after every change; guests long-poll GET /state and send actions with POST /act.
 * Guest: NSD discovery + an async HTTP client (request -> Net._resp callback) so the page never needs CORS/cleartext in WebView.
 */
public final class NetBridge {
    static final String TYPE = "_trivtrouble._tcp.";
    private final Activity act;
    private final WebView web;
    private final LanCore core;
    private String hostName = "Host TV", code = "";
    private NsdManager nsd;
    private NsdManager.RegistrationListener regListener;
    private NsdManager.DiscoveryListener discListener;
    private final Map<String, JSONObject> found = Collections.synchronizedMap(new LinkedHashMap<String, JSONObject>());
    private final ArrayList<NsdServiceInfo> resolveQueue = new ArrayList<NsdServiceInfo>();
    private boolean resolving = false;
    private WifiManager.MulticastLock mlock;

    NetBridge(Activity a, WebView w) {
        act = a; web = w;
        core = new LanCore(new LanCore.Sink() { @Override public void js(String script) { NetBridge.this.js(script); } });
    }

    private void js(final String script) {
        act.runOnUiThread(new Runnable() { @Override public void run() { if (web != null) web.evaluateJavascript(script, null); } });
    }

    private void multicast(boolean on) {
        try {
            if (mlock == null) {
                WifiManager wm = (WifiManager) act.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                if (wm == null) return;
                mlock = wm.createMulticastLock("trivtrouble");
                mlock.setReferenceCounted(false);
            }
            if (on && !mlock.isHeld()) mlock.acquire();
            if (!on && mlock.isHeld()) mlock.release();
        } catch (Throwable t) { /* no wifi manager on some boxes (ethernet only) */ }
    }

    private NsdManager nsd() { if (nsd == null) nsd = (NsdManager) act.getApplicationContext().getSystemService(Context.NSD_SERVICE); return nsd; }

    /* ======================= JS API ======================= */

    @JavascriptInterface public String deviceName() {
        String n = null;
        try { if (Build.VERSION.SDK_INT >= 25) n = Settings.Global.getString(act.getContentResolver(), Settings.Global.DEVICE_NAME); } catch (Throwable ignored) {}
        if (n == null || n.trim().isEmpty()) n = Build.MODEL;
        return n == null ? "Android TV" : n;
    }

    @JavascriptInterface public String localIp() { String ip = LanCore.findIp(); return ip == null ? "" : ip; }

    @JavascriptInterface public String hostStart(String roomCode, String name) {
        try { if (regListener != null) nsd().unregisterService(regListener); } catch (Exception ignored) {}
        regListener = null;
        code = roomCode; hostName = name == null ? "Host TV" : name;
        String r = core.start(roomCode, hostName);
        if (r.contains("\"ok\":true")) { multicast(true); register(); }
        return r;
    }

    @JavascriptInterface public void hostStop() {
        core.stop();
        try { if (regListener != null) nsd().unregisterService(regListener); } catch (Exception ignored) {}
        regListener = null;
        if (discListener == null) multicast(false);
    }

    @JavascriptInterface public void publish(double s, String json) { core.publish(s, json); }
    @JavascriptInterface public String guests() { return core.guestsJson(); }
    @JavascriptInterface public void chSend(String gid, String text) { core.chSend(gid, text); }
    @JavascriptInterface public void chKick(String gid) { core.chKick(gid); }

    @JavascriptInterface public void discoverStart() {
        if (discListener != null) return;   // keep results across pages; NSD restarts are slow on many TVs
        multicast(true);
        discListener = new NsdManager.DiscoveryListener() {
            @Override public void onStartDiscoveryFailed(String t, int e) { discListener = null; }
            @Override public void onStopDiscoveryFailed(String t, int e) {}
            @Override public void onDiscoveryStarted(String t) {}
            @Override public void onDiscoveryStopped(String t) {}
            @Override public void onServiceFound(NsdServiceInfo info) { if (info.getServiceType() != null && info.getServiceType().contains("trivtrouble")) queueResolve(info); }
            @Override public void onServiceLost(NsdServiceInfo info) { found.remove(info.getServiceName()); }
        };
        try { nsd().discoverServices(TYPE, NsdManager.PROTOCOL_DNS_SD, discListener); } catch (Exception e) { discListener = null; }
    }

    @JavascriptInterface public void discoverStop() {
        try { if (discListener != null) nsd().stopServiceDiscovery(discListener); } catch (Exception ignored) {}
        discListener = null;
        synchronized (resolveQueue) { resolveQueue.clear(); resolving = false; }
        if (!core.hosting()) multicast(false);
    }

    @JavascriptInterface public String discovered() {
        JSONArray a = new JSONArray();
        synchronized (found) { for (JSONObject o : found.values()) a.put(o); }
        return a.toString();
    }

    /** Router blocks multicast? Probe the /24 for the room id; hits show up in discovered(). */
    @JavascriptInterface public void scanStart(final String roomId) {
        LanCore.scan(roomId, new LanCore.ScanHit() { @Override public void found(String host, int port) {
            try { found.put("scan:" + host + ":" + port, new JSONObject().put("name", host).put("host", host).put("port", port).put("code", roomId)); } catch (Exception ignored) {}
        } });
    }

    /** Async HTTP for guests: result comes back as __anResp(id, status, text) (or the legacy Net._resp). */
    @JavascriptInterface public void request(final int id, final String method, final String url, final String body) {
        Thread t = new Thread(new Runnable() { @Override public void run() {
            int status = 0; String text = "";
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(url).openConnection();
                c.setConnectTimeout(4000); c.setReadTimeout(15000); c.setUseCaches(false);
                c.setRequestMethod(method);
                if ("POST".equals(method)) {
                    c.setDoOutput(true);
                    byte[] b = (body == null ? "" : body).getBytes("UTF-8");
                    c.setRequestProperty("Content-Type", "text/plain; charset=utf-8");
                    c.setFixedLengthStreamingMode(b.length);
                    OutputStream os = c.getOutputStream(); os.write(b); os.close();
                }
                status = c.getResponseCode();
                InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
                if (in != null) text = LanCore.readAll(in);
            } catch (Exception e) { status = 0; text = ""; }
            finally { if (c != null) c.disconnect(); }
            js("(window.__anResp?__anResp(" + id + "," + status + "," + JSONObject.quote(text) + "):(window.Net&&Net._resp&&Net._resp(" + id + "," + status + "," + JSONObject.quote(text) + ")))");
        } }, "lan-http");
        t.setDaemon(true); t.start();
    }

    void shutdown() { discoverStop(); hostStop(); }

    /* ======================= NSD ======================= */

    private void register() {
        try {
            NsdServiceInfo si = new NsdServiceInfo();
            String nm = ("Xmas Arcade - " + hostName);
            if (nm.length() > 60) nm = nm.substring(0, 60);
            si.setServiceName(nm);
            si.setServiceType(TYPE);
            si.setPort(core.port());
            si.setAttribute("code", code);
            si.setAttribute("name", hostName.length() > 40 ? hostName.substring(0, 40) : hostName);
            regListener = new NsdManager.RegistrationListener() {
                @Override public void onRegistrationFailed(NsdServiceInfo s, int e) {}
                @Override public void onUnregistrationFailed(NsdServiceInfo s, int e) {}
                @Override public void onServiceRegistered(NsdServiceInfo s) {}
                @Override public void onServiceUnregistered(NsdServiceInfo s) {}
            };
            nsd().registerService(si, NsdManager.PROTOCOL_DNS_SD, regListener);
        } catch (Exception e) { regListener = null; }
    }

    private void queueResolve(NsdServiceInfo info) {
        synchronized (resolveQueue) { resolveQueue.add(info); }
        nextResolve();
    }

    @SuppressWarnings("deprecation")
    private void nextResolve() {
        NsdServiceInfo next;
        synchronized (resolveQueue) {
            if (resolving || resolveQueue.isEmpty()) return;
            resolving = true; next = resolveQueue.remove(0);
        }
        try {
            nsd().resolveService(next, new NsdManager.ResolveListener() {
                @Override public void onResolveFailed(NsdServiceInfo s, int e) { done(); }
                @Override public void onServiceResolved(NsdServiceInfo s) {
                    try {
                        if (s.getHost() != null && s.getHost() instanceof Inet4Address) {
                            Map<String, byte[]> at = s.getAttributes();
                            String c = at != null && at.get("code") != null ? new String(at.get("code"), "UTF-8") : "";
                            String n = at != null && at.get("name") != null ? new String(at.get("name"), "UTF-8") : s.getServiceName();
                            found.put(s.getServiceName(), new JSONObject().put("name", n).put("host", s.getHost().getHostAddress()).put("port", s.getPort()).put("code", c));
                        }
                    } catch (Exception ignored) {}
                    done();
                }
                void done() { synchronized (resolveQueue) { resolving = false; } nextResolve(); }
            });
        } catch (Exception e) { synchronized (resolveQueue) { resolving = false; } }
    }
}
