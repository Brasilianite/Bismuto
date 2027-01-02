package br.brasilianite.bismuto;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.webkit.CookieManager;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;

/**
 * O vigia: com o app fechado, deixa uma conexão aberta com o Bismuto e mostra os avisos de mensagem, ligação e publicação
 * (server/push.js). Não passa por Google nenhum, e por isso o Android pede um aviso fixo na barra. Com o app aberto quem avisa
 * é a página, que sabe abrir a mensagem; o vigia só entra se ela não avisou.
 */
public final class GuardService extends Service {
    private static final String CHANNEL = "vigia";
    private static final Pattern SESSION = Pattern.compile("(?:^|;\\s*)bz=([^;]*)");
    static volatile boolean visible; // o app está na tela
    static volatile boolean page; // a página existe, mesmo escondida
    private static final Map<String, Long> shown = new ConcurrentHashMap<>(); // avisos que a página mostrou

    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService work = Executors.newSingleThreadExecutor();
    private final OkHttpClient http = new OkHttpClient.Builder().connectTimeout(20, TimeUnit.SECONDS).readTimeout(20, TimeUnit.SECONDS).pingInterval(4, TimeUnit.MINUTES).build();
    private final Meeting meeting = new Meeting(this::json);
    private final ConnectivityManager.NetworkCallback net = new ConnectivityManager.NetworkCallback() {
        @Override public void onAvailable(Network n) { ui.post(() -> { tries = 0; drop(); again(1500); }); } // trocou de rede: a conexão de antes morreu sem avisar
    };
    private final Runnable open = this::open;
    private SharedPreferences cfg;
    private WebSocket ws;
    private String on = ""; // com qual endereço e sessão a conexão foi aberta
    private int tries;
    private long asked;

