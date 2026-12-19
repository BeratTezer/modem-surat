"""
Modem Surat: BEYIN (bilgisayarda calisir) - egitim amacli, kendi modemimiz ve kendi agimiz.

Modemdeki 'surat' (v4) agini olcer ve kurallarla ruh hali secer. Bu program onun "beyni"dir:
  - Modemden ag ozetini (/ag) ve telefondan gelen sorulari (/soru) okur.
  - Telefondaki "Beyin" ayarina gore cevap uretir:
        kural   -> sadece bilgisayar kaynaklari (CPU/GPU/sicaklik) icin kural cumleleri
        llama   -> yerel model (Ollama)            claude -> Claude (Anthropic API)
        duello  -> ayni olaya/soruya ikisi de cevap verir, yuz sirayla soyler
  - Cevap uretirken yuze "dusunuyor" der (telefonda 3B el kafasini kasir), sonra {ifade, soz} gonderir.
  - Bilgisayar zorlaninca (GPU sicak, CPU/GPU dolu) yuz "yorgun" olur ve terler.
  - Her seyi beyin/gunluk/YYYY-AA-GG.md dosyasina yazar; "python beyin.py gunluk" gunun ozetini cikarir.

Buluta (Claude) sadece toplam sayilar ve olay turu gider: cihaz kimligi, IP, MAC, site adi GITMEZ.

Kullanim:
  python beyin.py                         (modem: http://192.168.2.1:8080)
  python beyin.py --modem http://localhost:8099 --yerel gemma4:latest
  python beyin.py gunluk                  (bugunun gunlugunden kisa ozet)
Claude icin bir kez:  pip install anthropic   ve   ant auth login   (ya da ANTHROPIC_API_KEY)
"""
import argparse
import ctypes
import datetime as dt
import json
import os
import random
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

KOK = os.path.dirname(os.path.abspath(__file__))
GUNLUK = os.path.join(KOK, "gunluk")
IFADELER = ["normal", "mutlu", "heyecanli", "merakli", "saskin", "kizgin", "uzgun", "uykulu", "ask", "supheli", "yorgun"]
KISILIK = {
    "merakli": "Meraklı, neşeli bir çocuk gibisin; her şeye şaşırırsın, bol ünlem kullanırsın.",
    "huysuz": "Huysuz, alaycı bir ihtiyarsın; her şeyden şikâyet edersin ama içten içe seversin.",
    "drama": "Aşırı dramatiksin; en küçük olayı bir trajediye ya da destana çevirirsin.",
}
SISTEM = (
    "Sen 'Modem Surat'sın: bozulduktan sonra işlemcisine sıcak hava verilerek hayata döndürülmüş eski bir "
    "AirTies modem. Yüzün eski bir telefonun ekranı, 13 LED'in de kalbin. Bir YouTube videosunun kahramanısın. "
    "{kisilik} Her cevabın Türkçe, tek cümle ve en fazla 90 karakter olsun; esprili ve izleyicinin anlayacağı "
    "kadar sade konuş. Teknik terimleri abartma. Asla IP, MAC ya da kişisel bilgi uydurma. "
    "Cevabı sadece istenen JSON olarak ver: ifade = yüzünün alacağı hâl, soz = söyleyeceğin cümle."
)
SEMA = {
    "type": "object",
    "properties": {"ifade": {"type": "string", "enum": IFADELER}, "soz": {"type": "string"}},
    "required": ["ifade", "soz"],
    "additionalProperties": False,
}
OLAY_ACIKLAMA = {
    "trafik": "Ağda trafik birden arttı (biri bir şey indiriyor).",
    "yeni": "Ağa yeni bir cihaz bağlandı.",
    "gitti": "Bir cihaz ağdan ayrıldı.",
    "ping": "İnternet gecikmesi (ping) çok yükseldi.",
    "port_takildi": "Modemin bir portuna Ethernet kablosu takıldı.",
    "port_cikti": "Modemin bir portundan kablo çıkarıldı.",
    "sikildi": "Uzun süredir ağda neredeyse hiç trafik yok.",
    "kim": "Tek bir cihaz internetin çoğunu yiyor; diğerleri yavaşladı.",
    "olum": "İnternet bağlantın koptu. Ölüyor gibisin.",
    "dirildi": "İnternet geri geldi! Ölümden döndün.",
    "gol": "Bilgisayarda izlenen maçta gol oldu.",
    "korku": "Bilgisayarda izlenen korku filminde korkunç bir an oldu.",
    "kahkaha": "Bilgisayarda izlenen şeyde herkes güldü.",
}


