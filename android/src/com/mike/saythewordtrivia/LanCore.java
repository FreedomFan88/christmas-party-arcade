package com.mike.saythewordtrivia;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Random;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * Pure-Java LAN server (no Android imports, so it is unit-tested on a desktop JVM).
 * Two protocols on one port (47820..47829):
 *  1. Trivia "2 TVs" (legacy): /hello, /state long-poll of a published snapshot, /act, /bye.
 *  2. Message channel for every game (Phase 3): /hello?ch=1 -> gid, /recv?gid&since long-poll of a per-guest
 *     ordered queue, /send?gid (POST JSON array) -> page, /bye. Probe: /hello?probe=1 (no session).
 * Page callbacks go through Sink.js(): Net.onAction, __anMsg(gid,text), __anClose(gid).
 */
public final class LanCore {
    public interface Sink { void js(String script); }
    public static final int BASE_PORT = 47820;
    static final long REAP_MS = 15000;

    private final Sink sink;
    private final Object lock = new Object();
    private volatile boolean hosting = false;
    private ServerSocket server;
    private volatile String code = "";
    private String hostName = "Host TV";
    private int port = 0;
    private long seq = 0;
    private String snap = "null";
    private final Map<String, Guest> guests = Collections.synchronizedMap(new LinkedHashMap<String, Guest>());
    private final Random rnd = new Random();
    private Thread reaper;

    static final class Guest {
        String gid, name, mode, sid; boolean ch; volatile long lastSeen; volatile int pending; long lastSentLen = 0;
        final ArrayList<String> q = new ArrayList<String>(); long base = 0;   // q.get(i) has index base+i+1
    }

    public LanCore(Sink s) { sink = s; }
    public int port() { return port; }
    public boolean hosting() { return hosting; }

