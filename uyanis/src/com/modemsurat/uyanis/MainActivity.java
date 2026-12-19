package com.modemsurat.uyanis;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.wifi.WifiManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URL;

/**
 * Modem Surat: Uyanis (egitim amacli, kendi modemimiz). Eski Modem Surat uygulamasinin yeni surumu.
 *
 * Yeni: UyanmaServisi modemin Wi-Fi'si gelince / elektrik gelince ekrani acip bu ekrani one getirir.
 * Yeni: yuze 1 sn basili tutunca Secenekler ekrani acilir (eski test paneli onun icinden).
 * Yeni: sessiz saatlerde modem uyku moduna gecer, ses kapanir.
 *
 * - Modemde 'surat' calisiyorsa yuzu tam ekran acar.
 * - Calismiyorsa (modem yeniden baslamis) Telnet ile modeme girer, 'surat' programini
 *   telefondan modeme yukler (telefon kucuk bir dosya sunucusu acar, modem wget ile indirir),
 *   baslatir ve yuzu acar.
 * - Modem sonradan yeniden baslarsa bunu fark edip ayni isi tekrar yapar.
 * - Root sifresi bir kez sorulur, sadece bu uygulamanin okuyabildigi ayarlarda saklanir.
 */
public class MainActivity extends Activity {
    static final String MODEM = "192.168.2.1";
    static final String YUZ = "http://" + MODEM + ":8080/";
    static final int SURAT_SURUM = 9;       // gomulu surat'in surumu; modemdeki eskiyse bir kez yenilenir
    boolean surumYenilendi = false;
    static final int CYAN = Color.rgb(0x22, 0xe6, 0xff);

    final Handler ui = new Handler(Looper.getMainLooper());
    SharedPreferences ayar;
    WebView web;
    FrameLayout panel;            // yukleme ekrani katmani
    WebView yukleWeb;             // yukleme.html (gozler kurulum ilerledikce acilir)
    LinearLayout sifreSatiri;
    int sAsama = 0;               // yukleme ekraninin son durumu (sayfa yuklenince yeniden uygulanir)
    String sYazi = "Modem aranıyor…";
    boolean sHata = false;
    EditText sifreKutu;
    Button kaydet, sifreSil;

    static volatile boolean onde = false;   // uygulama ekranda mi (servis tekrar tekrar acmasin)
    volatile boolean calisiyor = true;      // kontrol dongusu
    volatile boolean kuruluyor = false;
    volatile boolean yuzAcik = false;
    volatile boolean sifreBekleniyor = false;
    int hata = 0;

