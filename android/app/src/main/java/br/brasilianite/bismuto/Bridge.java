package br.brasilianite.bismuto;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.Closeable;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;
import okio.BufferedSink;

/**
 * A ponte, igual à do computador (desktop/ponte.js): a página abre sempre em http://(id do Bismuto).localhost:(porta), e tudo
 * vai pro endereço do momento. Login, chaves das conversas e ajustes ficam presos ao endereço da página, então assim eles
 * continuam quando o link do túnel muda. O nome "inicio" é a tela de entrada, que vem de dentro do app.
 */
final class Bridge implements Closeable {
    /** Um arquivo da tela de entrada, ou null. */
    interface Files { InputStream open(String name) throws IOException; }

    static final String HOME = "inicio";
    private static final Set<Integer> GONE = new HashSet<>(Arrays.asList(502, 503, 504, 521, 522, 523, 524, 530)); // a Cloudflare, sem ninguém do outro lado
    private static final Set<String> HOP = new HashSet<>(Arrays.asList("host", "connection", "keep-alive", "proxy-connection", "transfer-encoding", "content-length", "upgrade", "te", "trailer", "expect", "cf-connecting-ip", "x-forwarded-for", "x-forwarded-proto", "forwarded"));
    private static final Set<String> NOT_BACK = new HashSet<>(Arrays.asList("strict-transport-security", "alt-svc", "nel", "report-to", "connection", "transfer-encoding", "content-length", "keep-alive", "set-cookie"));
    private static final Pattern SESSION = Pattern.compile("(?:^|;\\s*)bz=([^;]*)");

    private final Files files;
    private final Runnable down;
    private final OkHttpClient http;
    private final ExecutorService pool = Executors.newCachedThreadPool(r -> { Thread t = new Thread(r, "ponte"); t.setDaemon(true); return t; });
    private final Set<Closeable> live = ConcurrentHashMap.newKeySet(); // conexões do tempo real
    private ServerSocket server;
    private int port;
    private volatile String id = "";
    private volatile URI target;

    Bridge(Files files, OkHttpClient http, Runnable down) {
        this.files = files;
        this.down = down;
        this.http = http.newBuilder().followRedirects(false).followSslRedirects(false).readTimeout(10, TimeUnit.MINUTES).writeTimeout(2, TimeUnit.MINUTES).build();
    }

    /** Sempre a mesma porta: noutra, a página perderia o login e as chaves. */
    void start(int want) throws IOException {
        server = new ServerSocket();
        server.setReuseAddress(true);
        server.bind(new InetSocketAddress(InetAddress.getByAddress(new byte[] {127, 0, 0, 1}), want), 128);
        port = server.getLocalPort();
        pool.execute(() -> {
            while (!server.isClosed()) {
                try { Socket s = server.accept(); pool.execute(() -> serve(s)); } catch (IOException e) { if (server.isClosed()) return; }
            }
        });
    }

    String origin(String name) { return "http://" + name + ".localhost:" + port; }
    int port() { return port; }

    /** Passa a mandar tudo pro Bismuto `id`, em `url` (origem). */
    void set(String id, String url) {
        URI next = URI.create(url);
        boolean moved = !id.equals(this.id) || !next.equals(target);
        this.id = id;
        target = next;
        if (moved) for (Closeable c : live) shut(c); // a página liga de novo sozinha, já no endereço novo
    }

    @Override public void close() { shut(server); for (Closeable c : live) shut(c); pool.shutdownNow(); }
    private static void shut(Closeable c) { try { if (c != null) c.close(); } catch (IOException e) { /* já fechada */ } }

    // ---------- HTTP de dentro ----------
    static final class Head {
        String first;
        final List<String[]> list = new ArrayList<>();
        String get(String name) { for (String[] h : list) if (h[0].equalsIgnoreCase(name)) return h[1]; return ""; }
    }

