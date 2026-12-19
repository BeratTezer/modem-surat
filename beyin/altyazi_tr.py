"""
Modem Surat: bilgisayar sesinden TURKCE altyazi -> telefondaki yuz (egitim amacli, kendi modemimiz)

Windows Canli Altyazilar Turkce tanimiyor. Bu betik bilgisayarin hoparlore giden sesini (WASAPI loopback) dinler,
Whisper (faster-whisper, ekran kartinda) ile yaziya cevirir ve son satiri modeme yollar (/altyazi?t=...).
Konusma surerken satir canli guncellenir; kisa bir sessizlik olunca cumle sabitlenir.

Kurulum (bir kez, beyin klasorunde):
  py -3.11 -m venv .venv
  .venv\\Scripts\\python -m pip install faster-whisper pyaudiowpatch numpy nvidia-cublas-cu12 "nvidia-cudnn-cu12==9.*"
Calistirma:
  .venv\\Scripts\\python altyazi_tr.py                       (Turkce, modem 192.168.2.1:8080)
  .venv\\Scripts\\python altyazi_tr.py --dil auto            (dili kendisi bulur: Ingilizce icerik Ingilizce yazilir)
  .venv\\Scripts\\python altyazi_tr.py --model small --cpu   (ekran karti yoksa)
  .venv\\Scripts\\python altyazi_tr.py --dosya ornek.wav     (deneme: canli ses yerine bir dosyayi yazar)
"""
import argparse
import glob
import os
import queue
import re
import site
import sys
import time
import urllib.parse
import urllib.request

import numpy as np

# ---- ekran karti kutuphaneleri (pip ile gelen cuBLAS / cuDNN) Windows'ta DLL yoluna eklenir
for _sp in site.getsitepackages():
    for _d in glob.glob(os.path.join(_sp, "nvidia", "*", "bin")):
        try:
            os.add_dll_directory(_d)
        except (OSError, AttributeError):
            pass
        os.environ["PATH"] = _d + os.pathsep + os.environ.get("PATH", "")

from faster_whisper import WhisperModel  # noqa: E402

HEDEF_HZ = 16000
# Whisper'in sessizlikte / muzikte uydurdugu kalip cumleler (Turkce veride cok gecen video sonu yazilari)
UYDURMA = re.compile(r"(altyaz[ıi]\s*m\.?\s*k\.?|izledi[gğ]iniz i[cç]in te[sş]ekk|abone ol|alt[ıi]yaz[ıi]|"
                     r"thanks? for watching|subtitles? by|bir sonraki videoda)", re.I)