    static boolean may(Context c) { return Build.VERSION.SDK_INT < 33 || c.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED; }
    static boolean wanted(Context c) { return c.getSharedPreferences("bismuto", MODE_PRIVATE).getBoolean("vigia", true) && may(c); }
    static void set(Context c, boolean on) {
        Intent i = new Intent(c, GuardService.class);
        if (!on) { c.stopService(i); return; }
        try { c.startForegroundService(i); } catch (RuntimeException e) { /* o Android só deixa ligar com o app na tela ou ao ligar o celular */ }
    }
    static void channels(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(MainActivity.NEWS, "Mensagens e avisos", NotificationManager.IMPORTANCE_HIGH));
        nm.createNotificationChannel(new NotificationChannel(MainActivity.CALLS, "Chamada em andamento", NotificationManager.IMPORTANCE_LOW));
        NotificationChannel me = new NotificationChannel(CHANNEL, "Pronto pra avisar", NotificationManager.IMPORTANCE_LOW);
        me.setShowBadge(false);
        nm.createNotificationChannel(me);
    }
    /** Mostra um aviso: { title, body, tag, path, ringing }. */
    static void show(Context c, JSONObject x) {
        if (!may(c)) return;
        String tag = x.optString("tag", "bismuto");
        boolean ringing = x.optBoolean("ringing");
        Intent i = new Intent(c, MainActivity.class).putExtra("path", x.optString("path", "/")).setAction("abrir:" + tag);
        Notification.Builder b = new Notification.Builder(c, MainActivity.NEWS)
            .setSmallIcon(R.drawable.aviso).setColor(Color.parseColor("#F99BD1")).setContentTitle(x.optString("title")).setContentText(x.optString("body")).setAutoCancel(true)
            .setCategory(ringing ? Notification.CATEGORY_CALL : Notification.CATEGORY_MESSAGE)
            .setContentIntent(PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        if (ringing) b.setTimeoutAfter(60000);
        c.getSystemService(NotificationManager.class).notify(tag, 2, b.build());
    }
    /** A página já mostrou este aviso. */
    static void told(String tag) {
        long now = System.currentTimeMillis();
        shown.values().removeIf(t -> now - t > 60000);
        shown.put(tag, now);
    }

    @Override public void onCreate() {
        super.onCreate();
        cfg = getSharedPreferences("bismuto", MODE_PRIVATE);
        channels(this);
        getSystemService(ConnectivityManager.class).registerDefaultNetworkCallback(net);
    }
    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        Notification n = new Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.aviso).setContentTitle("Pronto pra te avisar").setContentText("Mensagens e ligações chegam com o app fechado")
            .setOngoing(true).setShowWhen(false).setCategory(Notification.CATEGORY_SERVICE)
            .setContentIntent(PendingIntent.getActivity(this, 1, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE)).build();
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(3, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE); else startForeground(3, n);
        } catch (RuntimeException e) { stopSelf(); return START_NOT_STICKY; }
        if (!wanted(this) || session().isEmpty()) { stopSelf(); return START_NOT_STICKY; }
        if (ws != null && !on.equals(cfg.getString("url", "") + "|" + session())) drop(); // entrou em outra conta ou em outro Bismuto
        if (ws == null) { tries = 0; again(0); }
        return START_STICKY;
    }

    private String session() {
        String id = cfg.getString("id", "");
        String all = id.isEmpty() ? null : CookieManager.getInstance().getCookie("http://" + id + ".localhost:" + MainActivity.PORT + "/");
        Matcher m = SESSION.matcher(all == null ? "" : all);
        return m.find() ? m.group(1) : "";
    }
    private JSONObject json(String url) throws Exception {
        try (Response r = http.newBuilder().followRedirects(false).build().newCall(new Request.Builder().url(url).build()).execute()) {
            if (!r.isSuccessful()) throw new IOException("HTTP " + r.code());
            return new JSONObject(r.body().string());
        }
    }
    /** O pedido do tempo real, como se a página estivesse aberta em `url`. */
    static Request ask(String url, String session) {
        return new Request.Builder().url(url + "/ws?vigia=1").header("Origin", url).header("Cookie", "bz=" + session + "; __Host-bz=" + session).build();
    }
    private void again(long ms) { ui.removeCallbacks(open); ui.postDelayed(open, ms); }
    private void drop() { WebSocket w = ws; ws = null; if (w != null) w.cancel(); }

    private void open() {
        if (ws != null) return;
        String url = cfg.getString("url", ""), s = session();
        if (url.isEmpty() || s.isEmpty()) { stopSelf(); return; }
        on = url + "|" + s;
        ws = http.newWebSocket(ask(url, s), new WebSocketListener() {
            @Override public void onOpen(WebSocket w, Response r) { ui.post(() -> { if (w == ws) tries = 0; }); }
            @Override public void onMessage(WebSocket w, String text) { ui.post(() -> { if (w == ws) got(text); }); }
            @Override public void onClosing(WebSocket w, int code, String why) { w.close(1000, null); ui.post(() -> lost(w, code)); }
            @Override public void onFailure(WebSocket w, Throwable t, Response r) { int code = r == null ? 0 : r.code(); ui.post(() -> lost(w, code)); }
        });
    }
    private void lost(WebSocket w, int code) {
        if (w != ws) return;
        ws = null;
        if (code == 4001 || code == 401) { stopSelf(); return; } // saiu da conta. Volta quando entrar de novo
        tries++;
        if (tries >= 2) work.execute(this::find);
        again(Math.min(300000, 5000L << Math.min(tries - 1, 6)));
    }
    /** O endereço mudou? Procura no ponto de encontro, do mesmo jeito que o app (MainActivity.find). Fora da tela principal. */
    private void find() {
        String id = cfg.getString("id", ""), url = cfg.getString("url", "");
        Meeting.Who w = meeting.who(url);
        if (w != null && w.id.equals(id)) return;
        if (System.currentTimeMillis() - asked < 120000) return;
        asked = System.currentTimeMillis();
        JSONObject me;
        try { me = new JSONObject(cfg.getString("ponto", "")); } catch (JSONException e) { return; }
        JSONObject m = id.equals(me.optString("id")) ? meeting.meet(me) : null;
        if (m == null || m.optLong("at") < cfg.getLong("visto", 0)) return;
        w = meeting.who(m.optString("url"));
        if (w == null || !w.id.equals(id) || !id.equals(cfg.getString("id", ""))) return;
        cfg.edit().putLong("visto", m.optLong("at")).putString("url", w.url).apply();
        ui.post(() -> { drop(); again(0); });
    }
    private void got(String text) {
        JSONObject x;
        try { x = new JSONObject(text); } catch (JSONException e) { return; }
        if (!"push".equals(x.optString("t")) || visible) return;
        if (!page) { show(this, x); return; }
        long at = System.currentTimeMillis();
        ui.postDelayed(() -> { // a página pode estar viva e avisar melhor, com a mensagem aberta
            Long t = shown.get(x.optString("tag"));
            if (!visible && (t == null || t < at - 3000)) show(this, x);
        }, 2500);
    }

    @Override public void onDestroy() {
        ui.removeCallbacksAndMessages(null);
        try { getSystemService(ConnectivityManager.class).unregisterNetworkCallback(net); } catch (RuntimeException e) { /* não chegou a ligar */ }
        drop();
        work.shutdownNow();
        super.onDestroy();
    }
    @Override public IBinder onBind(Intent i) { return null; }

    /** O celular ligou, ou o app acabou de ser atualizado. */
    public static final class Boot extends BroadcastReceiver {
        @Override public void onReceive(Context c, Intent i) {
            String a = i.getAction();
            if ((Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) && wanted(c) && !c.getSharedPreferences("bismuto", MODE_PRIVATE).getString("id", "").isEmpty()) set(c, true);
        }
    }
}
