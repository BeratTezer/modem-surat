"""
MODEM SURAT - KONTROL MERKEZI (egitim amacli, kendi modemimiz ve kendi agimiz)

Tek pencereden her sey: durum, beyin ve Turkce altyazi servisleri, ayarlar, cekim tetikleyicileri,
Wi-Fi ayari, telefona APK kurulumu. Calistirinca tarayicida http://127.0.0.1:8790 acilir
(sadece bu bilgisayardan erisilir). Pencereyi kapatmak yetmez; "Kontrol merkezini kapat" ya da Ctrl+C.

  python kontrol_merkezi.py          (ya da "Modem Surat Kontrol.bat" dosyasina cift tikla)
Sadece Python standart kutuphanesi kullanilir.
"""
import collections
import ctypes
import importlib.util
import json
import os
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

KOK = os.path.dirname(os.path.abspath(__file__))
BEYIN = os.path.join(KOK, "beyin")
UYANIS = os.path.join(KOK, "uyanis")
VENV_PY = os.path.join(BEYIN, ".venv", "Scripts", "python.exe")
APK = os.path.join(UYANIS, "ModemSuratUyanis.apk")
MODEM = "http://192.168.2.1:8080"
OLLAMA = "http://127.0.0.1:11434"
PORT = 8790
PENCERESIZ = getattr(subprocess, "CREATE_NO_WINDOW", 0)
IZINLI = ("/durum", "/ag", "/ayar", "/olay", "/soz", "/soru", "/mod", "/oto", "/ses", "/etiket", "/altyazi")


# ------------------------------------------------------------------ servisler (beyin, altyazi, araclar)
class Servis:
    def __init__(self, ad):
        self.ad, self.p, self.kayit, self.kilit = ad, None, collections.deque(maxlen=500), threading.Lock()

    def calisiyor(self):
        return self.p is not None and self.p.poll() is None

    def yaz(self, satir):
        with self.kilit:
            self.kayit.append(time.strftime("%H:%M:%S ") + satir.rstrip())

    def basla(self, komut, cwd):
        if self.calisiyor():
            return "zaten calisiyor"
        env = dict(os.environ, PYTHONUNBUFFERED="1", PYTHONIOENCODING="utf-8")
        try:
            self.p = subprocess.Popen(komut, cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                                      encoding="utf-8", errors="replace", bufsize=1, env=env, creationflags=PENCERESIZ)
        except Exception as e:
            self.yaz("baslatilamadi: %s" % e)
            return "hata: %s" % e
        self.yaz("> " + " ".join(komut))
        threading.Thread(target=self._oku, args=(self.p,), daemon=True).start()
        return "basladi"

    def _oku(self, p):
        for satir in p.stdout:
            if "Warning" in satir and "warn" in satir.lower() and len(satir) > 160:
                continue
            with self.kilit:
                self.kayit.append(satir.rstrip())
        self.yaz("(surec bitti, cikis kodu %s)" % p.wait())

    def dur(self):
        if not self.calisiyor():
            return "calismiyordu"
        self.p.terminate()
        try:
            self.p.wait(4)
        except subprocess.TimeoutExpired:
            self.p.kill()
        self.yaz("durduruldu")
        return "durdu"

    def son(self, n=200):
        with self.kilit:
            return list(self.kayit)[-n:]


SERVIS = {"beyin": Servis("beyin"), "altyazi": Servis("altyazi"), "arac": Servis("arac")}


