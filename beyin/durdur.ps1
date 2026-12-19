# Modem Surat: bilgisayar tarafinda calisan her seyi durdurur.
#   powershell -ExecutionPolicy Bypass -File durdur.ps1               beyin, altyazi (yeni ve eski), onizleme sunucusu, adb yonlendirmeleri
#   powershell -ExecutionPolicy Bypass -File durdur.ps1 -WifiGeriAl   ayrica Wi-Fi'yi eski haline (DHCP) dondurur (UAC onayi ister)
# Telefondaki yuz ve modemdeki surat calismaya devam eder (onlar cihazin kendisinde).
param([switch]$WifiGeriAl)
$desen = 'beyin\.py|altyazi_tr\.py|altyazi\.ps1|http\.server 8765'
$liste = Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match $desen -and $_.ProcessId -ne $PID }
if (-not $liste) { Write-Host "Calisan bir sey yok." }
foreach ($p in $liste) {
    try { Stop-Process -Id $p.ProcessId -Force -ErrorAction Stop; Write-Host ("Durdu: " + ($p.CommandLine -replace '.*\\', '').Substring(0, [Math]::Min(60, ($p.CommandLine -replace '.*\\', '').Length))) }
    catch { Write-Host ("Durdurulamadi: PID " + $p.ProcessId) }
}
if (Get-Command adb -ErrorAction SilentlyContinue) { adb forward --remove-all 2>$null; Write-Host "adb yonlendirmeleri kaldirildi." }
if (Get-Process LiveCaptions -ErrorAction SilentlyContinue) { Write-Host "Not: Canli Altyazilar acik; Win + Ctrl + L ile kapatabilirsin." }
if ($WifiGeriAl) {
    Start-Process netsh.exe -ArgumentList 'interface ipv4 set address name="Wi-Fi" dhcp' -Verb RunAs -Wait -WindowStyle Hidden
    Write-Host "Wi-Fi yeniden otomatik IP (DHCP) kullaniyor. Modemin Wi-Fi'sine baglanma; internet onun uzerinden gitmeye calisir."
}
Write-Host "Ollama arka planda calisiyorsa sistem tepsisindeki simgesinden 'Quit' ile kapatabilirsin."