    // ------------------------------------------------------------------ arayuz
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_FULLSCREEN
                | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON       // servis cagirinca ekran acilsin
                | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                | WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD);
        ayar = getSharedPreferences("surat", MODE_PRIVATE);
        UyanmaServisi.baslat(this);

        FrameLayout kok = new FrameLayout(this);
        kok.setBackgroundColor(Color.BLACK);

        WebView.setWebContentsDebuggingEnabled(true);   // gelistirme: PC'den Chrome ile incelenebilir
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        WebSettings w = web.getSettings();
        w.setJavaScriptEnabled(true);
        w.setDomStorageEnabled(true);
        w.setMediaPlaybackRequiresUserGesture(false);
        w.setCacheMode(WebSettings.LOAD_NO_CACHE);
        w.setUserAgentString(w.getUserAgentString() + " ModemSurat");
        web.setWebViewClient(new WebViewClient() {
            // Yuz sayfasi modemden gelir; olaylar, three.js ve modeller uygulamanin icinden /__uygulama/ adresiyle verilir.
            @Override
            public android.webkit.WebResourceResponse shouldInterceptRequest(WebView v, android.webkit.WebResourceRequest istek) {
                android.webkit.WebResourceResponse c = varlikVer(istek.getUrl());
                return c != null ? c : super.shouldInterceptRequest(v, istek);
            }
            @Override
            public void onPageFinished(WebView v, String url) {
                if (url != null && url.startsWith(YUZ)) olaylariEkle();
            }
        });
        web.addJavascriptInterface(new Kopru(), "SuratApp");   // yuz sayfasi: 1 sn basili tut -> test paneli
        // Android'in kendi uzun basma davranisini (metin secme menusu) kapat; uzun basmayi sayfa yakalasin
        web.setLongClickable(false);
        web.setHapticFeedbackEnabled(false);
        web.setOnLongClickListener(new View.OnLongClickListener() { public boolean onLongClick(View v) { return true; } });
        web.setVisibility(View.INVISIBLE);
        kok.addView(web, new FrameLayout.LayoutParams(-1, -1));

        // ---- test paneli (yuzun ustunde acilir; sadece bu uygulamadan) ----
        testKatman = new FrameLayout(this);
        testKatman.setBackgroundColor(Color.rgb(5, 8, 11));
        testWeb = new WebView(this);
        testWeb.setBackgroundColor(Color.rgb(5, 8, 11));
        testWeb.getSettings().setJavaScriptEnabled(true);
        testWeb.getSettings().setDomStorageEnabled(true);
        testWeb.getSettings().setCacheMode(WebSettings.LOAD_NO_CACHE);
        testWeb.addJavascriptInterface(new Kopru(), "SuratApp");   // secenekler sayfasi ayarlari buradan okur/yazar
        testWeb.setWebViewClient(new WebViewClient());
        testKatman.addView(testWeb, new FrameLayout.LayoutParams(-1, -1));
        kapat = new Button(this);
        kapat.setText("✕  Kapat");
        kapat.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { geri(); } });
        FrameLayout.LayoutParams kp = new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.END);
        kp.setMargins(0, dp(10), dp(10), 0);
        testKatman.addView(kapat, kp);
        testKatman.setVisibility(View.GONE);
        kok.addView(testKatman, new FrameLayout.LayoutParams(-1, -1));

        // ---- yukleme ekrani: uygulamanin icindeki yukleme.html + altta (gerekince) sifre satiri ----
        panel = new FrameLayout(this);
        panel.setBackgroundColor(Color.BLACK);
        yukleWeb = new WebView(this);
        yukleWeb.setBackgroundColor(Color.BLACK);
        yukleWeb.getSettings().setJavaScriptEnabled(true);
        yukleWeb.setLongClickable(false);
        yukleWeb.setOnLongClickListener(new View.OnLongClickListener() { public boolean onLongClick(View v) { return true; } });
        yukleWeb.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView v, String url) { asamaUygula(); }
        });
        yukleWeb.loadUrl("file:///android_asset/yukleme.html");
        panel.addView(yukleWeb, new FrameLayout.LayoutParams(-1, -1));

        sifreSatiri = new LinearLayout(this);
        sifreSatiri.setOrientation(LinearLayout.HORIZONTAL);
        sifreSatiri.setGravity(Gravity.CENTER);
        sifreSatiri.setVisibility(View.GONE);
        sifreKutu = new EditText(this);
        sifreKutu.setHint("modemin root şifresi");
        sifreKutu.setHintTextColor(Color.GRAY);
        sifreKutu.setTextColor(Color.WHITE);
        sifreKutu.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        sifreKutu.setSingleLine(true);
        sifreSatiri.addView(sifreKutu, new LinearLayout.LayoutParams(dp(280), -2));

        kaydet = new Button(this);
        kaydet.setText("Kaydet ve başlat");
        kaydet.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) {
                String s = sifreKutu.getText().toString();
                if (s.isEmpty()) return;
                ayar.edit().putString("sifre", s).apply();
                sifreKutu.setText("");
                klavyeKapat();
                sifreSatiri.setVisibility(View.GONE);
                sifreBekleniyor = false;
                asama(1, "Şifre kaydedildi, modeme giriliyor…", false);
                new Thread(new Runnable() { public void run() { kur(); } }).start();
            }
        });
        sifreSatiri.addView(kaydet);

        sifreSil = new Button(this);           // sadece hata durumunda gorunur
        sifreSil.setText("Şifreyi sil");
        sifreSil.setVisibility(View.GONE);
        sifreSil.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) {
                ayar.edit().remove("sifre").apply();
                sifreSil.setVisibility(View.GONE);
                asama(0, "Kayıtlı şifre silindi.", false);
            }
        });
        sifreSatiri.addView(sifreSil);
        FrameLayout.LayoutParams sp = new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM);
        sp.setMargins(0, 0, 0, dp(8));
        panel.addView(sifreSatiri, sp);

        kok.addView(panel, new FrameLayout.LayoutParams(-1, -1));
        setContentView(kok);
        asama(0, "guc".equals(getIntent().getStringExtra("neden")) ? "Modem uyanıyor…" : "Modem aranıyor…", false);

        new Thread(new Runnable() { public void run() { kontrolDongusu(); } }).start();
        new Thread(new Runnable() { public void run() { havaDongusu(); } }).start();
        registerReceiver(pilAlici, new android.content.IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        registerReceiver(usbAlici, new android.content.IntentFilter("android.hardware.usb.action.USB_STATE"));
    }

    // ------------------------------------------------------------------ pil ve sarj
    // Yuz sarja takilinca / cikinca tepki verir, pil azalinca gosterir (ag_yuz.js: pilDurum).
    volatile int pilYuzde = -1;
    volatile boolean pilSarj = false;
    final android.content.BroadcastReceiver pilAlici = new android.content.BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            int l = i.getIntExtra(android.os.BatteryManager.EXTRA_LEVEL, -1);
            int o = i.getIntExtra(android.os.BatteryManager.EXTRA_SCALE, 100);
            int y = (l >= 0 && o > 0) ? Math.round(l * 100f / o) : -1;
            boolean sj = i.getIntExtra(android.os.BatteryManager.EXTRA_PLUGGED, 0) != 0;
            if (y == pilYuzde && sj == pilSarj) return;
            boolean takildi = sj != pilSarj;
            pilYuzde = y; pilSarj = sj;
            if (!takildi) { yuzeJs("window.pilDurum && pilDurum(" + pilJs() + ");"); return; }
            // takildi/cikti: USB veri durumu (bilgisayar mi) birkac yuz ms sonra gelir; biraz bekleyip kaynagi belirle
            ui.removeCallbacks(pilBildir);
            ui.postDelayed(pilBildir, 1500);
        }
    };
    final Runnable pilBildir = new Runnable() { public void run() { yuzeJs("window.pilDurum && pilDurum(" + pilJs() + ");"); } };
    /** USB veri baglantisi (bilgisayar) var mi. Modemin kablosunda sadece 5V ve GND var: veri yok. */
    volatile boolean usbVeri = false;
    final android.content.BroadcastReceiver usbAlici = new android.content.BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) { usbVeri = i.getBooleanExtra("connected", false); }
    };
    /** Kaynak: "modem" (veri hatti olmayan kablo: modemin kendi kablosu), "usb" (bilgisayar), "" (takili degil). */
    String pilJs() {
        String k = !pilSarj ? "" : usbVeri ? "usb" : "modem";
        return "{\"y\":" + pilYuzde + ",\"s\":" + pilSarj + ",\"k\":\"" + k + "\"}";
    }

    FrameLayout testKatman;
    WebView testWeb;
    Button kapat;                 // eski test panelinin "Kapat" dugmesi (secenekler sayfasinin kendi dugmeleri var)

    /** Yuz sayfasi (SuratApp.panelAc()) ve secenekler sayfasi buradan cagirir. */
    class Kopru {
        @JavascriptInterface
        public void panelAc() { sayfaAc("secenekler.html"); }       // yuze 1 sn basili tut -> secenekler

        @JavascriptInterface
        public void testPaneli() { sayfaAc("kontrol.html"); }       // eski test paneli

        @JavascriptInterface
        public void kapat() { ui.post(new Runnable() { public void run() { paneliKapat(); } }); }

        /** Secenekler: olayi simdi goster (panel kapanir, olay yuzde baslar). */
        @JavascriptInterface
        public void olayGoster(final String ad) {
            if (ad == null || !ad.matches("[a-z]+")) return;
            ui.post(new Runnable() { public void run() {
                paneliKapat();
                ui.postDelayed(new Runnable() { public void run() {
                    web.evaluateJavascript("window.olayBaslat && olayBaslat('" + ad + "')", null);
                } }, 500);
            } });
        }

        /** Hava durumu bilgisi (secenekler sayfasinda gosterilir). */
        @JavascriptInterface
        public String havaBilgi() { return ayar.getString("gercekBilgi", ""); }

        /** Pil: {"y": yuzde, "s": sarjda mi} (secenekler sayfasi). */
        @JavascriptInterface
        public String pil() { return pilJs(); }

        /** Uygulamadan cik: uygulama arka plana gecer, uyanma servisi calismaya devam eder. */
        @JavascriptInterface
        public void cik() { ui.post(new Runnable() { public void run() { paneliKapat(); moveTaskToBack(true); } }); }

        /** Uyanmayi dene: uygulama arka plana gecer, Wi-Fi 4 sn kapanip acilir; servis uygulamayi geri getirmeli. */
        @JavascriptInterface
        public void uyanmaDene() {
            ui.post(new Runnable() { public void run() { paneliKapat(); moveTaskToBack(true); } });
            new Thread(new Runnable() { public void run() {
                WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                if (wm == null) return;
                uyu(800);
                wm.setWifiEnabled(false);
                uyu(4000);
                wm.setWifiEnabled(true);
            } }).start();
        }

        /** Ayarlar JSON olarak (secenekler sayfasi). Sifre asla verilmez. */
        @JavascriptInterface
        public String ayarlar() {
            StringBuilder j = new StringBuilder("{");
            for (String k : METIN_AYAR) j.append('"').append(k).append("\":\"").append(jsKacir(ayarMetin(k))).append("\",");
            for (String k : EVET_AYAR) j.append('"').append(k).append("\":").append(ayarEvet(k)).append(',');
            j.append("\"sifreVar\":").append(!ayar.getString("sifre", "").isEmpty());
            return j.append('}').toString();
        }

        @JavascriptInterface
        public void ayarYaz(String k, String v) {
            if (k == null || v == null || "sifre".equals(k)) return;
            for (String e : EVET_AYAR) if (e.equals(k)) { ayarEvetYaz(k, "true".equals(v)); return; }
            for (String m : METIN_AYAR) if (m.equals(k)) {
                ayar.edit().putString(k, v).apply();
                yuzeAyarVer();
                if ("hava".equals(k) || "sehir".equals(k)) {
                    if ("sehir".equals(k)) ayar.edit().remove("enlem").remove("boylam").remove("gercekHava").remove("gercekBilgi").apply();
                    havaGuncelleIste();
                }
                return;
            }
        }
    }

    volatile String acikSayfa = "";

    /** Test panelinden geri: seceneklere; seceneklerden geri: yuze. */
    void geri() {
        if ("kontrol.html".equals(acikSayfa)) sayfaAc("secenekler.html");
        else paneliKapat();
    }

    void sayfaAc(final String ad) {
        acikSayfa = ad;
        ui.post(new Runnable() {
            public void run() {
                testWeb.loadUrl("file:///android_asset/" + ad);   // sayfalar uygulamanin icinde
                kapat.setVisibility("kontrol.html".equals(ad) ? View.VISIBLE : View.GONE);
                testKatman.setVisibility(View.VISIBLE);
            }
        });
    }

    // ------------------------------------------------------------------ ayarlar
    static final String[] METIN_AYAR = {"beyin", "kisilik", "hassasiyet", "sessizBas", "sessizBit", "hava", "sehir", "takmaAd"};
    static final String[] EVET_AYAR = {"otoUyan", "anaEkran", "sessizAcik", "pcAltyazi", "pcTepki", "olaylar", "konusma", "agDuygu"};

    String ayarMetin(String k) {
        String v = "";
        if ("beyin".equals(k)) v = "kural";
        else if ("kisilik".equals(k)) v = "merakli";
        else if ("hassasiyet".equals(k)) v = "3";
        else if ("sessizBas".equals(k)) v = "23:00";
        else if ("sessizBit".equals(k)) v = "08:00";
        else if ("hava".equals(k)) v = "kapali";
        else if ("takmaAd".equals(k)) v = "{}";
        return ayar.getString(k, v);
    }

    boolean ayarEvet(String k) {
        boolean v = "otoUyan".equals(k) || "pcTepki".equals(k) || "olaylar".equals(k)       // varsayilan acik olanlar
                || "konusma".equals(k) || "agDuygu".equals(k);
        return ayar.getBoolean(k, v);
    }

    void ayarEvetYaz(String k, boolean v) {
        ayar.edit().putBoolean(k, v).apply();
        if ("anaEkran".equals(k)) {
            // Ana ekran modu: telefonun "ana ekran" uygulamasi bu olur (Ana ekran tusuna basinca Android sorar)
            getPackageManager().setComponentEnabledSetting(
                    new android.content.ComponentName(this, getPackageName() + ".AnaEkran"),
                    v ? android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                      : android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                    android.content.pm.PackageManager.DONT_KILL_APP);
        }
        if ("sessizAcik".equals(k)) sessizKontrol();
        if ("olaylar".equals(k)) yuzeJs("window.olaylarKapali = " + (!v) + ";");
        yuzeAyarVer();
    }

    /** Yuzdeki ag/beyin katmaninin (ag_yuz.js) kullandigi ayarlar, JS nesnesi olarak. */
    String yuzAyarJs() {
        StringBuilder j = new StringBuilder("{");
        for (String k : new String[]{"beyin", "kisilik", "hassasiyet", "takmaAd"})
            j.append('"').append(k).append("\":\"").append(jsMetin(ayarMetin(k))).append("\",");
        for (String k : new String[]{"pcAltyazi", "pcTepki", "konusma", "agDuygu"})
            j.append('"').append(k).append("\":").append(ayarEvet(k)).append(',');
        j.setLength(j.length() - 1);
        return j.append('}').toString();
    }
    void yuzeAyarVer() { yuzeJs("window.uygAyarGuncelle && uygAyarGuncelle(" + yuzAyarJs() + ");"); }

    /** JS metni icin guvenli kacis (cift tirnakli dize icine). */
    static String jsMetin(String s) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '\\' || c == '"' || c == '\'') b.append('\\').append(c);
            else if (c == '<') b.append("\\u003c");
            else if (c < 0x20 || c == 0x2028 || c == 0x2029) b.append(String.format("\\u%04x", (int) c));
            else b.append(c);
        }
        return b.toString();
    }

    // ------------------------------------------------------------------ olaylar ve hava (yuzun ustune)
    /** Yuz sayfasina calistirilacak kucuk bir JS gonderir (arayuz is parcaciginda). */
    void yuzeJs(final String js) {
        ui.post(new Runnable() { public void run() { if (yuzAcik) web.evaluateJavascript(js, null); } });
    }

    /** /__uygulama/... istegini uygulamanin icindeki dosyayla cevaplar (olaylar.js, three.js, modeller). */
    android.webkit.WebResourceResponse varlikVer(android.net.Uri u) {
        if (u == null || u.getPath() == null || !u.getPath().startsWith("/__uygulama/")) return null;
        String ad = u.getPath().substring("/__uygulama/".length());
        if (ad.contains("..")) return null;
        String tur = ad.endsWith(".js") ? "application/javascript" : ad.endsWith(".glb") ? "model/gltf-binary"
                : ad.endsWith(".png") ? "image/png" : "application/octet-stream";
        try {
            android.webkit.WebResourceResponse c = new android.webkit.WebResourceResponse(tur, "UTF-8", getAssets().open(ad));
            java.util.Map<String, String> b = new java.util.HashMap<String, String>();
            b.put("Access-Control-Allow-Origin", "*");
            b.put("Cache-Control", "no-store");
            c.setResponseHeaders(b);
            return c;
        } catch (Exception e) {
            return null;
        }
    }

    /** Yuz sayfasi yuklenince: ayarlari ver, sonra three.js -> GLTFLoader -> olaylar.js -> ag_yuz.js sirayla yuklensin. */
    void olaylariEkle() {
        String js = "(function(){if(window.__olaylarEklendi)return;window.__olaylarEklendi=1;"
                // Android 7 WebView (Chrome 60) Promise.finally bilmiyor; three.js model yuklerken kullaniyor
                + "if(!Promise.prototype.finally)Promise.prototype.finally=function(f){return this.then("
                + "function(v){return Promise.resolve(f()).then(function(){return v;});},"
                + "function(e){return Promise.resolve(f()).then(function(){throw e;});});};"
                + "window.olaylarKapali=" + (!ayarEvet("olaylar")) + ";"
                + "window.havaBaslangic='" + simdikiHava() + "';"
                + "window.uygAyar=" + yuzAyarJs() + ";"
                + "window.pilBas=" + pilJs() + ";"
                + "var l=['/__uygulama/kutuphane/three.min.js','/__uygulama/kutuphane/GLTFLoader.js','/__uygulama/olaylar.js','/__uygulama/ag_yuz.js'];"
                + "(function n(i){if(i>=l.length)return;var s=document.createElement('script');s.src=l[i];"
                + "s.onload=function(){n(i+1)};s.onerror=function(){n(i+1)};document.body.appendChild(s);})(0);})()";
        web.evaluateJavascript(js, null);
    }

    /** Ayara gore su anki hava: kapali | yagmur | kar | ruzgar | (gercek -> internetten gelen) */
    String simdikiHava() {
        String h = ayarMetin("hava");
        if ("gercek".equals(h)) h = ayar.getString("gercekHava", "acik");
        if (!"yagmur".equals(h) && !"kar".equals(h) && !"ruzgar".equals(h)) h = "acik";
        return h;
    }

    void havaUygula() { yuzeJs("window.havaAyarla && havaAyarla('" + simdikiHava() + "');"); }

    // ---- gercek hava: Open-Meteo (ucretsiz, anahtar gerekmez). Sadece kullanicinin yazdigi sehir adi gonderilir.
    final Object havaKilit = new Object();
    volatile boolean havaIstendi = true;

    void havaGuncelleIste() {
        havaUygula();                                   // elle secilen hava hemen gecerli
        synchronized (havaKilit) { havaIstendi = true; havaKilit.notifyAll(); }
    }

    void havaDongusu() {
        while (calisiyor) {
            synchronized (havaKilit) {
                if (!havaIstendi) { try { havaKilit.wait(30 * 60 * 1000L); } catch (InterruptedException e) { } }
                havaIstendi = false;
            }
            if (!calisiyor) return;
            if ("gercek".equals(ayarMetin("hava"))) gercekHavaAl();
        }
    }

    void gercekHavaAl() {
        String sehir = ayarMetin("sehir").trim();
        if (sehir.isEmpty()) { ayar.edit().putString("gercekBilgi", "Şehir yazılmadı").apply(); return; }
        try {
            String en = ayar.getString("enlem", ""), boy = ayar.getString("boylam", ""), ad = ayar.getString("sehirAd", sehir);
            if (en.isEmpty()) {
                org.json.JSONObject g = new org.json.JSONObject(webdenAl("https://geocoding-api.open-meteo.com/v1/search?count=1&language=tr&name="
                        + java.net.URLEncoder.encode(sehir, "UTF-8")));
                org.json.JSONArray sn = g.optJSONArray("results");
                if (sn == null || sn.length() == 0) { ayar.edit().putString("gercekBilgi", "Şehir bulunamadı: " + sehir).apply(); return; }
                org.json.JSONObject y = sn.getJSONObject(0);
                en = String.valueOf(y.getDouble("latitude")); boy = String.valueOf(y.getDouble("longitude")); ad = y.optString("name", sehir);
                ayar.edit().putString("enlem", en).putString("boylam", boy).putString("sehirAd", ad).apply();
            }
            org.json.JSONObject h = new org.json.JSONObject(webdenAl("https://api.open-meteo.com/v1/forecast?latitude=" + en + "&longitude=" + boy
                    + "&current=weather_code,wind_speed_10m,temperature_2m"));
            org.json.JSONObject c = h.getJSONObject("current");
            int kod = c.getInt("weather_code");
            double ruzgar = c.optDouble("wind_speed_10m", 0), sicak = c.optDouble("temperature_2m", 0);
            String tur, ne;
            if ((kod >= 71 && kod <= 77) || kod == 85 || kod == 86) { tur = "kar"; ne = "kar"; }
            else if ((kod >= 51 && kod <= 67) || (kod >= 80 && kod <= 82) || kod >= 95) { tur = "yagmur"; ne = "yağmur"; }
            else if (ruzgar >= 30) { tur = "ruzgar"; ne = "rüzgâr"; }
            else { tur = "acik"; ne = kod <= 1 ? "açık" : "bulutlu"; }
            String saat = new java.text.SimpleDateFormat("HH:mm", java.util.Locale.US).format(new java.util.Date());
            ayar.edit().putString("gercekHava", tur).putString("gercekBilgi",
                    ad + ": " + ne + ", " + Math.round(sicak) + "°C, rüzgâr " + Math.round(ruzgar) + " km/s (" + saat + ")").apply();
            havaUygula();
        } catch (Exception e) {
            ayar.edit().putString("gercekBilgi", "Hava alınamadı (internet yok mu?)").apply();
        }
    }

    static String webdenAl(String adres) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(adres).openConnection();
        c.setConnectTimeout(8000); c.setReadTimeout(8000);
        try {
            if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
            InputStream in = c.getInputStream();
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] t = new byte[4096];
            int n;
            while ((n = in.read(t)) > 0) b.write(t, 0, n);
            return b.toString("UTF-8");
        } finally { c.disconnect(); }
    }

    static String jsKacir(String s) { return s.replace("\\", "\\\\").replace("\"", "\\\""); }

    // ------------------------------------------------------------------ sessiz saatler
    Boolean sessizde = null;      // null: henuz bilinmiyor

    static int dakika(String hhmm, int varsayilan) {
        try {
            String[] p = hhmm.trim().split(":");
            return Integer.parseInt(p[0]) * 60 + Integer.parseInt(p[1]);
        } catch (Exception e) { return varsayilan; }
    }

    boolean sessizSaatMi() {
        if (!ayarEvet("sessizAcik")) return false;
        java.util.Calendar c = java.util.Calendar.getInstance();
        int simdi = c.get(java.util.Calendar.HOUR_OF_DAY) * 60 + c.get(java.util.Calendar.MINUTE);
        int bas = dakika(ayarMetin("sessizBas"), 23 * 60), bit = dakika(ayarMetin("sessizBit"), 8 * 60);
        if (bas == bit) return false;
        return bas < bit ? (simdi >= bas && simdi < bit) : (simdi >= bas || simdi < bit);   // gece yarisini asabilir
    }

    /** Sessiz saate girince: modem uykuya, ses kapali. Cikinca: otomatik ruh hali, ses eski haline. */
    void sessizKontrol() {
        new Thread(new Runnable() {
            public void run() {
                if (!yuzAcik) return;
                boolean s = sessizSaatMi();
                if (sessizde != null && sessizde == s) return;
                if (s) {
                    String d = modemIstek("durum");
                    ayar.edit().putBoolean("sessizOncesiSes", d == null || d.contains("\"ses\":1")).apply();
                    modemIstek("ses?ac=0");
                    modemIstek("mod?ad=uyku");
                } else if (sessizde != null) {
                    modemIstek("oto?ac=1");
                    if (ayar.getBoolean("sessizOncesiSes", true)) modemIstek("ses?ac=1");
                }
                sessizde = s;
            }
        }).start();
    }

    /** Modemdeki surat'a kisa bir istek; cevap metni ya da null. */
    static String modemIstek(String yol) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(YUZ + yol).openConnection();
            c.setConnectTimeout(1500);
            c.setReadTimeout(1500);
            c.setUseCaches(false);
            if (c.getResponseCode() != 200) return null;
            InputStream in = c.getInputStream();
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] t = new byte[512];
            int n;
            while ((n = in.read(t)) > 0) b.write(t, 0, n);
            return b.toString("UTF-8");
        } catch (Exception e) {
            return null;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    void paneliKapat() {
        acikSayfa = "";
        testKatman.setVisibility(View.GONE);
        testWeb.loadUrl("about:blank");      // paneldeki uzun bekleme baglantisi da kapansin
        tamEkran();
    }

    @Override
    public void onBackPressed() {
        if (testKatman != null && testKatman.getVisibility() == View.VISIBLE) geri();
        else super.onBackPressed();
    }

    @Override
    protected void onResume() { super.onResume(); onde = true; }

    @Override
    protected void onPause() { onde = false; super.onPause(); }

    @Override
    protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); tamEkran(); }

    @Override
    public void onWindowFocusChanged(boolean odak) {
        super.onWindowFocusChanged(odak);
        if (odak) tamEkran();
    }

    @Override
    protected void onDestroy() {
        calisiyor = false;
        try { unregisterReceiver(pilAlici); } catch (Exception e) { }
        try { unregisterReceiver(usbAlici); } catch (Exception e) { }
        synchronized (havaKilit) { havaKilit.notifyAll(); }
        super.onDestroy();
    }

    void tamEkran() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    int dp(int x) { return Math.round(x * getResources().getDisplayMetrics().density); }

    void klavyeKapat() {
        InputMethodManager i = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
        if (i != null) i.hideSoftInputFromWindow(sifreKutu.getWindowToken(), 0);
        tamEkran();
    }

    /** Yukleme ekranini guncelle: asama 0 aranıyor, 1 giris, 2 yukleme, 3 baslatma, 4 hazir. */
    long sonAsamaZamani = 0;

    void asama(int a, String yazi, boolean hataMi) {
        // Kurulum 1-2 sn suruyor; her adim gorulebilsin diye ilerlerken adim basina en az 0,9 sn
        // (sadece arka plan is parcaciginda beklenir, arayuz donmaz)
        if (a > sAsama && !hataMi && Looper.myLooper() != Looper.getMainLooper()) {
            long kalan = 900 - (System.currentTimeMillis() - sonAsamaZamani);
            if (kalan > 0) uyu(kalan);
        }
        sonAsamaZamani = System.currentTimeMillis();
        sAsama = a; sYazi = yazi; sHata = hataMi;
        ui.post(new Runnable() { public void run() { asamaUygula(); } });
    }

    void asamaUygula() {
        String y = sYazi.replace("\\", "\\\\").replace("'", "\\'").replace("\n", "\\n");
        yukleWeb.evaluateJavascript("goster(" + sAsama + ",'" + y + "'," + sHata + ")", null);
        if (sifreBekleniyor) return;            // sifre satirini sifreSor yonetiyor
        // hata varsa ve kayitli sifre varsa sadece "Sifreyi sil" dugmesi gorunur (yanlis sifre ihtimali)
        boolean sil = sHata && !ayar.getString("sifre", "").isEmpty();
        sifreKutu.setVisibility(View.GONE);
        kaydet.setVisibility(View.GONE);
        sifreSil.setVisibility(sil ? View.VISIBLE : View.GONE);
        sifreSatiri.setVisibility(sil ? View.VISIBLE : View.GONE);
    }

    void yuzuAc() {
        asama(4, "Hazır!", false);
        ui.postDelayed(new Runnable() {          // gozler tam acilsin, sonra yuz gelsin
            public void run() {
                yuzAcik = true;
                web.loadUrl(YUZ);
                web.setVisibility(View.VISIBLE);
                panel.setVisibility(View.GONE);
            }
        }, 900);
    }

    void paneliGoster(final String s) {
        asama(0, s, false);
        ui.post(new Runnable() {
            public void run() {
                yuzAcik = false;
                web.setVisibility(View.INVISIBLE);
                web.loadUrl("about:blank");
                panel.setVisibility(View.VISIBLE);
            }
        });
    }

    void sifreSor(final String neden) {
        sifreBekleniyor = true;
        asama(1, neden, false);
        ui.post(new Runnable() {
            public void run() {
                yuzAcik = false;
                web.setVisibility(View.INVISIBLE);
                panel.setVisibility(View.VISIBLE);
                sifreKutu.setVisibility(View.VISIBLE);
                kaydet.setVisibility(View.VISIBLE);
                sifreSil.setVisibility(View.GONE);
                sifreSatiri.setVisibility(View.VISIBLE);
            }
        });
    }

    // ------------------------------------------------------------------ kontrol
    void kontrolDongusu() {
        while (calisiyor) {
            if (!kuruluyor && !sifreBekleniyor) {
                int d = suratDurumu();
                if (d == 2 && !surumYenilendi && !ayar.getString("sifre", "").isEmpty()) {
                    // modemde eski surat calisiyor: uygulamadaki yeni surumle degistir (bir kez)
                    surumYenilendi = true;
                    if (yuzAcik) paneliGoster("Surat güncelleniyor…");
                    kur();
                } else if (d > 0) {
                    hata = 0;
                    if (!yuzAcik) yuzuAc();
                    else sessizKontrol();
                } else {
                    hata++;
                    // yuz aciksa kisa kopmalari tolere et (Wi-Fi sekmesi)
                    // Modem Wi-Fi'si yavaslayabiliyor: yuz aciksa 5 kez ust uste (~40 sn) cevap gelmezse ve
                    // 8080 portu gercekten kapaliysa (program olmus) yeniden kur. Port aciksa program canli, sadece yavas.
                    if (!yuzAcik || (hata >= 5 && !portAcik(8080))) {
                        if (yuzAcik) paneliGoster("Modem yeniden başlamış olabilir, yeniden kuruluyor…");
                        String s = ayar.getString("sifre", "");
                        if (s.isEmpty()) sifreSor("Modemde Surat çalışmıyor.\nBir kez root şifresini gir, gerisini uygulama halleder.");
                        else kur();
                    }
                }
            }
            uyu(4000);
        }
    }

    static void uyu(long ms) { try { Thread.sleep(ms); } catch (InterruptedException e) { } }

    /** Modemde bu port baglanti kabul ediyor mu (3 deneme, 3 sn). */
    static boolean portAcik(int port) {
        for (int i = 0; i < 3; i++) {
            Socket s = new Socket();
            try { s.connect(new InetSocketAddress(MODEM, port), 3000); return true; }
            catch (Exception e) { uyu(500); }
            finally { try { s.close(); } catch (Exception e) { } }
        }
        return false;
    }

    /** 0 = calismiyor, 1 = calisiyor (guncel), 2 = calisiyor ama eski surum */
    int suratDurumu() {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(YUZ + "durum").openConnection();
            c.setConnectTimeout(4000);
            c.setReadTimeout(4000);
            c.setUseCaches(false);
            if (c.getResponseCode() != 200) return 0;
            InputStream in = c.getInputStream();
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] t = new byte[512];
            int n;
            while ((n = in.read(t)) > 0) b.write(t, 0, n);
            String j = b.toString("UTF-8");
            int i = j.indexOf("\"v\":");
            int v = 1;
            if (i >= 0) {
                int k = i + 4, s = 0;
                while (k < j.length() && Character.isDigit(j.charAt(k))) s = s * 10 + (j.charAt(k++) - '0');
                v = s;
            }
            return v >= SURAT_SURUM ? 1 : 2;
        } catch (Exception e) {
            return 0;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    // ------------------------------------------------------------------ kurulum
    synchronized void kur() {
        if (kuruluyor) return;
        kuruluyor = true;
        try {
            String ip = telefonIp();
            if (ip == null) { asama(0, "Telefon Wi-Fi'ye bağlı değil.\nModemin ağına bağlan.", true); return; }
            asama(1, "Modeme giriş yapılıyor…", false);
            byte[] program = varlikOku("surat");
            ServerSocket ss = new ServerSocket();
            ss.bind(new InetSocketAddress(0));
            int port = ss.getLocalPort();
            Thread sunucu = dosyaSunucusu(ss, program);
            try {
                telnetKurulum(ip, port);
            } finally {
                try { ss.close(); } catch (Exception e) { }
                sunucu.interrupt();
            }
            asama(3, "Surat başlatılıyor…", false);
            for (int i = 0; i < 10 && suratDurumu() == 0; i++) uyu(500);
            if (suratDurumu() > 0) { hata = 0; yuzuAc(); }
            else asama(3, "Surat başladı ama cevap vermiyor.\nTekrar denenecek…", true);
        } catch (SifreHatasi e) {
            ayar.edit().remove("sifre").apply();
            sifreSor("Şifre yanlış görünüyor. Tekrar gir.");
        } catch (Exception e) {
            asama(0, "Modeme ulaşılamadı: " + e.getMessage()
                    + "\nTelefon modemin Wi-Fi'sine bağlı mı? Tekrar denenecek…", true);
        } finally {
            kuruluyor = false;
        }
    }

    static class SifreHatasi extends Exception { }

    String telefonIp() {
        WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        if (wm == null || wm.getConnectionInfo() == null) return null;
        int a = wm.getConnectionInfo().getIpAddress();
        if (a == 0) return null;
        return (a & 0xff) + "." + (a >> 8 & 0xff) + "." + (a >> 16 & 0xff) + "." + (a >> 24 & 0xff);
    }

    byte[] varlikOku(String ad) throws Exception {
        InputStream in = getAssets().open(ad);
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] b = new byte[8192];
        int n;
        while ((n = in.read(b)) > 0) o.write(b, 0, n);
        in.close();
        return o.toByteArray();
    }

    /** Modemin wget'i icin tek dosyalik HTTP sunucusu. */
    Thread dosyaSunucusu(final ServerSocket ss, final byte[] veri) {
        Thread t = new Thread(new Runnable() {
            public void run() {
                while (!ss.isClosed()) {
                    try {
                        Socket s = ss.accept();
                        s.setSoTimeout(5000);
                        InputStream in = s.getInputStream();
                        StringBuilder istek = new StringBuilder();
                        int c;
                        while ((c = in.read()) >= 0) {
                            istek.append((char) c);
                            if (istek.indexOf("\r\n\r\n") >= 0 || istek.length() > 4096) break;
                        }
                        OutputStream out = s.getOutputStream();
                        out.write(("HTTP/1.0 200 OK\r\nContent-Type: application/octet-stream\r\nContent-Length: "
                                + veri.length + "\r\nConnection: close\r\n\r\n").getBytes("US-ASCII"));
                        out.write(veri);
                        out.flush();
                        s.close();
                    } catch (Exception e) {
                        if (ss.isClosed()) return;
                    }
                }
            }
        });
        t.start();
        return t;
    }

    // ------------------------------------------------------------------ telnet
    static final int IAC = 255, DONT = 254, DO = 253, WONT = 252, WILL = 251, SB = 250, SE = 240;
    InputStream tin;
    OutputStream tout;
    final StringBuilder tbuf = new StringBuilder();

    void telnetKurulum(String ip, int port) throws Exception {
        Socket t = new Socket();
        t.connect(new InetSocketAddress(MODEM, 23), 3000);
        t.setSoTimeout(500);
        tin = t.getInputStream();
        tout = t.getOutputStream();
        tbuf.setLength(0);
        try {
            bekle(new String[]{"login:"}, 10000);
            yaz("root");
            bekle(new String[]{"assword:"}, 10000);
            yaz(ayar.getString("sifre", ""));
            int k = bekle(new String[]{"# ", "incorrect", "login:"}, 10000);
            if (k != 0) throw new SifreHatasi();
            asama(2, "Surat modeme yükleniyor…", false);
            tbuf.setLength(0);
            // KURU""LUM: komutun yankisi isaretle karismasin
            yaz("killall surat 2>/dev/null; wget -q -O /tmp/surat http://" + ip + ":" + port
                    + "/surat && chmod +x /tmp/surat && /tmp/surat -d; echo KURU\"\"LUM=$?");
            bekle(new String[]{"KURULUM="}, 60000);
            bekle(new String[]{"\n"}, 3000);
            String son = tbuf.toString();
            if (!son.contains("KURULUM=0")) throw new Exception("kurulum hatası (" + son.trim() + ")");
            yaz("exit");
        } finally {
            try { t.close(); } catch (Exception e) { }
        }
    }

    void yaz(String s) throws Exception {
        tout.write((s + "\r\n").getBytes("UTF-8"));
        tout.flush();
    }

    /** Beklenen metinlerden biri gelene kadar okur; hangisinin geldigini dondurur. */
    int bekle(String[] hedefler, long sureMs) throws Exception {
        long bitis = System.currentTimeMillis() + sureMs;
        byte[] b = new byte[2048];
        while (System.currentTimeMillis() < bitis) {
            for (int i = 0; i < hedefler.length; i++) {
                int yer = tbuf.indexOf(hedefler[i]);
                if (yer >= 0) {
                    if (!hedefler[i].equals("\n")) tbuf.delete(0, yer + hedefler[i].length());
                    else { String once = tbuf.substring(0, yer); tbuf.setLength(0); tbuf.append("KURULUM=").append(once); }
                    return i;
                }
            }
            int n;
            try { n = tin.read(b); } catch (java.net.SocketTimeoutException e) { continue; }
            if (n < 0) throw new Exception("bağlantı kapandı");
            iacIsle(b, n);
        }
        throw new Exception("zaman aşımı");
    }

    void iacIsle(byte[] b, int n) throws Exception {
        int i = 0;
        while (i < n) {
            int c = b[i] & 0xff;
            if (c == IAC && i + 1 < n) {
                int k = b[i + 1] & 0xff;
                if ((k == DO || k == DONT || k == WILL || k == WONT) && i + 2 < n) {
                    int sec = b[i + 2] & 0xff;
                    int cevap = -1;
                    if (k == DO) cevap = (sec == 3) ? WILL : WONT;
                    else if (k == WILL) cevap = (sec == 1 || sec == 3) ? DO : DONT;
                    if (cevap >= 0) { tout.write(new byte[]{(byte) IAC, (byte) cevap, (byte) sec}); tout.flush(); }
                    i += 3;
                    continue;
                }
                if (k == SB) {
                    int j = i + 2;
                    while (j + 1 < n && !((b[j] & 0xff) == IAC && (b[j + 1] & 0xff) == SE)) j++;
                    i = j + 2;
                    continue;
                }
                i += 2;
                continue;
            }
            tbuf.append((char) c);
            i++;
        }
        if (tbuf.length() > 16384) tbuf.delete(0, tbuf.length() - 8192);
    }
}