def dis_surecler():
    """Kontrol merkezi disinda baslatilmis beyin / altyazi surecleri (baslat.ps1 ya da elle)."""
    ps = ("Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'beyin\\.py|altyazi_tr\\.py|altyazi\\.ps1' } "
          "| Select-Object ProcessId, ParentProcessId, CommandLine | ConvertTo-Json -Compress")
    try:
        o = subprocess.run(["powershell", "-NoProfile", "-Command", ps], capture_output=True, text=True, timeout=8,
                           creationflags=PENCERESIZ).stdout.strip()
        v = json.loads(o) if o else []
        v = v if isinstance(v, list) else [v]
    except Exception:
        return []
    kendi = {s.p.pid for s in SERVIS.values() if s.calisiyor()}
    hepsi = {x.get("ProcessId") for x in v}
    sonuc = []
    for x in v:
        k = x.get("CommandLine") or ""
        # sanal ortam baslaticisi ikinci bir python sureci acar: cocugu ayrica gosterme
        if x.get("ProcessId") in kendi or x.get("ParentProcessId") in kendi | hepsi or "kontrol_merkezi" in k:
            continue
        tur = "altyazi" if "altyazi" in k else "beyin"
        sonuc.append({"pid": x["ProcessId"], "tur": tur, "eski": "altyazi.ps1" in k})
    return sonuc


# ------------------------------------------------------------------ yardimcilar
def modem(yol, zaman=5):
    with urllib.request.urlopen(MODEM + yol, timeout=zaman) as c:
        return json.loads(c.read().decode("utf-8"))


def adb(*arg, zaman=20):
    if not shutil.which("adb"):
        return None
    try:
        return subprocess.run(["adb", *arg], capture_output=True, text=True, timeout=zaman, encoding="utf-8",
                              errors="replace", creationflags=PENCERESIZ).stdout
    except Exception:
        return None


def yonetici(program, arg):
    """UAC onayiyla calistir (Wi-Fi IP ayari). 32'den buyukse basladi."""
    return ctypes.windll.shell32.ShellExecuteW(None, "runas", program, arg, None, 0) > 32


