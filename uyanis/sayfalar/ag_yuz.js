/*
 * ag_yuz.js - Modem Surat: Uyanis. Yuzun ustune AG ve BEYIN katmani (egitim amacli, kendi modemimiz).
 *
 * Modemdeki surat v4 ag olaylarini (/durum: olay, os, soz, alt, ic) ve beynin cumlelerini verir. Bu dosya:
 *   - yeni ruh hallerini ekler: olu, supheli, yorgun (dusunuyor olaylar.js'de)
 *   - olum korkusu: internet kopunca EKG, yavaslayan kalp sesi, duz cizgi, gri gozler; gelince elektrik soku ve "YASIYORUM!"
 *   - "Interneti kim yavaslatiyor?": cihaza takma adiyla bakip kas catar (MAC/IP asla gosterilmez)
 *   - konusma balonu: harf harf yazilir, kisilige gore piksel "konusma" sesi
 *   - bilgisayar altyazisi ve altyaziya tepki (gol, korku, kahkaha)
 *   - beyin dusunurken (mod dusunuyor) 3B el kafasini kasir
 * Uygulama window.uygAyar ile ayarlari verir, degisince uygAyarGuncelle({...}) cagirir.
 */
(function () {
  'use strict';
  if (window.__agYuz || typeof window.modSec !== 'function') return;
  window.__agYuz = 1;

  var A = window.uygAyar || {};
  function ayar(k, v) { return A[k] === undefined ? v : A[k]; }
  function adlar() { var t = ayar('takmaAd', {}); if (typeof t === 'string') { try { t = JSON.parse(t || '{}'); } catch (e) { t = {}; } } return t || {}; }

  // ------------------------------------------------------------ yeni ruh halleri
  var M = window.MODLAR, I = window.ISIM || {};
  M.olu = { boy: 0.06, yuv: 0.5, bak: 0, bakY: 0.5 };
  M.supheli = { ust: 0.42, aci: 0.16, boy: 0.9, bak: 0.2 };
  M.yorgun = { ust: 0.34, aci: -0.14, boy: 0.9, bakY: 0.35, bak: 0.3 };
  M.dans = { alt: 0.38, boy: 0.98, bak: 0 };                          // muzik: gulen gozler, bakisi muzik yonetir
  if (!M.dusunuyor) M.dusunuyor = { sol: 1.06, sag: 0.9, ustSag: 0.34, bak: 0.12, bakY: -0.55 };
  I.dans = 'DANS'; I.olu = 'ÖLÜ'; I.supheli = 'ŞÜPHELİ'; I.yorgun = 'YORGUN'; I.dusunuyor = 'DÜŞÜNÜYOR';
  var G = window.GIRIS || {};
  function n(f, t, s, tip, v, f2) { if (window.nota) window.nota(f, t, s, tip, v, f2); }
  function simdi() { return window.ac ? window.ac.currentTime + 0.02 : 0; }
  G.supheli = function (t) { n(220, t, 0.18, 'triangle', 0.25); n(196, t + 0.22, 0.32, 'triangle', 0.25, 180); };
  G.yorgun = function (t) { n(500, t, 0.25, 'sine', 0.12, 380); n(470, t + 0.4, 0.25, 'sine', 0.12, 360); };
  G.dusunuyor = function (t) { n(392, t, 0.12, 'triangle', 0.2); n(440, t + 0.16, 0.12, 'triangle', 0.2); n(494, t + 0.32, 0.2, 'triangle', 0.2); };
  G.olu = function () { };                          // olum sesi asagida (EKG) caliniyor

  // ------------------------------------------------------------ katmanlar
  var stil = document.createElement('style');
  stil.textContent =
    '#agKonus{position:fixed;left:5%;right:5%;bottom:9%;text-align:center;opacity:0;transition:opacity .5s;pointer-events:none;z-index:7}' +
    '#agKonus .kutu{display:-webkit-inline-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;max-width:100%;' +
    'background:rgba(0,0,0,.62);border-radius:1.4vh;padding:.5vh 1.8vh;color:#22e6ff;font:700 5.2vh sans-serif;line-height:1.15;' +
    'letter-spacing:.04em;text-shadow:0 0 1.2vh rgba(34,230,255,.7)}' +
    '#agKonus b{font-weight:700;margin-right:.35em}' +
    '#agAlt{position:fixed;left:8%;right:8%;bottom:2.5%;text-align:center;pointer-events:none;z-index:7;opacity:0;transition:opacity .4s}' +
    '#agAlt span{display:inline-block;background:rgba(0,0,0,.72);color:#f4f7f8;font:500 4.6vh sans-serif;padding:.4vh 1.6vh;border-radius:1vh;' +
    'max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}' +
    '#agBuyuk{position:fixed;left:0;right:0;top:38%;text-align:center;color:#fff;font:900 15vh sans-serif;letter-spacing:.06em;' +
    'text-shadow:0 0 3vh #22e6ff,0 0 6vh #22e6ff;opacity:0;pointer-events:none;z-index:8;transform:scale(.6);transition:opacity .25s,transform .35s}';
  document.head.appendChild(stil);
  function div(id) { var d = document.createElement('div'); d.id = id; document.body.appendChild(d); return d; }
  var konus = div('agKonus'), alt = div('agAlt'), buyuk = div('agBuyuk');
  alt.appendChild(document.createElement('span'));
  var cv = document.createElement('canvas');
  cv.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:6';
  document.body.appendChild(cv);
  var g = cv.getContext('2d'), DPR = Math.min(window.devicePixelRatio || 1, 1.5), W = 0, H = 0, katmanDolu = true;
  function boyut() { W = innerWidth; H = innerHeight; cv.width = W * DPR; cv.height = H * DPR; }
  addEventListener('resize', boyut); boyut();

  // ------------------------------------------------------------ konusma (harf harf + piksel ses)
  var SES_TABAN = { merakli: 880, huysuz: 260, drama: 560 };
  var yazT = null, gizleT = null, konusBitis = 0;
  function konuss(metin, sure) {
    if (!metin || !ayar('konusma', true)) return;
    konusBitis = Date.now() + metin.length * 38 + (sure || Math.max(2600, metin.length * 70));
    window.yuzMesgulBitis = performance.now() + (konusBitis - Date.now()) + 8000;
    clearInterval(yazT); clearTimeout(gizleT);
    var etiket = '', govde = metin, m = /^(Llama|Claude|Gemma|Qwen|Mistral|Phi|Yerel)\s*:\s*/.exec(metin);
    if (m) { etiket = m[1]; govde = metin.slice(m[0].length); }
    konus.innerHTML = '';
    var kutu = document.createElement('div'); kutu.className = 'kutu'; konus.appendChild(kutu);   // gozlerin altinda, en fazla 2 satir
    if (etiket) {
      var b = document.createElement('b'); b.textContent = etiket + ':';
      b.style.color = etiket === 'Claude' ? '#ff9b6b' : '#8fd14f';
      kutu.appendChild(b);
    }
    var sp = document.createElement('span'); kutu.appendChild(sp);
    kutu.style.fontSize = govde.length > 55 ? '3.9vh' : govde.length > 28 ? '4.6vh' : '5.2vh';
    konus.style.opacity = 1;
    var i = 0, taban = SES_TABAN[ayar('kisilik', 'merakli')] || 700;
    yazT = setInterval(function () {
      i++;
      sp.textContent = govde.slice(0, i);
      var ch = govde.charAt(i - 1);
      if (window.ac && window.sesAcik && /[^\s.,!?…]/.test(ch) && i % 2) n(taban * (0.85 + Math.random() * 0.35), simdi(), 0.035, 'square', 0.045);
      if (i >= govde.length) {
        clearInterval(yazT);
        gizleT = setTimeout(function () { konus.style.opacity = 0; }, sure || Math.max(2600, govde.length * 70));
      }
    }, 38);
  }
  window.yuzKonus = konuss;
  function buyukYaz(metin, sure) {
    buyuk.textContent = metin; buyuk.style.opacity = 1; buyuk.style.transform = 'scale(1)';
    setTimeout(function () { buyuk.style.opacity = 0; buyuk.style.transform = 'scale(.6)'; }, sure || 1800);
  }

  // ------------------------------------------------------------ kurala gore cumleler (kisilige gore)
  var SOZ = {
    trafik:   { merakli: ['Vay, veri yağmuru!', 'Biri bir şey mi indiriyor?', 'Paketler uçuşuyor!'],
                huysuz: ['Yine kim bu kadar indiriyor?', 'Bu ne trafik böyle...', 'Benim zamanımda 56K vardı.'],
                drama:  ['VERİ SELİ! Boğuluyorum!', 'Bu kadar paket bir modeme fazla!', 'Taşıyamıyorum artık!'] },
    ping:     { merakli: ['Ping neden bu kadar yüksek?'], huysuz: ['Ping tavan yaptı. Tabii.'], drama: ['Gecikme... beni yavaş yavaş öldürüyor!'] },
    yeni:     { merakli: ['Yeni biri geldi!', 'Merhaba yabancı!'], huysuz: ['Kim davet etti bunu?'], drama: ['Bir yabancı! Kapıları kilitleyin!'] },
    gitti:    { merakli: ['Biri gitti...'], huysuz: ['Gitti. Rahatladım.'], drama: ['Gitme! Beni bırakma!'] },
    port_takildi: { merakli: ['Kablo mu taktın?'], huysuz: ['Bir kablo daha. Ohh.'], drama: ['Bana bir şey bağlandı!'] },
    port_cikti: { merakli: ['Kablo çıktı...'], huysuz: ['Kabloyu çekmeyin!'], drama: ['Damarımı kestiler!'] },
    sikildi:  { merakli: ['Sıkıldım... kimse internete girmiyor mu?'], huysuz: ['Sessizlik. Sonunda.'], drama: ['Herkes beni unuttu...'] },
    olum:     { merakli: ['İnternet... gitti...', 'Ölüyorum galiba...'], huysuz: ['Tabii, yine koptu.', 'Ben de gidiyorum...'],
                drama: ['Bağlantı... koptu...', 'Beni... unutmayın...'] },
    dirildi:  { merakli: ['Bir daha gitme internet!'], huysuz: ['Geri geldim. Kimse sevinmesin.'], drama: ['Ölümden döndüm! YİNE!'] },
    kim:      { merakli: ['İnterneti kim yavaşlatıyor?'], huysuz: ['Kim bu kadar internet yiyor?'], drama: ['Bir hain var aramızda!'] }
  };
  function sec(dizi) { return dizi[Math.floor(Math.random() * dizi.length)]; }
  function kuralSoz(tur) {
    var t = SOZ[tur]; if (!t) return '';
    return sec(t[ayar('kisilik', 'merakli')] || t.merakli);
  }

  // ------------------------------------------------------------ olum korkusu
  var olu = { var: false, t: 0, ekg: [], bitis: 0 }, renkBizde = false;
  var asilRenk = window.RENK || '#22e6ff', GRI = [120, 132, 140], CYAN = [34, 230, 255];
  function renkKarisim(a) {
    var r = Math.round(CYAN[0] + (GRI[0] - CYAN[0]) * a), gg = Math.round(CYAN[1] + (GRI[1] - CYAN[1]) * a), b = Math.round(CYAN[2] + (GRI[2] - CYAN[2]) * a);
    return 'rgb(' + r + ',' + gg + ',' + b + ')';
  }
  function olumBasla() {
    if (olu.var) return;
    olu.var = true; olu.t = 0; olu.ekg = [];
    window.__yuzOlu = true;                                          // olaylar.js: her sey durur, ruh hali bekler
    if (!window.modemVar) window.otomatik = false;                   // modemsiz (onizleme): yuz kendi kendine mod degistirmesin
    if (window.yuzModZorla) window.yuzModZorla('saskin');            // once korku: gozler buyur
    setTimeout(function () { if (olu.var && window.yuzModZorla) window.yuzModZorla('olu'); }, 1400);
    // kalp atislari yavaslar, sonra duz cizgi
    var t0 = simdi(), araliklar = [0, 0.75, 1.6, 2.6, 3.9];
    araliklar.forEach(function (a, i) { olu.ekg.push(a); n(988, t0 + a, 0.09, 'sine', 0.22 - i * 0.03); });
    n(988, t0 + 5.3, 2.6, 'sine', 0.16);                              // biiiiiip
    olu.duz = 5.3;
    var s1 = kuralSoz('olum');
    if (ayar('beyin', 'kural') === 'kural') { konuss(s1, 2200); setTimeout(function () { if (olu.var) konuss(kuralSoz('olum'), 3500); }, 3200); }
  }
  function dirilis() {
    if (!olu.var) return;
    olu.var = false;
    window.__yuzOlu = false;
    if (!window.modemVar) setTimeout(function () { window.otomatik = true; }, 6000);
    var t0 = simdi();
    n(180, t0, 0.9, 'sawtooth', 0.12, 1900);                         // defibrilator sarj
    n(60, t0 + 0.95, 0.35, 'square', 0.5, 30);                       // GUM
    setTimeout(function () {
      flas = 1; window.RENK = asilRenk; renkBizde = false;
      if (window.yuzModZorla) window.yuzModZorla('heyecanli');
      buyukYaz('YAŞIYORUM!', 2000);
      var tt = simdi(); [523, 659, 784, 1047, 1319].forEach(function (f, i) { n(f, tt + 0.25 + i * 0.07, 0.1, 'square', 0.12); });
      if (ayar('beyin', 'kural') === 'kural') setTimeout(function () { konuss(kuralSoz('dirildi')); }, 2100);
    }, 950);
  }
  var flas = 0;

  // ------------------------------------------------------------ kim yavaslatiyor
  function kimGoster(id, bekledi) {
    if ((window.yuzKilitli && window.yuzKilitli())) {
      if ((bekledi || 0) < 20000) setTimeout(function () { kimGoster(id, (bekledi || 0) + 500); }, 500);
      return;
    }
    var ad = adlar()[id];
    if (window.yuzModZorla) window.yuzModZorla('supheli');
    var yon = Math.random() < 0.5 ? -1 : 1;
    window.hbx = yon * 1.15; window.hby = 0.2; window.dokunT = 9;    // gozler bir yana kayar, orada kalir
    konuss(kuralSoz('kim'), 1600);
    setTimeout(function () {
      konuss(ad ? ad + ', sensin!' : 'Bilinmeyen bir cihaz!', 3500);
      if (window.ac) { var t = simdi(); n(140, t, 0.25, 'sawtooth', 0.15); n(110, t + 0.28, 0.4, 'sawtooth', 0.15); }
    }, 2300);
  }

  // ------------------------------------------------------------ altyazi ve tepki
  var altGizle = null, sonTepki = 0;
  function altyaziGoster(t) {
    if (!ayar('pcAltyazi', false) || !t) { alt.style.opacity = 0; return; }
    alt.firstChild.textContent = t; alt.style.opacity = 1;
    clearTimeout(altGizle); altGizle = setTimeout(function () { alt.style.opacity = 0; }, 5000);
    if (!ayar('pcTepki', true) || Date.now() - sonTepki < 8000) return;
    var k = t.toLocaleLowerCase('tr'), tep = null;
    if (/\bg+o+l+\b|go{2,}l|\bgoal\b/.test(k)) tep = ['gol', 'heyecanli', 'GOOOL!'];
    else if (/çığlık|scream|\bkork|dehşet|\bimdat|a{3,}h|\[(gerilim|korku|ürkütücü)/.test(k)) tep = ['korku', 'saskin', 'Aaaa! Korktum!'];
    else if (/haha|kahkaha|\[(gülüş|gülme|laugh)|\blol\b/.test(k)) tep = ['kahkaha', 'mutlu', 'Hahaha!'];
    if (!tep) return;
    sonTepki = Date.now();
    fetch('/olay?ad=' + tep[0] + '&mod=' + tep[1] + '&sure=6000&r=' + Date.now()).catch(function () { });
    if (tep[0] === 'gol') buyukYaz(tep[2], 1600);
    else if (Date.now() > konusBitis) konuss(tep[2], 1800);          // beynin cumlesini ezme
  }

  // ------------------------------------------------------------ modemden gelenler
  var ilk = true, sonOs = -1, sonSoz = '', sonAlt = '', sonMod = '', kuralBekle = null;
  var KURAL_OLAY = /^(trafik|ping|yeni|gitti|port_takildi|port_cikti|sikildi|kim)$/;
  function olayIsle(ad) {
    var tur = ad.split(':')[0], id = ad.split(':')[1];
    // bilgisayardaki kontrol merkezi: telefondaki surprizleri ve havayi uzaktan tetikler (goster:kedi, hava:kar)
    if (tur === 'goster' && id && /^[a-z]+$/.test(id)) { if (window.olayBaslat) window.olayBaslat(id); return; }
    if (tur === 'hava' && id && /^[a-z]+$/.test(id)) { if (window.havaAyarla) window.havaAyarla(id); return; }
    window.yuzMesgulBitis = Math.max(window.yuzMesgulBitis || 0, performance.now() + 12000);
    if (tur === 'olum') return olumBasla();
    if (tur === 'dirildi') return dirilis();
    if (tur === 'kim') return kimGoster(id);
    if (tur === 'muzik') return muzikBasla(+id);
    if (tur === 'muzik_bitti') return muzikBitir();
    if (!KURAL_OLAY.test(tur)) return;
    var s = kuralSoz(tur), ad2 = id && adlar()[id];
    if (ad2 && tur === 'yeni') s = sec(['Hoş geldin ' + ad2 + '!', ad2 + ' geldi!']);
    if (ad2 && tur === 'gitti') s = ad2 + ' gitti...';
    if (ayar('beyin', 'kural') === 'kural') konuss(s);
    else {                                                            // beyin bilgisayarda: 5 sn cevap gelmezse kural cumlesi
      var bekSoz = sonSoz; clearTimeout(kuralBekle);
      kuralBekle = setTimeout(function () { if (sonSoz === bekSoz) konuss(s); }, 5000);
    }
  }
  var asilDurum = window.durumUygula;
  window.durumUygula = function (d, t0, t1) {
    asilDurum(d, t0, t1);
    try { agDurum(d); } catch (e) { if (window.console) console.warn('ag katmani hatasi', e); }   // koruma
  };
  function agDurum(d) {
    if (!d || d.os === undefined) return;                             // eski surat (v3): sadece yuz
    if (ilk) { ilk = false; sonOs = d.os; sonSoz = d.soz || ''; sonAlt = d.alt || ''; if (d.mod === 'olu') { olu.var = true; olu.duz = -1; window.__yuzOlu = true; } if (d.mod === 'dans') muzikBasla(120); return; }
    if (d.os !== sonOs) { sonOs = d.os; olayIsle(d.olay || ''); }
    if ((d.soz || '') !== sonSoz) { sonSoz = d.soz || ''; clearTimeout(kuralBekle); konuss(sonSoz); }
    if ((d.alt || '') !== sonAlt) { sonAlt = d.alt || ''; altyaziGoster(sonAlt); }
    if (d.mod !== sonMod) {
      if (d.mod === 'dusunuyor' && window.dusunmeGoster && !(window.yuzKilitli && window.yuzKilitli())) window.dusunmeGoster();   // beyin dusunuyor: el kafasini kasir (yuz bossa)
      if (sonMod === 'olu' && d.mod !== 'olu' && olu.var) dirilis();
      // beynin cevabi geldi: el hala kasiyorsa birak, cevabin ifadesi hemen gorunsun
      else if (sonMod === 'dusunuyor' && window.olayDurum && window.olayDurum().ad === 'dusun' && window.yuzModZorla) window.yuzModZorla(d.mod);
      sonMod = d.mod;
    }
  };

  // ------------------------------------------------------------ ayarlari modeme bildir
  function modemeAyar() {
    var h = Math.max(0, Math.min(2, Math.round((+ayar('hassasiyet', 3) - 1) / 2)));     // 1-5 -> 0-2
    fetch('/ayar?beyin=' + encodeURIComponent(ayar('beyin', 'kural')) + '&kisilik=' + encodeURIComponent(ayar('kisilik', 'merakli')) + '&r=' + Date.now()).catch(function () { });
    fetch('/ag?hassas=' + h + '&duygu=' + (ayar('agDuygu', true) ? 1 : 0) + '&r=' + Date.now()).catch(function () { });
    if (!ayar('pcAltyazi', false)) alt.style.opacity = 0;
  }
  window.uygAyarGuncelle = function (y) { for (var k in y) A[k] = y[k]; modemeAyar(); };
  // Acilista: modem yeni acildiysa (ayarlar fabrika: kural + sevimli) telefonun ayarini gonder; degilse modemdeki
  // ayari benimse (bilgisayardaki kontrol merkezi de degistirebiliyor, telefon onu ezmesin).
  fetch('/ag?r=' + Date.now()).then(function (r) { return r.json(); }).then(function (a) {
    if (!a || (a.beyin === 'kural' && a.kisilik === 'sevimli')) return modemeAyar();
    A.beyin = a.beyin; A.kisilik = a.kisilik;
    if (window.SuratApp && window.SuratApp.ayarYaz) {
      window.SuratApp.ayarYaz('beyin', a.beyin); window.SuratApp.ayarYaz('kisilik', a.kisilik);
    }
  }).catch(function () { modemeAyar(); });

  // ------------------------------------------------------------ gosteri: secenekler ekranindaki "Simdi goster"
  function modemeYada(yol, yoksa) {
    fetch(yol + '&r=' + Date.now()).then(function (r) { if (!r.ok) throw 0; }).catch(function () { yoksa(); });
  }
  var asilOlayBaslat = window.olayBaslat;
  window.olayBaslat = function (ad) {
    if (ad === 'olum') {                                              // modem de olu deseni oynatir, 11 sn sonra dirilir
      modemeYada('/olay?ad=olum&mod=olu&sure=60000&zorla=1', olumBasla);           // modem yoksa (onizleme) yuz kendi oynar
      setTimeout(function () { modemeYada('/olay?ad=dirildi&mod=heyecanli&sure=8000&zorla=1', dirilis); }, 11000);
      return;
    }
    if (ad === 'kim') {
      var ids = Object.keys(adlar()), id = ids.length ? ids[Math.floor(Math.random() * ids.length)] : 'bilinmiyor';
      modemeYada('/olay?ad=kim:' + id + '&mod=supheli&sure=9000&zorla=1', function () { kimGoster(id); });
      return;
    }
    if (asilOlayBaslat) asilOlayBaslat(ad);
  };

  // ------------------------------------------------------------ cizim: EKG, gri gozler, flas, ter
  var son = 0, ter = [];
  function kare(t) {
    requestAnimationFrame(kare);
    var dt = son ? Math.min(0.05, (t - son) / 1000) : 0.016; son = t;
    // cizilecek bir sey yoksa katmani gizle (eski telefonda bos tam ekran katman bile kare kaybettirir)
    var is = kavus.t >= 0 || olu.var || muzik.var || muzik.kulak > 0.01 || muzik.notalar.length || ter.length || flas > 0 || pil.simsekT >= 0 || pil.gosterT > 0 || (pil.y >= 0 && !pil.s && pil.y <= 20)
             || window.mod === 'yorgun' || renkBizde;
    if (!is) { if (katmanDolu) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); cv.style.display = 'none'; katmanDolu = false; } return; }
    if (!katmanDolu) { cv.style.display = ''; katmanDolu = true; }
    g.setTransform(DPR, 0, 0, DPR, 0, 0); g.clearRect(0, 0, W, H);
    // olu: renk griye kayar; modemin kirmizi LED'iyle ayni anda gozler hafifce parlar
    if (olu.var) {
      olu.t += dt;
      var a = Math.min(1, olu.t / 4);
      var nab = 0;
      if (window.modemVar && window.mod === 'olu') {
        var tm = performance.now() + window.ofs - window.modBas;
        if (tm > 3300) { var x = (tm - 3300) % 2500; nab = (x < 90 || (x >= 260 && x < 330)) ? 1 : 0; }
      }
      window.RENK = nab ? renkKarisim(a * 0.4) : renkKarisim(a); renkBizde = true;
      if (olu.duz >= 0 && olu.t < olu.duz + 3.2) ekgCiz(olu.t);
    } else if (renkBizde && !flas) { window.RENK = asilRenk; renkBizde = false; }
    // yorgun: alindan ter damlalari
    if (window.mod === 'yorgun' && Math.random() < dt * 1.6) ter.push({ x: W / 2 + (Math.random() < 0.5 ? -1 : 1) * W * (0.08 + Math.random() * 0.25), y: H * 0.12, v: 0, t: 0 });
    for (var i = ter.length - 1; i >= 0; i--) {
      var d = ter[i]; d.t += dt; d.v += H * 0.6 * dt; d.y += d.v * dt;
      g.globalAlpha = Math.max(0, 1 - d.t / 1.6); g.fillStyle = '#9fe8ff';
      g.beginPath(); g.moveTo(d.x, d.y - H * 0.025); g.quadraticCurveTo(d.x + H * 0.012, d.y, d.x, d.y + H * 0.008);
      g.quadraticCurveTo(d.x - H * 0.012, d.y, d.x, d.y - H * 0.025); g.fill();
      if (d.t > 1.6) ter.splice(i, 1);
    }
    g.globalAlpha = 1;
    muzikCiz(dt);
    kavusCiz(dt);
    pilCiz(dt, t / 1000);
    if (flas > 0) { g.fillStyle = 'rgba(255,255,255,' + flas + ')'; g.fillRect(0, 0, W, H); flas = Math.max(0, flas - dt * 1.8); }
  }
  function ekgCiz(t) {
    var y0 = H * 0.94, gen = W, hiz = W * 0.32, x0 = (t * hiz) % gen;
    g.strokeStyle = 'rgba(80,255,140,0.9)'; g.lineWidth = Math.max(2, H * 0.006); g.shadowColor = '#50ff8c'; g.shadowBlur = 10;
    g.beginPath();
    for (var x = 0; x <= x0; x += 3) {
      var zt = t - (x0 - x) / hiz, y = y0;
      for (var k = 0; k < olu.ekg.length; k++) {
        var u = zt - olu.ekg[k];
        if (u > 0 && u < 0.22) y = y0 - Math.sin(u / 0.22 * Math.PI * 2) * H * 0.05 * (1 - k * 0.15) * (u < 0.11 ? 1 : 0.4);
      }
      if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke(); g.shadowBlur = 0;
    var bas = Math.max(0, Math.min(1, (t - olu.duz - 2.2)));          // duz cizgiden sonra soner
    if (bas > 0) { g.fillStyle = 'rgba(0,0,0,' + bas + ')'; g.fillRect(0, y0 - H * 0.07, W, H * 0.13); }
  }
  requestAnimationFrame(kare);

  // ------------------------------------------------------------ PIL VE SARJ
  // Uygulama pilDurum({y: yuzde, s: sarjda}) cagirir. Takilinca: simsek, "power-up" sesi, mutlu yuz.
  // Cikinca: saskin yuz, inen ses. Pil %20'nin altinda (sarjda degilken) kosede pil simgesi kalir; %10'da yanip soner,
  // yuz uykulu olur. Ruh hali modeme /olay ile gider (LED'ler de tepki verir); yuz kilitliyse modem sirada bekletir.
  var pil = { y: -1, s: false, gosterT: 0, simsekT: -1, uyardi20: false, uyardi10: false, dolduDedi: false };
  var PIL_SOZ = {
    takildi: { merakli: ['Oh be, şarj geldi!', 'Yemek vakti! Elektrik!'], huysuz: ['Nihayet. Açlıktan ölüyordum.'], drama: ['Hayat damarıma geri bağlandım!'] },
    cikti:   { merakli: ['Hey! Fişimi çektiler!'], huysuz: ['Kim çekti fişimi?!'], drama: ['Fişimi... çektiler... neden?!'] },
    az:      { merakli: ['Pilim azalıyor...'], huysuz: ['Pil bitiyor, haberiniz olsun.'], drama: ['Gücüm... tükeniyor...'] },
    cokAz:   { merakli: ['Beni şarja takar mısın?'], huysuz: ['Takın şu şarjı artık!'], drama: ['Son nefesim! Şarj!'] },
    doldu:   { merakli: ['Pilim doldu, hazırım!'], huysuz: ['Doldu. Çekebilirsiniz.'], drama: ['Gücüm geri geldi! Durdurulamam!'] }
  };
  function pilSoz(tur) { var t = PIL_SOZ[tur]; return sec(t[ayar('kisilik', 'merakli')] || t.merakli); }
  function pilRuh(ad, m, sure) {                    // modeme sor (LED'ler de), modem yoksa yuz kendisi
    modemeYada('/olay?ad=' + ad + '&mod=' + m + '&sure=' + sure, function () { if (window.modSec) window.modSec(m); });
  }
  window.pilDurum = function (d) {
    if (!d || d.y < 0) return;
    var ilkMi = pil.y < 0, eskiS = pil.s, eskiK = pil.k;
    pil.y = d.y; pil.s = !!d.s; pil.k = d.k || '';
    if (ilkMi) { pil.uyardi20 = pil.y <= 20; pil.uyardi10 = pil.y <= 10; pil.dolduDedi = pil.y >= 100; return; }
    if (pil.s !== eskiS) {
      pil.gosterT = 6;
      if (pil.s && pil.k === 'modem') { pil.dolduDedi = pil.y >= 100; pil.gosterT = 0; return modemeKavus(); }
      if (!pil.s && eskiK === 'modem') { pil.gosterT = 4; return modemdenKop(); }
      if (pil.s) {
        pil.simsekT = 0; pil.dolduDedi = pil.y >= 100;
        var t = simdi(); [262, 330, 392, 523, 659, 784, 1047].forEach(function (f, i) { n(f, t + i * 0.055, 0.07, 'square', 0.08); });
        pilRuh('sarj_takildi', 'mutlu', 5000); konuss(pilSoz('takildi'));
      } else {
        var t2 = simdi(); [784, 523, 392, 262].forEach(function (f, i) { n(f, t2 + i * 0.09, 0.1, 'triangle', 0.12); });
        pilRuh('sarj_cikti', 'saskin', 4000); konuss(pilSoz('cikti'));
        pil.uyardi20 = pil.y <= 20; pil.uyardi10 = pil.y <= 10;   // takili degilken yeniden uyarabilsin
        if (pil.y > 20) pil.uyardi20 = false;
        if (pil.y > 10) pil.uyardi10 = false;
      }
      window.yuzMesgulBitis = Math.max(window.yuzMesgulBitis || 0, performance.now() + 10000);
      return;
    }
    if (!pil.s && pil.y <= 10 && !pil.uyardi10) { pil.uyardi10 = pil.uyardi20 = true; pilRuh('pil_cok_az', 'uykulu', 8000); konuss(pilSoz('cokAz')); }
    else if (!pil.s && pil.y <= 20 && !pil.uyardi20) { pil.uyardi20 = true; pil.gosterT = 6; pilRuh('pil_az', 'yorgun', 7000); konuss(pilSoz('az')); }
    if (pil.s && pil.y >= 100 && !pil.dolduDedi) { pil.dolduDedi = true; pil.gosterT = 5; pilRuh('pil_doldu', 'mutlu', 5000); konuss(pilSoz('doldu')); }
  };
  // ---- MODEME KAVUSMA: telefon modemin kendi kablosuna takilinca (sadece guc, veri yok)
  // Alttan (kablonun geldigi yerden) gozlere enerji akar, gozlerin arasinda patlar, kalp gozler, LED'ler kalp atar.
  var kavus = { t: -1, ters: false };
  var KAVUS_SOZ = { merakli: ['Modemle bağlantı kuruldu, enerjim ondan!', 'Selam ortak! Modemin kablosu bende.'], huysuz: ['Modemin kablosu. Fena değil.'],
                    drama: ['Modem bana gücünü veriyor! Takım olduk!'] };
  var KOP_SOZ = { merakli: ['Kablo çıktı, pilimle devam!'], huysuz: ['Kablo gitti. Sorun değil, pilim var.'], drama: ['Kablo gitti ama ben buradayım!'] };
  function modemeKavus() {
    kavus.t = 0; kavus.ters = false;
    var t0 = simdi();
    n(220, t0, 1.0, 'sawtooth', 0.06, 880);                           // yukselen enerji
    [523, 659, 784, 1047, 1319].forEach(function (f, i) { n(f, t0 + 1.05 + i * 0.06, 0.12, 'triangle', 0.1); });
    n(1568, t0 + 1.45, 0.08, 'square', 0.06); n(2093, t0 + 1.55, 0.18, 'square', 0.06);       // "baglandi" cinglesi
    setTimeout(function () {
      flas = 0.25;
      modemeYada('/olay?ad=modeme_baglandi&mod=mutlu&sure=6000', function () { if (window.modSec) window.modSec('mutlu'); });
      konuss(sec(KAVUS_SOZ[ayar('kisilik', 'merakli')] || KAVUS_SOZ.merakli), 3200);
    }, 1150);
    window.yuzMesgulBitis = Math.max(window.yuzMesgulBitis || 0, performance.now() + 12000);
  }
  function modemdenKop() {
    kavus.t = 0; kavus.ters = true;
    var t0 = simdi(); n(880, t0, 0.7, 'sawtooth', 0.06, 160);
    modemeYada('/olay?ad=modemden_koptu&mod=merakli&sure=4000', function () { if (window.modSec) window.modSec('merakli'); });
    konuss(sec(KOP_SOZ[ayar('kisilik', 'merakli')] || KOP_SOZ.merakli), 2600);
    window.yuzMesgulBitis = Math.max(window.yuzMesgulBitis || 0, performance.now() + 10000);
  }
  window.kavusDene = function (kop) { if (kop) modemdenKop(); else modemeKavus(); };
  function kavusCiz(dt) {
    if (kavus.t < 0) return false;
    kavus.t += dt;
    var T = kavus.t, SURE = kavus.ters ? 1.6 : 3.2;
    if (T > SURE) { kavus.t = -1; return false; }
    var Gz = window.yuzGozler ? window.yuzGozler() : null;
    var hx = W / 2, hy = Gz ? (Gz.sol.y + Gz.sag.y) / 2 : H / 2, alt = H + 10;
    function nokta(u) {                                                  // u: 0 alt (kablo) .. 1 gozlerin arasi
      return { x: hx + Math.sin(u * 7 + T * 3) * W * 0.012 * (1 - u), y: alt + (hy - alt) * u };
    }
    var kabloA = Math.min(1, T / 0.3) * (1 - Math.max(0, (T - (SURE - 0.6)) / 0.6));
    g.save();
    g.globalAlpha = 0.35 * kabloA; g.strokeStyle = '#22e6ff'; g.lineWidth = H * 0.008; g.beginPath();
    for (var u = 0; u <= 1.0001; u += 0.05) { var q = nokta(u); if (u === 0) g.moveTo(q.x, q.y); else g.lineTo(q.x, q.y); }
    g.stroke();
    // akan enerji damlalari
    for (var i = 0; i < 6; i++) {
      var ui = (T * 1.1 - i * 0.12);
      if (kavus.ters) ui = 1 - (T * 1.4 - i * 0.1);
      if (ui < 0 || ui > 1) continue;
      var p2 = nokta(ui), r = H * (0.018 + 0.012 * (1 - i / 6));
      g.globalAlpha = 0.9 * kabloA; g.fillStyle = i % 2 ? '#ff5c8a' : '#e9ffff'; g.shadowColor = '#22e6ff'; g.shadowBlur = H * 0.04;
      g.beginPath(); g.arc(p2.x, p2.y, r, 0, Math.PI * 2); g.fill();
    }
    // varista halka ve kivilcimlar
    if (!kavus.ters && T > 1.1) {
      var k = (T - 1.1) / 1.4;
      if (k < 1) {
        g.globalAlpha = (1 - k) * 0.9; g.strokeStyle = '#ff5c8a'; g.shadowColor = '#ff5c8a'; g.shadowBlur = H * 0.03;
        g.lineWidth = H * 0.012 * (1 - k) + 1;
        g.beginPath(); g.arc(hx, hy, H * (0.05 + 0.5 * k), 0, Math.PI * 2); g.stroke();
        for (var j = 0; j < 12; j++) {
          var a = j / 12 * Math.PI * 2, d = H * (0.06 + 0.42 * k);
          g.fillStyle = j % 2 ? '#22e6ff' : '#ff5c8a';
          g.beginPath(); g.arc(hx + Math.cos(a) * d, hy + Math.sin(a) * d, H * 0.01 * (1 - k) + 1, 0, Math.PI * 2); g.fill();
        }
      }
    }
    g.restore();
    return true;
  }

  function pilCiz(dt, zaman) {
    if (pil.y < 0) return;
    if (pil.gosterT > 0) pil.gosterT -= dt;
    var az = !pil.s && pil.y <= 20, kalici = az;
    var gor = pil.gosterT > 0 ? Math.min(1, pil.gosterT / 0.6, 1) : (kalici ? 1 : 0);
    if (pil.gosterT > 5.4) gor = (6 - pil.gosterT) / 0.6;
    if (gor <= 0.01 && pil.simsekT < 0) return;
    var renk = pil.s ? '#7dff9a' : pil.y <= 10 ? '#ff4d5e' : pil.y <= 20 ? '#ffb347' : '#22e6ff';
    if (!pil.s && pil.y <= 10) gor *= 0.45 + 0.55 * (Math.sin(zaman * 5) > 0 ? 1 : 0.2);           // yanip soner
    var bh = H * 0.05, bw = bh * 1.9, x = W - bw - H * 0.06, y = H * 0.045;
    g.save(); g.globalAlpha = gor; g.strokeStyle = renk; g.fillStyle = renk; g.lineWidth = Math.max(2, bh * 0.1);
    g.shadowColor = renk; g.shadowBlur = bh * 0.35;
    yuvarlak(x, y, bw, bh, bh * 0.18); g.stroke();
    g.fillRect(x + bw, y + bh * 0.3, bh * 0.14, bh * 0.4);                                           // pil ucu
    var dolu = Math.max(0.04, pil.y / 100);
    if (pil.s) dolu = Math.min(1, dolu + (zaman * 0.6 % 1) * (1 - dolu));                              // sarjda dolma dalgasi
    var ic = bh * 0.16;
    g.globalAlpha = gor * 0.9; yuvarlak(x + ic, y + ic, (bw - ic * 2) * dolu, bh - ic * 2, bh * 0.08); g.fill();
    if (pil.s) {                                                                                     // simsek
      g.globalAlpha = gor; g.fillStyle = '#001a20'; g.shadowBlur = 0;
      var cx = x + bw / 2, cy = y + bh / 2, k = bh * 0.42;
      g.beginPath(); g.moveTo(cx + k * 0.15, cy - k); g.lineTo(cx - k * 0.45, cy + k * 0.12); g.lineTo(cx - k * 0.02, cy + k * 0.12);
      g.lineTo(cx - k * 0.18, cy + k); g.lineTo(cx + k * 0.45, cy - k * 0.15); g.lineTo(cx + k * 0.02, cy - k * 0.15); g.closePath(); g.fill();
    }
    g.globalAlpha = gor; g.shadowBlur = bh * 0.3; g.fillStyle = renk; g.font = '700 ' + Math.round(bh * 0.8) + 'px sans-serif';
    g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText('%' + pil.y, x - bh * 0.3, y + bh / 2);
    g.restore();
    // takilinca: gozlerin arasindan buyuk simsek cakar
    if (pil.simsekT >= 0) {
      pil.simsekT += dt;
      var a = pil.simsekT < 0.15 ? pil.simsekT / 0.15 : Math.max(0, 1 - (pil.simsekT - 0.15) / 0.9);
      if (a <= 0) { pil.simsekT = -1; return; }
      var S = H * 0.22, sx = W / 2, sy = H * 0.5;
      g.save(); g.globalAlpha = a; g.fillStyle = '#eaffff'; g.shadowColor = '#7dff9a'; g.shadowBlur = S * 0.3;
      g.beginPath(); g.moveTo(sx + S * 0.12, sy - S); g.lineTo(sx - S * 0.38, sy + S * 0.1); g.lineTo(sx - S * 0.02, sy + S * 0.1);
      g.lineTo(sx - S * 0.16, sy + S); g.lineTo(sx + S * 0.38, sy - S * 0.12); g.lineTo(sx + S * 0.02, sy - S * 0.12); g.closePath(); g.fill();
      g.restore();
    }
  }
  function yuvarlak(x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  if (window.pilBas) window.pilDurum(window.pilBas);

  // ------------------------------------------------------------ MUZIK
  // Bilgisayar muzik algilayinca modem "muzik:<bpm>" olayini gonderir. Yuz: buyuk nota patlamasi, gozlerin ustune
  // kulaklik iner, gozler tempoya gore ziplar ve sallanir, notalar ucusur, altta ekolayzer atar. Bitince kulaklik kalkar.
  var muzik = { var: false, bpm: 120, t: 0, kulak: 0, notalar: [], sonVurus: -1, bitisT: -1 };
  function muzikBasla(bpm) {
    if (olu.var) return;
    var yeni = !muzik.var;
    muzik.var = true; muzik.bpm = bpm >= 60 && bpm <= 200 ? bpm : 120;
    window.yuzMesgulBitis = performance.now() + 3600000;               // muzik surerken bosta surpriz yok
    if (!yeni) return;
    muzik.t = 0; muzik.sonVurus = -1; muzik.bitisT = -1;
    buyukYaz('♪', 1300);
    var t0 = simdi(); [523, 659, 784, 1047, 784, 1047, 1319].forEach(function (f, i) { n(f, t0 + i * 0.07, 0.09, 'square', 0.07); });
    if (window.ac && window.mod !== 'dans' && window.modSec) window.modSec('dans');
  }
  function muzikBitir() {
    if (!muzik.var) return;
    muzik.var = false; muzik.bitisT = 0;
    window.yuzMesgulBitis = performance.now() + 8000;
    konuss(sec({ merakli: ['Müzik bitti, ne güzeldi!', 'Bir şarkı daha!'], huysuz: ['Sonunda sustu.'], drama: ['Şarkı bitti... içim boşaldı.'] }[ayar('kisilik', 'merakli')] || ['Müzik bitti!']), 2500);
  }
  window.muzikDene = function (bpm) { if (bpm === 0) muzikBitir(); else muzikBasla(bpm || 120); };
  function muzikCiz(dt) {
    muzik.kulak += ((muzik.var ? 1 : 0) - muzik.kulak) * Math.min(1, dt * 4);
    if (!muzik.var && muzik.kulak < 0.01 && !muzik.notalar.length) return false;
    muzik.t += dt;
    var vurus = muzik.t * muzik.bpm / 60, faz = vurus % 1, nabiz = Math.exp(-faz * 5) * (muzik.var ? 1 : 0);
    var Gz = window.yuzGozler ? window.yuzGozler() : null;
    // gozler tempoyla: her vurusta yukari ziplar, iki vurusta bir saga sola sallanir
    if (muzik.var && window.dokunT !== undefined) {
      window.hbx = Math.sin(vurus * Math.PI) * 0.55; window.hby = -nabiz * 0.9 + 0.15; window.dokunT = 0.2;
    }
    // her vurusta kulakliktan nota cikar
    var vi = Math.floor(vurus);
    if (muzik.var && vi !== muzik.sonVurus) {
      muzik.sonVurus = vi;
      var taraf = vi % 2 ? 1 : -1, kx = Gz ? (taraf < 0 ? Gz.sol.x - Gz.sol.w * 0.75 : Gz.sag.x + Gz.sag.w * 0.75) : W / 2 + taraf * W * 0.35;
      muzik.notalar.push({ x: kx, y: Gz ? Gz.sol.y : H / 2, vx: taraf * H * 0.05, t: 0, k: vi % 3 ? '♪' : '♫', r: (Math.random() - 0.5) * 0.6,
                           renk: ['#22e6ff', '#ff5c8a', '#ffd166', '#7dff9a'][vi % 4] });
    }
    for (var i = muzik.notalar.length - 1; i >= 0; i--) {
      var q = muzik.notalar[i]; q.t += dt; q.x += q.vx * dt + Math.sin(q.t * 4) * 0.6; q.y -= H * 0.16 * dt;
      g.globalAlpha = Math.max(0, 1 - q.t / 2.6); g.fillStyle = q.renk; g.shadowColor = q.renk; g.shadowBlur = H * 0.02;
      g.save(); g.translate(q.x, q.y); g.rotate(q.r + Math.sin(q.t * 3) * 0.25);
      g.font = '700 ' + Math.round(H * 0.09) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(q.k, 0, 0);
      g.restore();
      if (q.t > 2.6) muzik.notalar.splice(i, 1);
    }
    g.globalAlpha = 1; g.shadowBlur = 0;
    // altta ekolayzer
    var ek = muzik.kulak;
    if (ek > 0.01) {
      var N = 24, bw = W / N;
      for (var b = 0; b < N; b++) {
        var tohum = Math.sin(b * 12.9898 + vi * 78.233) * 43758.5453, rs = tohum - Math.floor(tohum);
        var yuk = H * 0.13 * ek * (0.2 + 0.8 * rs * (0.35 + 0.65 * nabiz) + 0.1 * Math.sin(muzik.t * 6 + b));
        var renk = b / N < 0.5 ? '#22e6ff' : '#ff5c8a';
        g.globalAlpha = 0.55 * ek; g.fillStyle = renk;
        g.fillRect(b * bw + bw * 0.18, H - yuk, bw * 0.64, yuk);
      }
      g.globalAlpha = 1;
    }
    // kulaklik: yukaridan iner, kenarlari vurusta hafif buyur
    if (Gz && muzik.kulak > 0.01) {
      var k = muzik.kulak, ini = (1 - k) * -H * 0.6, cw = Gz.sol.w * 0.34 * (1 + nabiz * 0.06), ch = Gz.sol.w * 0.62 * (1 + nabiz * 0.06);
      var bos = cw * 0.5 + H * 0.045;                                   // yastik gozun parlamasini ortmesin
      var lx = Gz.sol.x - Gz.sol.w * 0.5 - bos, rx = Gz.sag.x + Gz.sag.w * 0.5 + bos, cy = (Gz.sol.y + Gz.sag.y) / 2 + ini;
      var tepe = Math.min(Gz.sol.y - Gz.sol.h / 2, Gz.sag.y - Gz.sag.h / 2) - H * 0.2 + ini;
      g.globalAlpha = k; g.lineCap = 'round';
      g.strokeStyle = '#ff5c8a'; g.shadowColor = '#ff5c8a'; g.shadowBlur = H * 0.03; g.lineWidth = H * 0.028;
      g.beginPath(); g.moveTo(lx, cy - ch * 0.42); g.bezierCurveTo(lx - cw * 0.3, tepe - H * 0.04, rx + cw * 0.3, tepe - H * 0.04, rx, cy - ch * 0.42); g.stroke();
      g.fillStyle = '#2a0f1a';
      [lx, rx].forEach(function (x) {
        yuvarlak(x - cw / 2, cy - ch / 2, cw, ch, cw * 0.45); g.fill();
        g.lineWidth = H * 0.012; g.stroke();
      });
      g.shadowBlur = 0; g.globalAlpha = 1;
    }
    return true;
  }

  // test (bilgisayarda onizleme)
  window.agDurumDene = function (d) { window.durumUygula(d, performance.now(), performance.now()); };
})();
