# Modem Surat kutusu: baskı ve montaj

Kaynak model: `modem_surat_kutu.scad` (OpenSCAD 2021.01). Bir STL'i yeniden üretmek için:
`openscad -D "part=\"p1\"" -o p1_kart_tutucu.stl modem_surat_kutu.scad` (`p1`, `p2`, `p3`, `kulak_sol`, `kulak_sag`, `sehpa`, `topuz`).

## Baskı (Bambu A1 mini, PETG)
| Dosya | Ölçü (mm) | Tablada | Destek |
|---|---|---|---|
| `p1_kart_tutucu.stl` | 159,6 × 113,2 × 33 | arka yüz | yok |
| `p2_telefon_yuvasi.stl` | 159,6 × 113,2 × 21,4 | arka yüz | **var: "sadece tabladan", ağaç, "köprüleri destekleme" KAPALI** (arka duvarın altı, 10 mm) |
| `p3_on_kapak.stl` | 159,1 × 112,9 × 13,9 | ön yüz | **var: "sadece tabladan", "köprüleri destekleme" KAPALI** (delikli plakanın altı, tepsi içi 70 × 10 mm; testte desteksiz sarktı) |
| `sehpa.stl` | 172,6 × 120 × 43,8 | ayaklar | yok |
| `kulak_sol.stl`, `kulak_sag.stl` | 56,9 × 31 × 15,2 | dış yüz | yok |
| `topuz.stl` (2 adet bas) | Ø24 × 11,5 | somun yuvalı yüz | yok |

`eski_taban.stl`: ilk (sabit) taban, artık kullanılmıyor.

STL'ler baskı yönünde kaydedildi, döndürmeden dilimle. Öneri: 0,2 mm katman, 3 duvar, %20 dolgu.

## Önce test baskısı (≈1 saat, aynı ayarlar)
Üçü tek tabla için tek dosyada: `test_parcalari.3mf`.

| Dosya | Ölçü (mm) | Ne test eder |
|---|---|---|
| `test_led_sablonu.stl` | 113,2 × 9,2 × 3,9 | Dudakları kartın sol ve üst kenarına daya: 11 LED, Ø2,5 deliklerin ortasında görünmeli ve şablon LED'lerin üstünde düz yatmalı (LED bandında daha yüksek parça yok). |
| `test_p2_led_bandi.stl` | 79 × 19,7 × 21,4 | P2'nin LED bandı dilimi (destek gerekmez). 11 taşıyıcı kare kanallara rahat girmeli, sallanmamalı. (1. test, PLA: 3,9 mm kanal çok sıkıydı → 4,2 mm yapıldı; LED sırası şablona göre 0,5 mm aşağı alındı.) |
| `test_p3_tepsi.stl` | 79 × 19,4 × 13,9 | P3'ün aynı dilimi (P3 gibi destekli bas). Tepsi P2 dilimindeki yuvaya oturmalı, Ø3 uçlar deliklerden çıkıp ön yüzle aynı hizada olmalı. |

Sorun çıkarsa `.scad` içinde: kanal `chan`, tepsi payı `clr`, uç deliği `lp_tip_d+0.4`, LED konumları `leds_x` / `led_y`.

## Gerekenler
- M4 × 22 + M4 somun: 4 adet (kart)
- M3 × 32 + M3 somun: 4 adet (P3 → P2 → P1, köşeler)
- M3 × 22 + M3 somun: 4 adet (kulaklar → P1 ve P2)
- M4 × 22 + M4 somun: 2 vida + 4 somun (eğim ekseni: somunun biri kulakta, biri topuzda)
- 11 ışık taşıyıcı (3,7 × 3,7 × 20 gövde + Ø3 × 3 uç)

## Montaj sırası
1. **P1 somunları (6 adet M3):** Üst iki köşede somun kutunun üst yüzündeki yarıktan aşağı, alt iki köşede P1'in alt
   kenarından yukarı sürülür. Arka plakadaki iki taban vidası somunu, kart takılmadan önce önden sürülür.
2. **Kart:** Önden ayaklara indirilir. WLAN/WPS anahtarları sağ duvardaki yuvalara, telefon kablosu sol duvardaki U
   kanala girer. 4 × M4 önden takılır, somunlar arka yüzdeki altıgen yuvalara oturur.