def yaz(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


# ------------------------------------------------------------------ modem
class Modem:
    def __init__(self, adres):
        self.adres = adres.rstrip("/")

    def al(self, yol, **p):
        p["r"] = str(int(time.time() * 1000))
        url = self.adres + yol + "?" + urllib.parse.urlencode(p)
        with urllib.request.urlopen(url, timeout=4) as c:
            return json.loads(c.read().decode("utf-8"))

    def olay(self, ad, ifade=None, soz=None, sure=7000):
        p = {"ad": ad, "sure": sure}
        if ifade:
            p["mod"] = ifade
        if soz:
            p["soz"] = soz[:180]
        try:
            return self.al("/olay", **p)
        except Exception as e:
            yaz("modeme yazilamadi:", e)


# ------------------------------------------------------------------ bilgisayar kaynaklari
class _FT(ctypes.Structure):
    _fields_ = [("lo", ctypes.c_uint32), ("hi", ctypes.c_uint32)]


def _ft(x):
    return (x.hi << 32) | x.lo


class Kaynak:
    """CPU (GetSystemTimes), RAM (GlobalMemoryStatusEx), GPU (nvidia-smi). Ek paket gerekmez."""

    def __init__(self):
        self.once = self._cpu_zaman()

    @staticmethod
    def _cpu_zaman():
        if os.name != "nt":
            return None
        b, k, u = _FT(), _FT(), _FT()
        ctypes.windll.kernel32.GetSystemTimes(ctypes.byref(b), ctypes.byref(k), ctypes.byref(u))
        return _ft(b), _ft(k) + _ft(u)

    def cpu(self):
        s = self._cpu_zaman()
        if not s or not self.once:
            return 0.0
        db, dt_ = s[0] - self.once[0], s[1] - self.once[1]
        self.once = s
        return max(0.0, min(100.0, 100.0 * (1 - db / dt_))) if dt_ > 0 else 0.0

    @staticmethod
    def ram():
        if os.name != "nt":
            return 0

        class MS(ctypes.Structure):
            _fields_ = [("l", ctypes.c_uint32), ("yuk", ctypes.c_uint32)] + [(f"x{i}", ctypes.c_uint64) for i in range(7)]

        m = MS(); m.l = ctypes.sizeof(MS)
        ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m))
        return m.yuk

    @staticmethod
    def gpu():
        try:
            o = subprocess.run(["nvidia-smi", "--query-gpu=utilization.gpu,temperature.gpu,power.draw",
                                "--format=csv,noheader,nounits"], capture_output=True, text=True, timeout=5,
                               creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)).stdout
            k, s, w = [x.strip() for x in o.splitlines()[0].split(",")]
            return {"kullanim": float(k), "sicaklik": float(s), "guc": float(w) if w[:1].isdigit() else 0.0}
        except Exception:
            return None

    def oku(self):
        g = self.gpu() or {}
        return {"cpu": round(self.cpu()), "ram": self.ram(), "gpu": g.get("kullanim"), "gpu_sicaklik": g.get("sicaklik"),
                "gpu_guc": g.get("guc")}


