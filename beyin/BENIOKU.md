# Modem Surat: bilgisayardaki beyin

Eğitim amaçlı; kendi modemimiz ve kendi ağımız. Modemde `surat` v4 çalışmalı. Telefondaki Uyanış uygulaması
eski sürümü kendisi günceller.

## Ne yapar?
- **`beyin.py`**: Modemden ağ özetini ve telefondan gelen soruları okur. Telefonda seçilen beyne göre cevap üretir:
  - Kural: model yok, sadece bilgisayar kaynaklarına tepki verir.
  - Llama: yerel model (Ollama).
  - Claude.
  - Düello: iki model sırayla konuşur.
  Model cevap üretirken yüz "düşünüyor" moduna geçer ve 3B el kafasını kaşır. Ardından ifade ve cümle gelir.
  Bilgisayar zorlanınca (ekran kartı ≥78 °C, GPU ya da CPU %90 üstü, 20 sn boyunca) yüz "yorgun" olur ve terler.
  Kendi modelimizin ısıttığı ilk 30 sn sayılmaz.
- **`altyazi_tr.py`** (önerilen): bilgisayarın hoparlör/kulaklık sesini dinler, Whisper (large-v3-turbo, ekran
  kartında) ile **Türkçe** yazıya döker ve modeme yollar. Telefon altyazıyı yüzün altında gösterir; gol, korku ve
  kahkahaya tepki verir. Sesin 9 sn'si ~0,5 sn'de çözülür. Ayrı Python 3.11 ortamında çalışır (`beyin/.venv`):

  ```powershell
  .\.venv\Scripts\python altyazi_tr.py
  ```

  `--dil auto` dili kendisi bulur. `--model small --cpu` ekran kartı olmadan çalışır.