def yerel_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("192.168.2.1", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return ""


_dis_onbellek = {"t": 0, "v": []}


def durum():
    d = {"zaman": time.strftime("%H:%M:%S")}

    def m():
        try:
            d["ag"] = modem("/ag", 4)
            d["durum"] = modem("/durum", 4)
        except Exception as e:
            d["modemHata"] = str(e)[:80]

    def o():
        try:
            with urllib.request.urlopen(OLLAMA + "/api/tags", timeout=2) as c:
                ms = json.loads(c.read())["models"]
            d["ollama"] = [x["name"] for x in ms if x.get("size", 0) > 0 and not x["name"].endswith(":cloud")]
        except Exception:
            d["ollama"] = None

    def t():
        out = adb("devices")
        if out is None:
            d["telefon"] = {"adb": False}
            return
        cihaz = [l.split()[0] for l in out.splitlines()[1:] if l.strip().endswith("device")]
        tel = {"adb": True, "bagli": bool(cihaz)}
        if cihaz:
            b = adb("shell", "dumpsys", "battery", zaman=6) or ""
            for l in b.splitlines():
                l = l.strip()
                if l.startswith("level:"):
                    tel["pil"] = int(l.split(":")[1])
                if l.startswith("USB powered:") or l.startswith("AC powered:"):
                    tel["sarj"] = tel.get("sarj", False) or l.endswith("true")
        d["telefon"] = tel

    def x():
        if time.time() - _dis_onbellek["t"] > 10:
            _dis_onbellek["v"], _dis_onbellek["t"] = dis_surecler(), time.time()
        d["dis"] = _dis_onbellek["v"]

    is_ = [threading.Thread(target=f) for f in (m, o, t, x)]
    for i in is_:
        i.start()
    for i in is_:
        i.join(9)
    d["ip"] = yerel_ip()
    d["servis"] = {k: v.calisiyor() for k, v in SERVIS.items()}
    d["claude"] = {"paket": importlib.util.find_spec("anthropic") is not None,
                   "anahtar": bool(os.environ.get("ANTHROPIC_API_KEY")) or os.path.isdir(os.path.expanduser("~/.config/anthropic"))}
    d["venv"] = os.path.exists(VENV_PY)
    d["apk"] = os.path.exists(APK)
    return d


def eylem(e, a):
    """Panelden gelen komutlar."""
    if e == "beyin_basla":
        k = [sys.executable, "-u", "beyin.py", "--modem", MODEM]
        if a.get("yerel"):
            k += ["--yerel", a["yerel"]]
        return SERVIS["beyin"].basla(k, BEYIN)
    if e == "altyazi_basla":
        if not os.path.exists(VENV_PY):
            return "beyin/.venv yok (Whisper kurulmamis)"
        k = [VENV_PY, "-X", "utf8", "-u", "altyazi_tr.py", "--modem", MODEM, "--dil", a.get("dil") or "tr",
             "--model", a.get("model") or "large-v3-turbo"] + (["--cpu"] if a.get("cpu") else [])
        return SERVIS["altyazi"].basla(k, BEYIN)
    if e in ("beyin_dur", "altyazi_dur"):
        return SERVIS[e.split("_")[0]].dur()
    if e == "dis_dur":
        pid = int(a.get("pid", 0))
        subprocess.run(["powershell", "-NoProfile", "-Command", "Stop-Process -Id %d -Force" % pid],
                       creationflags=PENCERESIZ, timeout=10)
        _dis_onbellek["t"] = 0
        return "durduruldu"
    if e == "modem":
        yol = a.get("yol", "")
        if not yol.startswith(IZINLI):
            return "izin yok"
        try:
            return modem(yol)
        except Exception as x:
            return "modeme ulasilamadi: %s" % x
    if e == "wifi_bagla":
        ok = yonetici("netsh.exe", 'interface ipv4 set address name="Wi-Fi" static 192.168.2.100 255.255.255.0')
        return "UAC onayi istendi; onaylarsan Wi-Fi sabit IP aldi. Sonra modemin Wi-Fi'sine baglan." if ok else "iptal edildi"
    if e == "wifi_geri":
        ok = yonetici("netsh.exe", 'interface ipv4 set address name="Wi-Fi" dhcp')
        return "UAC onayi istendi; onaylarsan Wi-Fi yeniden otomatik IP kullanir." if ok else "iptal edildi"
    if e in ("apk_kur", "apk_derle_kur"):
        s = SERVIS["arac"]
        if s.calisiyor():
            return "baska bir arac calisiyor, bekle"
        adimlar = []
        if e == "apk_derle_kur":
            adimlar.append([sys.executable, "-u", os.path.join(UYANIS, "yap.py")])
        adimlar += [["adb", "shell", "input", "keyevent", "KEYCODE_HOME"], ["adb", "install", "-r", APK],
                    ["adb", "shell", "am", "start", "-n", "com.modemsurat.uyanis/.MainActivity"]]
        komut = " && ".join(subprocess.list2cmdline(x) for x in adimlar)
        return s.basla(["cmd", "/c", komut], UYANIS)
    if e == "claude_kur":
        return SERVIS["arac"].basla([sys.executable, "-m", "pip", "install", "anthropic"], KOK)
    if e == "hepsini_durdur":
        for k in ("beyin", "altyazi"):
            SERVIS[k].dur()
        for x in dis_surecler():
            subprocess.run(["powershell", "-NoProfile", "-Command", "Stop-Process -Id %d -Force" % x["pid"]],
                           creationflags=PENCERESIZ, timeout=10)
        _dis_onbellek["t"] = 0
        return "beyin ve altyazi durduruldu"
    if e == "kapat":
        for s in SERVIS.values():
            s.dur()
        threading.Timer(0.5, lambda: os._exit(0)).start()
        return "kapaniyor"
    return "bilinmeyen eylem"


# ------------------------------------------------------------------ arayuz
SAYFA = r"""<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Modem Surat · Kontrol Merkezi</title>
<style>
:root{--z:#05090c;--k:#0c161c;--c:#16303c;--y:#e8f9ff;--s:#7fb6c6;--cy:#22e6ff;--yes:#3ddc84;--kir:#ff4d5e;--tur:#ffb347}
*{box-sizing:border-box}body{margin:0;background:var(--z);color:var(--y);font:14px system-ui,"Segoe UI",sans-serif}
header{display:flex;align-items:center;gap:14px;padding:14px 22px;border-bottom:1px solid var(--c);position:sticky;top:0;background:var(--z);z-index:2}
.goz{width:18px;height:24px;border-radius:6px;background:var(--cy);box-shadow:0 0 10px var(--cy)}
h1{font-size:18px;margin:0 8px 0 4px;letter-spacing:.5px}#saat{color:var(--s);margin-left:auto;font-size:12px}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:14px;padding:16px 22px}
section{background:var(--k);border:1px solid var(--c);border-radius:12px;padding:14px 16px}
h2{font-size:13px;letter-spacing:1px;text-transform:uppercase;color:var(--s);margin:0 0 10px}
.satir{display:flex;align-items:center;gap:8px;margin:6px 0;flex-wrap:wrap}.ad{min-width:120px;color:var(--s)}
.nok{width:9px;height:9px;border-radius:50%;background:#46555c;display:inline-block}.nok.ok{background:var(--yes);box-shadow:0 0 6px var(--yes)}
.nok.uyari{background:var(--tur)}.nok.yok{background:var(--kir)}
button{font:inherit;font-size:13px;color:var(--cy);background:transparent;border:1px solid var(--cy);border-radius:8px;padding:5px 11px;cursor:pointer}
button:hover{background:rgba(34,230,255,.12)}button.ana{background:var(--cy);color:#001a20}button.tehlike{color:var(--kir);border-color:var(--kir)}
button:disabled{opacity:.35;cursor:default}
select,input[type=text]{font:inherit;font-size:13px;background:#08121a;color:var(--y);border:1px solid var(--c);border-radius:7px;padding:5px 8px}
input[type=text]{flex:1;min-width:150px}
.secim{display:inline-flex;flex-wrap:wrap;border:1px solid var(--cy);border-radius:8px;overflow:hidden}
.secim span{padding:5px 10px;cursor:pointer;color:var(--s);font-size:13px}.secim span+span{border-left:1px solid var(--c)}
.secim span.on{background:var(--cy);color:#001a20}
pre{background:#03070a;border:1px solid var(--c);border-radius:8px;height:170px;overflow:auto;margin:8px 0 0;padding:8px;font:12px Consolas,monospace;color:#b9d7e0;white-space:pre-wrap}
.kucuk{font-size:12px;color:var(--s)}.genis{grid-column:1/-1}.izgara{display:flex;flex-wrap:wrap;gap:6px}
#bildirim{position:fixed;right:18px;bottom:18px;background:#0d2a33;border:1px solid var(--cy);border-radius:10px;padding:10px 14px;max-width:420px;opacity:0;transition:opacity .3s}
</style></head><body>
<header><div class="goz"></div><div class="goz"></div><h1>MODEM SURAT · Kontrol Merkezi</h1>
<span class="kucuk" id="ozet">yükleniyor…</span><span id="saat"></span></header>
<main>
<section><h2>Durum</h2>
 <div class="satir"><span class="nok" id="n-modem"></span><span class="ad">Modem</span><span id="t-modem" class="kucuk"></span></div>
 <div class="satir"><span class="nok" id="n-yuz"></span><span class="ad">Yüz</span><span id="t-yuz" class="kucuk"></span></div>
 <div class="satir"><span class="nok" id="n-wifi"></span><span class="ad">Bilgisayar ağı</span><span id="t-wifi" class="kucuk"></span></div>
 <div class="satir"><span class="nok" id="n-tel"></span><span class="ad">Telefon (USB)</span><span id="t-tel" class="kucuk"></span></div>
 <div class="satir"><span class="nok" id="n-oll"></span><span class="ad">Ollama</span><span id="t-oll" class="kucuk"></span></div>
 <div class="satir"><span class="nok" id="n-cla"></span><span class="ad">Claude</span><span id="t-cla" class="kucuk"></span></div>
</section>
<section><h2>Beyin</h2>
 <div class="satir"><span class="nok" id="n-beyin"></span><span class="ad">Servis</span>
  <button class="ana" onclick="beyinBasla()">Başlat</button><button onclick="e('beyin_dur')">Durdur</button></div>
 <div class="satir"><span class="ad">Yerel model</span><select id="yerel"><option value="">otomatik</option></select></div>
 <div class="satir"><span class="ad">Beyin</span><div class="secim" data-k="beyin"><span data-v="kural">Kural</span><span data-v="llama">Llama</span><span data-v="claude">Claude</span><span data-v="duello">Düello</span></div></div>
 <div class="satir"><span class="ad">Kişilik</span><div class="secim" data-k="kisilik"><span data-v="merakli">Meraklı</span><span data-v="huysuz">Huysuz</span><span data-v="drama">Drama</span></div></div>
 <pre id="l-beyin"></pre>
</section>
<section><h2>Türkçe altyazı (Whisper)</h2>
 <div class="satir"><span class="nok" id="n-altyazi"></span><span class="ad">Servis</span>
  <button class="ana" onclick="altyaziBasla()">Başlat</button><button onclick="e('altyazi_dur')">Durdur</button></div>
 <div class="satir"><span class="ad">Dil</span><select id="dil"><option value="tr">Türkçe</option><option value="auto">Otomatik</option><option value="en">İngilizce</option></select>
  <span class="ad" style="min-width:auto">Model</span><select id="model"><option>large-v3-turbo</option><option>small</option><option>medium</option></select>
  <label class="kucuk"><input type="checkbox" id="cpu"> CPU</label></div>
 <div class="satir"><button onclick="m('/altyazi?t=')">Yüzdeki altyazıyı temizle</button></div>
 <pre id="l-altyazi"></pre>
</section>
<section><h2>Yüz ayarları (modem)</h2>
 <div class="satir"><span class="ad">Tepki hassasiyeti</span><div class="secim" data-k="hassas"><span data-v="0">Az</span><span data-v="1">Orta</span><span data-v="2">Çok</span></div></div>
 <div class="satir"><span class="ad">Ağ duyguları</span><div class="secim" data-k="duygu"><span data-v="1">Açık</span><span data-v="0">Kapalı</span></div></div>
 <div class="satir"><span class="ad">Otomatik ruh hâli</span><div class="secim" data-k="oto"><span data-v="1">Açık</span><span data-v="0">Sabit</span></div></div>
 <div class="satir"><span class="ad">Ses</span><div class="secim" data-k="ses"><span data-v="1">Açık</span><span data-v="0">Kapalı</span></div></div>
 <div class="satir"><span class="ad">Ruh hâli yazısı</span><div class="secim" data-k="etiket"><span data-v="1">Açık</span><span data-v="0">Kapalı</span></div></div>
</section>
<section class="genis"><h2>Çekim</h2>
 <div class="satir"><span class="ad">Soru sor</span><input type="text" id="soru" placeholder="Bugün nasılsın?"><button class="ana" onclick="sor()">Sor</button>
  <span class="kucuk">yüz düşünür, 3B el kafasını kaşır, sonra cevap verir</span></div>
 <div class="satir"><span class="ad">Cümle söylet</span><input type="text" id="soz" placeholder="Merhaba YouTube!"><button onclick="soyle()">Söylet</button></div>
 <div class="satir"><span class="ad">Ruh hâli (15 sn)</span><div class="izgara" id="modlar"></div></div>
 <div class="satir"><span class="ad">Gösteriler</span><div class="izgara">
  <button onclick="m('/olay?ad=olum&mod=olu&sure=60000&zorla=1')">Ölüm korkusu</button>
  <button onclick="m('/olay?ad=dirildi&mod=heyecanli&sure=8000&zorla=1')">Diriliş</button>
  <button onclick="m('/olay?ad=kim:bilinmiyor&mod=supheli&sure=9000&zorla=1')">Kim yavaşlatıyor?</button></div></div>
 <div class="satir"><span class="ad">Telefonda sürpriz</span><div class="izgara" id="surpriz"></div></div>
 <div class="satir"><span class="ad">Hava</span><div class="izgara" id="hava"></div></div>
</section>
<section><h2>Bağlantı ve kurulum</h2>
 <div class="satir"><span class="ad">Wi-Fi</span><button onclick="e('wifi_bagla')">Modem için ayarla</button><button onclick="e('wifi_geri')">Eski hâline al</button></div>
 <div class="kucuk">"Modem için ayarla": Wi-Fi'ye ağ geçidi olmayan sabit 192.168.2.100 verir (internet Ethernet'te kalır), sonra modemin Wi-Fi'sine bağlan. İş bitince "Eski hâline al". İkisi de UAC onayı ister.</div>
 <div class="satir"><span class="ad">Telefon</span><button onclick="e('apk_kur')">APK'yı kur</button><button onclick="e('apk_derle_kur')">Derle ve kur</button></div>
 <div class="kucuk">Telefon veri kablosuyla bağlı olmalı (USB hata ayıklama açık).</div>
 <div class="satir"><span class="ad">Claude</span><button onclick="e('claude_kur')">anthropic paketini kur</button></div>
 <div class="kucuk" id="claudeNot"></div>
 <pre id="l-arac"></pre>
</section>
<section><h2>Dışarıda çalışanlar ve kapanış</h2>
 <div id="dis" class="kucuk">—</div>
 <div class="satir" style="margin-top:12px"><button class="tehlike" onclick="if(confirm('Beyin ve altyazı durdurulsun mu?'))e('hepsini_durdur')">Beyin + altyazıyı durdur</button>
  <button class="tehlike" onclick="if(confirm('Kontrol merkezi ve başlattığı her şey kapansın mı?'))e('kapat')">Kontrol merkezini kapat</button></div>
 <div class="kucuk">Telefondaki yüz ve modemdeki program cihazların kendisinde çalışır; bu düğmeler onlara dokunmaz.</div>
</section>
</main><div id="bildirim"></div>
<script>
var MODLAR=['normal','mutlu','heyecanli','merakli','saskin','kizgin','uzgun','uykulu','uyku','ask','dusunuyor','supheli','yorgun','olu'];
var SURPRIZ=[['kedi','Kedi'],['kedisevgi','Kedi: sevgi'],['kedikesif','Kedi: keşif'],['kedikosu','Kedi: koşu'],['kedikus','Kedi kuşu kovalar'],['kus','Kuş'],['ruzgar','Rüzgâr'],['yagmur','Yağmur'],['kar','Kar'],['dusun','Düşünme'],['saat','Saat']];
var HAVA=[['yagmur','Yağmur'],['kar','Kar'],['ruzgar','Rüzgâr'],['acik','Açık (bitir)']];
var son={};
function $(i){return document.getElementById(i)}
function bildir(t){var b=$('bildirim');b.textContent=typeof t==='string'?t:'Tamam';b.style.opacity=1;clearTimeout(bildir.t);bildir.t=setTimeout(function(){b.style.opacity=0},3500)}
function api(y,v){return fetch(y,{method:v?'POST':'GET',headers:{'Content-Type':'application/json'},body:v?JSON.stringify(v):undefined}).then(function(r){return r.json()})}
function e(ad,a){return api('/api/eylem',Object.assign({eylem:ad},a||{})).then(function(r){bildir(r.sonuc);setTimeout(yenile,600);return r.sonuc})}
function m(yol){return e('modem',{yol:yol})}
function beyinBasla(){e('beyin_basla',{yerel:$('yerel').value})}
function altyaziBasla(){e('altyazi_basla',{dil:$('dil').value,model:$('model').value,cpu:$('cpu').checked})}
function sor(){var q=$('soru').value.trim();if(!q)return;m('/soru?q='+encodeURIComponent(q));$('soru').value=''}
function soyle(){var s=$('soz').value.trim();if(!s)return;m('/soz?t='+encodeURIComponent(s))}
MODLAR.forEach(function(md){var b=document.createElement('button');b.textContent=md;b.onclick=function(){m('/mod?ad='+md+'&sure=15000')};$('modlar').appendChild(b)});
SURPRIZ.forEach(function(s){var b=document.createElement('button');b.textContent=s[1];b.onclick=function(){m('/olay?ad=goster:'+s[0])};$('surpriz').appendChild(b)});
HAVA.forEach(function(s){var b=document.createElement('button');b.textContent=s[1];b.onclick=function(){m('/olay?ad=hava:'+s[0])};$('hava').appendChild(b)});
document.querySelectorAll('.secim').forEach(function(g){var k=g.getAttribute('data-k');g.querySelectorAll('span').forEach(function(s){s.onclick=function(){
  var v=s.getAttribute('data-v'),yol=k==='beyin'||k==='kisilik'?'/ayar?'+k+'='+v:(k==='hassas'||k==='duygu')?'/ag?'+k+'='+v:'/'+k+'?ac='+v;m(yol)}})});
function secimGoster(k,v){document.querySelectorAll('.secim[data-k="'+k+'"] span').forEach(function(s){s.className=String(s.getAttribute('data-v'))===String(v)?'on':''})}
function nok(i,d){$('n-'+i).className='nok '+(d===true?'ok':d===false?'yok':d||'')}
function yenile(){api('/api/durum').then(function(d){
  son=d;$('saat').textContent=d.zaman;var a=d.ag,u=d.durum;
  if(a){nok('modem',true);$('t-modem').textContent='surat v'+a.v+' · '+a.cihaz+' cihaz · '+a.bag+' bağlantı · internet '+(a.ic===1?'var ('+a.gec+' ms)':a.ic===0?'yok':'?');
    nok('yuz',true);$('t-yuz').textContent=u.mod+(u.oto?' · otomatik':' · sabit')+(u.soz?' · “'+u.soz.slice(0,40)+'”':'');
    secimGoster('beyin',a.beyin);secimGoster('kisilik',a.kisilik);secimGoster('hassas',a.hassas);secimGoster('duygu',a.duygu);
    secimGoster('oto',u.oto);secimGoster('ses',u.ses);secimGoster('etiket',u.etiket)}
  else{nok('modem',false);$('t-modem').textContent='ulaşılamıyor ('+(d.modemHata||'')+')';nok('yuz','');$('t-yuz').textContent='—'}
  var modemAgi=(d.ip||'').indexOf('192.168.2.')===0;nok('wifi',modemAgi);$('t-wifi').textContent=modemAgi?'modem ağındasın ('+d.ip+')':'modem ağında değilsin';
  var t=d.telefon||{};nok('tel',t.bagli?true:'');$('t-tel').textContent=!t.adb?'adb yok':t.bagli?('bağlı · pil %'+t.pil+(t.sarj?' · şarjda':'')):'USB veri bağlantısı yok';
  nok('oll',d.ollama?true:false);$('t-oll').textContent=d.ollama?d.ollama.length+' yerel model':'çalışmıyor';
  if(d.ollama){var sel=$('yerel'),mev=Array.prototype.map.call(sel.options,function(o){return o.value});d.ollama.forEach(function(n){if(mev.indexOf(n)<0){var o=document.createElement('option');o.value=o.textContent=n;sel.appendChild(o)}})}
  nok('cla',d.claude.paket&&d.claude.anahtar?true:d.claude.paket?'uyari':false);
  $('t-cla').textContent=!d.claude.paket?'anthropic paketi kurulu değil':d.claude.anahtar?'hazır':'paket var, giriş gerekli';
  $('claudeNot').textContent=d.claude.paket?(d.claude.anahtar?'Claude hazır. Beyin → Claude seç.':'Giriş için bir terminalde: ant auth login  (ya da ANTHROPIC_API_KEY ortam değişkeni)'):'Kurduktan sonra bir terminalde: ant auth login  (ya da ANTHROPIC_API_KEY)';
  nok('beyin',d.servis.beyin);nok('altyazi',d.servis.altyazi);
  var dis=d.dis||[];$('dis').innerHTML=dis.length?dis.map(function(x){return (x.eski?'eski altyazı (Canlı Altyazılar)':x.tur)+' · PID '+x.pid+' <button onclick="e(\'dis_dur\',{pid:'+x.pid+'})">Durdur</button>'}).join('<br>'):'Kontrol merkezi dışında çalışan beyin/altyazı yok.';
  $('ozet').textContent=(a?'modem bağlı':'modem yok')+' · beyin '+(d.servis.beyin?'açık':(dis.some(function(x){return x.tur==='beyin'})?'dışarıda açık':'kapalı'))+' · altyazı '+(d.servis.altyazi?'açık':(dis.some(function(x){return x.tur==='altyazi'&&!x.eski})?'dışarıda açık':'kapalı'));
}).catch(function(){$('ozet').textContent='kontrol merkezi kapalı'})}
function kayit(){['beyin','altyazi','arac'].forEach(function(k){api('/api/kayit?ad='+k).then(function(r){var p=$('l-'+k),alt=p.scrollTop+p.clientHeight>=p.scrollHeight-5;p.textContent=r.satirlar.join('\n');if(alt)p.scrollTop=p.scrollHeight})})}
yenile();kayit();setInterval(yenile,3000);setInterval(kayit,1500);
</script></body></html>"""


class Istek(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _json(self, v, kod=200):
        b = json.dumps(v, ensure_ascii=False).encode("utf-8")
        self.send_response(kod)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(b)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        if u.path == "/":
            b = SAYFA.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(b)))
            self.end_headers()
            self.wfile.write(b)
        elif u.path == "/api/durum":
            self._json(durum())
        elif u.path == "/api/kayit":
            ad = urllib.parse.parse_qs(u.query).get("ad", ["beyin"])[0]
            self._json({"satirlar": SERVIS[ad].son() if ad in SERVIS else []})
        else:
            self._json({"hata": "yok"}, 404)

    def do_POST(self):
        if self.path != "/api/eylem":
            return self._json({"hata": "yok"}, 404)
        if self.headers.get("Origin") not in (None, "http://127.0.0.1:%d" % PORT, "http://localhost:%d" % PORT):
            return self._json({"hata": "izin yok"}, 403)               # baska sitelerin bu panele komut gondermesini engelle
        n = int(self.headers.get("Content-Length", 0) or 0)
        try:
            a = json.loads(self.rfile.read(n) or b"{}")
            self._json({"sonuc": eylem(a.get("eylem", ""), a)})
        except Exception as e:
            self._json({"sonuc": "hata: %s" % e})


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    try:
        sunucu = ThreadingHTTPServer(("127.0.0.1", PORT), Istek)
    except OSError:
        print("Kontrol merkezi zaten acik: http://127.0.0.1:%d" % PORT)
        webbrowser.open("http://127.0.0.1:%d" % PORT)
        sys.exit(0)
    adres = "http://127.0.0.1:%d" % PORT
    print("Modem Surat kontrol merkezi:", adres, "(kapatmak icin Ctrl+C ya da paneldeki dugme)")
    if "--tarayicisiz" not in sys.argv:
        threading.Timer(0.8, lambda: webbrowser.open(adres)).start()
    try:
        sunucu.serve_forever()
    except KeyboardInterrupt:
        for s in SERVIS.values():
            s.dur()
        print("\nKapandi.")