    public static String quote(String s) {
        if (s == null) return "null";
        StringBuilder b = new StringBuilder(s.length() + 16); b.append('"');
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': b.append("\\\""); break; case '\\': b.append("\\\\"); break;
                case '\n': b.append("\\n"); break; case '\r': b.append("\\r"); break; case '\t': b.append("\\t"); break;
                case '\u2028': b.append("\\u2028"); break; case '\u2029': b.append("\\u2029"); break;
                default: if (c < 0x20) b.append(String.format("\\u%04x", (int) c)); else b.append(c);
            }
        }
        return b.append('"').toString();
    }

    /** Returns {"ok":true,"ip":..,"port":..} or {"ok":false,"err":..}. */
    public synchronized String start(String roomCode, String name) {
        stop();
        code = roomCode == null ? "" : roomCode; hostName = name == null ? "Host TV" : name;
        ServerSocket ss = null; int p = 0;
        for (int i = 0; i < 10 && ss == null; i++) {
            try { ss = new ServerSocket(); ss.setReuseAddress(true); ss.bind(new InetSocketAddress(BASE_PORT + i)); p = BASE_PORT + i; }
            catch (Exception e) { try { if (ss != null) ss.close(); } catch (Exception ignored) {} ss = null; }
        }
        if (ss == null) return "{\"ok\":false,\"err\":\"no free port\"}";
        server = ss; port = p; hosting = true; seq = 0; snap = "null"; guests.clear();
        final ServerSocket fss = ss;
        Thread t = new Thread(new Runnable() { @Override public void run() { acceptLoop(fss); } }, "lan-accept");
        t.setDaemon(true); t.start();
        reaper = new Thread(new Runnable() { @Override public void run() { reapLoop(fss); } }, "lan-reap");
        reaper.setDaemon(true); reaper.start();
        String ip = findIp();
        return "{\"ok\":true,\"ip\":" + quote(ip == null ? "?" : ip) + ",\"port\":" + port + "}";
    }

    public synchronized void stop() {
        // let waiting guests pick up what is queued (e.g. the page's goodbye "host went to another game") first
        long end = System.currentTimeMillis() + 300;
        while (hosting && System.currentTimeMillis() < end) {
            boolean busy = false;
            synchronized (guests) { for (Guest g : guests.values()) if (g.ch) synchronized (g) { if (!g.q.isEmpty() && g.lastSentLen < g.base + g.q.size()) busy = true; } }
            if (!busy) break;
            try { Thread.sleep(20); } catch (InterruptedException e) { break; }
        }
        hosting = false;
        synchronized (lock) { lock.notifyAll(); }
        try { if (server != null) server.close(); } catch (Exception ignored) {}
        server = null;
        synchronized (guests) { for (Guest g : guests.values()) synchronized (g) { g.notifyAll(); } }
        guests.clear();
    }

    public void publish(double s, String json) { synchronized (lock) { seq = (long) s; snap = json == null ? "null" : json; lock.notifyAll(); } }

    public String guestsJson() {
        StringBuilder b = new StringBuilder("["); long now = System.currentTimeMillis(); boolean first = true;
        synchronized (guests) {
            for (Guest g : guests.values()) {
                if (g.ch) continue;
                if (!first) b.append(','); first = false;
                b.append("{\"gid\":").append(quote(g.gid)).append(",\"name\":").append(quote(g.name)).append(",\"mode\":").append(quote(g.mode))
                 .append(",\"age\":").append(g.pending > 0 ? 0 : now - g.lastSeen).append('}');
            }
        }
        return b.append(']').toString();
    }

    /** Host page -> one channel guest (ordered). */
    public void chSend(String gid, String text) {
        Guest g = guests.get(gid); if (g == null || !g.ch) return;
        synchronized (g) { g.q.add(text); if (g.q.size() > 2000) { g.q.remove(0); g.base++; } g.notifyAll(); }
    }
    public void chKick(String gid) { Guest g = guests.remove(gid); if (g != null) synchronized (g) { g.notifyAll(); } }

    private void reapLoop(ServerSocket ss) {
        while (hosting && !ss.isClosed()) {
            try { Thread.sleep(2000); } catch (InterruptedException e) { return; }
            long now = System.currentTimeMillis(); ArrayList<String> gone = new ArrayList<String>();
            synchronized (guests) {
                Iterator<Guest> it = guests.values().iterator();
                while (it.hasNext()) { Guest g = it.next(); if (g.ch && g.pending <= 0 && now - g.lastSeen > REAP_MS) { it.remove(); gone.add(g.gid); } }
            }
            for (String gid : gone) sink.js("window.__anClose&&__anClose(" + quote(gid) + ")");
        }
    }

    /* ---------------- HTTP ---------------- */
    private void acceptLoop(ServerSocket ss) {
        while (hosting && !ss.isClosed()) {
            try {
                final Socket s = ss.accept();
                Thread t = new Thread(new Runnable() { @Override public void run() { handle(s); } }, "lan-conn");
                t.setDaemon(true); t.start();
            } catch (Exception e) { if (!hosting) break; }
        }
    }

    static String readAll(InputStream in) throws Exception {
        ByteArrayOutputStream bo = new ByteArrayOutputStream(); byte[] buf = new byte[8192]; int n;
        while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
        return bo.toString("UTF-8");
    }
    private static String readLine(InputStream in) throws Exception {
        ByteArrayOutputStream bo = new ByteArrayOutputStream(); int c;
        while ((c = in.read()) != -1) { if (c == '\n') break; if (c != '\r') bo.write(c); if (bo.size() > 8192) break; }
        return bo.toString("UTF-8");
    }
    static Map<String, String> query(String q) {
        Map<String, String> m = new HashMap<String, String>();
        if (q == null) return m;
        for (String kv : q.split("&")) {
            int i = kv.indexOf('='); if (i <= 0) continue;
            try { m.put(kv.substring(0, i), URLDecoder.decode(kv.substring(i + 1), "UTF-8")); } catch (Exception ignored) {}
        }
        return m;
    }

    private void handle(Socket s) {
        try {
            s.setSoTimeout(20000); s.setTcpNoDelay(true);
            InputStream in = new BufferedInputStream(s.getInputStream());
            String req = readLine(in);
            if (req == null || req.isEmpty()) { s.close(); return; }
            String[] parts = req.split(" ");
            String method = parts[0], target = parts.length > 1 ? parts[1] : "/";
            int len = 0; String h;
            while ((h = readLine(in)) != null && !h.isEmpty()) {
                int c = h.indexOf(':');
                if (c > 0 && h.substring(0, c).trim().equalsIgnoreCase("content-length")) len = Integer.parseInt(h.substring(c + 1).trim());
            }
            String body = "";
            if (len > 0 && len < 2000000) { byte[] b = new byte[len]; int r = 0; while (r < len) { int n = in.read(b, r, len - r); if (n < 0) break; r += n; } body = new String(b, 0, r, "UTF-8"); }
            String path = target, qs = null; int qi = target.indexOf('?');
            if (qi >= 0) { path = target.substring(0, qi); qs = target.substring(qi + 1); }
            Map<String, String> q = query(qs);
            int status = 200; String out;
            if ("OPTIONS".equals(method)) { status = 204; out = ""; }
            else if (!hosting || !code.equals(q.get("code"))) { status = 403; out = "{\"ok\":false,\"err\":\"code\"}"; }
            else if ("/hello".equals(path)) {
                if ("1".equals(q.get("probe"))) out = "{\"ok\":true,\"host\":" + quote(hostName) + "}";
                else {
                    Guest g = new Guest();
                    g.gid = Integer.toHexString(0x100000 + rnd.nextInt(0xEFFFFF));
                    g.name = q.get("name") == null ? "TV 2" : q.get("name");
                    g.mode = "mirror".equals(q.get("mode")) ? "mirror" : "player";
                    g.ch = "1".equals(q.get("ch")); g.sid = q.get("sid");
                    g.lastSeen = System.currentTimeMillis();
                    guests.put(g.gid, g);
                    out = "{\"ok\":true,\"gid\":" + quote(g.gid) + ",\"host\":" + quote(hostName) + "}";
                }
            } else {
                Guest g = guests.get(q.get("gid"));
                if (g == null) { status = 410; out = "{\"ok\":false,\"err\":\"session\"}"; }
                else if ("/recv".equals(path)) {
                    long since = 0; try { since = Long.parseLong(q.get("since")); } catch (Exception ignored) {}
                    g.lastSeen = System.currentTimeMillis(); g.pending++;
                    StringBuilder b = new StringBuilder();
                    try {
                        synchronized (g) {
                            // drop what the guest has acknowledged by asking for > since
                            while (g.base < since && !g.q.isEmpty()) { g.q.remove(0); g.base++; }
                            long end = System.currentTimeMillis() + 8000;
                            while (hosting && guests.get(g.gid) == g && g.base + g.q.size() <= since) { long w = end - System.currentTimeMillis(); if (w <= 0) break; g.wait(w); }
                            long last = g.base + g.q.size(); b.append("{\"ok\":true,\"last\":").append(last).append(",\"msgs\":[");
                            g.lastSentLen = last;
                            int from = (int) Math.max(0, since - g.base);
                            for (int i = from; i < g.q.size(); i++) { if (i > from) b.append(','); b.append(quote(g.q.get(i))); }
                            b.append("]}");
                        }
                    } finally { g.pending--; g.lastSeen = System.currentTimeMillis(); }
                    if (!hosting || guests.get(g.gid) != g) { status = 410; out = "{\"ok\":false}"; } else out = b.toString();
                } else if ("/send".equals(path)) {
                    g.lastSeen = System.currentTimeMillis();
                    sink.js("window.__anMsg&&__anMsg(" + quote(g.gid) + "," + quote(body) + ")");
                    out = "{\"ok\":true}";
                } else if ("/state".equals(path)) {
                    long since = 0; try { since = Long.parseLong(q.get("since")); } catch (Exception ignored) {}
                    g.lastSeen = System.currentTimeMillis(); g.pending++;
                    long cur; String sn;
                    try {
                        synchronized (lock) {
                            long end = System.currentTimeMillis() + 8000;
                            while (hosting && seq <= since) { long w = end - System.currentTimeMillis(); if (w <= 0) break; lock.wait(w); }
                            cur = seq; sn = snap;
                        }
                    } finally { g.pending--; g.lastSeen = System.currentTimeMillis(); }
                    if (!hosting) { status = 410; out = "{\"ok\":false}"; }
                    else out = cur > since ? "{\"ok\":true,\"seq\":" + cur + ",\"snap\":" + sn + "}" : "{\"ok\":true,\"seq\":" + cur + "}";
                } else if ("/act".equals(path)) {
                    g.lastSeen = System.currentTimeMillis();
                    sink.js("window.Net&&Net.onAction(" + quote(g.gid) + "," + quote(body) + ")");
                    out = "{\"ok\":true}";
                } else if ("/bye".equals(path)) {
                    guests.remove(g.gid); synchronized (g) { g.notifyAll(); }
                    if (g.ch) sink.js("window.__anClose&&__anClose(" + quote(g.gid) + ")");
                    out = "{\"ok\":true}";
                } else { status = 404; out = "{\"ok\":false}"; }
            }
            byte[] ob = out.getBytes("UTF-8");
            String head = "HTTP/1.1 " + status + (status == 200 ? " OK" : status == 204 ? " No Content" : " Error") + "\r\n" +
                    "Content-Type: application/json; charset=utf-8\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Headers: *\r\n" +
                    "Access-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Private-Network: true\r\nCache-Control: no-store\r\n" +
                    "Content-Length: " + ob.length + "\r\nConnection: close\r\n\r\n";
            OutputStream os = s.getOutputStream(); os.write(head.getBytes("UTF-8")); os.write(ob); os.flush();
        } catch (Exception ignored) {
        } finally { try { s.close(); } catch (Exception ignored) {} }
    }

    /* ---------------- helpers ---------------- */
    public static String findIp() {
        String best = null;
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback() || ni.isVirtual()) continue;
                String nn = ni.getName() == null ? "" : ni.getName();
                if (nn.startsWith("p2p") || nn.startsWith("dummy") || nn.startsWith("tun") || nn.startsWith("rmnet") || nn.startsWith("docker") || nn.startsWith("veth")) continue;
                for (InetAddress ad : Collections.list(ni.getInetAddresses())) {
                    if (ad instanceof Inet4Address && ad.isSiteLocalAddress()) {
                        if (ad.getHostAddress().startsWith("192.168.49.")) continue;
                        if (nn.startsWith("wlan") || nn.startsWith("eth")) return ad.getHostAddress();
                        if (best == null) best = ad.getHostAddress();
                    }
                }
            }
        } catch (Throwable ignored) {}
        return best;
    }

    /** Fallback when multicast/NSD is blocked by the router: probe x.y.z.1-254 ports 47820-47823 for the room. */
    public static void scan(final String roomId, final ScanHit hit) {
        final String ip = findIp(); if (ip == null) return;
        final String pre = ip.substring(0, ip.lastIndexOf('.') + 1);
        final ExecutorService ex = Executors.newFixedThreadPool(48);
        for (int i = 1; i < 255; i++) {
            final String host = pre + i;
            ex.execute(new Runnable() { @Override public void run() {
                for (int p = BASE_PORT; p < BASE_PORT + 4; p++) {
                    Socket s = new Socket();
                    try {
                        s.connect(new InetSocketAddress(host, p), 350); s.setSoTimeout(1500);
                        OutputStream os = s.getOutputStream();
                        os.write(("GET /hello?probe=1&code=" + java.net.URLEncoder.encode(roomId, "UTF-8") + " HTTP/1.0\r\n\r\n").getBytes("UTF-8")); os.flush();
                        String resp = readAll(s.getInputStream());
                        if (resp.startsWith("HTTP/1.1 200")) { hit.found(host, p); }
                    } catch (Exception ignored) {
                    } finally { try { s.close(); } catch (Exception ignored) {} }
                }
            } });
        }
        ex.shutdown();
        new Thread(new Runnable() { @Override public void run() { try { ex.awaitTermination(20, TimeUnit.SECONDS); } catch (InterruptedException ignored) {} } }).start();
    }
    public interface ScanHit { void found(String host, int port); }
}