- **`altyazi.ps1`** (eski): Windows Canlı Altyazılar'ı okur; Türkçe tanımadığı için yerini `altyazi_tr.py` aldı.
- Günlük: `beyin/gunluk/YYYY-AA-GG.md` (git'e girmez). `python beyin.py gunluk` günün özetini çıkarır.

## Kontrol merkezi (hepsi bir arada)
`modem-surat/Modem Surat Kontrol.bat` dosyasına çift tıkla. Tarayıcıda `http://127.0.0.1:8790` açılır; yalnızca bu
bilgisayardan erişilir. Panelde şunlar var:
- **Durum:** modem, yüz, bilgisayar ağı, telefon (USB), Ollama, Claude.
- **Beyin** ve **Türkçe altyazı:** başlat/durdur, model ve dil seçimi, canlı kayıtlar.
- **Ayarlar:** beyin, kişilik, hassasiyet, ağ duyguları, otomatik ruh hâli, ses, ruh hâli yazısı.
- **Çekim:** soru sor, cümle söylet, ruh hâli, ölüm/diriliş/kim, telefonda sürpriz (kedi, kuş, saat…) ve hava.
- **Kurulum:** Wi-Fi'yi modem için ayarla/geri al, APK'yı telefona kur (ya da derleyip kur), Claude paketini kur.
- **Kapanış:** dışarıda çalışanları durdur, beyin ve altyazıyı durdur, kontrol merkezini kapat.

Telefonda sürpriz ve hava tetikleme, 2026-12-09 tarihli APK'yı ister (panelden "APK'yı kur").

## Hızlı kullanım (çekim günü)
1. Bilgisayarı modemin Wi-Fi'sine bağla (Wi-Fi sabit 192.168.2.100, ağ geçidi yok).
2. Başlat; beyin ve Türkçe altyazı ayrı pencerelerde açılır:
   ```powershell
   powershell -ExecutionPolicy Bypass -File baslat.ps1
   ```
3. Çekimde tetikle (telefona dokunmadan): `.\cekim.ps1 beyin llama`, `.\cekim.ps1 soru "Bugün nasılsın?"`,
   `.\cekim.ps1 olum` / `dirilis`, `.\cekim.ps1 kim`, `.\cekim.ps1 mod heyecanli`, `.\cekim.ps1 soz "Merhaba!"`.
4. Durdur (bilgisayar tarafındaki her şey):
   ```powershell
   powershell -ExecutionPolicy Bypass -File durdur.ps1
   ```
   Wi-Fi'yi de eski hâline döndürmek için sonuna `-WifiGeriAl` ekle (UAC onayı ister). Telefondaki yüz ve
   modemdeki program cihazların kendisinde çalışır; durdurmak için telefonda Seçenekler → "Uygulamadan çık".

## Gecikme (2026-12-09 ölçümü)
Altyazı ya da cevap yüze ~0,5–1,5 sn gecikmeyle gelir. Paylar:
- Whisper: konuşurken yarım saniyede bir güncellenir; çözme süresi 0,1–0,5 sn.
- **Modemin Wi-Fi'si:** en büyük pay. Ping 4–750 ms arasında testere dişi gibi zıplıyor; paketler toplu teslim ediliyor.
  Bilgisayardan modeme ve modemden telefona, bu iki yolun ikisi de bu gecikmeyi yaşıyor.
- Azaltmak için: bilgisayarı modeme **kabloyla** bağla; telefon tarafında Wi-Fi güç tasarrufunu kapatan kilit
  (uygulamaya eklenebilir); Windows'ta Wi-Fi güç tasarrufunu "en yüksek performans"a al.

## Çalıştırma
Bilgisayar modeme kabloyla bağlıyken (Ethernet statik 192.168.2.100, ağ geçidi yok):

```powershell
python beyin.py
```

```powershell
powershell -ExecutionPolicy Bypass -File altyazi.ps1
```

Seçenekler:
- `--yerel gemma4:latest`: hangi Ollama modeli kullanılacak. Boş bırakılırsa adında "llama" geçen model, o yoksa en küçük yerel model seçilir.
- `--modem http://...`: modemin adresi.

**Llama:** şu an kurulu değil (gemma4 kullanılıyor). İstersen indir:

```powershell
ollama pull llama3.2:3b
```

**Claude:** bir kez paketi kur ve giriş yap. Anahtar telefona ve videoya girmez.

```powershell
pip install anthropic
```

```powershell
ant auth login
```

`ant` yerine `ANTHROPIC_API_KEY` ortam değişkeni de olur. Model: `claude-opus-5-5`.
Reddederse sunucu tarafı yedek modele geçer (`fallbacks: "default"`).

## Gizlilik
Buluta (Claude) yalnızca toplam sayılar gider: hız, cihaz sayısı, ping ve olay türü. Cihaz kimliği, IP, MAC ve site
adı gitmez. Modem cihazları MAC'ten türetilen 6 haneli kimlikle verir; takma adlar yalnızca telefonda tutulur.

## Modem uç noktaları (surat v4)
- `/ag`: ağ özeti JSON. `?duygu=0|1&hassas=0..2` ile ayar yapılır.
- `/olay?ad=&mod=&sure=&soz=&zorla=1`: olay bildirir, ruh hâli ve cümle verir.
- `/soz?t=`: yüzün söyleyeceği cümle.
- `/altyazi?t=`: bilgisayar altyazısı.
- `/soru?q=`: telefon soru sorar. `/soru` tek başına çağrılırsa beyin son soruyu alır.
- `/ayar?beyin=&kisilik=`: beyin ve kişilik ayarı.
- `/durum`: yeni alanlar `olay`, `os`, `soz`, `alt`, `ic` (internet: -1 bilinmiyor, 0 yok, 1 var).

PC testi: `python surat/yap.py test` ile `surat_test` derlenir; WSL'de `surat_test -p 8099 -l eth0` ile çalışır.
Yalnızca testte `/sahte?kopuk=1` interneti kopmuş gibi gösterir.
