// Modem Surat: bosta surprizler (egitim amacli, kendi projemiz).
// Uygulama bu dosyayi modemden gelen yuz sayfasinin icine ekler. Yuze bir sure dokunulmazsa
// ekranda kucuk bir olay olur: kedi gecer, kus gozun ustune konar, ruzgar yaprak savurur.
// Gozler olayi takip eder; yuzun kendi degiskenlerini (hbx, hby, dokunT, modSec, hedef...) kullanir.
(function () {
  'use strict';
  if (window.olaylarYuklu) return;
  window.olaylarYuklu = true;

  // ------------------------------------------------------------ katman
  var cv = document.createElement('canvas');
  cv.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:5;display:none';
  document.body.appendChild(cv);
  var g = cv.getContext('2d');
  var DPR = Math.min(window.devicePixelRatio || 1, 1.5), W = 0, H = 0;     // eski telefonda tam cozunurluk agir
  function boyutla() { W = innerWidth; H = innerHeight; cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); }
  addEventListener('resize', boyutla);
  boyutla();

  var TAU = Math.PI * 2;
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function kenet(x, a, b) { return x < a ? a : x > b ? b : x; }
  function yumusak(x) { x = kenet(x, 0, 1); return x * x * (3 - 2 * x); }

  // ------------------------------------------------------------ yuzle bag
  var yuzVar = typeof window.modSec === 'function';
  function bak(x, y, sure) {                     // gozler bu noktaya baksin
    if (!yuzVar) return;
    window.hbx = kenet((x / W * 2 - 1) * 1.2, -1.3, 1.3);
    window.hby = kenet((y / H * 2 - 1) * 1.2, -1.3, 1.3);
    window.dokunT = sure || 0.3;
  }
  var bizimMod = null, oncekiMod = null;
  // ---- YUZ KILIDI (korumalar) ----
  // Oncelik: 1) olum korkusu (ag_yuz.js, window.__yuzOlu) her seyi durdurur;
  //          2) gecisler: bosta olaylar (kedi, kus, el...) ve hava gecisleri (donma, silme, silkinme, esinti, cozulme);
  //          3) disaridan gelen ruh hali (modem, beyin, dokunma).
  // Kilitliyken gelen ruh hali kaybolmaz, en sonuncusu bekletilir; kilit acilinca yuz 1,5 sn sakin kalir, sonra uygulanir.
  // Kilit yokken de bir ruh hali en az KAL ms kalir (ust uste gelen istekler yuzu titretmesin); dokunma bunu beklemez.
  var asilModSec = yuzVar ? window.modSec : null, bekleyenMod = null, olayVar = false, havaTutuyor = false;
  var KAL = 1200, sonModZaman = 0, sonDokunma = 0, kilitBitis = 0, kilitliydi = false;
  function olumVar() { return !!window.__yuzOlu; }
  function gecisVar() { return olayVar || havaTutuyor || !!(hava && hava.gecis && hava.gecis()); }
  window.yuzKilitli = function () { return olumVar() || gecisVar(); };
  function modUygula(m) { sonModZaman = performance.now(); asilModSec(m); }
  if (yuzVar) {
    window.modSec = function (m) {
      if (window.yuzKilitli()) { bekleyenMod = m; return; }
      var simdi = performance.now();
      if (m !== window.mod && simdi - sonModZaman < KAL && simdi - sonDokunma > 400) { bekleyenMod = m; return; }
      bekleyenMod = null;
      return modUygula(m);
    };
    setInterval(function () {                                    // kilit acilinca bekleyeni uygula
      var k = window.yuzKilitli(), simdi = performance.now();
      if (k) { kilitliydi = true; return; }
      if (kilitliydi) { kilitliydi = false; kilitBitis = simdi; }
      if (!bekleyenMod) return;
      if (simdi - kilitBitis < 1500 || simdi - sonModZaman < KAL) return;
      var m = bekleyenMod; bekleyenMod = null;
      if (m !== window.mod) modUygula(m);
    }, 200);
  }
  function ruh(m) {
    if (!yuzVar || !window.MODLAR || !window.MODLAR[m]) return;
    if (olumVar()) return;                                       // olu yuz bozulmaz
    if (bizimMod === null) oncekiMod = window.mod;
    bizimMod = m;
    modUygula(m);
  }
  function ruhGeri() {
    if (!yuzVar) return;
    if (olumVar()) { bizimMod = null; oncekiMod = null; return; }
    // modem bu arada baska ruh hali sectiyse ona dokunma
    if (bizimMod !== null && window.mod === bizimMod) modUygula('normal');    // olaydan sonra sakin yuz
    else if (bizimMod === null) hedefSifirla();            // gecici kapak ayarlarini (ruzgarda kisilma) sifirla
    bizimMod = null; oncekiMod = null;
  }
  function hedefSifirla() {
    var M = (window.MODLAR && window.MODLAR[window.mod]) || {}, V = window.VARSAYILAN, h = window.hedef;
    if (!V || !h) return;
    for (var k in V) h[k] = (k in M) ? M[k] : V[k];
  }
  function kirp() { if (yuzVar) window.kirp = 0.16; }
  // Gozlerin ekrandaki yeri: tahmin edilmez, yuz gozu cizerken gercek konum ve boyut kaydedilir
  // (dik/yatay ekran, nefes, ziplama, titreme dahil).
  var sonGoz = {};
  if (yuzVar && typeof window.gozCiz === 'function') {
    var asilGozCiz = window.gozCiz;
    window.gozCiz = function (cx, cy, w, h, sol) {
      sonGoz[sol ? 'sol' : 'sag'] = { cx: cx, cy: cy, w: w, h: h };
      return asilGozCiz.apply(this, arguments);
    };
  }
  function gozler() {
    var P = window.p || { en: 1, boy: 1, sol: 1, sag: 1, ust: 0, ustSag: 0 };
    var ka = window.kirpAcik === undefined ? 1 : window.kirpAcik;
    function goz(sol) {
      var k = sonGoz[sol ? 'sol' : 'sag'], o = sol ? P.sol : P.sag, kap = P.ust + (sol ? 0 : P.ustSag);
      var cx, cy, w, h;
      if (k) { cx = k.cx; cy = k.cy; w = k.w * o; h = k.h * o; }
      else {                                   // yuz henuz cizilmediyse yuzun formuluyle
        var yatay = W >= H, gw = (yatay ? Math.min(W * 0.24, H * 0.5) : W * 0.33) * P.en, gh = (yatay ? H * 0.56 : W * 0.42) * P.boy;
        var ara = yatay ? gw / P.en * 0.78 : W * 0.21;
        cx = W / 2 + (sol ? -ara : ara); cy = yatay ? H / 2 : H * 0.45; w = gw * o; h = gh * o;
      }
      h = Math.max(3, h * ka);
      return { x: cx, y: cy, w: w, h: h, ust: cy - h / 2 + h * kapak(kap) };
    }
    return { sol: goz(true), sag: goz(false) };
  }
  function kapak(k) { return kenet(k, 0, 0.9); }
  // gozun yuvarlak koseli ust ve alt kenarinin x'teki yuksekligi
  function gozYaricap(goz) { return (window.p ? window.p.yuv : 0.28) * Math.min(goz.w, goz.h); }
  function kenarY(goz, x, alt) {
    var r0 = gozYaricap(goz), sol = goz.x - goz.w / 2, sag = goz.x + goz.w / 2, dx = 0;
    if (x < sol + r0) dx = sol + r0 - x; else if (x > sag - r0) dx = x - (sag - r0);
    dx = Math.min(dx, r0);
    var cukur = r0 - Math.sqrt(Math.max(0, r0 * r0 - dx * dx));
    return alt ? goz.y + goz.h / 2 - cukur : goz.y - goz.h / 2 + cukur;
  }

  // ------------------------------------------------------------ ses (yuzun piksel ses sistemiyle)
  function ses(f) {
    if (window.ac && window.sesAcik && typeof window.nota === 'function' && window.ac.state === 'running') {
      try { f(window.ac.currentTime + 0.02); } catch (e) { }
    }
  }
  function miyav() {
    ses(function (t) {
      window.nota(560, t, 0.14, 'triangle', 0.12, 860);
      window.nota(860, t + 0.14, 0.32, 'triangle', 0.1, 470);
    });
  }
  function civilti(n) {
    ses(function (t) {
      for (var i = 0; i < n; i++) {
        var f = rnd(2500, 3300);
        window.nota(f, t + i * 0.085, 0.05, 'triangle', 0.06, f + rnd(400, 900));
      }
    });
  }
  var ruzgarSes = null;
  function ruzgarBaslat(sure) {
    var ac = window.ac;
    if (!ac || !window.sesAcik || !window.anaSes || ac.state !== 'running') return;
    try {
      var n = Math.floor(ac.sampleRate * sure), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0), son = 0;
      for (var i = 0; i < n; i++) { son = son * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = son * 6; }  // yumusak (pembe) gurultu
      var src = ac.createBufferSource(), f = ac.createBiquadFilter(), k = ac.createGain(), t = ac.currentTime;
      src.buffer = b; f.type = 'bandpass'; f.Q.value = 0.7;
      f.frequency.setValueAtTime(300, t); f.frequency.linearRampToValueAtTime(900, t + sure * 0.4);
      f.frequency.linearRampToValueAtTime(350, t + sure);
      k.gain.setValueAtTime(0, t); k.gain.linearRampToValueAtTime(0.5, t + sure * 0.35);
      k.gain.linearRampToValueAtTime(0, t + sure);
      src.connect(f); f.connect(k); k.connect(window.anaSes); src.start(t);
      ruzgarSes = src;
    } catch (e) { }
  }

  // Surekli calan (dongu) gurultu sesi: seviyesi her karede ayarlanir, ses kapatilinca susar.
  function donguSes(uret, sure, filtre) {
    var ac = window.ac;
    if (!ac || !window.anaSes) return null;
    try {
      var n = Math.floor(ac.sampleRate * sure), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
      uret(d);
      var src = ac.createBufferSource(), k = ac.createGain();
      src.buffer = b; src.loop = true; k.gain.value = 0;
      var son = filtre ? filtre(ac, src) : src;
      son.connect(k); k.connect(window.anaSes); src.start();
      return {
        seviye: function (v) { try { k.gain.setTargetAtTime(window.sesAcik ? v : 0, ac.currentTime, 0.15); } catch (e) { } },
        dur: function () { try { src.stop(); } catch (e) { } }
      };
    } catch (e) { return null; }
  }

  // ------------------------------------------------------------ cizim yardimcilari
  function elips(x, y, rx, ry, a) { g.beginPath(); g.ellipse(x, y, rx, ry, a || 0, 0, TAU); g.fill(); }
  function cizgi(pts, lw) {
    g.lineWidth = lw; g.beginPath(); g.moveTo(pts[0], pts[1]);
    for (var i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.stroke();
  }
  // iki parcali bacak: kalca (hx,hy), ayak (fx,fy), eklem geriye doner
  function eklem(hx, hy, fx, fy, L1, L2) {
    var dx = fx - hx, dy = fy - hy, d = Math.min(Math.sqrt(dx * dx + dy * dy), L1 + L2 - 0.01);
    var a = Math.acos(kenet((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), b = Math.atan2(dy, dx) + a;
    return [hx + Math.cos(b) * L1, hy + Math.sin(b) * L1];
  }
  function kalpYol(x, y, s) {
    g.beginPath(); g.moveTo(x, y + s * 0.35);
    g.bezierCurveTo(x - s * 0.9, y - s * 0.25, x - s * 0.45, y - s * 0.85, x, y - s * 0.35);
    g.bezierCurveTo(x + s * 0.45, y - s * 0.85, x + s * 0.9, y - s * 0.25, x, y + s * 0.35);
  }
  function kalp(x, y, s) { kalpYol(x, y, s); g.fill(); }

  // ============================================================ KEDI
  // Ekranin altindan yurur; ortalarda durup yuze bakar, miyavlar, kalpler cikar; sonra yoluna devam eder.
  var KEDI = { govde: '#ec9a52', golge: '#b86a2f', serit: '#c4702f', acik: '#f8d2a6', kulak: '#f2a7a0', goz: '#22e6ff' };
  function Kedi() {
    var yon = Math.random() < 0.5 ? 1 : -1, sc = H * 0.0021;
    var k = {
      ad: 'kedi', yon: yon, sc: sc, x: yon > 0 ? -130 * sc : W + 130 * sc, faz: 0, kuyruk: rnd(0, 6),
      durum: 'yuru', durX: W * rnd(0.38, 0.62), durT: 0, bas: 0, basHedef: 0, kirpT: 2, kirpa: 1, kalpler: [],
      hiz: H * 0.2, kac: false, adim: 0
    };
    k.kacir = function () { if (!k.kac) { k.kac = true; k.durum = 'yuru'; k.basHedef = 0; ruh('saskin'); } };
    k.guncelle = function (dt) {
      k.kuyruk += dt * (k.durum === 'dur' ? 2.2 : 1.4);
      var v = k.kac ? k.hiz * 4 : k.hiz, A = 16 * k.sc;
      if (k.durum === 'yuru') {
        k.x += k.yon * v * dt;
        k.faz += dt * v / A * 0.95;
        k.adim = Math.min(1, k.adim + dt * 3);
        if (!k.kac && k.durT === 0 && (k.yon > 0 ? k.x >= k.durX : k.x <= k.durX)) { k.durum = 'dur'; k.durT = 0.0001; }
      } else {                                   // durdu: bacaklar yavasca toplanir, bas yuze doner
        k.durT += dt;
        k.adim = Math.max(0, k.adim - dt * 3);
        k.faz += dt * 4 * k.adim;
        k.basHedef = k.durT > 0.4 ? 1 : 0;
        if (k.durT > 0.9 && !k.miyav) { k.miyav = true; miyav(); ruh('ask'); }
        if (k.durT > 1.0 && k.durT < 3.4 && Math.random() < dt * 2.2)
          k.kalpler.push({ x: k.x + k.yon * 56 * k.sc, y: H - 100 * k.sc, t: 0, s: rnd(0.7, 1.1) });
        if (k.durT > 4.2) { k.durum = 'yuru'; k.basHedef = 0; ruhGeri(); }
      }
      k.bas += (k.basHedef - k.bas) * Math.min(1, dt * 5);
      k.kirpT -= dt;
      if (k.kirpT < 0) { k.kirpT = rnd(1.5, 4); k.kirpa = 0; }
      k.kirpa = Math.min(1, k.kirpa + dt * 7);
      for (var i = k.kalpler.length - 1; i >= 0; i--) {
        var h = k.kalpler[i]; h.t += dt; h.y -= dt * H * 0.12; h.x += Math.sin(h.t * 4) * 0.4;
        if (h.t > 1.8) k.kalpler.splice(i, 1);
      }
      // gozler kediye bakar
      bak(k.x + k.yon * 40 * k.sc, H - 60 * k.sc, 0.3);
      return k.yon > 0 ? k.x > W + 140 * k.sc : k.x < -140 * k.sc;
    };
    k.ciz = function () {
      var s = k.sc;
      g.save();
      g.translate(k.x, H + 2);
      g.scale(s * k.yon, s);
      var yuru = k.adim, u = k.faz, bob = Math.sin(u * 2) * 1.3 * yuru;
      // bacaklar: yan sirali yuruyus (sol arka, sol on, sag arka, sag on)
      var BACAK = [
        { ax: -30, ay: -44, faz: Math.PI, uzak: true, on: false },
        { ax: 30, ay: -46, faz: Math.PI * 1.5, uzak: true, on: true },
        { ax: -30, ay: -44, faz: 0, uzak: false, on: false },
        { ax: 30, ay: -46, faz: Math.PI * 0.5, uzak: false, on: true }
      ];
      function bacak(b) {
        var a = u + b.faz, fx = b.ax + (b.on ? 4 : -2) + 15 * Math.sin(a) * yuru, fy = -Math.max(0, Math.cos(a)) * 8 * yuru;
        var hy = b.ay + bob, L = b.on ? 23 : 25, d = eklem(b.ax, hy, fx, fy, L, L);
        g.strokeStyle = g.fillStyle = b.uzak ? KEDI.golge : KEDI.govde;
        g.lineCap = 'round'; g.lineJoin = 'round';
        cizgi([b.ax, hy, d[0], d[1]], b.on ? 11 : 15);
        cizgi([d[0], d[1], fx, fy - 3], 8.5);
        elips(fx + 2.5, fy - 3, 6.5, 3.8);
      }
      bacak(BACAK[0]); bacak(BACAK[1]);
      // kuyruk (govdenin arkasinda)
      var ks = Math.sin(k.kuyruk), kc = Math.cos(k.kuyruk * 0.7);
      g.strokeStyle = KEDI.govde; g.lineCap = 'round';
      g.lineWidth = 9;
      g.beginPath(); g.moveTo(-40, -56 + bob);
      g.bezierCurveTo(-66, -60 + bob, -82 + ks * 6, -88 + bob, -70 + ks * 14, -112 + kc * 5 + bob);
      g.stroke();
      // kuyruk ucu koyu
      g.strokeStyle = KEDI.serit; g.lineWidth = 8;
      g.beginPath(); g.moveTo(-74 + ks * 9, -100 + kc * 3 + bob);
      g.quadraticCurveTo(-73 + ks * 12, -107 + kc * 4 + bob, -70 + ks * 14, -112 + kc * 5 + bob); g.stroke();
      // govde
      g.fillStyle = KEDI.govde;
      elips(-2, -52 + bob, 44, 19);
      elips(-28, -50 + bob, 20, 21);
      elips(28, -54 + bob, 19, 20);
      // karin (acik renk)
      g.fillStyle = KEDI.acik; g.globalAlpha = 0.55;
      elips(8, -39 + bob, 26, 7);
      g.globalAlpha = 1;
      // seritler
      g.save();
      g.beginPath(); g.ellipse(-2, -52 + bob, 44, 19, 0, 0, TAU); g.ellipse(-28, -50 + bob, 20, 21, 0, 0, TAU); g.clip();
      g.strokeStyle = KEDI.serit; g.lineWidth = 4.5; g.lineCap = 'round';
      for (var i = 0; i < 5; i++) {
        var sx = -36 + i * 14;
        g.beginPath(); g.moveTo(sx - 4, -72 + bob); g.quadraticCurveTo(sx + 4, -60 + bob, sx - 1, -50 + bob); g.stroke();
      }
      g.restore();
      bacak(BACAK[2]); bacak(BACAK[3]);
      // bas: boyundan doner; durunca yukari (yuze) bakar
      var B = k.bas;
      g.save();
      g.translate(40, -62 + bob);
      g.rotate(-0.42 * B + Math.sin(k.kuyruk * 0.5) * 0.04);
      g.fillStyle = KEDI.govde;
      elips(4, -6, 12, 13, -0.5);                        // boyun
      g.translate(15, -17);
      // kulaklar
      g.fillStyle = KEDI.golge;
      g.beginPath(); g.moveTo(-14, -7); g.lineTo(-12 + B * 2, -30); g.lineTo(-1, -14); g.closePath(); g.fill();
      g.fillStyle = KEDI.govde;
      g.beginPath(); g.moveTo(1, -15); g.lineTo(9 - B * 3, -31); g.lineTo(15, -7); g.closePath(); g.fill();
      g.fillStyle = KEDI.kulak;
      g.beginPath(); g.moveTo(4, -15); g.lineTo(9 - B * 3, -26); g.lineTo(12, -10); g.closePath(); g.fill();
      // kafa
      g.fillStyle = KEDI.govde;
      elips(0, 0, 18, 15.5);
      g.fillStyle = KEDI.serit;
      elips(-3, -12, 2.2, 3.5, 0.2); elips(3, -12.5, 2.2, 3.5, -0.2);
      // agiz cevresi
      g.fillStyle = KEDI.acik;
      elips(12 - B * 6, 5, 8.5, 6.5);
      g.fillStyle = '#e87b8a';
      g.beginPath(); g.moveTo(18 - B * 7, 0); g.lineTo(22 - B * 7, 0); g.lineTo(20 - B * 7, 3); g.closePath(); g.fill();
      // gozler (yuzun rengiyle parlar); bakinca iki goz gorunur
      var kp = k.kirpa < 1 ? Math.abs(k.kirpa * 2 - 1) : 1;
      g.fillStyle = KEDI.goz; g.shadowColor = KEDI.goz; g.shadowBlur = 6;
      elips(8 - B * 5, -3, 3.6, 4.4 * kp);
      if (B > 0.05) { g.globalAlpha = B; elips(-6, -3, 3.4, 4.2 * kp); g.globalAlpha = 1; }
      g.shadowBlur = 0;
      g.fillStyle = '#07161a';
      elips(8.6 - B * 5, -3, 1.2, 3.3 * kp);
      if (B > 0.05) { g.globalAlpha = B; elips(-5.4, -3, 1.1, 3.1 * kp); g.globalAlpha = 1; }
      // biyiklar
      g.strokeStyle = 'rgba(255,240,225,0.75)'; g.lineWidth = 0.9;
      for (var j = -1; j <= 1; j++) {
        g.beginPath(); g.moveTo(16 - B * 6, 5); g.lineTo(34 - B * 6, 2 + j * 4.5); g.stroke();
        if (B > 0.3) { g.beginPath(); g.moveTo(4, 5); g.lineTo(-14, 2 + j * 4.5); g.stroke(); }
      }
      g.restore();
      g.restore();
      // kalpler
      g.fillStyle = '#ff5c8a'; g.shadowColor = '#ff5c8a'; g.shadowBlur = 8;
      for (var m = 0; m < k.kalpler.length; m++) {
        var h = k.kalpler[m];
        g.globalAlpha = Math.max(0, 1 - h.t / 1.8);
        kalp(h.x, h.y, H * 0.035 * h.s * Math.min(1, h.t * 4));
      }
      g.globalAlpha = 1; g.shadowBlur = 0;
    };
    return k;
  }

  // ============================================================ KUS
  // Kenardan ucar, gozlerden birinin ustune konar; gozu kisilir, kus zipiz, gagalar, civildar ve ucar.
  var KUS = { sirt: '#9b7656', koyu: '#6e523b', gogus: '#f07f3c', karin: '#f3e4d0', gaga: '#f4c14f', bacak: '#d4ad86' };
  function Kus() {
    var sagaKon = true, gel = Math.random() < 0.5 ? -1 : 1;     // hep sag goze konar (meraklida kisilan goz o); -1: soldan gelir
    var sc = H * 0.0021;
    var b = {
      ad: 'kus', sc: sc, durum: 'gel', t: 0, x: gel < 0 ? -40 * sc : W + 40 * sc, y: H * rnd(0.08, 0.2),
      bx0: 0, by0: 0, kanat: 0, yon: gel < 0 ? 1 : -1, sagaKon: sagaKon, egil: 0, zipla: 0, konT: 0, olay: 0,
      gitYon: Math.random() < 0.5 ? -1 : 1, kac: false
    };
    b.bx0 = b.x; b.by0 = b.y;
    b.kacir = function () { if (b.durum !== 'git') { b.durum = 'git'; b.t = 0; b.bx0 = b.x; b.by0 = b.y; civilti(3); ruh('saskin'); } };
    function konmaYeri() {
      var G = gozler(), goz = b.sagaKon ? G.sag : G.sol;
      return { x: goz.x + (b.sagaKon ? goz.w * 0.12 : -goz.w * 0.12), y: goz.ust };
    }
    b.guncelle = function (dt) {
      b.t += dt;
      var hedefK = konmaYeri();
      if (b.durum === 'gel') {
        var T = 2.6, q = yumusak(b.t / T);
        // yay gibi bir yol: once yuksel, sonra suzulerek kon
        var cx = (b.bx0 + hedefK.x) / 2, cy = Math.min(b.by0, hedefK.y) - H * 0.12;
        var x1 = b.bx0 + (cx - b.bx0) * q, y1 = b.by0 + (cy - b.by0) * q;
        var x2 = cx + (hedefK.x - cx) * q, y2 = cy + (hedefK.y - cy) * q;
        b.x = x1 + (x2 - x1) * q; b.y = y1 + (y2 - y1) * q;
        b.yon = hedefK.x >= b.x ? 1 : -1;
        b.kanat += dt * (q < 0.75 ? 26 : 9);
        b.suzul = q > 0.75 ? Math.min(1, (q - 0.75) * 6) : 0;
        if (b.t >= T) { b.durum = 'kon'; b.t = 0; civilti(2); ruh('merakli'); }
      } else if (b.durum === 'kon') {
        b.x = hedefK.x; b.y = hedefK.y;
        b.suzul = 0;
        // kisa davranislar: zipla, gagala, etrafa bak
        b.olay -= dt;
        if (b.olay <= 0) {
          var r = Math.random();
          if (r < 0.35) { b.zipT = 0.0001; }
          else if (r < 0.7) { b.gagaT = 0.0001; }
          else { b.yon = -b.yon; }
          b.olay = rnd(0.7, 1.4);
        }
        if (b.zipT) { b.zipT += dt; b.zipla = Math.sin(Math.min(1, b.zipT / 0.28) * Math.PI) * 7; if (b.zipT > 0.28) { b.zipT = 0; b.zipla = 0; } }
        if (b.gagaT) {
          b.gagaT += dt;
          b.egil = Math.sin(Math.min(1, b.gagaT / 0.5) * Math.PI * 2) > 0 ? Math.sin(b.gagaT / 0.5 * Math.PI * 2) : 0;
          if (b.gagaT > 0.12 && !b.gagaVurdu) { b.gagaVurdu = true; kirp(); civilti(1); }
          if (b.gagaT > 0.5) { b.gagaT = 0; b.egil = 0; b.gagaVurdu = false; }
        }
        if (b.t > rnd(4.5, 5.5) || b.t > 5.5) { b.durum = 'git'; b.t = 0; b.bx0 = b.x; b.by0 = b.y; civilti(3); ruhGeri(); }
      } else {
        var q2 = b.t / 1.8;
        b.yon = b.gitYon;
        b.x = b.bx0 + b.gitYon * W * 0.75 * q2 * q2 + b.gitYon * W * 0.15 * q2;
        b.y = b.by0 - H * 0.55 * Math.sin(Math.min(1, q2) * Math.PI / 2) - H * 0.2 * q2 * q2;
        b.kanat += dt * 28; b.suzul = 0; b.egil = 0; b.zipla = 0;
        if (b.t > 2.2) return true;
      }
      bak(b.x, b.y - 10 * b.sc, 0.3);
      return false;
    };
    b.ciz = function () {
      var s = b.sc, uc = b.durum !== 'kon';
      g.save();
      g.translate(b.x, b.y - b.zipla * s);
      g.scale(s * b.yon, s);
      g.rotate(b.egil * 0.5 + (uc ? -0.12 : 0));
      // ayaklar (konunca)
      if (!uc || b.suzul > 0.5) {
        g.strokeStyle = KUS.bacak; g.lineWidth = 1.6; g.lineCap = 'round';
        cizgi([-1, -8, -3, 0, -7, 0], 1.6); cizgi([-3, 0, 1, 0], 1.6);
        cizgi([4, -8, 3, 0, -1, 0], 1.6); cizgi([3, 0, 7, 0], 1.6);
      }
      g.translate(0, -17);
      // kuyruk
      g.fillStyle = KUS.koyu;
      g.beginPath(); g.moveTo(-12, -2); g.lineTo(-29, -9 - (uc ? 0 : 3)); g.lineTo(-28, -2); g.lineTo(-12, 3); g.closePath(); g.fill();
      // uzak kanat (ucarken)
      var ka = Math.sin(b.kanat), acikK = uc ? (b.suzul ? 0.35 : ka) : 0;
      if (uc) kanat(acikK, true);
      // govde
      g.fillStyle = KUS.sirt; elips(0, 0, 16, 11, -0.18);
      g.fillStyle = KUS.karin; elips(4, 6, 10, 5.5, -0.1);
      g.fillStyle = KUS.gogus; elips(8, 2, 9.5, 8, -0.2);
      // bas
      g.fillStyle = KUS.sirt; elips(13, -9, 8.5, 8);
      g.fillStyle = KUS.gogus; elips(16.5, -5.5, 5, 4.6);
      g.fillStyle = KUS.gaga;
      g.beginPath(); g.moveTo(20.5, -10); g.lineTo(28, -8.2); g.lineTo(20.5, -6.4); g.closePath(); g.fill();
      g.fillStyle = '#0b0b0b'; elips(16.5, -11, 1.9, 2.1);
      g.fillStyle = '#ffffff'; elips(17.1, -11.7, 0.6, 0.6);
      // yakin kanat
      if (uc) kanat(acikK, false);
      else {
        g.fillStyle = KUS.koyu; elips(-3, -1, 12, 6.5, -0.15);
        g.strokeStyle = 'rgba(255,235,210,0.35)'; g.lineWidth = 0.8;
        for (var i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-12 + i * 4, 1 + i); g.lineTo(2 + i * 2, -2 + i); g.stroke(); }
      }
      g.restore();
    };
    function kanat(a, uzak) {
      // kanat yukari-asagi carpar; yatay eksende bukulerek 3B gibi gorunur
      g.save();
      g.translate(-1, -4);
      g.scale(1, uzak ? a * 0.8 : a);
      g.fillStyle = uzak ? KUS.koyu : KUS.sirt;
      g.beginPath(); g.moveTo(-8, 0); g.quadraticCurveTo(-4, -16, 6, -30);
      g.lineTo(9, -26); g.lineTo(10, -20); g.quadraticCurveTo(10, -6, 8, 0); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,235,210,0.3)'; g.lineWidth = 0.9;
      for (var i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-2 + i * 3, -2); g.lineTo(2 + i * 2.6, -24 + i * 4); g.stroke(); }
      g.restore();
    }
    return b;
  }

  // ============================================================ RUZGAR
  // Ince ruzgar cizgileri, savrulan sonbahar yapraklari; gozler kisilir. Bir yaprak goze yapisir.
  var YAPRAK_RENK = ['#e8742c', '#f2a93b', '#c9452c', '#e3c44a', '#9bb648', '#d95b2a'];
  function Ruzgar() {
    var r = { ad: 'ruzgar', t: 0, yon: Math.random() < 0.5 ? 1 : -1, sure: 9, yapraklar: [], cizgiler: [], dogan: 0, kac: false };
    var N = 16;
    for (var i = 0; i < 11; i++) r.cizgiler.push({ y: rnd(0.08, 0.92), x: rnd(-0.6, 0.4), v: rnd(1.1, 1.8), L: rnd(0.12, 0.25), f: rnd(0, 6) });
    r.kacir = function () { };
    ruzgarBaslat(r.sure);
    ruh('normal');
    function guc(t) { return yumusak(t / 1.2) * (1 - yumusak((t - (r.sure - 2.2)) / 2.2)); }
    function yaprakYap(yapis) {
      var L = H * rnd(0.024, 0.04);
      return {
        x: r.yon > 0 ? -L * 2 - rnd(0, W * 0.05) : W + L * 2 + rnd(0, W * 0.05), y: H * rnd(0.05, 0.9),
        vx: 0, vy: rnd(-20, 20), don: rnd(0, 6), vd: rnd(-3, 3), cev: rnd(0, 6), vc: rnd(3, 7), L: L,
        renk: YAPRAK_RENK[Math.floor(Math.random() * YAPRAK_RENK.length)], tip: Math.random() < 0.45 ? 1 : 0,
        f: rnd(0, 6), agir: rnd(0.75, 1.25), yapis: yapis, yapisT: 0
      };
    }
    r.guncelle = function (dt) {
      r.t += dt;
      var G = guc(r.t);
      // yapraklar ruzgarla birlikte gelir
      var beklenen = Math.floor(N * kenet(r.t / 5.5, 0, 1));          // yapraklar 5,5 sn boyunca gelir
      while (r.dogan < beklenen) { r.yapraklar.push(yaprakYap(r.dogan === 5)); r.dogan++; }
      var gz = gozler(), hedefGoz = r.yon > 0 ? gz.sol : gz.sag;
      for (var i = r.yapraklar.length - 1; i >= 0; i--) {
        var y = r.yapraklar[i];
        if (y.yapisT > 0 && y.yapisT < 1.8) {        // goze yapisti
          y.yapisT += dt;
          y.x = hedefGoz.x + y.ox; y.y = hedefGoz.y + y.oy;
          y.don = y.donY + Math.sin(y.yapisT * 22) * 0.12 * (1 - y.yapisT / 1.8);
          if (Math.random() < dt * 4) kirp();
          if (y.yapisT >= 1.8) { y.vx = r.yon * H * 2; y.vy = -H * 0.3; ruhGeri(); }
          continue;
        }
        var hedefV = r.yon * H * (0.5 + 0.3 * Math.sin(r.t * 1.7 + y.f)) * Math.max(G, 0.2) / y.agir;   // ekrani ~2-3 sn'de gecer
        y.vx += (hedefV - y.vx) * Math.min(1, dt * 2.2);
        y.vy += (H * 0.09 * Math.sin(r.t * 3 + y.f) + H * 0.05 - y.vy * 0.8) * dt * 3;
        y.x += y.vx * dt; y.y += y.vy * dt;
        y.don += y.vd * dt * (0.5 + G); y.cev += y.vc * dt * (0.4 + G);
        // isaretli yaprak gozun onunden gecerken yapisir
        if (y.yapis && y.yapisT === 0 && Math.abs(y.x - hedefGoz.x) < hedefGoz.w * 0.25 && Math.abs(y.y - hedefGoz.y) < hedefGoz.h * 0.4) {
          y.yapisT = 0.0001; y.ox = y.x - hedefGoz.x; y.oy = y.y - hedefGoz.y; y.donY = y.don; y.cev = 0; y.vc = 0;
          ruh('saskin');
        }
        // yapisacak yaprak gozun hizasina dogru suzulsun
        if (y.yapis && y.yapisT === 0) y.vy += (hedefGoz.y - y.y) * dt * 2.5;
        if ((r.yon > 0 && y.x > W + y.L * 3) || (r.yon < 0 && y.x < -y.L * 3) || y.y > H + y.L * 3) r.yapraklar.splice(i, 1);
      }
      for (var j = 0; j < r.cizgiler.length; j++) {
        var c = r.cizgiler[j]; c.x += c.v * dt * (0.4 + G);
        if (c.x > 1.3) { c.x = -0.3 - rnd(0, 0.3); c.y = rnd(0.08, 0.92); }
      }
      // gozler: ruzgara karsi kisilir, yapraklari izler
      if (yuzVar && window.hedef) {
        var yapisan = false;
        for (var m = 0; m < r.yapraklar.length; m++) if (r.yapraklar[m].yapisT > 0 && r.yapraklar[m].yapisT < 1.8) yapisan = true;
        if (!yapisan && bizimMod === null) window.hedef.ust = Math.max(window.hedef.ust, 0.16 * G);
        var izle = null;
        for (var n = 0; n < r.yapraklar.length; n++) { var yy = r.yapraklar[n]; if (yy.x > 0 && yy.x < W) { izle = yy; break; } }
        if (izle) bak(izle.x, izle.y, 0.3);
      }
      var bitti = r.t > r.sure && r.yapraklar.length === 0;
      if (bitti) ruhGeri();
      return bitti || r.t > r.sure + 6;
    };
    r.ciz = function () {
      var G = guc(r.t);
      // ruzgar cizgileri
      g.lineCap = 'round';
      for (var j = 0; j < r.cizgiler.length; j++) {
        var c = r.cizgiler[j], x0 = (r.yon > 0 ? c.x : 1 - c.x) * W, L = c.L * W * r.yon, y0 = c.y * H;
        var grad = g.createLinearGradient(x0, 0, x0 + L, 0);
        grad.addColorStop(0, 'rgba(210,240,255,0)'); grad.addColorStop(0.6, 'rgba(210,240,255,' + (0.22 * G) + ')');
        grad.addColorStop(1, 'rgba(210,240,255,0)');
        g.strokeStyle = grad; g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(x0, y0);
        g.bezierCurveTo(x0 + L * 0.33, y0 - H * 0.03 * Math.sin(r.t * 2 + c.f), x0 + L * 0.66, y0 + H * 0.03 * Math.sin(r.t * 2.3 + c.f),
          x0 + L, y0 + H * 0.01 * Math.sin(c.f));
        g.stroke();
      }
      for (var i = 0; i < r.yapraklar.length; i++) yaprakCiz(r.yapraklar[i]);
    };
    function yaprakCiz(y) {
      var L = y.L, on = Math.cos(y.cev);
      g.save();
      g.translate(y.x, y.y);
      g.rotate(y.don);
      g.scale(Math.abs(on) < 0.12 ? (on < 0 ? -0.12 : 0.12) : on, 1);   // yaprak kendi ekseninde doner (3B)
      g.beginPath();
      if (y.tip === 0) {                          // badem yaprak
        g.moveTo(0, -L);
        g.bezierCurveTo(L * 0.62, -L * 0.55, L * 0.52, L * 0.5, 0, L);
        g.bezierCurveTo(-L * 0.52, L * 0.5, -L * 0.62, -L * 0.55, 0, -L);
      } else {                                    // akcaagac benzeri, 5 dilimli
        for (var k = 0; k <= 60; k++) {
          var a = -Math.PI / 2 + k / 60 * TAU, rr = L * (0.55 + 0.45 * Math.pow(Math.abs(Math.cos(a * 2.5 + Math.PI * 1.25)), 0.7));
          if (Math.sin(a) > 0.75) rr *= 0.55;     // sap tarafi
          var px = Math.cos(a) * rr, py = Math.sin(a) * rr;
          if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.closePath();
      }
      g.fillStyle = y.renk; g.fill();
      if (on < 0) { g.fillStyle = 'rgba(0,0,0,0.28)'; g.fill(); }       // arka yuzu biraz koyu
      g.strokeStyle = 'rgba(80,30,10,0.45)'; g.lineWidth = Math.max(0.8, L * 0.06);
      g.beginPath(); g.moveTo(0, -L * 0.8); g.lineTo(0, L * 1.25); g.stroke();       // orta damar + sap
      g.lineWidth = Math.max(0.5, L * 0.035);
      for (var s = -1; s <= 1; s += 2) for (var m = 0; m < 3; m++) {
        var yy = -L * 0.45 + m * L * 0.38;
        g.beginPath(); g.moveTo(0, yy + L * 0.12); g.lineTo(s * L * 0.38, yy - L * 0.1); g.stroke();
      }
      g.restore();
    }
    return r;
  }


  // ============================================================ YAGMUR + SILECEK
  // Hafif cisenti; damlalar gozlerin ustunde birikir, buyuyenler asagi kayar.
  // Sonra eski arabalardaki gibi her gozun altindan bir silecek cikar, saga sola calisip temizler.
  // Gozun gercekten gorunen kismina kirp: yuvarlak koseli govde, ust kapagin alti, gulen gozdeki siyah yay haric.
  function gorunurKirp(goz) {
    var x = goz.x - goz.w / 2, y0 = goz.y - goz.h / 2, P = window.p || {};
    if (P.kalp > 0.5) {                                        // kalp gozler: kalbin icine kirp
      var ka = window.kirpAcik === undefined ? 1 : window.kirpAcik, ks = goz.w * 0.75 * Math.max(ka, 0.15);
      kalpYol(goz.x, goz.y, ks); g.clip();
      return;
    }
    rrYol(x, y0, goz.w, goz.h, gozYaricap(goz)); g.clip();
    g.beginPath(); g.rect(x - 2, goz.ust, goz.w + 4, goz.h + 4); g.clip();
    if (P.alt > 0.01) {
      var ry = goz.h * 0.7, alt = goz.y + goz.h / 2;
      g.beginPath(); g.rect(x - 10, y0 - 10, goz.w + 20, goz.h + 20);
      g.ellipse(goz.x, alt + ry - goz.h * P.alt, goz.w * 0.85, ry, 0, 0, TAU);
      g.clip('evenodd');
    }
  }
  function rrYol(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  // kalici: hava modu. Yagmur dinmez, silecek arada bir (20-35 sn) gelir; bitir() istenince son silme + parilti.
  function Yagmur(kalici) {
    var y = { ad: 'yagmur', kalici: !!kalici, t: 0, cizgiler: [], damla: { sol: [], sag: [] }, sicrama: [], egim: rnd(-0.18, 0.18),
              silT: -1, silQ: { sol: 0, sag: 0 }, su: { sol: 0, sag: 0 }, parlaT: 0, silBoy: 0, temiz: false, kac: false };
    var SIL_BAS = 5, SIL_SURE = 5.4, TUR = 3, YAG_SON = SIL_BAS + 3.6;   // silecek 3 kez inip cikar; yagmur silerken diner
    var bitis = kalici ? null : YAG_SON;                       // yagmurun dinecegi an (kalicida bitir() ile belli olur)
    var sonrakiSil = kalici ? rnd(15, 25) : SIL_BAS, sonSilme = !kalici, buSilmeSon = false;
    y.bitir = function () {
      if (bitis !== null) return;
      bitis = y.t + 3.6; sonSilme = true;
      if (y.silT < 0) sonrakiSil = y.t;                        // hemen son silme
      else if (!buSilmeSon) sonrakiSil = y.t;                  // suren ara silme bitince son silme gelir
    };
    if (!kalici) ruh('normal');                                // yagmur sakin bir yuzle baslar
    for (var i = 0; i < 140; i++) y.cizgiler.push({ x: rnd(-0.1, 1.1), y: rnd(-1, 1), v: rnd(1.3, 1.9), L: rnd(0.025, 0.05), a: rnd(0.18, 0.4) });
    y.kacir = function () { if (y.silT < 0) sonrakiSil = y.t; };   // dokununca silecekler hemen calisir
    var yagisSes = donguSes(function (d) {
      for (var i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.002 ? 1 : 0.25);   // hisirti + tek tuk damla
    }, 3, function (ac, src) { var f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2500; src.connect(f); return f; });
    y.temizle = function () { if (yagisSes) yagisSes.dur(); havaTutuyor = false; };
    function yogunluk(t) { return yumusak(t / 1.5) * (bitis === null ? 1 : 1 - yumusak((t - (bitis - 2)) / 2)); }
    function silecekSesi() {
      ses(function (t) {
        window.nota(95, t, SIL_SURE / TUR / 2 * 0.9, 'sawtooth', 0.035, 110);       // motor vizlamasi
        window.nota(1650, t + 0.05, 0.07, 'triangle', 0.025, 1350);                  // lastik gicirtisi
      });
    }
    y.guncelle = function (dt) {
      y.t += dt;
      var Y = yogunluk(y.t), G = gozler();
      if (yagisSes) yagisSes.seviye(0.06 * Y);
      // yagmur cizgileri
      for (var i = 0; i < y.cizgiler.length; i++) {
        var c = y.cizgiler[i];
        c.y += c.v * dt; c.x += c.v * dt * y.egim;
        if (c.y > 1.05) {
          if (Math.random() < 0.25 * Y) y.sicrama.push({ x: c.x * W, t: 0 });
          c.y = rnd(-0.3, -0.05); c.x = rnd(-0.1, 1.1);
        }
      }
      for (var s2 = y.sicrama.length - 1; s2 >= 0; s2--) { y.sicrama[s2].t += dt; if (y.sicrama[s2].t > (y.sicrama[s2].dus ? 1.2 : 0.35)) y.sicrama.splice(s2, 1); }
      // gozlere damla duser (gozun icinde, goze gore konumla: goz kayinca damla da kayar)
      ['sol', 'sag'].forEach(function (k) {
        var liste = y.damla[k];
        if (!y.temiz && Math.random() < dt * (y.silT < 0 ? 9 : 5) * Y && liste.length < 70) {   // silerken de cisenti surer
          var r = rnd(0.012, 0.03) * (Math.random() < 0.15 ? 1.7 : 1);
          liste.push({ u: rnd(-0.45, 0.45), v: rnd(-0.46, 0.4), r: r, b: 0, kay: 0, iz: [] });
          if (Math.random() < 0.08 && y.silT < 0) kirp();
        }
        for (var j = liste.length - 1; j >= 0; j--) {
          var d = liste[j];
          d.b = Math.min(1, d.b + dt * 9);                    // dusunce kisa bir buyume
          if (d.r > 0.032 && d.v < 0.47) {                    // buyuk damla asagi kayar, iz birakir
            d.kay = Math.min(0.22, d.kay + dt * 0.25);
            d.v += d.kay * dt; d.u += Math.sin(y.t * 3 + j) * dt * 0.01;
            if (Math.random() < dt * 14) d.iz.push({ u: d.u, v: d.v, a: 1, r: d.r * 0.4 });
            for (var m = 0; m < liste.length; m++) {          // yolundaki kucuk damlalari yutar
              var o = liste[m];
              if (o !== d && !o.yut && Math.abs(o.u - d.u) < d.r * 1.3 && Math.abs(o.v - d.v) < d.r * 1.3) { o.yut = true; d.r = Math.min(0.05, d.r + o.r * 0.3); }
            }
          }
          for (var q = d.iz.length - 1; q >= 0; q--) { d.iz[q].a -= dt * 0.35; if (d.iz[q].a <= 0) d.iz.splice(q, 1); }
          if (d.sol !== undefined) { d.sol -= dt * 1.6; d.v += dt * 0.12; }
          if (d.yut || d.v > 0.52 || d.sol <= 0) liste.splice(j, 1);
        }
      });
      // silecekler
      if (y.silT < 0 && y.t >= sonrakiSil && (sonSilme || (!olumVar() && !aktif))) { y.silT = 0; buSilmeSon = sonSilme; havaTutuyor = y.kalici; }
      if (y.silT >= 0) {
        if (yuzVar && !y.temiz) window.kirpT = 3;      // silinirken gozler kirpmasin, sakin dursun
        var onceki = y.silT;
        y.silT += dt;
        y.silBoy = yumusak(y.silT / 0.45) * (1 - yumusak((y.silT - 0.45 - SIL_SURE) / 0.45));   // asagidan uzanir, sonra geri iner
        var calis = kenet((y.silT - 0.45) / SIL_SURE, 0, 1);
        var q = 0.5 - 0.5 * Math.cos(calis * TUR * TAU);         // 0: gozun ustu, 1: alti (asagi-yukari gidip gelir)
        var oncekiCalis = kenet((onceki - 0.45) / SIL_SURE, 0, 1), oncekiQ = 0.5 - 0.5 * Math.cos(oncekiCalis * TUR * TAU);
        if (Math.floor(calis * TUR * 2) !== Math.floor(oncekiCalis * TUR * 2) && calis < 1) silecekSesi();
        if (onceki < 0.45 && y.silT >= 0.45) silecekSesi();
        var altaVardi = oncekiQ < 0.97 && q >= 0.97;
        ['sol', 'sag'].forEach(function (k) {
          var goz = G[k];
          y.silQ[k] = q;
          if (y.silBoy < 0.95) return;
          var v0 = Math.min(oncekiQ, q) - 0.5 - 0.03, v1 = Math.max(oncekiQ, q) - 0.5 + 0.03, topla = 0;
          y.damla[k] = y.damla[k].filter(function (d) {
            if (d.v >= v0 && d.v <= v1) { topla += d.r; return false; }
            return true;
          });
          y.damla[k].forEach(function (d) { d.iz = d.iz.filter(function (z) { return !(z.v >= v0 && z.v <= v1); }); });
          y.su[k] += topla;
          // asagi indiginde toplanan su gozun altindan damlar
          if (altaVardi && y.su[k] > 0) {
            var n = Math.min(7, 2 + Math.round(y.su[k] * 60));
            for (var j = 0; j < n; j++) y.sicrama.push({ goz: true, x: goz.x + rnd(-0.42, 0.42) * goz.w, yy: kenarY(goz, goz.x, true), t: rnd(-0.25, 0), vx: rnd(-0.15, 0.15) * H, dus: true });
            y.su[k] = 0;
          }
        });
        if (!buSilmeSon && y.silT > SIL_SURE + 0.95) {         // ara silme bitti: yagmur surer, sonraki silme bekler
          y.silT = -1; y.silBoy = 0; havaTutuyor = false;
          sonrakiSil = sonSilme ? y.t : y.t + rnd(20, 35);
        }
        if (buSilmeSon && y.silT > SIL_SURE + 0.9 && !y.temiz) {
          y.temiz = true; y.parlaT = 0; ruh('mutlu');
          ['sol', 'sag'].forEach(function (k) { y.damla[k].forEach(function (d) { d.sol = 1; }); });   // kalanlar yavasca solar
          ses(function (t) { window.nota(1568, t, 0.08, 'triangle', 0.08); window.nota(2093, t + 0.09, 0.22, 'triangle', 0.07); });
        }
        if (y.temiz) y.parlaT += dt;
      }
      // gozler: once gokyuzune, sonra damlalara bakar; yagmurda hafif kisik
      if (y.silT < 0) {
        if (y.t < 1.6) bak(W / 2, -H * 0.2, 0.3);
      }
      if (y.temiz && y.silT > SIL_SURE + 2.6) { ruhGeri(); havaTutuyor = false; return bitis !== null && y.t > bitis + 0.5; }
      return bitis !== null && y.t > bitis + 8;
    };
    y.ciz = function () {
      var Y = yogunluk(y.t), G = gozler();
      // cisenti
      g.lineCap = 'round'; g.lineWidth = 1.3;
      for (var i = 0; i < y.cizgiler.length; i++) {
        var c = y.cizgiler[i], x0 = c.x * W, y0 = c.y * H, L = c.L * H;
        g.strokeStyle = 'rgba(190,225,255,' + (c.a * Y) + ')';
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 - y.egim * L, y0 - L); g.stroke();
      }
      // yere dusen damla sicramalari
      for (var s = 0; s < y.sicrama.length; s++) {
        var sp = y.sicrama[s], a = 1 - sp.t / 0.35;
        if (sp.goz) continue;
        g.strokeStyle = 'rgba(190,225,255,' + (0.35 * a * Y) + ')'; g.lineWidth = 1;
        g.beginPath(); g.ellipse(sp.x, H - 2, 3 + sp.t * 22, 1 + sp.t * 4, 0, Math.PI, TAU); g.stroke();
      }
      ['sol', 'sag'].forEach(function (k) {
        var goz = G[k];
        if (goz.h < 8) return;
        var x = goz.x - goz.w / 2, yy = goz.y - goz.h / 2, yr = (window.p ? window.p.yuv : 0.28) * Math.min(goz.w, goz.h);
        g.save();
        gorunurKirp(goz);
        // kayan damlalarin izleri
        y.damla[k].forEach(function (d) {
          d.iz.forEach(function (z) {
            g.fillStyle = 'rgba(0,70,90,' + (0.18 * z.a) + ')';
            elips(goz.x + z.u * goz.w, goz.y + z.v * goz.h, z.r * goz.w, z.r * goz.w * 1.3);
          });
        });
        // damlalar: mercek gibi; koyu kenar, ustte parlama, altta isik toplanmasi
        y.damla[k].forEach(function (d) {
          var dx = goz.x + d.u * goz.w, dy = goz.y + d.v * goz.h, r = d.r * goz.w * (0.6 + 0.4 * d.b), ry = r * (1 + d.kay * 1.2);
          g.globalAlpha = d.sol !== undefined ? Math.max(0, d.sol) : 1;
          var gr = g.createRadialGradient(dx - r * 0.25, dy - r * 0.3, r * 0.1, dx, dy, r);
          gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(0.7, 'rgba(120,235,255,0.05)');
          gr.addColorStop(1, 'rgba(0,60,80,0.55)');
          g.fillStyle = gr; elips(dx, dy, r, ry);
          g.fillStyle = 'rgba(255,255,255,0.85)'; elips(dx - r * 0.32, dy - ry * 0.38, r * 0.22, r * 0.15, -0.6);
          g.fillStyle = 'rgba(220,255,255,0.45)'; elips(dx + r * 0.15, dy + ry * 0.55, r * 0.45, r * 0.16);
          g.globalAlpha = 1;
        });
        g.restore();
        // silecegin topladigi su gozun altindan damlar
        for (var s4 = 0; s4 < y.sicrama.length; s4++) {
          var sp2 = y.sicrama[s4];
          if (!sp2.goz || sp2.t < 0) continue;
          var dy2 = H * 1.6 * sp2.t * sp2.t, uz = Math.min(6, 2 + sp2.t * 10);
          g.fillStyle = 'rgba(200,245,255,' + (0.85 * (1 - sp2.t / 1.2)) + ')';
          elips(sp2.x + sp2.vx * sp2.t * 0.2, sp2.yy + dy2 + 2, 1.7, uz);
        }
        // silecek
        if (y.silT >= 0 && y.silBoy > 0.01) silecekCiz(goz, y.silQ[k]);
        if (y.temiz && y.parlaT < 1.4) { g.save(); gorunurKirp(goz); parilti(goz, y.parlaT); g.restore(); }
      });
    };
    // cam sileceği: ekranin ustunden inen bir sapin ucunda, goz genisliginde yatay lastik.
    // Gozu yukaridan asagi, sonra asagidan yukari siler; hic gozun disina tasmaz.
    function silecekCiz(goz, q) {
      var ust = goz.y - goz.h / 2, alt = goz.y + goz.h / 2, kal = Math.max(4, goz.w * 0.075);
      var yy = ust + (alt - ust) * q;
      yy = yy - (1 - y.silBoy) * (yy + kal * 3);                        // gelirken/giderken ekranin ustunden
      var gen = goz.w * 1.06, x0 = goz.x - gen / 2, egim = Math.sin(y.silT * 6.5) * 0.035;
      g.save();
      // sap (ekranin ustunden lastige kadar)
      var sap = g.createLinearGradient(goz.x - kal * 0.4, 0, goz.x + kal * 0.4, 0);
      sap.addColorStop(0, '#59656e'); sap.addColorStop(0.5, '#c9d4da'); sap.addColorStop(1, '#4e5a62');
      g.fillStyle = sap; rrYol(goz.x - kal * 0.32, -20, kal * 0.64, yy - kal * 0.6 + 20, kal * 0.3); g.fill();
      g.translate(goz.x, yy); g.rotate(egim);
      // tutucu (metal, yumusak koseli)
      var tut = g.createLinearGradient(0, -kal * 1.2, 0, 0);
      tut.addColorStop(0, '#e6eef2'); tut.addColorStop(1, '#7d8a92');
      g.fillStyle = tut; rrYol(-gen * 0.47, -kal * 1.15, gen * 0.94, kal * 0.75, kal * 0.35); g.fill();
      g.fillStyle = '#c3ced5'; elips(0, -kal * 0.95, kal * 0.7, kal * 0.5);          // sapin bagli oldugu gobek
      // lastik: koyu, alt kenari parlak ve hafif islak
      var las = g.createLinearGradient(0, -kal * 0.45, 0, kal * 0.45);
      las.addColorStop(0, '#2b3237'); las.addColorStop(0.6, '#11161a'); las.addColorStop(1, '#3d474e');
      g.fillStyle = las; rrYol(-gen / 2, -kal * 0.45, gen, kal * 0.9, kal * 0.45); g.fill();
      g.fillStyle = 'rgba(210,245,255,0.55)'; rrYol(-gen / 2 + kal * 0.4, kal * 0.22, gen - kal * 0.8, kal * 0.14, kal * 0.07); g.fill();
      g.restore();
    }
    // temizlenen gozde parlayan yildizciklar
    function parilti(goz, t) {
      var yer = [[-0.22, -0.28, 1], [0.18, -0.05, 0.6], [-0.05, 0.22, 0.45]];
      for (var i = 0; i < yer.length; i++) {
        var a = Math.sin(kenet((t - i * 0.15) / 0.9, 0, 1) * Math.PI);
        if (a <= 0) continue;
        var x = goz.x + yer[i][0] * goz.w, yy = goz.y + yer[i][1] * goz.h, r = goz.w * 0.13 * yer[i][2] * a;
        g.fillStyle = 'rgba(255,255,255,' + (0.95 * a) + ')';
        g.beginPath();
        g.moveTo(x, yy - r); g.quadraticCurveTo(x, yy, x + r, yy); g.quadraticCurveTo(x, yy, x, yy + r);
        g.quadraticCurveTo(x, yy, x - r, yy); g.quadraticCurveTo(x, yy, x, yy - r); g.fill();
      }
    }
    return y;
  }


  // ============================================================ 3B KATMAN (three.js)
  // Uygulama three.js'i ve modelleri sayfaya ekler. Yoksa ya da WebGL calismazsa 2B surumler kullanilir.
  var UC = null;           // { r: renderer, sahne, kamera, canvas }
  function varlikAdresi(ad) { return (window.OLAY_VARLIK && window.OLAY_VARLIK[ad]) || ('/__uygulama/' + ad); }
  function ucHazirla() {
    if (UC) return UC;
    if (!window.THREE) return null;
    try {
      var T = window.THREE, c = document.createElement('canvas');
      c.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:4';
      document.body.appendChild(c);
      var r = new T.WebGLRenderer({ canvas: c, alpha: true, antialias: true, powerPreference: 'low-power' });
      r.setClearColor(0x000000, 0);
      r.setPixelRatio(DPR);
      c.style.display = 'none';                     // sadece 3B olay surerken gorunur
      r.outputEncoding = T.sRGBEncoding;
      var sahne = new T.Scene();
      var kamera = new T.PerspectiveCamera(30, 1, 1, 10000);
      sahne.add(new T.HemisphereLight(0xfff4e6, 0x55636d, 1.45));
      var on = new T.DirectionalLight(0xffffff, 0.45); on.position.set(0.3, 0.2, 1); sahne.add(on);
      var gunes = new T.DirectionalLight(0xffffff, 0.9); gunes.position.set(-0.6, 1, 0.9); sahne.add(gunes);
      var gozIsigi = new T.PointLight(0x22e6ff, 0.9, 0, 2); sahne.add(gozIsigi);      // yuzun gozlerinden gelen camgobegi isik
      UC = { T: T, r: r, sahne: sahne, kamera: kamera, canvas: c, gozIsigi: gozIsigi, modeller: {} };
      ucBoyut();
      addEventListener('resize', ucBoyut);
      return UC;
    } catch (e) { UC = null; return null; }
  }
  // kamera: z=0 duzleminde 1 birim = 1 CSS pikseli; ekranin ortasi (0,0), yukari +y
  function ucBoyut() {
    if (!UC) return;
    UC.r.setSize(W, H, false);
    UC.kamera.aspect = W / H;
    UC.kamera.position.set(0, 0, (H / 2) / Math.tan(UC.kamera.fov * Math.PI / 360));
    UC.kamera.near = 1; UC.kamera.far = UC.kamera.position.z * 4;
    UC.kamera.updateProjectionMatrix();
    UC.gozIsigi.position.set(0, H * 0.1, UC.kamera.position.z * 0.25);
  }
  function ucModel(ad, bitince) {
    var U = ucHazirla();
    if (!U || !U.T.GLTFLoader) return bitince(null);
    if (U.modeller[ad]) return bitince(U.modeller[ad]);
    new U.T.GLTFLoader().load(varlikAdresi('modeller/' + ad + '.glb'), function (gl) {
      U.modeller[ad] = gl; bitince(gl);
    }, undefined, function () { bitince(null); });
  }
  function ucCiz() {
    if (!UC) return;
    var dolu = UC.sahne.children.some(function (o) { return o.type === 'Group'; });   // sahnede kedi/kus/el var mi
    UC.canvas.style.display = dolu ? '' : 'none';
    if (dolu || UC.kirli) UC.r.render(UC.sahne, UC.kamera);
    UC.kirli = dolu;
  }
  function ucEkrana(v) {          // 3B nokta -> ekran pikseli
    var p2 = v.clone().project(UC.kamera);
    return { x: (p2.x + 1) / 2 * W, y: (1 - p2.y) / 2 * H };
  }

  // ============================================================ HAREKET OYNATICI
  // Modelin animasyonunu adla oynatir. Iskelet klipleri (AnimationMixer) ya da morph kareleri (Munchkin kedi:
  // mesh.userData.klipler = { ad: [ilk, son) }) ayni arayuzle: oynat(ad, gecisSn, tekSefer), guncelle(dt), dur().
  // esle: bizim adimiz -> modeldeki klip adi (iskelet icin).
  function hareketci(gl, model, esle) {
    var T = UC.T, morph = [];
    model.traverse(function (o) { if (o.isMesh && o.morphTargetInfluences && o.userData && o.userData.klipler) morph.push(o); });
    if (morph.length) {
      var KL = morph[0].userData.klipler, HIZ = { yuru: 30, kos: 30, bekle: 8 }, simdi = null, onceki = null, karisim = 1;
      var etki = new Float32Array(morph[0].morphTargetInfluences.length);
      function ekle(o, w) {
        var a = KL[o.ad]; if (!a || w <= 0) return;
        var n = a[1] - a[0], f = o.f, i0, i1, fr;
        i0 = Math.floor(f) % n; i1 = (i0 + 1) % n; fr = f - Math.floor(f);     // tum klipler kendi icinde doner
        etki[a[0] + i0] += w * (1 - fr); etki[a[0] + i1] += w * fr;
      }
      return {
        oynat: function (ad, gecis) {
          if (!KL[ad] || (simdi && simdi.ad === ad)) return;
          onceki = simdi; simdi = { ad: ad, f: ad === 'bekle' ? (this.bekleBas || 0) : 0 }; karisim = onceki ? 0 : 1; this.gecis = gecis || 0.3;
        },
        guncelle: function (dt) {
          if (!simdi) return;
          simdi.f += dt * (HIZ[simdi.ad] || 30);
          if (onceki) { onceki.f += dt * (HIZ[onceki.ad] || 30); karisim = Math.min(1, karisim + dt / this.gecis); if (karisim >= 1) onceki = null; }
          for (var i = 0; i < etki.length; i++) etki[i] = 0;
          ekle(simdi, karisim); if (onceki) ekle(onceki, 1 - karisim);
          morph.forEach(function (o) { for (var j = 0; j < etki.length; j++) o.morphTargetInfluences[j] = etki[j]; });
        },
        dur: function () { simdi = onceki = null; }
      };
    }
    var karis = new T.AnimationMixer(model), eylem = {}, simdiki = null;
    gl.animations.forEach(function (a) { eylem[a.name.split('|').pop()] = karis.clipAction(a); });
    return {
      oynat: function (ad, gecis, tekSefer) {
        var e = eylem[(esle && esle[ad]) || ad]; if (!e || e === simdiki) return;
        e.reset(); e.setLoop(tekSefer ? T.LoopOnce : T.LoopRepeat, Infinity); e.clampWhenFinished = !!tekSefer;
        e.enabled = true; e.setEffectiveWeight(1); e.play();
        if (simdiki) simdiki.crossFadeTo(e, gecis || 0.3, false);
        simdiki = e;
      },
      sure: function (ad) { var e = eylem[(esle && esle[ad]) || ad]; return e ? e.getClip().duration : 0; },
      guncelle: function (dt) { karis.update(dt); },
      dur: function () { karis.stopAllAction(); simdiki = null; }
    };
  }

  // morph kareli modelin belli bir karedeki kutusu (dunya olcusunde; model olcegi 1 iken). Morph yoksa null.
  function morphKutu(T, model, kare) {
    var b = new T.Box3(), v = new T.Vector3(), var_ = false;
    model.updateMatrixWorld(true);
    model.traverse(function (o) {
      if (!o.isMesh) return;
      var g = o.geometry, p = g.attributes.position, m = g.morphAttributes.position, d = m && m[kare];
      if (!d) return;
      var_ = true;
      var gor = g.morphTargetsRelative;
      for (var i = 0; i < p.count; i++) {
        if (gor) v.set(p.getX(i) + d.getX(i), p.getY(i) + d.getY(i), p.getZ(i) + d.getZ(i));
        else v.set(d.getX(i), d.getY(i), d.getZ(i));
        b.expandByPoint(v.applyMatrix4(o.matrixWorld));
      }
    });
    return var_ ? b : null;
  }

  // ============================================================ 3B KEDI
  // Senaryolar (sec.senaryo):
  //   sevgi : yurur gelir, ortada durup yuze doner, miyavlar, kalpler; bekleme sirasinda kafasini yana cevirip etrafi suzer
  //   kesif : yurur gelir, durur, etrafa bakinir (meraklı yuz), fikrini degistirip geldigi yere geri doner
  //   kosu  : "zoomies" - kosarak gecer, bazen ekranin ortasinda ani fren yapip geri kosar
  //   kovala: (KediKus icin) kusun altina yaklasir, pusuya yatar, atilir; kus kacar, kedi pesinden kosar
  // Dokununca kosarak kacar.
  function Kedi3B(gl, sec) {
    sec = sec || {};
    var U = UC, T = U.T, senaryo = sec.senaryo || 'sevgi';
    var k = { ad: 'kedi', senaryo: senaryo, t: 0, durum: 'gir', kalpler: [] };
    var kok = new T.Group(), model = gl.scene;
    kok.add(model);
    model.scale.setScalar(1); model.position.set(0, 0, 0); model.rotation.set(0, 0, 0);   // onceki olaydan kalan olcek
    // olcek: kedinin boyu ekran yuksekliginin ~%26'si. Morph modelde Box3.setFromObject tum karelerin farklarini
    // toplayip devasa kutu verir; bu yuzden ilk bekleme karesinin gercek koselerine bakilir.
    var kutu = morphKutu(T, model, 0) || new T.Box3().setFromObject(model), boy = kutu.max.y - kutu.min.y;
    var olc = H * 0.26 / boy;
    model.scale.setScalar(olc);
    model.position.y = -kutu.min.y * olc;
    model.traverse(function (o) { if (o.isMesh) { o.frustumCulled = false; if (o.material) o.material.side = T.FrontSide; } });
    U.sahne.add(kok);
    var HR = hareketci(gl, model, { yuru: 'Walk', bekle: 'Idle', kos: 'Run', kafa: 'Headbutt' });
    var oynat = function (ad, gecis, tek) { HR.oynat(ad, gecis, tek); };
    var gercekci = (function () { var v = false; model.traverse(function (o) { if (o.userData && o.userData.klipler) v = true; }); return v; })();
    var yon = sec.yon || (Math.random() < 0.5 ? 1 : -1), zemin = -H / 2 + H * 0.025, uzunluk = boy * olc * 1.6;
    k.x = yon > 0 ? -W / 2 - uzunluk : W / 2 + uzunluk;
    var hiz = gercekci ? H * 0.15 : H * 0.2, kosuHiz = gercekci ? H * 0.75 : H * 0.68;
    var durX = senaryo === 'kovala' ? 0 : W * rnd(-0.14, 0.14);
    function yanAci(y) { return y > 0 ? Math.PI / 2 : -Math.PI / 2; }
    var hedefAci = yanAci(yon), donusHizi = 6;
    kok.position.set(k.x, zemin, 0);
    kok.rotation.y = hedefAci;
    var kosu = senaryo === 'kosu', v = kosu ? kosuHiz : hiz;
    if (senaryo === 'kosu') { oynat('kos'); k.durum = 'kos'; k.frenX = W * rnd(-0.1, 0.1); k.donecek = Math.random() < 0.6; ruh('saskin'); }
    else oynat('yuru');
    function gitmeyeBasla(geri) {                     // yoluna devam (geri: geldigi yone)
      if (geri) yon = -yon;
      k.durum = 'git'; hedefAci = yanAci(yon); oynat(kosu ? 'kos' : 'yuru', 0.4);
    }
    k.kacir = function () {                           // dokunma: kosarak kacar
      if (k.kacti) return;
      k.kacti = true; kosu = true; v = kosuHiz; donusHizi = 9;
      if (k.durum !== 'git') gitmeyeBasla(false);
      oynat('kos', 0.15);
      if (senaryo !== 'kovala') ruh('saskin');
      if (sec.kacti) sec.kacti();
    };
    k.yon = function () { return yon; };
    k.konum = function () { return { x: k.x, y: zemin + boy * olc * 0.8 }; };
    k.guncelle = function (dt) {
      k.t += dt;
      HR.guncelle(dt);
      var donmusMu = Math.abs(kok.rotation.y - hedefAci) < 0.4;
      if (k.durum === 'gir') {
        if (senaryo === 'kovala' && sec.hedefX) durX = sec.hedefX() - yon * W * 0.2;   // kusun biraz gerisinde durur
        k.x += yon * hiz * dt;
        if ((yon > 0 && k.x >= durX) || (yon < 0 && k.x <= durX)) {
          k.durum = 'dur'; k.st = 0; HR.bekleBas = senaryo === 'sevgi' ? 0 : 40; oynat('bekle', 0.35);
          if (senaryo === 'sevgi') hedefAci = 0;                                    // yuze doner
          else if (senaryo === 'kesif') { hedefAci = yon * 0.55; ruh('merakli'); }  // yari donup etrafa bakar
          // kovala: yan duruyor, gozu kusta (pusu)
        }
      } else if (k.durum === 'dur') {
        k.st += dt;
        if (senaryo === 'sevgi') {
          if (k.st > 0.9 && !k.miyav) { k.miyav = true; miyav(); ruh('ask'); }
          if (k.st > 1.2 && k.st < 3.8 && Math.random() < dt * 2.4) {
            var bas = ucEkrana(new T.Vector3(k.x, zemin + boy * olc * 0.95, 0));
            k.kalpler.push({ x: bas.x + rnd(-10, 10), y: bas.y, t: 0, s: rnd(0.7, 1.1) });
          }
          if (k.st > 6.2) { gitmeyeBasla(false); ruhGeri(); }          // bekleme klibi kafayi yana cevirene kadar kalir
        } else if (senaryo === 'kesif') {
          if (k.st > 2.2 && !k.bakindi) { k.bakindi = true; hedefAci = -yon * 0.35; }  // obur yana da bakar
          if (k.st > 4.2) { gitmeyeBasla(true); ruhGeri(); }           // fikrini degistirir, geri doner
        } else if (senaryo === 'kovala') {
          if (k.st > 1.8) {                                             // atil!
            k.durum = 'atak'; kosu = true; v = kosuHiz * 0.95; oynat('kos', 0.12);
            if (sec.atildi) sec.atildi();
          }
        }
      } else if (k.durum === 'atak') {
        k.x += yon * v * dt;
        if (!k.yakaladi && sec.hedefX && yon * (k.x - sec.hedefX()) > -W * 0.04) { k.yakaladi = true; if (sec.yakala) sec.yakala(yon); }
        if (k.yakaladi) k.durum = 'git';
      } else if (k.durum === 'kos') {                                   // zoomies
        k.x += yon * v * dt;
        if (k.donecek && !k.dondu && ((yon > 0 && k.x >= k.frenX) || (yon < 0 && k.x <= k.frenX))) {
          k.dondu = true; k.durum = 'fren'; k.st = 0; oynat('bekle', 0.15); HR.bekleBas = 0;
        }
        if (yon > 0 ? k.x > W / 2 + uzunluk : k.x < -W / 2 - uzunluk) k.durum = 'git';
      } else if (k.durum === 'fren') {                                  // ani fren, yuze bakar, geri kosar
        k.st += dt;
        if (k.st < 0.25) k.x += yon * v * dt * (1 - k.st / 0.25);
        if (k.st > 0.2 && !k.bakti) { k.bakti = true; hedefAci = 0; }
        if (k.st > 1.1) { k.durum = 'kos'; yon = -yon; hedefAci = yanAci(yon); oynat('kos', 0.15); }
      } else {
        if (donmusMu || kosu) k.x += yon * v * dt;
      }
      // donus yumusak
      kok.rotation.y += (hedefAci - kok.rotation.y) * Math.min(1, dt * donusHizi);
      kok.position.x = k.x;
      for (var i = k.kalpler.length - 1; i >= 0; i--) {
        var h = k.kalpler[i]; h.t += dt; h.y -= dt * H * 0.12; h.x += Math.sin(h.t * 4) * 0.4;
        if (h.t > 1.8) k.kalpler.splice(i, 1);
      }
      if (!sec.bakmaYok) { var bas2 = ucEkrana(new T.Vector3(k.x, zemin + boy * olc * 0.8, 0)); bak(bas2.x, bas2.y, 0.3); }
      if (!sec.cizmeYok) ucCiz();
      var disarda = yon > 0 ? k.x > W / 2 + uzunluk : k.x < -W / 2 - uzunluk;
      var cikti = (k.durum === 'git' || k.durum === 'kos') && disarda && k.t > 0.5;
      if (cikti) { U.sahne.remove(kok); HR.dur(); if (!sec.cizmeYok) ucCiz(); }
      return cikti;
    };
    k.temizle = function () { U.sahne.remove(kok); HR.dur(); ucCiz(); };
    k.ciz = function () {
      g.fillStyle = '#ff5c8a'; g.shadowColor = '#ff5c8a'; g.shadowBlur = 8;
      for (var m = 0; m < k.kalpler.length; m++) {
        var h = k.kalpler[m];
        g.globalAlpha = Math.max(0, 1 - h.t / 1.8);
        kalp(h.x, h.y, H * 0.035 * h.s * Math.min(1, h.t * 4));
      }
      g.globalAlpha = 1; g.shadowBlur = 0;
    };
    return k;
  }

  // ============================================================ KEDI KUSU KOVALAR
  // Kus gelip sag gozun ustune konar; biraz sonra kedi gelir, kusun gerisinde durup pusuya yatar (gozler kediyle
  // kus arasinda gidip gelir: "eyvah"), atilir; kus son anda kacar, kedi pesinden kosup gider. Yuz once merakli,
  // kus kacinca saskin, sonra guler (mutlu). Dokununca: ikisi de kacar.
  function KediKus(glKedi, glKus) {
    var o = { ad: 'kedikus', t: 0 }, kedi = null, kediBitti = false, kusBitti = false, kacti = null;
    var kus = Kus3B(glKus, { bekle: 30, kendiRuh: false, bakmaYok: true });
    o.guncelle = function (dt) {
      o.t += dt;
      if (!kusBitti && kus.guncelle(dt)) kusBitti = true;
      if (!kedi && !kusBitti && kus.durum === 'kon' && kus.st > 1.4) {
        ruh('merakli');
        kedi = Kedi3B(glKedi, {
          senaryo: 'kovala', bakmaYok: true, cizmeYok: true,
          hedefX: function () { return kus.konum().x; },
          atildi: function () { ruh('saskin'); },
          yakala: function (yon) { kacti = o.t; kus.havalan(yon); civilti(4); },
          kacti: function () { if (kacti === null) { kacti = o.t; kus.havalan(); } }
        });
      }
      if (kedi && !kediBitti && kedi.guncelle(dt)) kediBitti = true;
      if (kacti !== null && !o.guldu && o.t > kacti + 1.1) { o.guldu = true; ruh('mutlu'); kirp(); }
      // gozler: kedi yokken kusta; pusuda kediyle kus arasinda gidip gelir; kus kacinca kusu izler
      var p2 = kus.konum();
      if (kedi && kacti === null && !kediBitti) {
        var kk = kedi.konum();
        if (Math.floor(o.t / 0.9) % 2 === 0) p2 = kk;
      }
      var ek = ucEkrana(new UC.T.Vector3(p2.x, p2.y, 0));
      bak(ek.x, ek.y, 0.3);
      ucCiz();
      return kusBitti && (kediBitti || !kedi);
    };
    o.kacir = function () { if (kacti === null) { kacti = o.t; kus.havalan(); } if (kedi) kedi.kacir(); };
    o.temizle = function () { kus.temizle(); if (kedi) kedi.temizle(); };
    o.ciz = function () { kus.ciz(); if (kedi) kedi.ciz(); };
    return o;
  }

  // ============================================================ 3B KUS (gercekci kizilgerdan)
  // Kenardan ucarak gelir, konma animasyonuyla sag gozun ustune (kapagina) konar; bekler, arada ziplar, civildar;
  // sonra havalanip ucar gider. Dokununca hemen havalanir. Yuz: gozler kusa bakar, konunca "merakli" (sag goz kisilir).
  function Kus3B(gl, sec) {
    sec = sec || {};
    var U = UC, T = U.T, kendiRuh = sec.kendiRuh !== false;
    var b = { ad: 'kus', t: 0, durum: 'gel' };
    var kok = new T.Group(), model = gl.scene;
    kok.add(model);
    model.scale.setScalar(1); model.position.set(0, 0, 0); model.rotation.set(0, 0, 0);
    model.traverse(function (o) { if (o.isMesh) o.frustumCulled = false; });
    var HR = hareketci(gl, model, null);
    // olcu: bekleme pozunda kemiklerin kapladigi alan (deri kutusu bag pozunda kanatlar acik oldugu icin yaniltir)
    HR.oynat('land_idle_A0'); HR.guncelle(0.01); model.updateMatrixWorld(true);
    var kutu = new T.Box3(), v = new T.Vector3();
    model.traverse(function (o) { if (o.isBone) kutu.expandByPoint(o.getWorldPosition(v)); });
    var boy = Math.max(1e-6, kutu.max.y - kutu.min.y), olc = H * 0.13 / boy;
    model.scale.setScalar(olc);
    model.position.y = -kutu.min.y * olc;                       // ayak parmaklari kok noktasinda
    U.sahne.add(kok);
    var gel = Math.random() < 0.5 ? -1 : 1;                     // -1: soldan gelir
    function konmaYeri() {                                      // sag gozun gorunen ust kenari (dunya koordinati)
      var G = gozler().sag;
      return { x: G.x - W / 2 + G.w * 0.1, y: H / 2 - G.ust };
    }
    var k0 = konmaYeri(), bas = { x: gel < 0 ? -W / 2 - H * 0.25 : W / 2 + H * 0.25, y: Math.min(k0.y + H * 0.12, H / 2 - H * 0.1) };
    kok.position.set(bas.x, bas.y, 0);
    var yonY = gel < 0 ? Math.PI / 2 : -Math.PI / 2;            // ucus yonune bak
    kok.rotation.y = yonY;
    HR.oynat('air_fly_A0', 0.01);
    var GEL = 2.6, KONMA = Math.min(1.2, HR.sure ? HR.sure('land_fly_end_A') || 1.2 : 1.2), sonraki = 0, kalkT = 0, git = null;
    function havalan(yon) {
      if (b.durum === 'git') return;
      b.durum = 'git'; kalkT = 0; HR.oynat('land_fly_start_A', 0.15, true); civilti(3); if (kendiRuh) ruhGeri();
      git = { x: kok.position.x, y: kok.position.y, yon: yon || (Math.random() < 0.5 ? -1 : 1) };
    }
    b.kacir = function () { havalan(); };
    b.havalan = havalan;
    b.konum = function () { return { x: kok.position.x, y: kok.position.y + H * 0.05 }; };
    b.guncelle = function (dt) {
      b.t += dt;
      HR.guncelle(dt);
      var hedef = konmaYeri();
      if (b.durum === 'gel') {
        var q = yumusak(b.t / GEL);
        var cx = (bas.x + hedef.x) / 2, cy = Math.min(H / 2 - H * 0.16, Math.max(bas.y, hedef.y) + H * 0.06);   // yay: once yuksel, sonra suzul (ekranda kalsin)
        var x1 = bas.x + (cx - bas.x) * q, y1 = bas.y + (cy - bas.y) * q, x2 = cx + (hedef.x - cx) * q, y2 = cy + (hedef.y - cy) * q;
        kok.position.set(x1 + (x2 - x1) * q, y1 + (y2 - y1) * q, 0);
        if (b.t > GEL - KONMA && !b.konuyor) { b.konuyor = true; HR.oynat('land_fly_end_A', 0.2, true); }
        if (b.t >= GEL) { b.durum = 'kon'; b.st = 0; HR.oynat('land_idle_A0', 0.3); civilti(2); if (kendiRuh) ruh('merakli'); sonraki = rnd(1.2, 2.2); }
      } else if (b.durum === 'kon') {
        b.st += dt;
        kok.position.set(hedef.x, hedef.y, 0);                  // goz kayinca kus da kayar (kapak inerse kus da iner)
        yonY += ((gel < 0 ? 0.55 : -0.55) - yonY) * Math.min(1, dt * 4);   // konunca yarim donup bize bakar
        // kisa davranislar: zipla (baslangic-zipla-bitis), farkli bekleme, civilti
        if (b.st > sonraki && !b.zip) {
          if (Math.random() < 0.55) { b.zip = 1; b.zipT = 0; HR.oynat('land_hop_start', 0.15, true); }
          else { HR.oynat(Math.random() < 0.5 ? 'land_idle_A1' : 'land_idle_A0', 0.3); civilti(1 + Math.floor(Math.random() * 2)); }
          sonraki = b.st + rnd(1.4, 2.4);
        }
        if (b.zip) {
          b.zipT += dt;
          if (b.zip === 1 && b.zipT > 0.75) { b.zip = 2; b.zipT = 0; HR.oynat('land_hop_1', 0.1, true); }
          else if (b.zip === 2 && b.zipT > 0.75) { b.zip = 3; b.zipT = 0; HR.oynat('land_hop_end', 0.1, true); kirp(); }
          else if (b.zip === 3 && b.zipT > 0.75) { b.zip = 0; HR.oynat('land_idle_A0', 0.25); }
        }
        if (b.st > (sec.bekle || 6)) havalan();
      } else {                                                  // havalan, uc git
        kalkT += dt;
        if (kalkT > 0.55 && !b.ucuyor) { b.ucuyor = true; HR.oynat('air_fly_A1', 0.3); }
        var u = Math.max(0, kalkT - 0.35);
        yonY += ((git.yon > 0 ? Math.PI / 2 : -Math.PI / 2) - yonY) * Math.min(1, dt * 3);
        kok.position.set(git.x + git.yon * (W * 0.25 * u * u + W * 0.2 * u), git.y + H * 0.35 * u + H * 0.1 * u * u, 0);
        if (u > 2.6) { U.sahne.remove(kok); HR.dur(); ucCiz(); return true; }
      }
      kok.rotation.y = b.durum === 'gel' ? yonY : yonY;
      if (!sec.bakmaYok) { var ek = ucEkrana(new T.Vector3(kok.position.x, kok.position.y + H * 0.05, 0)); bak(ek.x, ek.y, 0.3); }
      ucCiz();
      return false;
    };
    b.temizle = function () { U.sahne.remove(kok); HR.dur(); ucCiz(); };
    b.ciz = function () { };
    return b;
  }

  // ============================================================ DUSUNME: 3B EL KAFAYI KASIR
  // Yuz "dusunuyor" olur (gozler yukari), sagdan tombul bir eldiven-el cikar, gozun ustunu kasir;
  // "buldum!" aninda isaret parmagi kalkar, ding sesi, sonra el cekilir. Beyin (Claude/Llama) dusunurken de kullanilacak.
  function dusunModuEkle() {
    if (!window.MODLAR || window.MODLAR.dusunuyor) return;
    window.MODLAR.dusunuyor = { sol: 1.06, sag: 0.9, ustSag: 0.34, bak: 0.12, bakY: -0.55 };   // tek kas kalkik, yukari bakis
    if (window.ISIM) window.ISIM.dusunuyor = 'DÜŞÜNÜYOR';
  }
  function elYap(T, S) {
    var eldiven = new T.MeshStandardMaterial({ color: 0xf7f4ee, roughness: 0.55, metalness: 0.0 });
    var dikis = new T.MeshStandardMaterial({ color: 0xd9d3c8, roughness: 0.7 });
    var kol = new T.MeshStandardMaterial({ color: 0x2b2f4a, roughness: 0.7 });
    var el = new T.Group(), avuc = new T.Group();
    el.add(avuc);
    var a = new T.Mesh(new T.SphereGeometry(1, 32, 24), eldiven);
    a.scale.set(0.52 * S, 0.5 * S, 0.27 * S); a.position.y = 0.05 * S; avuc.add(a);
    // eldivenin sirtindaki uc dikis cizgisi
    for (var i = 0; i < 3; i++) {
      var d = new T.Mesh(new T.CapsuleGeometry(0.018 * S, 0.34 * S, 4, 8), dikis);
      d.position.set((-0.16 + i * 0.16) * S, 0.02 * S, -0.255 * S); avuc.add(d);
    }
    // bilek manseti ve kol
    var manset = new T.Mesh(new T.TorusGeometry(0.34 * S, 0.12 * S, 16, 40), eldiven);
    manset.rotation.x = Math.PI / 2; manset.scale.set(1, 0.85, 1); manset.position.y = -0.48 * S; avuc.add(manset);
    var k = new T.Mesh(new T.CylinderGeometry(0.3 * S, 0.34 * S, 3.2 * S, 28), kol);
    k.position.y = -2.1 * S; avuc.add(k);
    // dort parmak: her biri iki bogumlu, bogumlar donebilir
    var parmaklar = [];
    var BOY = [0.92, 1, 0.97, 0.82];
    for (var f = 0; f < 4; f++) {
      var kok = new T.Group(), b = BOY[f];
      kok.position.set((-0.33 + f * 0.22) * S, 0.42 * S, 0);
      kok.rotation.z = (f - 1.5) * -0.08;
      var p1 = new T.Mesh(new T.CapsuleGeometry(0.105 * S, 0.24 * S * b, 6, 16), eldiven);
      p1.position.y = 0.16 * S * b; kok.add(p1);
      var orta = new T.Group(); orta.position.y = 0.3 * S * b; kok.add(orta);
      var p2 = new T.Mesh(new T.CapsuleGeometry(0.1 * S, 0.2 * S * b, 6, 16), eldiven);
      p2.position.y = 0.13 * S * b; orta.add(p2);
      avuc.add(kok);
      parmaklar.push({ kok: kok, orta: orta });
    }
    // basparmak
    var bas = new T.Group(); bas.position.set(0.46 * S, -0.02 * S, 0.05 * S); bas.rotation.z = -0.9;
    var b1 = new T.Mesh(new T.CapsuleGeometry(0.12 * S, 0.26 * S, 6, 16), eldiven); b1.position.y = 0.17 * S; bas.add(b1);
    avuc.add(bas);
    [eldiven, dikis, kol].forEach(function (m) { m.transparent = true; m.opacity = 0; });   // belirip kaybolur
    return { el: el, avuc: avuc, parmaklar: parmaklar, bas: bas, malzeme: [eldiven, dikis, kol] };
  }
  function Dusun3B() {
    var U = UC, T = U.T, S = H * 0.2;
    dusunModuEkle();
    var d = { ad: 'dusun', t: 0, noktalar: 0, unlem: 0 };
    var E = elYap(T, S);
    U.sahne.add(E.el);
    // El sag ustten gelir, elin SIRTI bize donuktur (avuc kafaya bakar); parmaklar asagi-iceri, sag gozun
    // ustundeki "kafa"ya dokunur ve kafaya dogru kivrilarak kasir. Ekrani degil kendini kasir.
    var KASI_ACI = 3.67;                                  // parmaklar asagi-sola (kafaya) bakar
    var DIK_ACI = Math.PI * 2 - 0.15;                     // "buldum": el dik, isaret parmagi yukari
    var YON = { x: -Math.sin(KASI_ACI - Math.PI), y: -Math.cos(KASI_ACI - Math.PI) };   // parmak dogrultusu (dunya, y yukari)
    function kafa() {                                     // parmak uclarinin degecegi nokta (dunya koordinati)
      var G = gozler().sag;
      return { x: G.x + G.w * 0.1 - W / 2, y: H / 2 - G.ust - G.h * 0.02 };          // gozun gorunen ust kenari (kapak dahil)
    }
    function avucIcin(k) { return { x: k.x - YON.x * S * 0.6, y: k.y - YON.y * S * 0.6 }; }   // parmak boyu kadar geride
    function yanNokta() { var G = gozler().sag; return { x: Math.min(G.x + G.w * 0.8, W - S * 0.7) - W / 2, y: H / 2 - G.y + G.h * 0.28 }; }
    var bas = { x: W * 0.32, y: H * 0.95 };               // ekranin sag ustunun disi
    E.el.position.set(bas.x, bas.y, 0);
    E.el.rotation.set(0, Math.PI, KASI_ACI);
    ruh('dusunuyor');
    ses(function (t) { window.nota(392, t, 0.12, 'triangle', 0.08, 440); window.nota(330, t + 0.16, 0.2, 'triangle', 0.07, 300); });
    var GEL = 0.6, KAS = 2.8, BUL = 1.3, GIT = 0.6;
    d.kacir = function () { if (d.t < GEL + KAS + BUL) d.t = GEL + KAS + BUL; };
    d.guncelle = function (dt) {
      d.t += dt;
      var h = avucIcin(kafa()), t = d.t, x, y, kivrim = [0, 0, 0, 0], ikinci = [0, 0, 0, 0], basp = 0, aci = KASI_ACI;
      var gorun = 1;
      if (t < GEL) {                                   // el yerinde yavasca belirir (yukaridan gelmez)
        var q = yumusak(t / GEL);
        x = h.x; y = h.y; gorun = q;
        for (var i = 0; i < 4; i++) { kivrim[i] = 0.2 * q; ikinci[i] = 0.15 * q; }
      } else if (t < GEL + KAS) {                      // kasima: parmaklar kafaya dogru kivrilip acilir, el kafa uzerinde gidip gelir
        var u = t - GEL;
        var kay = Math.sin(u * 8) * S * 0.09;
        x = h.x + kay * 0.85; y = h.y - kay * 0.5 * 0.4 + Math.abs(Math.sin(u * 16)) * S * 0.02;
        for (var j = 0; j < 4; j++) {
          var f = Math.sin(u * 22 - j * 0.7);
          kivrim[j] = 0.45 + 0.4 * f; ikinci[j] = 0.6 + 0.55 * f;
        }
        basp = 0.2;
        if (Math.random() < dt * 6) ses(function (tt) { window.nota(rnd(180, 260), tt, 0.03, 'square', 0.025); });
        d.noktalar = Math.min(1, u / 0.6);
      } else if (t < GEL + KAS + BUL) {                // buldum! el yana cikar, dikilir, isaret parmagi kalkar
        var w2 = t - GEL - KAS, q3 = yumusak(w2 / 0.35), yn = yanNokta();
        x = h.x + (yn.x - h.x) * q3; y = h.y + (yn.y - h.y) * q3;
        aci = KASI_ACI + (DIK_ACI - KASI_ACI) * q3;
        kivrim = [0.05, 1.5, 1.5, 1.5]; ikinci = [0, 1.6, 1.6, 1.6]; basp = 0.9;
        if (!d.buldu) {
          d.buldu = true; d.noktalar = 0; d.unlem = 0.0001; ruh('saskin');
          ses(function (tt) { window.nota(1047, tt, 0.07, 'square', 0.08); window.nota(1568, tt + 0.08, 0.25, 'square', 0.07); });
        }
        if (w2 > 0.5 && !d.mutlu) { d.mutlu = true; ruh('mutlu'); }
      } else {                                         // el oldugu yerde yavasca kaybolur
        var q2 = yumusak((t - GEL - KAS - BUL) / GIT), yn2 = yanNokta();
        x = yn2.x; y = yn2.y; aci = DIK_ACI; gorun = 1 - q2;
        kivrim = [0.05, 1.5, 1.5, 1.5]; ikinci = [0, 1.6, 1.6, 1.6];
        if (t > GEL + KAS + BUL + GIT) { U.sahne.remove(E.el); ucCiz(); ruhGeri(); return true; }
      }
      E.el.position.set(x, y, 0);
      E.malzeme.forEach(function (m) { m.opacity = gorun; });   // derinlik yazimi acik: yari saydamken parmaklar avucun icinden gorunmez
      E.el.scale.setScalar(0.92 + 0.08 * gorun);
      // parmaklar avuca dogru kivrilir; avuc kafaya baktigi icin kivrilma kafaya (ekranin icine) dogrudur
      for (var m = 0; m < 4; m++) {
        var P = E.parmaklar[m];
        P.kok.rotation.x += (kivrim[m] - P.kok.rotation.x) * Math.min(1, dt * 20);
        P.orta.rotation.x += (ikinci[m] - P.orta.rotation.x) * Math.min(1, dt * 20);
      }
      E.bas.rotation.x += (basp - E.bas.rotation.x) * Math.min(1, dt * 12);
      var basZ = (t >= GEL + KAS) ? 0.55 : -0.9;                 // buldum: basparmak avuca katlanir, sadece isaret parmagi kalkik
      E.bas.rotation.z += (basZ - E.bas.rotation.z) * Math.min(1, dt * 12);
      E.el.rotation.z = aci;
      E.el.rotation.y = Math.PI;
      if (d.unlem) d.unlem += dt;
      bak(W / 2 + x, H / 2 - y, 0.3);                   // gozler ele bakar
      ucCiz();
      return false;
    };
    d.temizle = function () { U.sahne.remove(E.el); ucCiz(); };
    d.ciz = function () {
      var G = gozler();
      // dusunme noktalari ( . . . ) gozlerin ustunde
      if (d.noktalar > 0) {
        for (var i = 0; i < 3; i++) {
          var a = kenet(d.noktalar * 3 - i, 0, 1) * (0.55 + 0.45 * Math.sin(d.t * 6 - i));
          g.fillStyle = 'rgba(34,230,255,' + a + ')'; g.shadowColor = '#22e6ff'; g.shadowBlur = 10;
          elips(G.sol.x - G.sol.w * 0.2 + i * H * 0.06, G.sol.y - G.sol.h * 0.5 - H * 0.08, H * 0.015, H * 0.015);
        }
        g.shadowBlur = 0;
      }
      // "buldum" unlemi
      if (d.unlem > 0 && d.unlem < 1.2) {
        var s2 = Math.min(1, d.unlem * 6) * (1 - kenet((d.unlem - 0.9) / 0.3, 0, 1)), x = G.sol.x - G.sol.w * 0.6, y = G.sol.y - G.sol.h * 0.45;
        g.save(); g.translate(x, y); g.rotate(-0.2); g.scale(s2, s2);
        g.fillStyle = '#ffd23a'; g.shadowColor = '#ffd23a'; g.shadowBlur = 16;
        rrYol(-H * 0.022, -H * 0.13, H * 0.044, H * 0.1, H * 0.02); g.fill();
        elips(0, H * 0.012, H * 0.024, H * 0.024);
        g.restore(); g.shadowBlur = 0;
      }
    };
    return d;
  }
  window.dusunmeGoster = function () { if (window.olayBaslat) window.olayBaslat('dusun'); };


  // ============================================================ KAR: GOZLER DONAR
  // Kar yagar (yakin taneler alti kollu kristal), gozlerin ustunde kar birikir, gozler buz tutar:
  // renk soguk maviye doner, buz desenleri yayilir, altlarinda buz sarkitlari uzar, gozler titreyip kaskati kalir.
  // Sonra "krak": sert bir silkinme, kar dusur, buz erir, damlalar suzulur, gozler rahatlar.
  // kalici: hava modu. Kar surekli yagar, gozlerde hafif buz olur (tam donmaz); arada (35-55 sn) gozler silkinip
  // ustteki kari doker, kar yeniden birikir. bitir() istenince buz cozulur, damlar, yuz rahatlar.
  function Kar(kalici) {
    var k = { ad: 'kar', kalici: !!kalici, t: 0, taneler: [], dusen: [], damla: [],
              kacir: function () { if (kalici) { if (silkT < 0) sonrakiSilk = k.t; } else if (k.t > DON_BAS + 3 && k.t < COZ) k.t = COZ; } };
    var SURE = 15, DON_BAS = 3.5, DON_SON = 9.5, COZ = 10.2;
    var HAFIF = 0.38, Fcoz = 1, birikBas = 0, silkT = -1, sonrakiSilk = rnd(35, 55);
    if (kalici) { COZ = Infinity; SURE = Infinity; }
    k.bitir = function () {
      if (!kalici || COZ !== Infinity) return;
      Fcoz = donma(k.t); COZ = k.t + 0.3; SURE = COZ + 4.8; havaTutuyor = true;
    };
    ruh('normal');                                             // kar sakin bir yuzle baslar (acik gozler donar)
    // gecis: kar suresince yuz baska ruh haline gecmez (donmus goz sekil degistirmez); gelenler cozulunce uygulanir
    k.gecis = function () { return true; };
    for (var i = 0; i < 170; i++) k.taneler.push(taneYap(true));
    function taneYap(ilk) {
      var z = Math.random();                          // 0 uzak .. 1 yakin
      return { x: rnd(-0.05, 1.05), y: ilk ? rnd(-1.2, 0) : rnd(-0.15, -0.02), z: z, r: 1 + z * z * 5, v: 0.05 + z * 0.13,
               f: rnd(0, 6), don: rnd(0, 6), vd: rnd(-1, 1), kristal: z > 0.82 };
    }
    // buz desenleri: goz kenarlarindan iceri dallanan cizgiler (onceden uretilir, F ile acilir)
    function desenYap() {
      var d = [];
      for (var i = 0; i < 14; i++) {
        var aci = rnd(0, TAU), x = Math.cos(aci) * 0.5, y = Math.sin(aci) * 0.5, yonA = aci + Math.PI + rnd(-0.5, 0.5);
        var dal = [], L = rnd(0.18, 0.38), n = 6;
        for (var j = 0; j <= n; j++) {
          dal.push([x, y]);
          x += Math.cos(yonA) * L / n; y += Math.sin(yonA) * L / n; yonA += rnd(-0.35, 0.35);
          if (j > 1 && Math.random() < 0.5) d.push({ kok: [x, y], aci: yonA + (Math.random() < 0.5 ? 0.8 : -0.8), L: L * 0.35, bas: i / 14 + j * 0.03 });
        }
        d.push({ yol: dal, bas: i / 14 * 0.6 });
      }
      return d;
    }
    var desen = { sol: desenYap(), sag: desenYap() };
    var sarkit = { sol: [], sag: [] };
    ['sol', 'sag'].forEach(function (s2) { for (var i = 0; i < 6; i++) sarkit[s2].push({ u: -0.36 + i * 0.145 + rnd(-0.03, 0.03), L: rnd(0.08, 0.2), w: rnd(0.035, 0.06), gec: rnd(0, 0.4) }); });
    var ruzgar = donguSes(function (d) {
      var son = 0;
      for (var i = 0; i < d.length; i++) { son = son * 0.995 + (Math.random() * 2 - 1) * 0.005; d[i] = son * 14; }
    }, 4, function (ac, src) { var f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3; f.frequency.value = 480; src.connect(f); return f; });
    var eskiRenk = window.RENK;
    function donma(t) {
      if (t >= COZ) return Fcoz * (1 - yumusak((t - COZ) / 1.6));
      return kalici ? HAFIF * yumusak((t - DON_BAS) / 6) : yumusak((t - DON_BAS) / (DON_SON - DON_BAS));
    }
    function birikme(t) { return t < COZ ? yumusak((t - birikBas) / (kalici ? 10 : 7)) : 0; }
    function karDok() {                                        // gozlerin ustundeki kar dusur
      var G = gozler(), B = birikme(k.t);
      ['sol', 'sag'].forEach(function (s2) {
        for (var j = 0; j < Math.round(26 * B); j++) k.dusen.push({ x: G[s2].x + rnd(-0.5, 0.5) * G[s2].w, y: G[s2].ust - rnd(0, G[s2].w * 0.12),
          vx: rnd(-1, 1) * H * 0.25, vy: rnd(-0.4, 0.1) * H, r: rnd(1.5, 4.5), t: 0 });
      });
    }
    function karisim(a, b, q) {
      function h(c) { return [parseInt(c.substr(1, 2), 16), parseInt(c.substr(3, 2), 16), parseInt(c.substr(5, 2), 16)]; }
      var x = h(a), y = h(b), o = '#';
      for (var i = 0; i < 3; i++) { var v = Math.round(x[i] + (y[i] - x[i]) * q).toString(16); o += v.length < 2 ? '0' + v : v; }
      return o;
    }
    k.guncelle = function (dt) {
      k.t += dt;
      var t = k.t, F = donma(t), yag = 1 - yumusak((t - (COZ + 1)) / 3);
      if (ruzgar) ruzgar.seviye(0.3 * yumusak(t / 2.5) * (1 - yumusak((t - COZ) / 2)));
      // kalici: arada silkinip kari dokme
      if (kalici && t < COZ) {
        if (silkT < 0 && t >= sonrakiSilk && !olumVar() && !aktif) { silkT = 0; havaTutuyor = true; }
        if (silkT >= 0) {
          silkT += dt;
          if (yuzVar && window.hedef) { window.hedef.titre = silkT < 0.6 ? 0.9 * (1 - silkT / 0.6) : 0; window.kirpT = 3; }
          if (!k.dokuldu && silkT > 0.15) {
            k.dokuldu = true; karDok(); birikBas = t;
            ses(function (tt) { for (var j = 0; j < 4; j++) window.nota(rnd(500, 800), tt + j * 0.05, 0.04, 'triangle', 0.04); });
          }
          if (silkT > 1.2) { silkT = -1; k.dokuldu = false; havaTutuyor = false; sonrakiSilk = t + rnd(35, 55); }
        }
      }
      for (var i = 0; i < k.taneler.length; i++) {
        var a = k.taneler[i];
        a.y += a.v * dt * (0.4 + 0.6 * yag) ; a.x += Math.sin(t * 0.8 + a.f) * dt * 0.012 * (0.5 + a.z); a.don += a.vd * dt;
        if (a.y > 1.05) { if (yag > 0.3) k.taneler[i] = taneYap(false); else a.y = 99; }
      }
      // yuz: soguk -> titreme, donunca kaskati, cozulunce silkinme
      if (yuzVar && window.hedef && kalici && t < COZ) {
        if (silkT < 0) window.hedef.titre = t < 4 ? 0.35 * Math.sin(Math.min(1, t / 1.5) * Math.PI / 2) * (1 - t / 4) : 0;   // basta kisa urperme
        if (window.RENK !== undefined && !olumVar()) window.RENK = karisim(eskiRenk || '#22e6ff', '#c9f6ff', F * 0.75);
      } else if (yuzVar && window.hedef) {
        if (t < DON_SON && t < COZ) {
          window.hedef.titre = 0.5 * Math.sin(Math.min(1, t / DON_BAS) * Math.PI / 2) * (1 - F);
          window.kirpT = 3;                                 // donarken kirpmasin
          if (F > 0.6) bak(W / 2, H / 2, 0.3);              // bakis donar
        } else if (t < COZ) {
          window.hedef.titre = 0; window.kirpT = 3; bak(W / 2, H / 2, 0.3);
        } else if (t < COZ + 0.6) {
          window.hedef.titre = 0.9 * (1 - (t - COZ) / 0.6);  // kisa, hafif "brrr" urpermesi (sert titreme kizgin gibi gorunuyordu)
          if (!k.krak) {
            k.krak = true;
            ses(function (tt) { for (var j = 0; j < 7; j++) window.nota(rnd(1800, 3200), tt + j * 0.035, 0.03, 'square', 0.05); });
            var bOnce = birikme(COZ - 0.001), G = gozler();
            ['sol', 'sag'].forEach(function (s2) {                  // ustteki kar dusur
              for (var j = 0; j < Math.round(26 * bOnce); j++) k.dusen.push({ x: G[s2].x + rnd(-0.5, 0.5) * G[s2].w, y: G[s2].ust - rnd(0, G[s2].w * 0.12),
                vx: rnd(-1, 1) * H * 0.25, vy: rnd(-0.4, 0.1) * H, r: rnd(1.5, 4.5), t: 0 });
            });
          }
        } else if (!k.rahat) { k.rahat = true; window.hedef.titre = 0; ruh('mutlu'); havaTutuyor = false; }   // isindi, rahatladi
        if (window.RENK !== undefined && !olumVar()) window.RENK = karisim(eskiRenk || '#22e6ff', '#c9f6ff', F * 0.75);
      }
      if (!kalici && F > 0.98 && !k.tink) { k.tink = true; ses(function (tt) { window.nota(2637, tt, 0.25, 'sine', 0.06); window.nota(3520, tt + 0.05, 0.3, 'sine', 0.04); }); }
      for (var m = k.dusen.length - 1; m >= 0; m--) {
        var q = k.dusen[m]; q.t += dt; q.vy += H * 2 * dt; q.x += q.vx * dt; q.y += q.vy * dt;
        if (q.y > H + 10) k.dusen.splice(m, 1);
      }
      // eriyen buzdan damlalar
      if (t > COZ + 0.5 && t < COZ + 3 && Math.random() < dt * 6) {
        var G2 = gozler(), s3 = Math.random() < 0.5 ? 'sol' : 'sag';
        k.damla.push({ x: G2[s3].x + rnd(-0.35, 0.35) * G2[s3].w, y: G2[s3].y + G2[s3].h * 0.5, v: 0, t: 0 });
      }
      for (var n2 = k.damla.length - 1; n2 >= 0; n2--) {
        var dm = k.damla[n2]; dm.t += dt; dm.v += H * 1.5 * dt; dm.y += dm.v * dt;
        if (dm.y > H + 10) k.damla.splice(n2, 1);
      }
      var bitti = t > SURE && k.dusen.length === 0 && k.damla.length === 0;
      if (bitti) k.temizle();
      return bitti;
    };
    k.temizle = function () {
      if (window.RENK !== undefined) window.RENK = eskiRenk || '#22e6ff';
      if (yuzVar && window.hedef) window.hedef.titre = 0;
      if (ruzgar) ruzgar.dur();
      havaTutuyor = false;
    };
    k.ciz = function () {
      var t = k.t, F = donma(t), B = birikme(t), G = gozler();
      // kar taneleri (uzaktakiler soluk ve kucuk)
      for (var i = 0; i < k.taneler.length; i++) {
        var a = k.taneler[i];
        if (a.y > 1.1) continue;
        var x = a.x * W, y = a.y * H, al = 0.35 + a.z * 0.6;
        if (a.kristal) {
          g.save(); g.translate(x, y); g.rotate(a.don);
          g.strokeStyle = 'rgba(240,250,255,' + al + ')'; g.lineWidth = 1.1; g.lineCap = 'round';
          for (var j = 0; j < 6; j++) {
            g.rotate(Math.PI / 3);
            g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -a.r * 1.4);
            g.moveTo(0, -a.r * 0.8); g.lineTo(a.r * 0.4, -a.r * 1.15); g.moveTo(0, -a.r * 0.8); g.lineTo(-a.r * 0.4, -a.r * 1.15);
            g.stroke();
          }
          g.restore();
        } else {
          var gr = g.createRadialGradient(x, y, 0, x, y, a.r);
          gr.addColorStop(0, 'rgba(255,255,255,' + al + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = gr; elips(x, y, a.r, a.r);
        }
      }
      ['sol', 'sag'].forEach(function (s2) {
        var goz = G[s2];
        if (goz.h < 8) return;
        var x0 = goz.x - goz.w / 2, y0 = goz.y - goz.h / 2, yr = (window.p ? window.p.yuv : 0.28) * Math.min(goz.w, goz.h);
        // buz katmani + desen (gozun icinde)
        if (F > 0.01) {
          g.save();
          gorunurKirp(goz);
          var buz = g.createLinearGradient(x0, y0, x0 + goz.w, y0 + goz.h);
          buz.addColorStop(0, 'rgba(255,255,255,' + (0.55 * F) + ')'); buz.addColorStop(0.5, 'rgba(200,240,255,' + (0.18 * F) + ')');
          buz.addColorStop(1, 'rgba(255,255,255,' + (0.45 * F) + ')');
          g.fillStyle = buz; g.fillRect(x0, y0, goz.w, goz.h);
          g.strokeStyle = 'rgba(255,255,255,' + (0.85 * F) + ')'; g.lineCap = 'round';
          desen[s2].forEach(function (d) {
            var q = kenet((F - d.bas * 0.6) / 0.4, 0, 1);
            if (q <= 0) return;
            g.lineWidth = d.yol ? 1.6 : 1;
            g.beginPath();
            if (d.yol) {
              var son = Math.max(1, Math.floor(d.yol.length * q));
              for (var j = 0; j < son; j++) {
                var px = goz.x + d.yol[j][0] * goz.w, py = goz.y + d.yol[j][1] * goz.h;
                if (j === 0) g.moveTo(px, py); else g.lineTo(px, py);
              }
            } else {
              var kx = goz.x + d.kok[0] * goz.w, ky = goz.y + d.kok[1] * goz.h;
              g.moveTo(kx, ky); g.lineTo(kx + Math.cos(d.aci) * d.L * goz.w * q, ky + Math.sin(d.aci) * d.L * goz.h * q);
            }
            g.stroke();
          });
          // parlama cizgisi
          g.fillStyle = 'rgba(255,255,255,' + (0.35 * F) + ')';
          g.beginPath(); g.moveTo(x0 + goz.w * 0.15, y0); g.lineTo(x0 + goz.w * 0.32, y0); g.lineTo(x0 + goz.w * 0.02, y0 + goz.h); g.lineTo(x0 - goz.w * 0.15, y0 + goz.h); g.fill();
          g.restore();
          // buz sarkitlari (gozun altindan); kalp gozlerde kenar duz olmadigi icin cizilmez
          if (!(window.p && window.p.kalp > 0.5)) sarkit[s2].forEach(function (sk) {
            var q = kenet((F - sk.gec) / (1 - sk.gec), 0, 1);
            if (q <= 0) return;
            var sx = goz.x + sk.u * goz.w, sy = kenarY(goz, sx, true) - 1.5, L = sk.L * goz.h * q, w = sk.w * goz.w;
            var sg = g.createLinearGradient(sx - w, 0, sx + w, 0);
            sg.addColorStop(0, 'rgba(170,225,245,0.85)'); sg.addColorStop(0.45, 'rgba(250,255,255,0.95)'); sg.addColorStop(1, 'rgba(140,205,235,0.8)');
            g.fillStyle = sg;
            g.beginPath(); g.moveTo(sx - w, sy); g.quadraticCurveTo(sx - w * 0.3, sy + L * 0.5, sx, sy + L);
            g.quadraticCurveTo(sx + w * 0.3, sy + L * 0.5, sx + w, sy); g.closePath(); g.fill();
          });
        }
        // gozun ustunde biriken kar: gozun yuvarlak ust kenarina oturur, ortada kalin, kenarlarda incelir
        if (B > 0.02 && !(window.p && window.p.kalp > 0.5)) {
          var kal = goz.w * 0.2 * B, N2 = 28, kx0 = goz.x - goz.w / 2, ustler = [];
          for (var j = 0; j <= N2; j++) {
            var u = j / N2, xx = kx0 + u * goz.w, taban = kenarY(goz, xx, false);
            var profil = Math.pow(Math.sin(u * Math.PI), 0.6) * (0.86 + 0.14 * Math.sin(u * 17 + (s2 === 'sol' ? 0 : 2)));
            ustler.push([xx, taban, taban - kal * profil]);
          }
          g.fillStyle = '#f4fbff';
          g.beginPath(); g.moveTo(ustler[0][0], ustler[0][1]);
          for (j = 0; j <= N2; j++) g.lineTo(ustler[j][0], ustler[j][2]);
          for (j = N2; j >= 0; j--) g.lineTo(ustler[j][0], ustler[j][1] + 1);
          g.closePath(); g.fill();
          // altta hafif mavi golge (karin gozle birlestigi cizgi)
          g.strokeStyle = 'rgba(150,195,225,0.5)'; g.lineWidth = Math.max(1, kal * 0.12);
          g.beginPath();
          for (j = 1; j < N2; j++) { if (j === 1) g.moveTo(ustler[j][0], ustler[j][1] - kal * 0.05); else g.lineTo(ustler[j][0], ustler[j][1] - kal * 0.05); }
          g.stroke();
        }
      });
      // silkinmede dusen kar ve eriyen damlalar
      g.fillStyle = '#f4fbff';
      for (var m = 0; m < k.dusen.length; m++) { var q2 = k.dusen[m]; elips(q2.x, q2.y, q2.r, q2.r); }
      g.fillStyle = 'rgba(200,245,255,0.85)';
      for (var n2 = 0; n2 < k.damla.length; n2++) { var dm = k.damla[n2]; elips(dm.x, dm.y, 1.8, 3 + Math.min(4, dm.v / H * 4)); }
    };
    return k;
  }

  // ============================================================ KALICI RUZGAR
  // Hava modu: 15-30 sn'de bir sert esinti (yapraklar, gozler kisilir), aralarda tek tuk suzulen yaprak.
  function KaliciRuzgar() {
    var h = { ad: 'ruzgar', kalici: true, t: 0, esinti: null, sonraki: rnd(1, 3), bitiyor: false, tek: [] };
    h.bitir = function () { h.bitiyor = true; };
    h.kacir = function () { if (h.esinti && h.esinti.kacir) h.esinti.kacir(); };
    h.temizle = function () { h.esinti = null; havaTutuyor = false; };
    h.guncelle = function (dt) {
      h.t += dt;
      if (!h.esinti && !h.bitiyor && h.t >= h.sonraki && !olumVar() && !aktif) { h.esinti = Ruzgar(); havaTutuyor = true; }
      if (h.esinti && h.esinti.guncelle(dt)) { h.esinti = null; havaTutuyor = false; h.sonraki = h.t + rnd(15, 30); }
      // aralarda tek bir yaprak yavasca suzulur
      if (!h.esinti && !h.bitiyor && Math.random() < dt * 0.25) {
        var yon = Math.random() < 0.5 ? 1 : -1;
        h.tek.push({ x: yon > 0 ? -20 : W + 20, y: H * rnd(0.1, 0.7), vx: yon * H * rnd(0.12, 0.2), f: rnd(0, 6), don: rnd(0, 6), L: H * rnd(0.02, 0.03),
                     renk: ['#e8742c', '#f2a93b', '#c9452c', '#e3c44a'][Math.floor(Math.random() * 4)] });
      }
      for (var i = h.tek.length - 1; i >= 0; i--) {
        var y = h.tek[i]; y.x += y.vx * dt; y.y += Math.sin(h.t * 1.5 + y.f) * H * 0.04 * dt + H * 0.02 * dt; y.don += dt * 1.2;
        if (y.x < -40 || y.x > W + 40 || y.y > H + 40) h.tek.splice(i, 1);
      }
      return h.bitiyor && !h.esinti && h.tek.length === 0;
    };
    h.ciz = function () {
      if (h.esinti) h.esinti.ciz();
      for (var i = 0; i < h.tek.length; i++) {
        var y = h.tek[i], on = Math.cos(h.t * 2 + y.f);
        g.save(); g.translate(y.x, y.y); g.rotate(y.don); g.scale(Math.abs(on) < 0.15 ? 0.15 : on, 1);
        g.beginPath(); g.moveTo(0, -y.L); g.bezierCurveTo(y.L * 0.62, -y.L * 0.55, y.L * 0.52, y.L * 0.5, 0, y.L);
        g.bezierCurveTo(-y.L * 0.52, y.L * 0.5, -y.L * 0.62, -y.L * 0.55, 0, -y.L);
        g.fillStyle = y.renk; g.fill();
        if (on < 0) { g.fillStyle = 'rgba(0,0,0,0.28)'; g.fill(); }
        g.strokeStyle = 'rgba(80,30,10,0.45)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -y.L * 0.8); g.lineTo(0, y.L * 1.25); g.stroke();
        g.restore();
      }
    };
    return h;
  }

  // ============================================================ SAAT: GOZLER SAATE DONUSUR
  // Gozler bir kirpista kapanir; kapandiklari yerde parlayan rakamlar belirir (sol goz saat, sag goz dakika),
  // aralarindaki iki nokta saniyede bir yanip soner, her saniye hafif bir tik. Saat basinda kendiliginden de gelir
  // (o zaman kisa bir "dong dong"). Sonra rakamlar soner, gozler yeniden acilir.
  var SEGMENT = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
  function Saat(saatBasi) {
    var s = { ad: 'saat', t: 0 }, SURE = saatBasi ? 8.5 : 7, KAPAN = 0.35, ACIL = 0.55, sonSn = -1;
    ruh('normal');
    if (saatBasi) ses(function (t) { window.nota(784, t, 0.5, 'sine', 0.14); window.nota(523, t + 0.55, 0.8, 'sine', 0.14); });
    else ses(function (t) { window.nota(1319, t, 0.06, 'square', 0.06); window.nota(1760, t + 0.07, 0.12, 'square', 0.06); });
    s.guncelle = function (dt) {
      s.t += dt;
      if (yuzVar) {
        window.kirpT = 3;                                        // kendi kendine kirpmasin
        if (s.t > 0.05 && s.t < SURE - ACIL) window.kirp = 0.1;  // gozler kirpar gibi kapanir ve kapali kalir
        bak(W / 2, H / 2, 0.3);
      }
      var sn = new Date().getSeconds();
      if (sn !== sonSn && s.t > 0.6 && s.t < SURE - 0.8) { sonSn = sn; ses(function (t) { window.nota(2200, t, 0.015, 'square', 0.025); }); }
      return s.t > SURE;
    };
    s.ciz = function () {
      var gor = kenet((s.t - KAPAN * 0.6) / 0.35, 0, 1) * (1 - kenet((s.t - (SURE - ACIL - 0.25)) / 0.35, 0, 1));
      if (gor <= 0) return;
      var d = new Date(), hh = ('0' + d.getHours()).slice(-2), mm = ('0' + d.getMinutes()).slice(-2), G = gozler();
      var renk = window.RENK || '#22e6ff';
      g.save();
      // kapali gozun ince cizgisi rakamlarin arkasinda kalmasin
      g.globalAlpha = gor; g.fillStyle = '#000';
      ['sol', 'sag'].forEach(function (k2) { var q = G[k2]; g.fillRect(q.x - q.w * 0.75, q.y - H * 0.05, q.w * 1.5, H * 0.1); });
      g.fillStyle = renk; g.shadowColor = renk; g.shadowBlur = H * 0.03;
      [['sol', hh], ['sag', mm]].forEach(function (c) {
        var goz = G[c[0]], yuk = Math.min(goz.w * 1.05, H * 0.46) * (0.85 + 0.15 * gor), gen = yuk * 0.5, ara = gen * 0.28;
        var x0 = goz.x - (gen * 2 + ara) / 2, y0 = (goz.y || H / 2) - yuk / 2;
        rakam(c[1][0], x0, y0, gen, yuk); rakam(c[1][1], x0 + gen + ara, y0, gen, yuk);
      });
      // iki nokta: gozlerin ortasinda, saniyede bir
      if (d.getMilliseconds() < 600) {
        var r = H * 0.022, ox = (G.sol.x + G.sag.x) / 2, oy = (G.sol.y + G.sag.y) / 2;
        g.beginPath(); g.arc(ox, oy - H * 0.07, r, 0, TAU); g.arc(ox, oy + H * 0.07, r, 0, TAU); g.fill();
      }
      g.restore();
    };
    function rakam(ch, x, y, w, h) {                            // 7 parcali, uclari egik parlak rakam
      var segs = SEGMENT[ch] || '', k = w * 0.2, b = k * 0.5, yh = h / 2;
      var P = {
        a: [x + b, y, w - 2 * b, k, 'y'], g: [x + b, y + yh - k / 2, w - 2 * b, k, 'y'], d: [x + b, y + h - k, w - 2 * b, k, 'y'],
        f: [x, y + b, k, yh - b, 'd'], b: [x + w - k, y + b, k, yh - b, 'd'], e: [x, y + yh, k, yh - b, 'd'], c: [x + w - k, y + yh, k, yh - b, 'd']
      };
      for (var i = 0; i < segs.length; i++) {
        var q = P[segs[i]], sx = q[0], sy = q[1], sw = q[2], sh = q[3], u = Math.min(sw, sh) / 2;
        g.beginPath();
        if (q[4] === 'y') { g.moveTo(sx, sy + sh / 2); g.lineTo(sx + u, sy); g.lineTo(sx + sw - u, sy); g.lineTo(sx + sw, sy + sh / 2); g.lineTo(sx + sw - u, sy + sh); g.lineTo(sx + u, sy + sh); }
        else { g.moveTo(sx + sw / 2, sy); g.lineTo(sx + sw, sy + u); g.lineTo(sx + sw, sy + sh - u); g.lineTo(sx + sw / 2, sy + sh); g.lineTo(sx, sy + sh - u); g.lineTo(sx, sy + u); }
        g.closePath(); g.fill();
      }
    }
    s.temizle = function () { if (yuzVar) window.kirpT = 1.5; };
    return s;
  }

  // ============================================================ yonetim
  var TURLER = { kedi: Kedi, kus: Kus, ruzgar: Ruzgar, yagmur: Yagmur, kar: Kar, saat: function () { return Saat(false); } };
  var aktif = null, bekliyor = false, sonTur = '', sonKedi = '', sonHareket = performance.now(), bekleme = beklemeSec(), sonZaman = 0;
  function beklemeSec() { return (window.olayBeklemeSn ? window.olayBeklemeSn : rnd(120, 300)) * 1000; }   // 2-5 dk
  function uygun() {
    if (window.olaylarKapali) return false;
    if (document.visibilityState && document.visibilityState !== 'visible') return false;
    if (window.mod === 'uyku') return false;               // uyurken (sessiz saatlerde) rahatsiz etme
    if (window.mod === 'olu' || olumVar()) return false;   // internet yokken (olum korkusu) suprizi yok
    if (havaTutuyor || (hava && hava.gecis && hava.gecis())) return false;   // hava gecisi suruyor
    if (performance.now() < (window.yuzMesgulBitis || 0)) return false;     // yuz konusuyor / ag olayi yeni oldu
    if (bekleyenMod) return false;                                          // once bekleyen ruh hali gorunsun
    return true;
  }
  function baslat(ad) {
    var OZEL = { dusun: 1, kedikus: 1, kedikosu: 1, kedikesif: 1, kedisevgi: 1 };
    if (!TURLER[ad] && !OZEL[ad]) {
      var adlar = hava ? (window.THREE ? ['dusun'] : [])              // hava modu varken sadece dusunme
                       : ['kedi', 'kedi', 'kus', 'ruzgar', 'yagmur', 'kar', 'saat'].concat(window.THREE ? ['dusun'] : []).filter(function (a) { return a !== sonTur; });
      if (!adlar.length) return;
      ad = adlar[Math.floor(Math.random() * adlar.length)];
    }
    if (hava && hava.ad === ad) return;                       // ayni hava zaten suruyor
    sonTur = ad;
    sonZaman = 0;
    olayVar = true;
    if (ad === 'dusun') {
      if (!ucHazirla()) { aktif = null; return; }
      aktif = Dusun3B(); donguBaslat(); return;
    }
    if (ad === 'kus' && window.THREE) {
      bekliyor = true;
      ucModel('kus', function (gl) {
        bekliyor = false;
        var olay = null;
        try { if (gl) olay = Kus3B(gl); } catch (e) { olay = null; }
        aktif = olay || Kus();                     // 3B olmazsa 2B kus
        donguBaslat();
      });
      return;
    }
    if (/^kedi/.test(ad) && window.THREE) {
      // kedi: cogu zaman tek basina (sevgi / kesif / kosu), bazen kusu kovalar
      var senaryo = { kedikosu: 'kosu', kedikesif: 'kesif', kedisevgi: 'sevgi' }[ad] || null;
      var kusla = ad === 'kedikus' || (ad === 'kedi' && sonKedi !== 'kovala' && Math.random() < 0.25);
      if (!senaryo && !kusla) {
        var r = Math.random(), secenek = r < 0.45 ? 'sevgi' : r < 0.75 ? 'kesif' : 'kosu';
        if (secenek === sonKedi) secenek = secenek === 'sevgi' ? 'kesif' : 'sevgi';     // ayni sahne ust uste gelmesin
        senaryo = secenek;
      }
      sonKedi = kusla ? 'kovala' : senaryo;
      bekliyor = true;
      ucModel('kedi', function (gk) {
        if (!kusla) {
          bekliyor = false;
          var olay = null;
          try { if (gk) olay = Kedi3B(gk, { senaryo: senaryo }); } catch (e) { olay = null; }
          aktif = olay || Kedi();                  // 3B olmazsa 2B kedi
          donguBaslat();
          return;
        }
        ucModel('kus', function (gb) {
          bekliyor = false;
          var olay = null;
          try { if (gk && gb) olay = KediKus(gk, gb); } catch (e) { olay = null; }
          aktif = olay || Kedi();
          donguBaslat();
        });
      });
      return;
    }
    aktif = TURLER[ad]();
    donguBaslat();
  }
  function bitir() {
    if (aktif && aktif.temizle) aktif.temizle();
    aktif = null;
    olayVar = false;
    if (!hava) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); }
    if (ruzgarSes) { try { ruzgarSes.stop(); } catch (e) { } ruzgarSes = null; }
    ruhGeri();                      // olay sirasinda gelen ruh hali kilit acilinca (1,5 sn sakinlikten sonra) uygulanir
    sonHareket = performance.now(); bekleme = beklemeSec();
  }
  // ---- tek cizim dongusu: kalici hava + o anki olay birlikte
  var donuyor = false;
  function donguBaslat() { if (!donuyor) { donuyor = true; sonZaman = 0; cv.style.display = ''; requestAnimationFrame(kare); } }
  function ilerlet(dt) {
    if (aktif && aktif.guncelle(dt)) bitir();
    if (hava && hava.guncelle(dt)) havaBitti();
  }
  function ciz() {
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.clearRect(0, 0, W, H);
    if (hava) hava.ciz();
    if (aktif) aktif.ciz();
  }
  function kare(t) {
    if (!aktif && !hava) { donuyor = false; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); cv.style.display = 'none'; return; }
    var dt = sonZaman ? Math.min(0.05, (t - sonZaman) / 1000) : 0.016;
    sonZaman = t;
    requestAnimationFrame(kare);
    try { ilerlet(dt); ciz(); dongHata = 0; }
    catch (e) {                                           // koruma: bozulan olay kapanir, ust uste bozulursa hava da
      if (window.console) console.warn('olay hatasi', e);
      try { if (aktif) bitir(); } catch (e2) { aktif = null; olayVar = false; }
      if (++dongHata >= 3 && hava) { try { if (hava.temizle) hava.temizle(); } catch (e3) { } hava = null; havaTutuyor = false; dongHata = 0; }
    }
  }
  var dongHata = 0;

  // ---- kalici hava modu: 'yagmur' | 'kar' | 'ruzgar' | 'acik' (yok)
  var hava = null, havaSiradaki = null;
  var HAVALAR = { yagmur: function () { return Yagmur(true); }, kar: function () { return Kar(true); }, ruzgar: KaliciRuzgar };
  function havaBaslat(tur) {
    if (!HAVALAR[tur]) return;
    if (aktif && (aktif.ad === tur || aktif.ad === 'yagmur' || aktif.ad === 'kar' || aktif.ad === 'ruzgar')) bitir();   // ayni turden kisa olay varsa bitsin
    hava = HAVALAR[tur]();
    donguBaslat();
  }
  function havaBitti() {
    if (hava && hava.temizle) hava.temizle();
    hava = null; havaTutuyor = false;
    ruhGeri();
    var s2 = havaSiradaki; havaSiradaki = null;
    if (s2) havaBaslat(s2);
  }
  // Uygulama (ayarlar ya da gercek hava) buradan cagirir. Hava degisirse once eskisinin sonu oynar, sonra yenisi baslar.
  window.havaAyarla = function (tur) {
    if (!HAVALAR[tur]) tur = null;
    if (hava && tur === hava.ad && !havaSiradaki) return;
    if (hava) { havaSiradaki = tur; if (hava.bitir) hava.bitir(); return; }
    if (tur) havaBaslat(tur);
  };
  window.havaDurum = function () { return hava ? { ad: hava.ad, t: hava.t, siradaki: havaSiradaki, silT: hava.silT, tut: havaTutuyor } : null; };
  var sonSaatBasi = -1;
  setInterval(function () {
    var d = new Date();
    // saat basi: gozler saati gosterir (sessiz saatlerde / uyurken degil; yuz mesgulse o saat atlanir)
    if (d.getMinutes() === 0 && d.getHours() !== sonSaatBasi && !aktif && !bekliyor && uygun() && !hava) {
      sonSaatBasi = d.getHours(); sonTur = 'saat'; olayVar = true; sonZaman = 0; aktif = Saat(true); donguBaslat(); return;
    }
    if (!aktif && !bekliyor && uygun() && performance.now() - sonHareket > bekleme) baslat();
  }, 1000);
  addEventListener('pointerdown', function () {
    sonHareket = performance.now(); sonDokunma = sonHareket;
    if (aktif && aktif.kacir) aktif.kacir();               // dokununca kedi kacar, kus ucar
    else if (hava && hava.kacir) hava.kacir();             // hava modunda: silecek gelir / kar silkelenir
  }, true);
  if (window.havaBaslangic) window.havaAyarla(window.havaBaslangic);   // uygulama acilista ayarli havayi verir

  // uygulama ya da onizleme buradan tetikler: olayBaslat('kedi' | 'kus' | 'ruzgar' | 'yagmur')
  // test: kareleri elle ilerletir (yuzu de birlikte); onizleme paneli arka plandayken kullanilir
  var testZaman = 0;
  window.olayAdim = function (n, dt) {
    dt = dt || 0.033;
    var raf = window.requestAnimationFrame;
    window.requestAnimationFrame = function () { };
    testZaman = (window.ciz && window.ciz.son) || performance.now();
    try {
      for (var i = 0; i < n; i++) {
        testZaman += dt * 1000;
        if (typeof window.ciz === 'function') window.ciz(testZaman);
        ilerlet(dt);
      }
      ciz();
    } finally { window.requestAnimationFrame = raf; if (window.ciz) window.ciz.son = performance.now(); }   // gercek kareler negatif sure gormesin
  };
  window.olayDurum = function () { return aktif ? { ad: aktif.ad, t: aktif.t, silT: aktif.silT, W: W, H: H } : { yok: true, bekliyor: bekliyor }; };
  window.olayBaslat = function (ad) { if (bekliyor) return; if (aktif) bitir(); baslat(ad); };
  // ag_yuz.js (olum korkusu, kim yavaslatiyor): suren boşta olayi kesip ruh halini hemen uygular
  window.yuzModZorla = function (m) { if (aktif) bitir(); bekleyenMod = null; if (asilModSec) modUygula(m); };
  window.olayBitir = function () { if (aktif) bitir(); };
  window.yuzGozler = gozler;                               // ag_yuz.js: kulaklik gibi gozlere oturan cizimler icin
  if (window.THREE) setTimeout(function () { ucModel('kedi', function () { ucModel('kus', function () { }); }); }, 3000);   // modelleri onceden yukle
})();