def yaz(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


class MuzikDedektoru:
    """Muzik mi? Son 4 sn'de ses neredeyse hic kesilmiyorsa ve bas varsa muziktir (konusmada araliklar olur).
    Tempo: bas zarfinin oz-iliskisinden (70-180 BPM)."""
    def __init__(self, esik):
        self.esik = esik
        self.kare = []            # (dolu mu, bas orani) - 50 ms'lik parcalar
        self.zarf = []            # bas enerjisi, 10 ms adimla
        self.var = False
        self.sure = 0.0           # islenen sesin suresi (sn) - zaman olcusu bu
        self.degisim = 0.0
        self.bpm = 120

    def besle(self, x):
        guc = float(np.sqrt(np.mean(x ** 2))) if len(x) else 0.0
        # basit alcak geciren (~250 Hz): 32 orneklik kayan ortalama
        self.sure += len(x) / HEDEF_HZ
        if len(x) > 40:
            alt = np.convolve(x.astype(np.float64), np.ones(32) / 32, mode="same")
            bas = float(np.mean(alt ** 2)) / (float(np.mean(x ** 2)) + 1e-12)
            for dilim in np.array_split(alt, max(1, int(round(len(x) / 160)))):   # 10 ms'lik dilimler
                self.zarf.append(float(np.mean(dilim ** 2)))
        else:
            bas = 0.0
        self.kare.append((guc > self.esik * 2, bas))
        self.kare = self.kare[-80:]
        self.zarf = self.zarf[-800:]

    def tempo(self):
        z = np.array(self.zarf[-800:])
        if len(z) < 400:
            return self.bpm
        d = np.maximum(0, np.diff(np.sqrt(z)))
        d = d - d.mean()
        en, en_lag = -1, 0
        for lag in range(33, 87):                     # 180..70 BPM (100 Hz zarf)
            v = float(np.dot(d[:-lag], d[lag:]))
            if v > en:
                en, en_lag = v, lag
        bpm = 6000 / en_lag if en_lag else 120
        while bpm < 85:
            bpm *= 2
        while bpm > 170:
            bpm /= 2
        return int(round(bpm))

    def durum(self):
        """Donus: 'basladi' | 'bitti' | None"""
        if len(self.kare) < 80:
            return None
        dolu = sum(1 for a, _ in self.kare if a) / len(self.kare)
        bas = float(np.mean([b for _, b in self.kare]))
        simdi = self.sure
        if not self.var and dolu >= 0.92 and bas > 0.06 and simdi - self.degisim > 3:
            self.var, self.degisim, self.bpm = True, simdi, self.tempo()
            return "basladi"
        if self.var and dolu < 0.5 and simdi - self.degisim > 3:
            self.var, self.degisim = False, simdi
            return "bitti"
        return None


def olay(modem, ad, mod, sure):
    url = modem.rstrip("/") + "/olay?" + urllib.parse.urlencode({"ad": ad, "mod": mod, "sure": sure, "r": int(time.time() * 1000)})
    try:
        urllib.request.urlopen(url, timeout=3).read()
    except Exception:
        pass


def gonder(modem, metin):
    url = modem.rstrip("/") + "/altyazi?" + urllib.parse.urlencode({"t": metin, "r": int(time.time() * 1000)})
    try:
        urllib.request.urlopen(url, timeout=3).read()
        return True
    except Exception:
        return False


def model_yukle(a):
    denemeler = [] if a.cpu else [("cuda", "float16"), ("cuda", "int8_float16")]
    denemeler.append(("cpu", "int8"))
    for cihaz, tur in denemeler:
        try:
            m = WhisperModel(a.model if cihaz == "cuda" else (a.model if a.cpu else "small"), device=cihaz, compute_type=tur)
            # kucuk bir bos parca ile ekran kartinin gercekten calistigini dene
            list(m.transcribe(np.zeros(HEDEF_HZ, dtype=np.float32), language="tr")[0])
            yaz(f"Model hazir: {a.model if cihaz == 'cuda' or a.cpu else 'small'} ({cihaz}, {tur})")
            return m
        except Exception as e:
            yaz(f"{cihaz}/{tur} olmadi: {str(e)[:120]}")
    sys.exit("Whisper yuklenemedi.")


def yazdir(m, ses, dil):
    """ses: 16 kHz mono float32. Donus: metin"""
    parcalar, bilgi = m.transcribe(ses, language=None if dil == "auto" else dil, beam_size=1, vad_filter=True,
                                   vad_parameters={"min_silence_duration_ms": 300}, condition_on_previous_text=False,
                                   no_speech_threshold=0.6, temperature=0.0)
    metin = " ".join(p.text.strip() for p in parcalar if p.no_speech_prob < 0.6).strip()
    if UYDURMA.search(metin):
        return ""
    return metin


def kirp(metin, n=120):
    return metin if len(metin) <= n else "…" + metin[-(n - 1):]


def ornekle(x, kaynak_hz):
    if kaynak_hz == HEDEF_HZ:
        return x
    n = int(len(x) * HEDEF_HZ / kaynak_hz)
    return np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)


def dosyadan(a, m):
    import wave
    w = wave.open(a.dosya)
    hz, kanal = w.getframerate(), w.getnchannels()
    x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
    x = ornekle(x.reshape(-1, kanal).mean(axis=1), hz)
    t0 = time.time()
    yaz("Dosya:", yazdir(m, x, a.dil), f"({time.time() - t0:.2f} sn, ses {len(x) / HEDEF_HZ:.1f} sn)")


