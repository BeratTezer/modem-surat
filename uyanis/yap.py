"""Modem Surat: Uyanis (yeni uygulama) Android uygulamasini Gradle'siz derler (kurulu Android SDK + JDK ile).

  python yap.py            -> ModemSuratUyanis.apk
  python yap.py kur        -> derle + telefona yukle (adb) + ac

Once surat/yap.py ile modem programi derlenmis olmali: uygulama onu icine koyar.
"""
import glob
import os
import shutil
import subprocess
import sys
import zipfile

from PIL import Image, ImageDraw, ImageFilter

BASE = os.path.dirname(os.path.abspath(__file__))
SDK = (os.environ.get("ANDROID_SDK_ROOT") or os.environ.get("ANDROID_HOME")
       or os.path.join(os.environ.get("LOCALAPPDATA", ""), "Android", "Sdk"))
_bt = sorted(os.listdir(os.path.join(SDK, "build-tools")), key=lambda v: [int(x) if x.isdigit() else 0 for x in v.replace("-", ".").split(".")]) \
    if os.path.isdir(os.path.join(SDK, "build-tools")) else []
BT = os.path.join(SDK, "build-tools", _bt[-1] if _bt else "36.0.0")      # en yeni build-tools
JAR = os.path.join(SDK, "platforms", "android-33", "android.jar")
YAP = os.path.join(BASE, "yapim")
KS = os.path.join(os.path.expanduser("~"), ".android", "debug.keystore")


def calis(*komut):
    print(">", " ".join(os.path.basename(k) if i == 0 else k for i, k in enumerate(komut))[:160])
    subprocess.run(list(komut), check=True)


def ikonlar():
    for klasor, boy in (("mdpi", 48), ("hdpi", 72), ("xhdpi", 96), ("xxhdpi", 144), ("xxxhdpi", 192)):
        s = boy * 4
        im = Image.new("RGBA", (s, s), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        d.rounded_rectangle((0, 0, s - 1, s - 1), radius=s // 5, fill=(5, 8, 11, 255))
        isik = Image.new("RGBA", (s, s), (0, 0, 0, 0))
        di = ImageDraw.Draw(isik)
        gw, gh = s * 0.2, s * 0.34
        for cx in (s * 0.34, s * 0.66):
            di.rounded_rectangle((cx - gw / 2, s / 2 - gh / 2, cx + gw / 2, s / 2 + gh / 2), radius=gw * 0.3,
                                 fill=(34, 230, 255, 255))
        kapak = Image.new("L", (s, s), 255)      # ust goz kapagi: gozlerin ust %35'i kapali
        ImageDraw.Draw(kapak).rectangle((0, 0, s, s / 2 - gh / 2 + gh * 0.35), fill=0)
        isik.putalpha(Image.composite(isik.getchannel("A"), Image.new("L", (s, s), 0), kapak))
        im.alpha_composite(isik.filter(ImageFilter.GaussianBlur(s * 0.03)))
        im.alpha_composite(isik)
        yol = os.path.join(BASE, "res", f"mipmap-{klasor}")
        os.makedirs(yol, exist_ok=True)
        im.resize((boy, boy), Image.LANCZOS).save(os.path.join(yol, "ic_launcher.png"))


def derle():
    shutil.rmtree(YAP, ignore_errors=True)
    os.makedirs(os.path.join(YAP, "classes"))
    ikonlar()
    os.makedirs(os.path.join(BASE, "assets"), exist_ok=True)
    shutil.copy(os.path.join(BASE, "..", "surat", "surat"), os.path.join(BASE, "assets", "surat"))
    for sayfa in glob.glob(os.path.join(BASE, "sayfalar", "*.html")) + glob.glob(os.path.join(BASE, "sayfalar", "*.js")):
        shutil.copy(sayfa, os.path.join(BASE, "assets", os.path.basename(sayfa)))   # sayfalar + olaylar.js
    for klasor in ("kutuphane", "modeller"):                                        # three.js ve 3B modeller
        hedef = os.path.join(BASE, "assets", klasor)
        shutil.rmtree(hedef, ignore_errors=True)
        os.makedirs(hedef)
        for f in glob.glob(os.path.join(BASE, klasor, "*.js")) + glob.glob(os.path.join(BASE, klasor, "*.glb")):
            shutil.copy(f, os.path.join(hedef, os.path.basename(f)))

    calis(os.path.join(BT, "aapt2.exe"), "compile", "--dir", os.path.join(BASE, "res"),
          "-o", os.path.join(YAP, "res.zip"))
    calis(os.path.join(BT, "aapt2.exe"), "link", "-o", os.path.join(YAP, "taban.apk"), "-I", JAR,
          "--manifest", os.path.join(BASE, "AndroidManifest.xml"), "-A", os.path.join(BASE, "assets"),
          "--min-sdk-version", "21", "--target-sdk-version", "27",
          "--version-code", "1", "--version-name", "0.1", os.path.join(YAP, "res.zip"))
    kaynaklar = glob.glob(os.path.join(BASE, "src", "**", "*.java"), recursive=True)
    calis("javac", "-nowarn", "-Xlint:-options", "-source", "8", "-target", "8", "-encoding", "UTF-8",
          "-classpath", JAR, "-d", os.path.join(YAP, "classes"), *kaynaklar)
    siniflar = glob.glob(os.path.join(YAP, "classes", "**", "*.class"), recursive=True)
    calis(os.path.join(BT, "d8.bat"), "--min-api", "21", "--lib", JAR, "--output", YAP, *siniflar)

    with zipfile.ZipFile(os.path.join(YAP, "taban.apk"), "a", zipfile.ZIP_DEFLATED) as z:
        z.write(os.path.join(YAP, "classes.dex"), "classes.dex")
    calis(os.path.join(BT, "zipalign.exe"), "-p", "-f", "4", os.path.join(YAP, "taban.apk"),
          os.path.join(YAP, "hizali.apk"))
    cikti = os.path.join(BASE, "ModemSuratUyanis.apk")
    calis(os.path.join(BT, "apksigner.bat"), "sign", "--ks", KS, "--ks-pass", "pass:android",
          "--ks-key-alias", "androiddebugkey", "--key-pass", "pass:android",
          "--out", cikti, os.path.join(YAP, "hizali.apk"))
    print(f"ModemSuratUyanis.apk: {os.path.getsize(cikti)} B")
    return cikti


if __name__ == "__main__":
    apk = derle()
    if "kur" in sys.argv:
        calis("adb", "install", "-r", apk)
        calis("adb", "shell", "am", "start", "-n", "com.modemsurat.uyanis/.MainActivity")