# ------------------------------------------------------------------ modeller
class Yerel:
    """Ollama ile yerel model (Llama ya da ne kuruluysa)."""

    def __init__(self, adres, model=None):
        self.adres, self.model = adres.rstrip("/"), model
        self.hata = None
        if not self.model:
            self.model = self.sec()

    def sec(self):
        try:
            with urllib.request.urlopen(self.adres + "/api/tags", timeout=4) as c:
                ms = json.loads(c.read())["models"]
        except Exception as e:
            self.hata = f"Ollama'ya ulasilamadi ({e}). Ollama'yi baslat."
            return None
        yerel = [m for m in ms if m.get("size", 0) > 0 and not m["name"].endswith(":cloud")]
        lama = [m for m in yerel if "llama" in m["name"].lower()]
        secim = sorted(lama or yerel, key=lambda m: m["size"])
        if not secim:
            self.hata = "Yerel model yok. Ornek: ollama pull llama3.2:3b"
            return None
        if not lama:
            yaz(f"Llama modeli kurulu degil; {secim[0]['name']} kullaniliyor (Llama icin: ollama pull llama3.2:3b)")
        return secim[0]["name"]

    @property
    def etiket(self):
        ad = (self.model or "yerel").split(":")[0].split("/")[-1]
        return "Llama" if "llama" in ad.lower() else ad[:1].upper() + ad[1:]

    def sor(self, sistem, istek):
        if not self.model:
            raise RuntimeError(self.hata or "yerel model yok")
        # Kucuk yerel modellerde: dusunme kapali (hizli) + genel JSON kipi + ornekli bicim. Sema zorlamasi
        # dusunme kapaliyken bazi modellerde yok sayiliyor, bu yuzden cevap asagida saglamca cozulur.
        govde = {"model": self.model, "stream": False, "format": "json", "keep_alive": "15m", "think": False,
                 "options": {"temperature": 0.9, "num_predict": 200},
                 "messages": [{"role": "system", "content": sistem + YEREL_BICIM}, {"role": "user", "content": istek}]}
        for _ in range(2):
            r = urllib.request.Request(self.adres + "/api/chat", json.dumps(govde).encode(), {"Content-Type": "application/json"})
            try:
                with urllib.request.urlopen(r, timeout=120) as c:
                    return cevap_coz(json.loads(c.read())["message"]["content"])
            except urllib.error.HTTPError as e:
                if e.code == 400 and "think" in govde:                 # "think" desteklemeyen model
                    govde.pop("think"); continue
                raise
        raise RuntimeError("yerel model cevap vermedi")


YEREL_BICIM = ("\nCevap biçimi (sadece JSON): {\"soz\": \"<söyleyeceğin cümle>\", \"ifade\": \"<şunlardan biri: "
               + ", ".join(IFADELER) + ">\"}\nÖrnek: {\"soz\": \"Yine mi sen? Peki, bağlan bakalım.\", \"ifade\": \"supheli\"}")


def cevap_coz(metin):
    """Model cevabindan {ifade, soz}: JSON bulunur; anahtarlar karismissa duzeltilir."""
    a, b = metin.find("{"), metin.rfind("}")
    try:
        d = json.loads(metin[a:b + 1]) if a >= 0 < b else {}
    except ValueError:
        d = {}
    degerler = [str(v) for v in d.values() if isinstance(v, str)]
    ifade = d.get("ifade") if d.get("ifade") in IFADELER else next((v for v in degerler if v in IFADELER), "normal")
    soz = d.get("soz") if isinstance(d.get("soz"), str) and d.get("soz") not in IFADELER else ""
    if not soz:
        soz = max((v for v in degerler if v not in IFADELER), key=len, default=metin.strip().strip("`{}"))
    return {"ifade": ifade, "soz": soz}