3. **P2:** İki taban vidası somunu alttaki bloklara yandan sürülür. P2, P1'in önüne konur.
4. **Işık taşıyıcılar:** 11 taşıyıcı, P2'deki LED girintisinden kare kanallara, uçları önde kalacak şekilde konur.
5. **Telefon:** Cebe konur; alt kenarı rayın üstüne oturur, yan tuşlar raydaki boşluğa gelir.
6. **P3:** Taşıyıcı uçları Ø3 deliklerden çıkacak şekilde takılır, 4 × M3 × 32 ile köşelerden sıkılır.
7. **Kulaklar:** Kasanın altına, turuncu göbekler dışa ve aşağı bakacak şekilde konur. Her kulak 2 × M3 × 22 ile alttan
   sıkılır (sol kulak sola, sağ kulak sağa; ön pedli uç kasanın önüne).
8. **Topuzlar:** Topuzun alttaki altıgen yuvasına M4 somun bastırılır. M4 × 22 üstten topuza takılıp somuna iyice sıkılır;
   vida artık topuzla birlikte döner. Kulak göbeklerinin iç yüzündeki altıgen yuvalara da birer M4 somun konur.
9. **Sehpa:** Kasa, kulaklar dikmelerin arasına gelecek şekilde sehpaya indirilir. Topuzlu vidalar dikmelerin dışından
   geçirilip kulaktaki somuna takılır. Açıyı ayarla (geriye 0–30°), iki topuzu sık.
10. **Kablo:** Kutunun sol yanından dolaşır, Type-C fişi P2'nin sol duvarındaki delikten telefona takılır.

## Yapılacak
- ~~**Kablo erişimi**~~ → sehpa ile çözüldü (2026-12-07): kasanın altı tamamen açık, köprü kablosu alttan/arkadan elle takılıp çıkarılır.
  Eski not: **Kablo erişimi (kullanıcı, 7 Aralık — kontrol edildi, ayarlanacak):** LAN1↔LAN2 köprü kablosu gövde kapalıyken takılıp
  çıkarılabilmeli. Gerekçe: `surat` PHY'yi izole edene kadar kablo takılıysa modem düzgün açılmıyor, yani elektrik
  kesintisinden sonra sıra şu olmak zorunda — kablo çık → modem aç → telefon `surat`'ı yükler → kabloyu tak. Tasarımda
  Ethernet fişlerinin boşluk zarfı zaten var (`.scad` satır 305, alttan); eksik olan dışarıdan erişim.

## Modelin dayandığı ölçüler (doğrulanmadı, kullanıcı ölçüsü veya varsayım)
- En yüksek parça (portlar, DC jack ve soğutucu dahil) PCB arka yüzünden 13 mm → z ≤ 33.
- LED bandında (kartın üst 10 mm'si) hiçbir parça LED'den yüksek değil; taşıyıcının arkası LED'in 0,8 mm önünde.
- Telefon cebe ortalı, alt raya oturuyor; Type-C portu kalınlığın ortasında.

## Yapılan kontroller (2026-12-06)
- Montajda parçalar birbirine, karta (13 mm parça zarfı, anahtarlar, portlar, Ethernet fişleri), telefona, taşıyıcılara,
  vidalara ve somunlara değmiyor (kesişim hacmi 0).
- Takma yolları açık: kart önden iniyor; 10 somun yuvasına sürülebiliyor; taşıyıcılar, telefon ve P3 düz takılıyor;
  Type-C fişi giriyor; tornavida (Ø5 sap) dört taban vidasına ulaşıyor.
- Her STL tek gövde ve kapalı (watertight), 180 × 180 × 180 tablaya sığıyor, düz yüzü tablada.

## Sehpa kontrolleri (2026-12-07)
- Kulaklar P1, P2, P3'e, karta, portlara, Ethernet fişlerine, telefona ve M3 vidalara değmiyor; tornavida yolu açık.
- −5° … 35° eğimin her adımında sehpa, M4 vidalar ve topuzlar kasaya değmiyor.
- Ağırlık (~480 g tahmini) merkezi 0°'de z 34, 30°'de z −5, 45°'de z −22: ayaklar z −45 … 75 → devrilmez.
- Port ağzı ile masa arası ~49 mm (Ethernet fişi + kablo dönüşü).
