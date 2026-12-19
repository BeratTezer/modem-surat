# Modem Surat: bilgisayar tarafini baslatir (beyin + Turkce altyazi), her biri kendi penceresinde.
#   powershell -ExecutionPolicy Bypass -File baslat.ps1            (ikisi de)
#   powershell -ExecutionPolicy Bypass -File baslat.ps1 -AltyaziYok
# Once bilgisayar modemin Wi-Fi'sine bagli olmali (Wi-Fi sabit IP 192.168.2.100, ag gecidi yok).
param([switch]$AltyaziYok, [string]$Modem = "http://192.168.2.1:8080")
$kok = Split-Path -Parent $MyInvocation.MyCommand.Path
try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 "$Modem/durum" | Out-Null; Write-Host "Modem cevap veriyor." }
catch { Write-Host "UYARI: modeme ulasilamadi ($Modem). Wi-Fi bagli mi? Yine de baslatiliyor." }
Start-Process powershell -WorkingDirectory $kok -ArgumentList @('-NoExit', '-Command', "`$host.UI.RawUI.WindowTitle='Modem Surat - Beyin'; python beyin.py --modem $Modem")
if (-not $AltyaziYok) {
    Start-Process powershell -WorkingDirectory $kok -ArgumentList @('-NoExit', '-Command', "`$host.UI.RawUI.WindowTitle='Modem Surat - Altyazi'; .\.venv\Scripts\python.exe -X utf8 altyazi_tr.py --modem $Modem")
}
Write-Host "Baslatildi. Durdurmak icin: powershell -ExecutionPolicy Bypass -File durdur.ps1"
