package br.brasilianite.bismuto;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;

/**
 * Bismuto no celular: uma janela pro endereço do seu Bismuto, como o app de computador (desktop/main.js). O app não guarda
 * conta nem conversa por conta própria: tudo é do site, que abre pela ponte (Bridge) num endereço que não muda.
 */
public final class MainActivity extends Activity {
    static final String CALLS = "chamadas", NEWS = "avisos";
    static final int PORT = 47810;
    private static final int ASK_MEDIA = 1, ASK_NOTICE = 2, PICK = 3, SAVE = 4;
    private static final String REPO = "https://api.github.com/repos/Brasilianite/Bismuto/releases/latest";

    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService work = Executors.newCachedThreadPool();
    private final OkHttpClient http = new OkHttpClient.Builder().connectTimeout(12, TimeUnit.SECONDS).readTimeout(12, TimeUnit.SECONDS).build();
    private final Meeting meeting = new Meeting(this::json);
    private SharedPreferences cfg;
    private Bridge bridge;
    private FrameLayout root;
    private WebView web;
    private View full; // vídeo em tela cheia
    private WebChromeClient.CustomViewCallback fullDone;
    private PermissionRequest asking;
    private ValueCallback<Uri[]> picking;
    private JSONObject saving; // { reply, name }
    private OutputStream file;
    private String wanted = ""; // pra onde ir quando abrir
    private boolean finding;
    private long asked = 0, hunted = 0;
    private int times = 0;

    // ---------- guardado ----------
    private String get(String k) { return cfg.getString(k, ""); }
    private JSONObject card() { try { return new JSONObject(get("ponto")); } catch (JSONException e) { return null; } }
    private JSONObject json(String url) throws Exception {
        try (Response r = http.newBuilder().followRedirects(false).build().newCall(new Request.Builder().url(url).build()).execute()) {
            if (!r.isSuccessful()) throw new IOException("HTTP " + r.code());
            return new JSONObject(r.body().string());
        }
    }

