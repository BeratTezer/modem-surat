# Modem Surat: bilgisayar altyazisi -> telefondaki yuz (egitim amacli, kendi modemimiz)
#
# Windows 11 "Canli Altyazilar" (Live Captions) bilgisayarda calan HER sesin altyazisini cikarir.
# Bu betik o pencerenin yazisini UI Automation ile okur ve son satiri modeme yollar (/altyazi?t=...).
# Telefon altyaziyi yuzun altinda gosterir; "Altyaziya tepki ver" aciksa gol / korku / kahkahaya tepki verir.
#
#   powershell -ExecutionPolicy Bypass -File altyazi.ps1                 (modem 192.168.2.1:8080)
#   powershell -ExecutionPolicy Bypass -File altyazi.ps1 -Modem http://localhost:8099
#
# Canli Altyazilar kapaliysa betik acar (ya da: Win + Ctrl + L). Ilk aciliista Windows dil paketini indirmeyi sorar.
param(
    [string]$Modem = "http://192.168.2.1:8080",
    [int]$AralikMs = 400
)
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$ErrorActionPreference = "Stop"

function Yaz([string]$m) { Write-Host ("{0} {1}" -f (Get-Date -Format "HH:mm:ss"), $m) }

function Gonder([string]$t) {
    $u = "$Modem/altyazi?t=" + [uri]::EscapeDataString($t) + "&r=" + [DateTime]::Now.Ticks
    try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 -Uri $u | Out-Null; return $true }
    catch { return $false }
}

function Pencere {
    $p = Get-Process LiveCaptions -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
    if (-not $p) { return $null }
    return [System.Windows.Automation.AutomationElement]::FromHandle($p.MainWindowHandle)
}

function Yazi($pen) {
    $kosul = New-Object System.Windows.Automation.PropertyCondition(
        [System.Windows.Automation.AutomationElement]::AutomationIdProperty, "CaptionsTextBlock")
    $e = $pen.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $kosul)
    if (-not $e) { return "" }
    return [string]$e.Current.Name
}

if (-not (Get-Process LiveCaptions -ErrorAction SilentlyContinue)) {
    Yaz "Canli Altyazilar aciliyor..."
    Start-Process "$env:WINDIR\System32\LiveCaptions.exe"
    Start-Sleep -Seconds 3
}
Yaz "Altyazi modeme gidiyor: $Modem  (durdurmak icin Ctrl+C)"
$son = ""; $sonGonderim = [DateTime]::MinValue; $uyari = $false
while ($true) {
    try {
        $pen = Pencere
        if (-not $pen) {
            if (-not $uyari) { Yaz "Canli Altyazilar penceresi yok (Win + Ctrl + L ile ac)"; $uyari = $true }
            Start-Sleep -Seconds 2; continue
        }
        $uyari = $false
        $metin = Yazi $pen
        # son satir; uzunsa sonu (yuzun altina sigsin)
        $satirlar = $metin -split "`r?`n" | Where-Object { $_.Trim() -ne "" }
        $satir = if ($satirlar) { ([string]$satirlar[-1]).Trim() } else { "" }
        if ($satir.Length -gt 120) { $satir = "..." + $satir.Substring($satir.Length - 117) }
        $simdi = [DateTime]::Now
        if ($satir -ne $son -and $satir -ne "" -and ($simdi - $sonGonderim).TotalMilliseconds -ge 300) {
            if (Gonder $satir) { $son = $satir; $sonGonderim = $simdi }
            else { Yaz "Modeme ulasilamadi ($Modem)"; Start-Sleep -Seconds 2 }
        }
    } catch {
        Yaz ("Hata: " + $_.Exception.Message); Start-Sleep -Seconds 2
    }
    Start-Sleep -Milliseconds $AralikMs
}
