# Modem Surat

Ölüden dönen bir modem, eski bir telefon ve bir bilgisayar: üçü Wi-Fi üzerinden tek bir karakter gibi çalışıyor.
Bozuk bir **AirTies Air 5650 v3** modemin işlemcisi sıcak havayla (reflow) canlandırıldı. Eski bir Android telefon onun
yüzü oldu; modemin 13 LED'i yüzle aynı ritimde yanıyor.

> 🎬 **Video:** https://youtu.be/p74dc3hbULc
>
> 📦 **Hazır APK:** [Releases → v1.0](https://github.com/BeratTezer/modem-surat/releases/tag/v1.0)

![Sistem şeması](gorsel/sistem_semasi.png)

## Neler var?

| Klasör | Ne yapar |
|---|---|
| `surat/` | Modemde çalışan C programı. Ruh hâlini seçer, 13 LED'i oynatır, yüz sayfasını ve komutları sunar (port 8080). Ağı ölçer: trafik, cihazlar, ping. İnternet koparsa "ölür", gelince dirilir. |
| `yuz/` | Yüz sayfası (gözler). `surat` bunu kendi içine gömer. |
| `uyanis/` | Android uygulaması "Modem Surat: Uyanış". Yüzü tam ekran gösterir, modemin Wi-Fi'si gelince uyanır. Üstüne şunları ekler: 3B kedi ve kuş, hava, saat, müzik sahnesi, konuşma balonu, şarj tepkileri. |
| `beyin/` | Bilgisayar tarafı, isteğe bağlı: Llama/Gemma (Ollama) ya da Claude ile soru-cevap ve yorum, Whisper ile Türkçe altyazı, müzik algılama. |
| `kontrol_merkezi.py` | Hepsini tek panelden yöneten yerel web paneli (`http://127.0.0.1:8790`). |
| `kutu_3d/` | 3B baskı gövde ve eğim ayarlı sehpa (OpenSCAD + STL). Montaj notu `BASKI_MONTAJ.md`. |
| `led_harita.md` | Air 5650 v3'ün LED'lerinin GPIO haritası. |

## Önce okuyun

- **Eğitim amaçlı bir hobi projesi.** Yalnızca **kendi** modeminizde ve **kendi** ağınızda kullanın.
- Kod **AirTies Air 5650 v3 (BCM63168)** için yazıldı. LED haritası ve donanım erişimi başka modellerde çalışmaz,
  modeminizi bozabilir. **Risk size ait.**
- Modeme Telnet ile root olarak girilir. Uygulama root şifresini ilk açılışta **sizden** ister ve yalnızca telefonda
  saklar. Repoda hiçbir şifre yoktur.
- Kod ve açıklamalar Türkçe. Modem adresi `192.168.2.1` olarak sabittir.
- `surat` modemin `/tmp`'sinde (RAM) çalışır; modem yeniden başlayınca silinir. Uygulama onu yeniden kurar.

## Kurulum

### 1. Modem programı (`surat`)
MIPS için çapraz derleme Zig ile yapılır:
```
pip install ziglang
python surat/yap.py            # -> surat/surat (MIPS, statik)
python surat/yap.py test       # -> surat/surat_test (PC/WSL'de sahte LED'lerle deneme)
```

### 2. Android uygulaması (`uyanis`)
Android SDK (platform 33 + build-tools) ve JDK gerekir; Gradle gerekmez. `surat`'ı önce derleyin, uygulama onu
içine koyar.
```
pip install pillow
python uyanis/yap.py           # -> uyanis/ModemSuratUyanis.apk
python uyanis/yap.py kur       # adb ile telefona kurar ve açar
```
SDK başka bir yerdeyse `ANDROID_SDK_ROOT` ortam değişkenini ayarlayın. Telefon Android 7 ve üstü, yatay kullanılır.
İlk açılışta modemin root şifresi sorulur.

### 3. Bilgisayar beyni (isteğe bağlı, Windows)
- **Llama/Gemma:** [Ollama](https://ollama.com) kurun, bir model indirin (`ollama pull llama3.2:3b`).
- **Claude:** `pip install anthropic`, ardından `ant auth login` (ya da `ANTHROPIC_API_KEY`).
- **Türkçe altyazı (Whisper, NVIDIA ekran kartı önerilir):**
  ```
  cd beyin
  py -3.11 -m venv .venv
  .venv\Scripts\python -m pip install -r requirements-altyazi.txt
  ```
- **Bilgisayarı modeme bağlamak:** modemin Wi-Fi'sine bağlanın. İnternetiniz başka bir bağlantıdaysa Wi-Fi'ye
  **ağ geçidi olmayan** sabit bir IP verin (örnek: `192.168.2.100/24`); yoksa Windows interneti modem üzerinden
  yönlendirmeye çalışır.

### 4. Kontrol merkezi
`Modem Surat Kontrol.bat` dosyasına çift tıklayın (ya da `python kontrol_merkezi.py`). Tarayıcıda panel açılır:
durum, beyin ve altyazı servisleri, yüz ayarları, çekim tetikleyicileri (soru sor, ölüm korkusu, kedi kuşu kovalar…).

Ayrıntılar: [`beyin/BENIOKU.md`](beyin/BENIOKU.md).

## Bilinen tuzaklar
- **LAN1–LAN2 kısa kablosu** (LAN1 LED'ini yakmak için): `surat` LAN1'i izole eder. Modem yeniden başlayıp `surat`
  henüz çalışmıyorsa kablo bir ağ döngüsü yapar ve kimse IP alamaz. Kablonun bir ucunu çıkarın, yüz gelince geri takın.
- Modemin Wi-Fi'si paketleri toplu teslim edebiliyor (gecikme 0–750 ms). Uygulama buna dayanıklı yazıldı.

## Lisans
Kod: [MIT](LICENSE). 3B modeller ve kütüphaneler kendi lisanslarıyla gelir: [UCUNCU_TARAF.md](UCUNCU_TARAF.md).
Kedi modeli **ticari olmayan** kullanım içindir (CC BY-NC-SA 4.0).

---

**English, in short:** a revived AirTies Air 5650 v3 modem (BCM63168) gets an old Android phone as its face; its 13 LEDs
move in sync with the eyes. `surat/` runs on the modem (C, MIPS), `uyanis/` is the Android app, `beyin/` is an optional
PC "brain" (Ollama/Claude Q&A, Whisper Turkish subtitles, music detection), `kutu_3d/` is the 3D-printed case.
Educational project: use only on your own modem and network, at your own risk. Code and comments are in Turkish.
Video: https://youtu.be/p74dc3hbULc