    private static String line(InputStream in, int[] left) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream(128);
        for (int c; (c = in.read()) != '\n'; ) {
            if (c < 0) { if (b.size() == 0) return null; throw new EOFException(); }
            if (--left[0] < 0) throw new IOException("cabeçalho grande demais");
            b.write(c);
        }
        String s = new String(b.toByteArray(), StandardCharsets.ISO_8859_1);
        return s.endsWith("\r") ? s.substring(0, s.length() - 1) : s;
    }

    static Head head(InputStream in) throws IOException {
        int[] left = {65536};
        Head h = new Head();
        h.first = line(in, left);
        if (h.first == null) return null;
        for (String l; ; ) {
            l = line(in, left);
            if (l == null) throw new EOFException();
            if (l.isEmpty()) return h;
            int i = l.indexOf(':');
            if (i > 0) h.list.add(new String[] {l.substring(0, i).trim(), l.substring(i + 1).trim()});
        }
    }

    /** O corpo do pedido: até o tamanho que ele disse, ou em pedaços. Nunca lê o pedido seguinte. */
    static final class Body extends InputStream {
        private final InputStream in;
        private final boolean chunked;
        private long left;
        private boolean end, first = true;
        Body(InputStream in, boolean chunked, long size) { this.in = in; this.chunked = chunked; left = chunked ? 0 : size; end = !chunked && size <= 0; }
        private void more() throws IOException {
            if (end || left > 0) return;
            if (!chunked) { end = true; return; }
            int[] max = {8192};
            if (!first) line(in, max);
            first = false;
            String s = line(in, max);
            if (s == null) throw new EOFException();
            left = Long.parseLong(s.split(";")[0].trim(), 16);
            if (left == 0) { end = true; for (String t; (t = line(in, max)) != null && !t.isEmpty(); ) { /* fim */ } }
        }
        @Override public int read() throws IOException { byte[] b = new byte[1]; return read(b, 0, 1) < 0 ? -1 : b[0] & 255; }
        @Override public int read(byte[] b, int off, int len) throws IOException {
            more();
            if (end) return -1;
            int n = in.read(b, off, (int) Math.min(len, left));
            if (n < 0) throw new EOFException();
            left -= n;
            return n;
        }
        boolean done() throws IOException { more(); return end; }
    }

    private void serve(Socket s) {
        try (Socket sock = s) {
            sock.setTcpNoDelay(true);
            InputStream in = new BufferedInputStream(sock.getInputStream(), 16384);
            OutputStream out = new BufferedOutputStream(sock.getOutputStream(), 16384);
            for (Head h; (h = head(in)) != null; ) {
                String[] r = h.first.split(" ");
                if (r.length != 3 || !r[1].startsWith("/")) return;
                String host = h.get("host").toLowerCase(Locale.ROOT);
                if (host.equals(HOME + ".localhost:" + port)) { if (!own(r[0], r[1], out)) return; continue; }
                URI to = target;
                if (to == null || !host.equals(id + ".localhost:" + port)) { plain(out, "404 Not Found", "text/plain", new byte[0]); return; }
                if (h.get("upgrade").equalsIgnoreCase("websocket")) { upgrade(sock, in, out, h, r[1], to); return; }
                if (!pass(in, out, h, r[0], r[1], to)) return;
            }
        } catch (IOException | RuntimeException e) { /* a página desistiu */ }
    }

    private static void plain(OutputStream out, String status, String type, byte[] body) throws IOException {
        text(out, "HTTP/1.1 " + status + "\r\nContent-Type: " + type + "\r\nContent-Length: " + body.length + "\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n\r\n");
        out.write(body);
        out.flush();
    }
    private static void text(OutputStream out, String s) throws IOException { out.write(s.getBytes(StandardCharsets.ISO_8859_1)); }

    private boolean own(String method, String path, OutputStream out) throws IOException {
        String name = path.split("[?#]")[0].substring(1);
        if (name.isEmpty()) name = "celular.html";
        InputStream f = method.equals("GET") && name.matches("[\\w.-]+") ? files.open(name) : null;
        if (f == null) { plain(out, "404 Not Found", "text/plain", new byte[0]); return false; }
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        try (InputStream x = f) { copy(x, b, false); }
        String type = name.endsWith(".html") ? "text/html; charset=utf-8" : name.endsWith(".css") ? "text/css; charset=utf-8" : name.endsWith(".js") ? "text/javascript; charset=utf-8" : name.endsWith(".svg") ? "image/svg+xml" : name.endsWith(".png") ? "image/png" : name.endsWith(".woff2") ? "font/woff2" : "application/octet-stream";
        plain(out, "200 OK", type, b.toByteArray());
        return true;
    }

    private static void copy(InputStream in, OutputStream out, boolean flush) throws IOException {
        byte[] b = new byte[16384];
        for (int n; (n = in.read(b)) >= 0; ) { out.write(b, 0, n); if (flush) out.flush(); }
    }

    /** Os cabeçalhos do jeito que o servidor espera: como se a página estivesse aberta no endereço dele. */
    private List<String[]> forth(Head h, URI to) {
        String mine = origin(id), theirs = to.toString();
        List<String[]> out = new ArrayList<>();
        for (String[] x : h.list) {
            String k = x[0].toLowerCase(Locale.ROOT), v = x[1];
            if (HOP.contains(k)) continue;
            if (k.equals("origin") && v.equals(mine)) v = theirs;
            if (k.equals("referer") && v.startsWith(mine + "/")) v = theirs + v.substring(mine.length());
            if (k.equals("cookie")) { // o servidor muda o nome do cookie conforme o endereço: aqui dentro é sempre bz
                Matcher m = SESSION.matcher(v);
                if (!m.find()) continue;
                v = "bz=" + m.group(1) + "; __Host-bz=" + m.group(1);
            }
            out.add(new String[] {x[0], v});
        }
        return out;
    }

    /** Leva um pedido e traz a resposta. Devolve false se esta conexão não serve mais. */
    private boolean pass(InputStream in, OutputStream out, Head h, String method, String path, URI to) throws IOException {
        boolean chunked = h.get("transfer-encoding").toLowerCase(Locale.ROOT).contains("chunked");
        long size = h.get("content-length").isEmpty() ? (chunked ? -1 : 0) : Long.parseLong(h.get("content-length"));
        Body body = new Body(in, chunked, size);
        Request.Builder q = new Request.Builder().url(to + path);
        for (String[] x : forth(h, to)) q.addHeader(x[0], x[1]);
        if (h.get("accept-encoding").isEmpty()) q.header("Accept-Encoding", "identity"); // senão o OkHttp abriria a compressão sozinho
        boolean has = !method.equals("GET") && !method.equals("HEAD");
        q.method(method, !has ? null : new RequestBody() {
            @Override public MediaType contentType() { return null; }
            @Override public long contentLength() { return size; }
            @Override public boolean isOneShot() { return true; }
            @Override public void writeTo(BufferedSink sink) throws IOException { copy(body, sink.outputStream(), false); }
        });
        Response r;
        try { r = http.newCall(q.build()).execute(); } catch (IOException e) { return lost(out); }
        try (Response x = r) {
            String type = x.header("Content-Type", "");
            if (GONE.contains(x.code()) && !type.contains("json")) return lost(out);
            StringBuilder b = new StringBuilder("HTTP/1.1 ").append(x.code()).append(' ').append(x.message().isEmpty() ? "OK" : x.message()).append("\r\n");
            for (int i = 0; i < x.headers().size(); i++) if (!NOT_BACK.contains(x.headers().name(i).toLowerCase(Locale.ROOT))) b.append(x.headers().name(i)).append(": ").append(x.headers().value(i)).append("\r\n");
            for (String c : x.headers("Set-Cookie")) if (c.matches("^(__Host-)?bz=.*")) b.append("Set-Cookie: ").append(c.replaceFirst("^__Host-", "").replaceFirst("(?i);\\s*Secure", "")).append("\r\n");
            boolean empty = method.equals("HEAD") || x.code() == 204 || x.code() == 304;
            long len = x.body().contentLength();
            if (!empty) b.append(len >= 0 ? "Content-Length: " + len : "Transfer-Encoding: chunked").append("\r\n");
            else if (method.equals("HEAD") && x.header("Content-Length") != null) b.append("Content-Length: ").append(x.header("Content-Length")).append("\r\n");
            text(out, b + "\r\n");
            out.flush();
            if (!empty && len >= 0) copy(x.body().byteStream(), out, true);
            else if (!empty) {
                byte[] c = new byte[16384];
                InputStream from = x.body().byteStream();
                for (int n; (n = from.read(c)) >= 0; ) if (n > 0) { text(out, Integer.toHexString(n) + "\r\n"); out.write(c, 0, n); text(out, "\r\n"); out.flush(); }
                text(out, "0\r\n\r\n");
            }
            out.flush();
        }
        return body.done() && !h.get("connection").equalsIgnoreCase("close");
    }

    private boolean lost(OutputStream out) throws IOException {
        down.run();
        plain(out, "503 Service Unavailable", "application/json; charset=utf-8", "{\"error\":\"Sem conexão com o Bismuto\"}".getBytes(StandardCharsets.UTF_8));
        return false;
    }

    /** Tempo real: depois do aperto de mão, só repassa os bytes. */
    private void upgrade(Socket sock, InputStream in, OutputStream out, Head h, String path, URI to) throws IOException {
        Socket far = null;
        boolean on = false;
        try {
            boolean tls = "https".equals(to.getScheme());
            int p = to.getPort() > 0 ? to.getPort() : tls ? 443 : 80;
            far = new Socket();
            far.connect(new InetSocketAddress(to.getHost(), p), 15000);
            if (tls) {
                SSLSocket t = (SSLSocket) ((SSLSocketFactory) SSLSocketFactory.getDefault()).createSocket(far, to.getHost(), p, true);
                SSLParameters o = t.getSSLParameters();
                o.setEndpointIdentificationAlgorithm("HTTPS"); // confere se o certificado é deste endereço
                t.setSSLParameters(o);
                t.setSoTimeout(15000);
                t.startHandshake();
                t.setSoTimeout(0);
                far = t;
            }
            far.setTcpNoDelay(true);
            OutputStream up = far.getOutputStream();
            StringBuilder b = new StringBuilder("GET " + path + " HTTP/1.1\r\nHost: " + to.getRawAuthority() + "\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n");
            for (String[] x : forth(h, to)) b.append(x[0]).append(": ").append(x[1]).append("\r\n");
            text(up, b + "\r\n");
            up.flush();
            InputStream from = new BufferedInputStream(far.getInputStream(), 16384);
            Head r = head(from);
            if (r == null) throw new EOFException();
            int code = Integer.parseInt(r.first.split(" ")[1]);
            if (code != 101) {
                if (GONE.contains(code)) down.run();
                text(out, r.first + "\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
                out.flush();
                return;
            }
            StringBuilder a = new StringBuilder("HTTP/1.1 101 Switching Protocols\r\n");
            for (String[] x : r.list) if (x[0].toLowerCase(Locale.ROOT).matches("upgrade|connection|sec-websocket-.*")) a.append(x[0]).append(": ").append(x[1]).append("\r\n");
            text(out, a + "\r\n");
            out.flush();
            on = true;
            Socket f = far;
            Closeable both = () -> { shut(f); shut(sock); };
            live.add(both);
            try {
                pool.execute(() -> { try { copy(in, up, true); } catch (IOException e) { /* fechou */ } finally { shut(both); } });
                copy(from, out, true);
            } finally { live.remove(both); shut(both); }
        } catch (IOException e) {
            if (!on) down.run();
        } finally { shut(far); }
    }
}