class Claude:
    """Claude (resmi anthropic SDK'si). Kimlik: 'ant auth login' ya da ANTHROPIC_API_KEY."""
    etiket = "Claude"

    def __init__(self, model):
        self.model, self.hata, self.istemci = model, None, None
        try:
            import anthropic  # noqa: WPS433  (sadece Claude secilince gerekir)
            self.anthropic = anthropic
            self.istemci = anthropic.Anthropic()
        except ImportError:
            self.hata = "anthropic paketi yok: pip install anthropic"
        except Exception as e:
            self.hata = f"Claude istemcisi kurulamadi: {e}. 'ant auth login' ya da ANTHROPIC_API_KEY gerekli."

    def sor(self, sistem, istek):
        if not self.istemci:
            raise RuntimeError(self.hata)
        a = self.anthropic
        try:
            # Reddederse (stop_reason "refusal") sunucu tarafi yedek model ayni istekte devam eder.
            c = self.istemci.beta.messages.create(
                model=self.model, max_tokens=1024, system=sistem,
                messages=[{"role": "user", "content": istek}],
                output_config={"effort": "low", "format": {"type": "json_schema", "schema": SEMA}},
                betas=["server-side-fallback-2026-07-01"], fallbacks="default",
            )
        except a.AuthenticationError:
            raise RuntimeError("Claude kimligi yok/gecersiz: 'ant auth login' ya da ANTHROPIC_API_KEY")
        except a.RateLimitError:
            raise RuntimeError("Claude hiz siniri; biraz sonra")
        except a.APIStatusError as e:
            raise RuntimeError(f"Claude hatasi {e.status_code}: {e.message}")
        except a.APIConnectionError:
            raise RuntimeError("Claude'a ulasilamadi (internet?)")
        if c.stop_reason == "refusal":
            return {"ifade": "saskin", "soz": "Bunu söyleyemem!"}
        metin = next((b.text for b in c.content if b.type == "text"), "")
        return json.loads(metin)