    // ---------- abrir ----------
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        cfg = getSharedPreferences("bismuto", MODE_PRIVATE);
        GuardService.channels(this);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        root = new FrameLayout(this);
        root.setBackgroundColor(cfg.getInt("fundo", Color.parseColor("#151925")));
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, w) -> {
            Insets i = full != null ? Insets.NONE : w.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        setContentView(root);
        bars(cfg.getBoolean("claro", false));
        bridge = new Bridge(name -> { try { return getAssets().open(name); } catch (IOException e) { return null; } }, http, () -> ui.post(this::hunt));
        if (!listen()) return;
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER) || !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            new AlertDialog.Builder(this).setTitle("Atualize o Android System WebView").setMessage("O Bismuto precisa de uma versão mais nova dele. Atualize pela Play Store e abra o app de novo.").setCancelable(false).setPositiveButton("Fechar", (d, w) -> finish()).show();
            return;
        }
        path(getIntent());
        build();
        if (get("id").isEmpty()) start("");
        else { bridge.set(get("id"), get("url")); start("abrindo=1"); open(false, null); }
        ui.postDelayed(() -> update(false), 6000);
    }

    /** A porta tem que ser sempre a mesma. A de um fechamento de agora mesmo pode levar um instante pra soltar. */
    private boolean listen() {
        for (int i = 0; ; i++) try { bridge.start(PORT); return true; } catch (IOException e) {
            if (i < 8) { try { Thread.sleep(150); } catch (InterruptedException x) { return false; } continue; }
            new AlertDialog.Builder(this).setTitle("Não consegui abrir").setMessage("Outro app está usando o espaço que o Bismuto precisa. Feche os outros apps, ou reinicie o celular, e tente de novo.").setCancelable(false).setPositiveButton("Fechar", (d, w) -> finish()).show();
            return false;
        }
    }

    private boolean isHome(String url) { return !get("id").isEmpty() && url != null && url.startsWith(bridge.origin(get("id")) + "/"); }
    private boolean isStart(String url) { return url != null && url.startsWith(bridge.origin(Bridge.HOME) + "/"); }

    @SuppressLint("SetJavaScriptEnabled")
    private void build() {
        web = new WebView(this);
        GuardService.page = true;
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false); // toque de ligação e a voz de quem está na chamada
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " Bismuto/" + BuildConfig.VERSION_NAME);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        Set<String> only = Collections.singleton("http://*.localhost:" + bridge.port()); // vídeos de fora, dentro da página, não falam com o app
        WebViewCompat.addWebMessageListener(web, "bzApp", only, (v, m, from, main, reply) -> {
            if (!main || m.getData() == null) return;
            try {
                JSONObject q = new JSONObject(m.getData());
                String at = from.toString() + "/";
                int n = q.optInt("n");
                Reply r = x -> ui.post(() -> { try { reply.postMessage(new JSONObject().put("n", n).put("r", x == null ? JSONObject.NULL : x).toString()); } catch (JSONException | IllegalStateException e) { /* a página já foi */ } });
                if (isStart(at)) fromStart(q, r); else if (isHome(at)) fromHome(q, r);
            } catch (Exception e) { android.util.Log.w("Bismuto", e); }
        });
        try (InputStream in = getAssets().open("ponte-pagina.js")) {
            byte[] b = new byte[in.available()];
            int n = in.read(b);
            WebViewCompat.addDocumentStartJavaScript(web, new String(b, 0, n, StandardCharsets.UTF_8).replace("$VERSAO", BuildConfig.VERSION_NAME), only);
        } catch (IOException e) { throw new IllegalStateException(e); }
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                String u = r.getUrl().toString();
                if (!r.isForMainFrame() || isHome(u) || isStart(u)) return false;
                outside(r.getUrl());
                return true;
            }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { if (r.isForMainFrame() && isHome(r.getUrl().toString())) start("falha=1"); }
            @Override public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse e) { if (r.isForMainFrame() && e.getStatusCode() == 503 && isHome(r.getUrl().toString())) start("falha=1"); }
            @Override public void onPageStarted(WebView v, String url, Bitmap icon) { CallService.set(MainActivity.this, false); }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { // faltou memória: monta de novo em vez de fechar
                root.removeView(web);
                web.destroy();
                build();
                start("abrindo=1");
                open(false, null);
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest r) {
                if (!isHome(r.getOrigin().toString() + (r.getOrigin().toString().endsWith("/") ? "" : "/"))) { r.deny(); return; }
                List<String> need = new ArrayList<>();
                for (String x : r.getResources()) {
                    if (x.equals(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) need.add(Manifest.permission.RECORD_AUDIO);
                    else if (x.equals(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) need.add(Manifest.permission.CAMERA);
                    else { r.deny(); return; }
                }
                need.removeIf(p -> checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED);
                if (need.isEmpty()) { r.grant(r.getResources()); return; }
                if (asking != null) asking.deny();
                asking = r;
                requestPermissions(need.toArray(new String[0]), ASK_MEDIA);
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest r) { if (asking == r) asking = null; }
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams p) {
                if (picking != null) picking.onReceiveValue(null);
                picking = done;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                List<String> types = new ArrayList<>();
                for (String t : p.getAcceptTypes()) if (t.contains("/")) types.add(t);
                if (types.size() == 1) i.setType(types.get(0)); else if (!types.isEmpty()) i.putExtra(Intent.EXTRA_MIME_TYPES, types.toArray(new String[0]));
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try { startActivityForResult(i, PICK); return true; } catch (RuntimeException e) { picking = null; return false; }
            }
            @Override public void onShowCustomView(View v, CustomViewCallback done) {
                if (full != null) { done.onCustomViewHidden(); return; }
                full = v;
                fullDone = done;
                root.addView(v, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), root);
                c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                c.hide(WindowInsetsCompat.Type.systemBars());
                ViewCompat.requestApplyInsets(root);
            }
            @Override public void onHideCustomView() {
                if (full == null) return;
                root.removeView(full);
                full = null;
                fullDone.onCustomViewHidden();
                WindowCompat.getInsetsController(getWindow(), root).show(WindowInsetsCompat.Type.systemBars());
                ViewCompat.requestApplyInsets(root);
            }
        });
        root.addView(web, 0, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }
    private interface Reply { void send(Object x); }

    private void start(String query) { if (web != null) web.loadUrl(bridge.origin(Bridge.HOME) + "/celular.html" + (query.isEmpty() ? "" : "?" + query)); }
    /** Só endereço de site vai pro navegador: nunca outro app escolhido pela página. */
    private void outside(Uri u) {
        if (!"https".equals(u.getScheme()) && !"http".equals(u.getScheme()) && !"mailto".equals(u.getScheme())) return;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE)); } catch (RuntimeException e) { Toast.makeText(this, "Não achei um navegador neste celular", Toast.LENGTH_LONG).show(); }
    }

    // ---------- achar o Bismuto ----------
    /** O último Bismuto: no endereço guardado ou no que estiver no ponto de encontro. Fora da tela principal. */
    private Meeting.Who find(boolean now) {
        String id = get("id");
        Meeting.Who w = meeting.who(get("url"));
        if (w != null && w.id.equals(id)) return w;
        JSONObject me = card();
        // o plano grátis do Firestore tem limite de leituras por dia: quem espera muito pergunta menos
        if (me == null || !id.equals(me.optString("id")) || (!now && System.currentTimeMillis() - asked < (times < 20 ? 15000 : 120000))) return null;
        asked = System.currentTimeMillis();
        times++;
        JSONObject m = meeting.meet(me);
        if (m == null || m.optLong("at") < cfg.getLong("visto", 0)) return null; // mais velho que o último que eu vi: alguém repetiu um antigo
        w = meeting.who(m.optString("url"));
        if (w == null || !w.id.equals(id)) return null;
        cfg.edit().putLong("visto", m.optLong("at")).apply();
        return w;
    }
    private void use(Meeting.Who w) {
        asked = 0;
        times = 0;
        SharedPreferences.Editor e = cfg.edit().putString("url", w.url).putString("id", w.id);
        if (!w.id.equals(get("id"))) e.remove("ponto").remove("visto");
        e.apply();
        bridge.set(w.id, w.url);
    }
    private void open(boolean now, Reply r) {
        if (finding) { if (r != null) r.send(false); return; }
        finding = true;
        work.execute(() -> {
            Meeting.Who w = find(now);
            ui.post(() -> {
                finding = false;
                if (w != null) { use(w); enter(""); } else if (r == null) start("falha=1");
                if (r != null) r.send(w != null);
            });
        });
    }
    private void enter(String path) {
        if (path.isEmpty()) path = wanted;
        wanted = "";
        web.loadUrl(bridge.origin(get("id")) + (path.startsWith("/") ? path : "/"));
        web.postDelayed(() -> web.clearHistory(), 1500); // voltar não leva pra tela de entrada
    }
    /** A ponte não achou ninguém do outro lado: procura o endereço novo sem tirar a pessoa da página. */
    private void hunt() {
        if (finding || web == null || System.currentTimeMillis() - hunted < 3000 || isStart(web.getUrl())) return;
        hunted = System.currentTimeMillis();
        finding = true;
        work.execute(() -> { Meeting.Who w = find(false); ui.post(() -> { finding = false; if (w != null && !w.url.equals(get("url"))) use(w); }); });
    }

    // ---------- o que a tela de entrada pede ----------
    private void fromStart(JSONObject q, Reply r) throws JSONException {
        switch (q.getString("do")) {
            case "ultimo": {
                JSONObject me = card();
                r.send(get("id").isEmpty() ? null : new JSONObject().put("host", URI.create(get("url")).getHost()).put("name", me == null ? "" : me.optString("by")).put("meet", me != null && !me.optString("doc").isEmpty()).put("version", BuildConfig.VERSION_NAME));
                return;
            }
            case "tentar": open(q.optBoolean("x"), r); return;
            case "atualizar": update(true); return;
            case "endereco": {
                String t = q.getString("x").trim();
                if (!t.matches("(?i)^https?://.*")) t = "https://" + t;
                URI u;
                try { u = URI.create(t); if (u.getHost() == null) throw new IllegalArgumentException(); } catch (IllegalArgumentException e) { r.send("Confira o endereço"); return; }
                String base = "https://" + u.getRawAuthority(), path = u.getRawPath() != null && u.getRawPath().matches("/convite/[\\w-]+") ? u.getRawPath() : "";
                work.execute(() -> {
                    Meeting.Who w = meeting.who(base);
                    ui.post(() -> {
                        if (w == null) { r.send("Não achei um Bismuto nesse endereço. Se ele foi ligado de novo, o endereço mudou: peça o novo"); return; }
                        use(w);
                        enter(path);
                        r.send("");
                    });
                });
                return;
            }
            default:
        }
    }

    // ---------- o que o site pede ----------
    private void fromHome(JSONObject q, Reply r) throws Exception {
        String id = get("id");
        switch (q.getString("do")) {
            case "site": r.send(get("url")); return;
            case "ponto": { // o cartão do ponto de encontro. Logo que o servidor liga ele pode ainda não ter um
                JSONObject c = Meeting.card(q.getJSONObject("x"), id);
                if (c == null) return;
                JSONObject had = card();
                if (c.getString("doc").isEmpty() && had != null && id.equals(had.optString("id"))) c.put("doc", had.optString("doc"));
                cfg.edit().putString("ponto", c.toString()).apply();
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED && !cfg.getBoolean("perguntei", false)) {
                    cfg.edit().putBoolean("perguntei", true).apply();
                    requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, ASK_NOTICE);
                } else guard();
                return;
            }
            case "cores": {
                String c = q.getString("x");
                if (!c.matches("#[0-9a-fA-F]{6}")) return;
                boolean light = q.optBoolean("claro");
                root.setBackgroundColor(Color.parseColor(c));
                bars(light);
                cfg.edit().putInt("fundo", Color.parseColor(c)).putBoolean("claro", light).apply();
                return;
            }
            case "chamada": {
                boolean on = q.getBoolean("x");
                CallService.set(this, on);
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                return;
            }
            case "aviso": {
                JSONObject x = q.getJSONObject("x");
                GuardService.told(x.optString("tag", "bismuto"));
                GuardService.show(this, x);
                return;
            }
            case "vigia": { // sem x: só pergunta
                if (!q.isNull("x")) {
                    cfg.edit().putBoolean("vigia", q.getBoolean("x")).remove("bateria").apply();
                    if (!q.getBoolean("x")) GuardService.set(this, false);
                    else if (!GuardService.may(this) && Build.VERSION.SDK_INT >= 33) { guarding = r; requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, ASK_NOTICE); return; }
                    else guard();
                }
                r.send(GuardService.wanted(this));
                return;
            }
            case "entrada": {
                String had = get("entrada:" + id);
                try { r.send(had.isEmpty() ? null : new JSONObject(Vault.open(had))); } catch (Exception e) { cfg.edit().remove("entrada:" + id).apply(); r.send(null); }
                return;
            }
            case "lembrar": {
                JSONObject l = q.optJSONObject("x");
                if (l == null) cfg.edit().remove("entrada:" + id).apply();
                else cfg.edit().putString("entrada:" + id, Vault.close(new JSONObject().put("mail", l.getString("mail")).put("pass", l.getString("pass")).toString())).apply();
                return;
            }
            case "guardar": { // a pessoa escolhe onde, e o arquivo vem em pedaços
                if (saving != null) { r.send(false); return; }
                JSONObject x = q.getJSONObject("x");
                String type = x.optString("type");
                saving = new JSONObject();
                saver = r;
                try { startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type.matches("[\\w.+-]+/[\\w.+-]+") ? type : "application/octet-stream").putExtra(Intent.EXTRA_TITLE, x.optString("name", "arquivo")), SAVE); } catch (RuntimeException e) { saving = null; r.send(false); }
                return;
            }
            case "pedaco": {
                OutputStream f = file;
                String x = q.getString("x");
                boolean end = q.optBoolean("fim");
                if (f == null) { r.send(false); return; }
                work.execute(() -> {
                    boolean ok = true;
                    try { f.write(Base64.decode(x, Base64.NO_WRAP)); if (end) f.close(); } catch (IOException | RuntimeException e) { ok = false; try { f.close(); } catch (IOException y) { /* já era */ } }
                    if (end || !ok) { file = null; saving = null; }
                    r.send(ok);
                });
                return;
            }
            case "atualizar": update(true); return;
            case "trocar": start("trocar=1"); return;
            default:
        }
    }
    private Reply saver;

    private Reply guarding;
    /** Liga o vigia, que avisa com o app fechado. Pra economizar bateria o Android cortaria a internet dele, então pede uma vez pra não cortar. */
    @SuppressLint("BatteryLife")
    private void guard() {
        if (!GuardService.wanted(this)) return;
        CookieManager.getInstance().flush();
        GuardService.set(this, true);
        if (cfg.getBoolean("bateria", false) || getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName())) return;
        cfg.edit().putBoolean("bateria", true).apply();
        try { startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName()))); } catch (RuntimeException e) { /* este Android não tem essa tela */ }
    }
    private void path(Intent i) {
        String p = i == null ? null : i.getStringExtra("path");
        if (p == null || !p.startsWith("/") || p.startsWith("//")) return;
        if (web != null && isHome(web.getUrl())) web.evaluateJavascript("window.go && go(" + JSONObject.quote(p) + ")", null); else wanted = p;
    }
    private void bars(boolean light) {
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), root);
        c.setAppearanceLightStatusBars(light);
        c.setAppearanceLightNavigationBars(light);
    }

    // ---------- atualização, só pelo GitHub e só com o sim da pessoa ----------
    private void update(boolean now) {
        if (!now && System.currentTimeMillis() - cfg.getLong("procurei", 0) < 12 * 3600000L) return;
        work.execute(() -> {
            String v = "", apk = "";
            try {
                JSONObject j = json(REPO);
                v = j.getString("tag_name").replaceFirst("^v", "");
                for (int i = 0; i < j.getJSONArray("assets").length(); i++) { String u = j.getJSONArray("assets").getJSONObject(i).getString("browser_download_url"); if (u.endsWith(".apk") && u.startsWith("https://github.com/Brasilianite/Bismuto/")) apk = u; }
                cfg.edit().putLong("procurei", System.currentTimeMillis()).apply();
            } catch (Exception e) { if (now) ui.post(() -> say("Não consegui procurar a atualização. Confira a internet")); return; }
            String to = v, url = apk;
            boolean fresh = newer(v, BuildConfig.VERSION_NAME) && !apk.isEmpty();
            ui.post(() -> {
                if (isFinishing()) return;
                if (!fresh) { if (now) say("Você está na versão mais nova, a " + BuildConfig.VERSION_NAME); return; }
                if (!now && to.equals(get("depois"))) return;
                new AlertDialog.Builder(this).setTitle("Saiu o Bismuto " + to).setMessage("Você está na " + BuildConfig.VERSION_NAME + ". O navegador baixa a nova, e é só abrir o arquivo pra instalar por cima. Seu login e suas conversas continuam.")
                    .setPositiveButton("Baixar", (d, w) -> outside(Uri.parse(url))).setNegativeButton("Depois", (d, w) -> cfg.edit().putString("depois", to).apply()).show();
            });
        });
    }
    static boolean newer(String a, String b) {
        String[] x = a.split("\\."), y = b.split("\\.");
        try { for (int i = 0; i < 3; i++) { int d = Integer.parseInt(x[i]) - Integer.parseInt(y[i]); if (d != 0) return d > 0; } } catch (RuntimeException e) { /* nome estranho */ }
        return false;
    }
    private void say(String t) { Toast.makeText(this, t, Toast.LENGTH_LONG).show(); }

    // ---------- respostas do Android ----------
    @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        if (code == ASK_NOTICE) {
            guard();
            if (guarding != null) guarding.send(GuardService.wanted(this));
            guarding = null;
        }
        if (code != ASK_MEDIA || asking == null) return;
        PermissionRequest q = asking;
        asking = null;
        boolean ok = r.length > 0;
        for (int x : r) ok &= x == PackageManager.PERMISSION_GRANTED;
        if (ok) q.grant(q.getResources()); else q.deny();
    }
    @Override protected void onActivityResult(int code, int result, Intent d) {
        if (code == PICK && picking != null) {
            Uri[] list = null;
            if (result == RESULT_OK && d != null) {
                if (d.getClipData() != null) { list = new Uri[d.getClipData().getItemCount()]; for (int i = 0; i < list.length; i++) list[i] = d.getClipData().getItemAt(i).getUri(); }
                else if (d.getData() != null) list = new Uri[] {d.getData()};
            }
            // um app de fora só pode entregar arquivo dele, nunca um de dentro do Bismuto
            if (list != null) for (Uri u : list) if (!"content".equals(u.getScheme()) || (u.getAuthority() != null && u.getAuthority().startsWith(getPackageName()))) { list = null; break; }
            picking.onReceiveValue(list);
            picking = null;
        }
        if (code == SAVE && saver != null) {
            try { file = result == RESULT_OK && d != null && d.getData() != null ? getContentResolver().openOutputStream(d.getData()) : null; } catch (IOException | RuntimeException e) { file = null; }
            if (file == null) saving = null;
            saver.send(file != null);
            saver = null;
        }
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); path(i); }
    @Override public void onBackPressed() {
        if (full != null) { web.getWebChromeClient().onHideCustomView(); return; }
        if (web != null && isHome(web.getUrl()) && web.canGoBack()) web.goBack(); else moveTaskToBack(true);
    }
    @Override protected void onResume() { super.onResume(); if (web != null && isHome(web.getUrl())) hunt(); }
    @Override protected void onStart() { super.onStart(); GuardService.visible = true; }
    @Override protected void onStop() { super.onStop(); GuardService.visible = false; CookieManager.getInstance().flush(); }
    @Override protected void onDestroy() {
        CallService.set(this, false);
        GuardService.page = false;
        if (web != null) { root.removeView(web); web.destroy(); web = null; }
        if (bridge != null) bridge.close();
        work.shutdownNow();
        super.onDestroy();
    }
}
