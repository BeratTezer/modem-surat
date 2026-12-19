# Modem Surat: CEKIM icin tek satirlik tetikleyiciler (bilgisayardan, telefona dokunmadan).
#   .\cekim.ps1 beyin claude          beyni sec: kural | llama | claude | duello
#   .\cekim.ps1 soru "Bugun nasilsin?"  yuz once DUSUNUR (3B el kafasini kasir), sonra cevap verir
#   .\cekim.ps1 kisilik drama          merakli | huysuz | drama
#   .\cekim.ps1 olum                   olum korkusu (LED'ler soner, EKG, gri gozler)
#   .\cekim.ps1 dirilis                "YASIYORUM!"
#   .\cekim.ps1 kim                    "Interneti kim yavaslatiyor?"
#   .\cekim.ps1 mod heyecanli          istenen ruh hali (15 sn)
#   .\cekim.ps1 soz "Merhaba YouTube!" yuze bir cumle soylet
#   .\cekim.ps1 durum                  modem ne durumda
# Soru/Claude/Llama icin beyin.py calisiyor olmali (baslat.ps1).
param([Parameter(Position = 0)][string]$Komut = "durum", [Parameter(Position = 1)][string]$Deger = "")
$M = "http://192.168.2.1:8080"
function Iste([string]$yol) {
    try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 6 ($M + $yol)).Content } catch { "Modeme ulasilamadi: " + $_.Exception.Message }
}
function K([string]$s) { [uri]::EscapeDataString($s) }
switch ($Komut) {
    "beyin"   { Iste "/ayar?beyin=$(K $Deger)" | Out-Null; "Beyin: $Deger" }
    "kisilik" { Iste "/ayar?kisilik=$(K $Deger)" | Out-Null; "Kisilik: $Deger" }
    "soru"    { Iste "/soru?q=$(K $Deger)" | Out-Null; "Soruldu. Yuz dusunup cevap verecek." }
    "olum"    { Iste "/olay?ad=olum&mod=olu&sure=60000&zorla=1" | Out-Null; "Olum korkusu basladi (dirilis: .\cekim.ps1 dirilis)" }
    "dirilis" { Iste "/olay?ad=dirildi&mod=heyecanli&sure=8000&zorla=1" | Out-Null; "Dirildi!" }
    "kim"     { Iste "/olay?ad=kim:bilinmiyor&mod=supheli&sure=9000&zorla=1" | Out-Null; "Kim yavaslatiyor?" }
    "mod"     { Iste "/mod?ad=$(K $Deger)&sure=15000" | Out-Null; "Ruh hali: $Deger (15 sn)" }
    "soz"     { Iste "/soz?t=$(K $Deger)" | Out-Null; "Yuz soyluyor: $Deger" }
    default   { Iste "/ag" }
}