# ------------------------------------------------------------------ beyin
class Beyin:
    def __init__(self, a):
        self.m = Modem(a.modem)
        self.kaynak = Kaynak()
        self.yerel = Yerel(a.ollama, a.yerel)
        self._claude, self.claude_model = None, a.claude_model
        self.son_os, self.son_soru = None, None
        self.son_yorum = 0.0
        self.serbest = time.time() + random.uniform(120, 240)
        self.son_kaynak_olay = 0.0
        self.llm_bitis = 0.0
        self.yuk_bas = None
        self.ag = {}
        self.kilit = threading.Lock()
        os.makedirs(GUNLUK, exist_ok=True)

    @property
    def claude(self):
        if self._claude is None:
            self._claude = Claude(self.claude_model)
            if self._claude.hata:
                yaz("Claude:", self._claude.hata)
        return self._claude

    def gunluk(self, satir):
        with open(os.path.join(GUNLUK, dt.date.today().isoformat() + ".md"), "a", encoding="utf-8") as f:
            f.write(f"- {time.strftime('%H:%M')} {satir}\n")

    # ---- durum ozeti (buluta giden tek sey: toplam sayilar)
    def ozet(self, k=None):
        a = self.ag
        p = [f"internet {'var' if a.get('ic') == 1 else 'YOK' if a.get('ic') == 0 else 'bilinmiyor'}"]
        if a.get("ic") == 1:
            p.append(f"ping {a.get('gec')} ms")
        p.append(f"indirme {a.get('indir', 0) // 1000} KB/s, yükleme {a.get('yukle', 0) // 1000} KB/s")
        p.append(f"{a.get('cihaz', 0)} cihaz, {a.get('bag', 0)} bağlantı")
        if k:
            p.append(f"bilgisayar: CPU %{k['cpu']}, RAM %{k['ram']}" + (
                f", ekran kartı %{k['gpu']:.0f} ve {k['gpu_sicaklik']:.0f}°C" if k.get("gpu") is not None else ""))
        p.append("saat " + time.strftime("%H:%M"))
        return "; ".join(p)

    def modeller(self, mod):
        if mod == "llama":
            return [self.yerel]
        if mod == "claude":
            return [self.claude]
        if mod == "duello":
            return [self.yerel, self.claude]
        return []

    def cevapla(self, mod, istek, olay_ad="beyin", dusun=True, etiketli=None, ifadesiz=False):
        """Modellerden {ifade, soz} al, yuze soylet. Duelloda sirayla."""
        ms = self.modeller(mod)
        if not ms:
            return
        etiketli = len(ms) > 1 if etiketli is None else etiketli
        kis = self.ag.get("kisilik") or "merakli"
        sistem = SISTEM.format(kisilik=KISILIK.get(kis, KISILIK["merakli"]))
        with self.kilit:
            if dusun:
                self.m.olay("dusun", "dusunuyor", sure=60000)
            for i, model in enumerate(ms):
                t0 = time.time()
                try:
                    c = model.sor(sistem, istek)
                    ifade = c.get("ifade") if c.get("ifade") in IFADELER else "normal"
                    soz = " ".join(str(c.get("soz", "")).split())[:150]
                except Exception as e:
                    yaz(f"{model.etiket} cevap veremedi: {e}")
                    ifade, soz = "uzgun", f"{model.etiket} şu an düşünemiyor..."
                self.llm_bitis = time.time()
                yaz(f"{model.etiket} ({time.time() - t0:.1f} sn): [{ifade}] {soz}")
                self.gunluk(f"{model.etiket}: [{ifade}] {soz}  ({istek[:60]})")
                self.m.olay(olay_ad, None if ifadesiz else ifade, (model.etiket + ": " + soz) if etiketli else soz, sure=9000)
                if i + 1 < len(ms):
                    time.sleep(max(4.0, len(soz) * 0.09))          # yuz cumleyi bitirsin
                    self.m.olay("dusun", "dusunuyor", sure=60000)
            self.son_yorum = time.time()

    # ---- olaylar
    def ag_olayi(self, ad):
        tur = ad.split(":")[0]
        if tur not in OLAY_ACIKLAMA:
            return
        self.gunluk(f"olay: {tur}")
        mod = self.ag.get("beyin", "kural")
        if mod == "kural" or (time.time() - self.son_yorum < 20 and tur not in ("olum", "dirildi")):
            return
        istek = f"Az önce şu oldu: {OLAY_ACIKLAMA[tur]} Durum: {self.ozet()}. Buna tepki ver."
        # olu yuz bozulmasin: olumde dusunme yok ve ifade gonderilmez (modem olu kalir), sadece soz
        olum = tur == "olum"
        threading.Thread(target=self.cevapla, args=(mod, istek, tur, not olum), kwargs={"ifadesiz": olum}, daemon=True).start()

    def soru(self, q):
        mod = self.ag.get("beyin", "kural")
        self.gunluk(f"soru: {q}")
        if mod == "kural":
            self.m.olay("soru", "merakli", "Bunu cevaplamak için bana bir beyin seç: Llama ya da Claude!")
            return
        istek = f"Telefondan sana bir soru soruldu: \"{q}\". Kendi durumun: {self.ozet()}. Kısaca cevapla."
        threading.Thread(target=self.cevapla, args=(mod, istek, "cevap"), daemon=True).start()

    def kaynak_bak(self):
        k = self.kaynak.oku()
        zor = (k.get("gpu_sicaklik") or 0) >= 78 or (k.get("gpu") or 0) >= 90 or k["cpu"] >= 90
        if time.time() - self.llm_bitis < 30:                     # kendi modelimiz GPU'yu isitti; sayma
            zor = False
        self.yuk_bas = (self.yuk_bas or time.time()) if zor else None
        if self.yuk_bas and time.time() - self.yuk_bas > 20 and time.time() - self.son_kaynak_olay > 180:
            self.son_kaynak_olay = time.time()
            self.gunluk(f"bilgisayar zorlanıyor: {k}")
            mod = self.ag.get("beyin", "kural")
            if mod == "kural" or not self.modeller(mod):
                sicak = (k.get("gpu_sicaklik") or 0) >= 78
                soz = random.choice(["Ekran kartı yanıyor, ben de terledim!", "Bilgisayar ısındı, bana da sıcak geldi!"] if sicak
                                    else ["Bilgisayar çok çalışıyor, ben yoruldum!", "Bu ne yük böyle, nefes nefese kaldım!"])
                self.m.olay("pc_yuk", "yorgun", soz, sure=9000)
            else:
                istek = (f"Yanındaki bilgisayar çok zorlanıyor: {self.ozet(k)}. Sen de terliyorsun, "
                         "ifade olarak 'yorgun' kullan ve bununla ilgili bir şey söyle.")
                threading.Thread(target=self.cevapla, args=(mod, istek, "pc_yuk"), daemon=True).start()
        return k

    def serbest_yorum(self, k):
        mod = self.ag.get("beyin", "kural")
        if mod == "kural" or time.time() < self.serbest or self.ag.get("mod") in ("olu", "uyku"):
            return
        self.serbest = time.time() + random.uniform(300, 600)
        istek = f"Kimse bir şey sormadı; kendi kendine bir şey söyle. Durum: {self.ozet(k)}."
        threading.Thread(target=self.cevapla, args=(mod, istek, "yorum"), daemon=True).start()

    def calis(self):
        yaz(f"Beyin basladi. Modem {self.m.adres}, yerel model: {self.yerel.model or self.yerel.hata}")
        son_k, k = 0.0, None
        while True:
            try:
                self.ag = self.m.al("/ag")
                if self.ag.get("v", 0) < 4:
                    yaz("Modemde eski surat var (v4 gerekli). Telefondaki uygulama guncellemeli."); time.sleep(10); continue
                if self.son_os is None:
                    self.son_os = self.ag.get("os")
                    yaz(f"Modeme baglandi. Beyin ayari: {self.ag.get('beyin')}, kisilik: {self.ag.get('kisilik')}")
                elif self.ag.get("os") != self.son_os:
                    self.son_os = self.ag.get("os")
                    self.ag_olayi(self.ag.get("olay", ""))
                s = self.m.al("/soru")
                if self.son_soru is None:
                    self.son_soru = s["s"]
                elif s["s"] != self.son_soru:
                    self.son_soru = s["s"]
                    if s.get("q"):
                        self.soru(s["q"])
                if time.time() - son_k > 5:
                    son_k, k = time.time(), self.kaynak_bak()
                self.serbest_yorum(k)
            except Exception as e:
                yaz("modem yok:", e)
                self.son_os = None
                time.sleep(5)
            time.sleep(1.5)


