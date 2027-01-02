package br.brasilianite.bismuto;

import static org.junit.Assert.*;

import org.json.JSONObject;
import org.junit.*;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicInteger;

import okhttp3.*;

/** A ponte e o ponto de encontro do celular contra um servidor de verdade, que tools/testar-android.js liga e passa em BISMUTO_TESTE. */
public class PonteTest {
    static JSONObject env;
    static final OkHttpClient http = new OkHttpClient();
    static JSONObject json(String url) throws Exception {
        String u = url.replace("https://firestore.googleapis.com", env.getString("store"));
        try (Response r = http.newCall(new Request.Builder().url(u).build()).execute()) { if (!r.isSuccessful()) throw new IOException("HTTP " + r.code()); return new JSONObject(r.body().string()); }
    }
    final AtomicInteger downs = new AtomicInteger();
    Bridge b;
    String host;

    @BeforeClass public static void load() throws Exception { Assume.assumeNotNull(System.getenv("BISMUTO_TESTE")); env = new JSONObject(System.getenv("BISMUTO_TESTE")); }
    @Before public void up() throws Exception {
        b = new Bridge(n -> n.equals("celular.html") ? new ByteArrayInputStream("oi".getBytes()) : null, http, downs::incrementAndGet);
        b.start(0);
        b.set(env.getString("id"), env.getString("url"));
        host = env.getString("id") + ".localhost:" + b.port();
    }
    @After public void down() { b.close(); }

