package com.modemsurat.uyanis;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.net.DhcpInfo;
import android.net.NetworkInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

import java.net.InetSocketAddress;
import java.net.Socket;

/**
 * Arka planda bekler (egitim amacli, kendi modemimiz).
 * Telefon modemin Wi-Fi'sine baglaninca ekrani acar ve uygulamayi one getirir.
 * Wi-Fi zaten baglıyken tekrar tekrar acmaz: sadece "bagli degil -> bagli" gecisinde calisir.
 */
public class UyanmaServisi extends Service {
    static final String KANAL = "bekleme";
    boolean bagliydi = false;
    BroadcastReceiver wifiAlici;

    /** Servisi baslat (uygulama acilisi, telefon acilisi, elektrik gelmesi). */
    static void baslat(Context c) {
        Intent i = new Intent(c, UyanmaServisi.class);
        if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i);
        else c.startService(i);
    }

    /** Ekrani acip uygulamayi one getirir. neden: "ag" ya da "guc". */
    static void uyandir(Context c, String neden) {
        if (MainActivity.onde) return;
        PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            @SuppressWarnings("deprecation")
            PowerManager.WakeLock wl = pm.newWakeLock(PowerManager.SCREEN_BRIGHT_WAKE_LOCK
                    | PowerManager.ACQUIRE_CAUSES_WAKEUP | PowerManager.ON_AFTER_RELEASE, "surat:uyan");
            wl.acquire(10000);
        }
        Intent a = new Intent(c, MainActivity.class);
        a.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        a.putExtra("neden", neden);
        c.startActivity(a);
    }

    static boolean otoUyanAcik(Context c) {
        return c.getSharedPreferences("surat", MODE_PRIVATE).getBoolean("otoUyan", true);
    }

    @Override
    public void onCreate() {
        super.onCreate();
        onPlana();
        wifiAlici = new BroadcastReceiver() {
            @Override
            public void onReceive(Context c, Intent i) {
                NetworkInfo ni = i.getParcelableExtra(WifiManager.EXTRA_NETWORK_INFO);
                boolean bagli = ni != null && ni.isConnected();
                if (bagli && !bagliydi) {
                    new Thread(new Runnable() { public void run() { modemiKontrolEt(); } }).start();
                }
                bagliydi = bagli;
            }
        };
        registerReceiver(wifiAlici, new IntentFilter(WifiManager.NETWORK_STATE_CHANGED_ACTION));
    }

    void onPlana() {
        Intent ac = new Intent(this, MainActivity.class);
        PendingIntent pi = PendingIntent.getActivity(this, 0, ac,
                Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            nm.createNotificationChannel(new NotificationChannel(KANAL, "Modem bekleniyor",
                    NotificationManager.IMPORTANCE_MIN));
            b = new Notification.Builder(this, KANAL);
        } else {
            b = new Notification.Builder(this);
            b.setPriority(Notification.PRIORITY_MIN);
        }
        b.setSmallIcon(getApplicationInfo().icon)
                .setContentTitle("Modem Surat")
                .setContentText("Modemin uyanması bekleniyor")
                .setContentIntent(pi)
                .setOngoing(true);
        startForeground(1, b.build());
    }

    /** Wi-Fi yeni baglandi: bu modemin agi mi? Oyleyse uyan. */
    void modemiKontrolEt() {
        if (!otoUyanAcik(this)) return;
        // Wi-Fi'nin adresi almasi birkac saniye surebilir
        for (int deneme = 0; deneme < 10; deneme++) {
            if (modemAgindaMiyiz() && modemCevapVeriyor()) {
                uyandir(this, "ag");
                return;
            }
            MainActivity.uyu(2000);
        }
    }

    boolean modemAgindaMiyiz() {
        WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        if (wm == null) return false;
        DhcpInfo d = wm.getDhcpInfo();
        if (d == null || d.gateway == 0) return false;
        int g = d.gateway;
        String ip = (g & 0xff) + "." + (g >> 8 & 0xff) + "." + (g >> 16 & 0xff) + "." + (g >> 24 & 0xff);
        return MainActivity.MODEM.equals(ip);
    }

    static boolean modemCevapVeriyor() {
        int[] portlar = {8080, 23, 80};      // surat, telnet, modemin kendi sayfasi
        for (int p : portlar) {
            Socket s = new Socket();
            try {
                s.connect(new InetSocketAddress(MainActivity.MODEM, p), 1500);
                return true;
            } catch (Exception e) {
                // siradaki port
            } finally {
                try { s.close(); } catch (Exception e) { }
            }
        }
        return false;
    }

    @Override
    public int onStartCommand(Intent i, int f, int id) { return START_STICKY; }

    @Override
    public void onDestroy() {
        try { unregisterReceiver(wifiAlici); } catch (Exception e) { }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent i) { return null; }
}