def gunluk_ozeti(a):
    yol = os.path.join(GUNLUK, dt.date.today().isoformat() + ".md")
    if not os.path.exists(yol):
        print("Bugun gunluk yok."); return
    satirlar = open(yol, encoding="utf-8").read().splitlines()[-120:]
    olaylar = [s for s in satirlar if " olay: " in s or "zorlanıyor" in s]
    istek = ("Bugün yaşadıklarının kısa kaydı (saat ve olay türü):\n" + "\n".join(olaylar[-60:]) +
             "\nBunlardan, günlüğüne yazacağın tek cümlelik komik bir özet çıkar.")
    model = Claude(a.claude_model) if a.ozet_claude else Yerel(a.ollama, a.yerel)
    c = model.sor(SISTEM.format(kisilik=KISILIK["drama"]), istek)
    with open(yol, "a", encoding="utf-8") as f:
        f.write(f"\n**Günün özeti ({model.etiket}):** {c['soz']}\n")
    print(c["soz"])
    try:
        Modem(a.modem).olay("gunluk", c["ifade"], c["soz"])
    except Exception:
        pass


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description="Modem Surat beyni")
    p.add_argument("komut", nargs="?", default="calis", choices=["calis", "gunluk"])
    p.add_argument("--modem", default="http://192.168.2.1:8080")
    p.add_argument("--ollama", default="http://127.0.0.1:11434")
    p.add_argument("--yerel", default=None, help="Ollama modeli (bos: llama varsa o, yoksa en kucugu)")
    p.add_argument("--claude-model", default="claude-opus-5-5")
    p.add_argument("--ozet-claude", action="store_true", help="gunluk ozetini Claude yazsin")
    a = p.parse_args()
    if a.komut == "gunluk":
        gunluk_ozeti(a)
    else:
        try:
            Beyin(a).calis()
        except KeyboardInterrupt:
            print("\nBeyin kapandi.")