    /** Pedido cru, com o Host que a página usaria. */
    String[] raw(String method, String path, String h, String extra, String body) throws Exception {
        try (Socket s = new Socket("127.0.0.1", b.port())) {
            s.setSoTimeout(10000);
            s.getOutputStream().write((method + " " + path + " HTTP/1.1\r\nHost: " + h + "\r\nConnection: close\r\n" + extra + (body.isEmpty() ? "" : "Content-Type: application/json\r\nContent-Length: " + body.length() + "\r\n") + "\r\n" + body).getBytes(StandardCharsets.UTF_8));
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] c = new byte[8192];
            try { for (int n; (n = s.getInputStream().read(c)) >= 0; ) o.write(c, 0, n); } catch (SocketTimeoutException e) { /* conexão mantida */ }
            return o.toString("UTF-8").split("\r\n\r\n", 2);
        }
    }

    @Test public void provaEPontoDeEncontro() throws Exception {
        Meeting m = new Meeting(PonteTest::json);
        assertEquals(env.getString("id"), m.who(env.getString("url")).id);
        JSONObject card = Meeting.card(env.getJSONObject("card"), env.getString("id"));
        assertNotNull(card);
        // o endereço do teste é http, e o app só aceita https: aqui basta abrir e conferir a assinatura
        assertNull(m.meet(card));
        assertEquals("https://um.trycloudflare.com", Meeting.unseal(card, env.getString("selado")).getString("url"));
        assertNull(Meeting.unseal(card, env.getString("selado").replaceFirst("^.", "_")));
        assertNull(Meeting.card(new JSONObject(env.getJSONObject("card").toString()).put("id", "0".repeat(32)), "0".repeat(32)));
    }
    @Test public void entraEFicaNaSessao() throws Exception {
        String origin = "http://" + host;
        String[] r = raw("POST", "/api/session", host, "Origin: " + origin + "\r\n", new JSONObject().put("idToken", env.getString("token")).toString());
        assertTrue(r[0], r[0].startsWith("HTTP/1.1 200"));
        String set = null;
        for (String l : r[0].split("\r\n")) if (l.toLowerCase().startsWith("set-cookie:")) set = l.substring(11).trim();
        assertNotNull(set);
        assertTrue(set, set.startsWith("bz=") && !set.contains("Secure"));
        String cookie = "Cookie: " + set.split(";")[0] + "\r\n";
        assertTrue(raw("GET", "/api/me", host, cookie, "")[1].contains("\"ana\""));
        // outro site aberto no mesmo celular não usa a sessão
        assertTrue(raw("POST", "/api/invites", host, cookie + "Origin: http://mal.example\r\n", "{}")[0].contains(" 403"));
        // tempo real: aperto de mão e a primeira mensagem do servidor
        try (Socket s = new Socket("127.0.0.1", b.port())) {
            s.setSoTimeout(5000);
            s.getOutputStream().write(("GET /ws HTTP/1.1\r\nHost: " + host + "\r\nOrigin: " + origin + "\r\n" + cookie + "Connection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n").getBytes());
            Bridge.Head h = Bridge.head(s.getInputStream());
            assertEquals("HTTP/1.1 101 Switching Protocols", h.first);
            assertEquals("s3pPLMBiTxaQ9kYGzzhZRbK+xOo=", h.get("sec-websocket-accept"));
            assertTrue(s.getInputStream().read() >= 0x80);
        }
        // o vigia fala direto com o servidor, sem a ponte
        java.util.concurrent.BlockingQueue<String> said = new java.util.concurrent.LinkedBlockingQueue<>();
        WebSocketListener ear = new WebSocketListener() {
            @Override public void onMessage(WebSocket w, String text) { said.add(text); }
            @Override public void onFailure(WebSocket w, Throwable t, Response x) { said.add("falhou " + (x == null ? t : x.code())); }
        };
        WebSocket w = http.newWebSocket(GuardService.ask(env.getString("url"), set.split(";")[0].substring(3)), ear);
        assertEquals("{\"t\":\"oi\"}", said.poll(5, java.util.concurrent.TimeUnit.SECONDS));
        w.cancel();
        assertTrue(String.valueOf(said.poll(5, java.util.concurrent.TimeUnit.SECONDS)).startsWith("falhou ")); // o corte também avisa
        http.newWebSocket(GuardService.ask(env.getString("url"), "nada"), ear);
        assertEquals("falhou 401", said.poll(5, java.util.concurrent.TimeUnit.SECONDS));
    }
    @Test public void arquivosEPedacos() throws Exception {
        assertTrue(raw("GET", "/", host, "", "")[1].contains("<title>"));
        String[] p = raw("GET", "/sounds/risada.mp3", host, "Range: bytes=0-99\r\n", "");
        assertTrue(p[0], p[0].contains("Content-Length:"));
        // o mesmo pedido em pedaços, e outro na mesma conexão
        try (Socket s = new Socket("127.0.0.1", b.port())) {
            s.setSoTimeout(5000);
            String one = "POST /api/session HTTP/1.1\r\nHost: " + host + "\r\nOrigin: http://" + host + "\r\nContent-Type: application/json\r\nTransfer-Encoding: chunked\r\n\r\n2\r\n{\"\r\n6\r\na\":1} \r\n0\r\n\r\n";
            s.getOutputStream().write((one + "GET /api/config HTTP/1.1\r\nHost: " + host + "\r\n\r\n").getBytes());
            InputStream in = new BufferedInputStream(s.getInputStream());
            for (int k = 0; k < 2; k++) {
                Bridge.Head h = Bridge.head(in);
                assertNotNull("resposta " + k, h);
                int n = Integer.parseInt(h.get("content-length").isEmpty() ? "-1" : h.get("content-length"));
                assertTrue(h.first + " sem tamanho", n >= 0);
                byte[] c = new byte[n];
                new DataInputStream(in).readFully(c);
                if (k == 1) assertTrue(new String(c).contains(env.getString("id")));
            }
        }
    }
    @Test public void telaDeEntradaENomeErrado() throws Exception {
        assertEquals("oi", raw("GET", "/", "inicio.localhost:" + b.port(), "", "")[1]);
        assertTrue(raw("GET", "/../segredo", "inicio.localhost:" + b.port(), "", "")[0].contains(" 404"));
        assertTrue(raw("GET", "/api/config", "outro.localhost:" + b.port(), "", "")[0].contains(" 404"));
        assertTrue(raw("GET", "/api/config", "127.0.0.1:" + b.port(), "", "")[0].contains(" 404"));
    }
    @Test public void foraDoAr() throws Exception {
        try (ServerSocket gone = new ServerSocket(0)) { int p = gone.getLocalPort(); gone.close(); b.set(env.getString("id"), "http://127.0.0.1:" + p); }
        assertTrue(raw("GET", "/api/config", host, "", "")[0].startsWith("HTTP/1.1 503"));
        assertTrue(downs.get() > 0);
    }
    @Test public void versoes() {
        assertTrue(MainActivity.newer("1.0.12", "1.0.9"));
        assertFalse(MainActivity.newer("1.0.9", "1.0.12"));
        assertFalse(MainActivity.newer("1.0.9", "1.0.9"));
        assertFalse(MainActivity.newer("estranha", "1.0.9"));
    }
}
