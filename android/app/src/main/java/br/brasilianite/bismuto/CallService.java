package br.brasilianite.bismuto;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

/** Enquanto dura uma chamada, avisa o Android que o app está em uso: sem isso ele cortaria o microfone com a tela apagada. */
public final class CallService extends Service {
    static void set(Context c, boolean on) {
        Intent i = new Intent(c, CallService.class);
        if (!on) { c.stopService(i); return; }
        try { c.startForegroundService(i); } catch (RuntimeException e) { /* o app já não está na tela: a chamada segue sem a garantia */ }
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        Notification n = new Notification.Builder(this, MainActivity.CALLS)
            .setSmallIcon(R.drawable.aviso).setContentTitle("Você está numa chamada").setContentText("Toque pra voltar")
            .setOngoing(true).setCategory(Notification.CATEGORY_CALL)
            .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE)).build();
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                boolean mic = checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
                startForeground(1, n, mic ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE : ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else startForeground(1, n);
        } catch (RuntimeException e) { stopSelf(); }
        return START_NOT_STICKY;
    }

    @Override public void onTaskRemoved(Intent i) { stopSelf(); }
    @Override public IBinder onBind(Intent i) { return null; }
}