def canli(a, m):
    import pyaudiowpatch as pa
    p = pa.PyAudio()
    wasapi = p.get_host_api_info_by_type(pa.paWASAPI)
    hoparlor = p.get_device_info_by_index(wasapi["defaultOutputDevice"])
    cihaz = hoparlor
    if not hoparlor.get("isLoopbackDevice"):
        for lb in p.get_loopback_device_info_generator():
            if hoparlor["name"] in lb["name"]:
                cihaz = lb
                break
    hz, kanal = int(cihaz["defaultSampleRate"]), int(cihaz["maxInputChannels"])
    yaz(f"Dinlenen ses: {cihaz['name']} ({hz} Hz, {kanal} kanal). Modem: {a.modem}. Durdurmak icin Ctrl+C")
    kuyruk = queue.Queue()

    def geri(veri, kare, zaman, durum):
        kuyruk.put(np.frombuffer(veri, dtype=np.float32).reshape(-1, kanal).mean(axis=1))
        return (None, pa.paContinue)

    akis = p.open(format=pa.paFloat32, channels=kanal, rate=hz, input=True, input_device_index=cihaz["index"],
                  frames_per_buffer=int(hz * 0.05), stream_callback=geri)
    tampon = np.zeros(0, dtype=np.float32)
    md = None if a.muziksiz else MuzikDedektoru(0.004)
    son_tempo = 0.0
    sessiz, son_yazim, son_gonderilen = 0.0, 0.0, ""
    ESIK, EN_UZUN = 0.004, 7.0
    try:
        while True:
            try:
                parca = ornekle(kuyruk.get(timeout=1.0), hz)
            except queue.Empty:
                continue
            tampon = np.concatenate([tampon, parca])
            if md is not None:                             # muzik basladi / bitti -> yuze ozel animasyon
                md.besle(parca)
                dm = md.durum()
                if dm == "basladi":
                    yaz(f"MUZIK basladi (~{md.bpm} BPM)"); son_tempo = time.time()
                    olay(a.modem, f"muzik:{md.bpm}", "dans", 3600000)
                elif dm == "bitti":
                    yaz("Muzik bitti")
                    olay(a.modem, "muzik_bitti", "mutlu", 4000)
                elif md.var and time.time() - son_tempo > 15:          # tempo guncelle
                    son_tempo = time.time(); yeni = md.tempo()
                    if abs(yeni - md.bpm) > 8:
                        md.bpm = yeni; olay(a.modem, f"muzik:{yeni}", "dans", 3600000)
            guc = float(np.sqrt(np.mean(parca ** 2))) if len(parca) else 0.0
            sessiz = sessiz + len(parca) / HEDEF_HZ if guc < ESIK else 0.0
            sure = len(tampon) / HEDEF_HZ
            if sure < 0.6:
                continue
            bitti = (sessiz > 0.35 and sure > 0.8) or sure >= EN_UZUN
            if not bitti and time.time() - son_yazim < 0.5:
                continue                                   # konusurken yarim saniyede bir canli guncelle
            son_yazim = time.time()
            if float(np.sqrt(np.mean(tampon ** 2))) < ESIK * 0.6:
                metin = ""
            else:
                metin = yazdir(m, tampon, a.dil)
            if metin and metin != son_gonderilen:
                if gonder(a.modem, kirp(metin)):
                    son_gonderilen = metin
                if bitti:
                    yaz(metin)
            if bitti:                                      # cumle bitti: tamponu bosalt (son 0.3 sn'yi tut)
                tampon = tampon[-int(0.3 * HEDEF_HZ):] if sessiz <= 0.35 else np.zeros(0, dtype=np.float32)
    except KeyboardInterrupt:
        print("\nAltyazi kapandi.")
    finally:
        akis.stop_stream(); akis.close(); p.terminate()


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Bilgisayar sesinden Turkce altyazi (Whisper)")
    ap.add_argument("--modem", default="http://192.168.2.1:8080")
    ap.add_argument("--dil", default="tr", help="tr (varsayilan), en, auto ...")
    ap.add_argument("--model", default="large-v3-turbo")
    ap.add_argument("--cpu", action="store_true")
    ap.add_argument("--dosya", help="deneme: bir WAV dosyasini yazar")
    ap.add_argument("--muziksiz", action="store_true", help="muzik algilama kapali")
    a = ap.parse_args()
    m = model_yukle(a)
    dosyadan(a, m) if a.dosya else canli(a, m)
