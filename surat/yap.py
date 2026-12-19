"""surat derleyici: yuz sayfasini programin icine gomer ve derler.

  python yap.py          -> surat      (modem: MIPS big-endian, statik)
  python yap.py test     -> surat_test (PC'de Linux/WSL testi icin, sahte LED'ler)
"""
import os
import subprocess
import sys

BASE = os.path.dirname(os.path.abspath(__file__))
YUZ = os.path.join(BASE, "..", "yuz")


def c_dizi(ad, veri, sifir_ekle):
    if sifir_ekle:
        veri = veri + b"\0"
    satirlar = []
    for i in range(0, len(veri), 20):
        satirlar.append("  " + ",".join(str(b) for b in veri[i:i + 20]) + ",")
    return f"static const unsigned char {ad}[{len(veri)}] = {{\n" + "\n".join(satirlar) + "\n};\n"


def gomulu_yaz():
    html = open(os.path.join(YUZ, "index.html"), "rb").read()
    mp4 = open(os.path.join(YUZ, "uyanik.mp4"), "rb").read()
    with open(os.path.join(BASE, "gomulu.h"), "w", encoding="ascii") as f:
        f.write("/* yap.py uretti - elle degistirme */\n")
        f.write(c_dizi("index_html", html, True))
        f.write(c_dizi("uyanik_mp4", mp4, False))
    print(f"gomulu.h: index.html {len(html)} B, uyanik.mp4 {len(mp4)} B")


def derle(test):
    hedef = "x86_64-linux-musl" if test else "mips-linux-musleabi"
    cikti = "surat_test" if test else "surat"
    komut = [sys.executable, "-m", "ziglang", "cc", "-target", hedef, "-static", "-Os", "-s",
             "-ffunction-sections", "-fdata-sections", "-Wl,--gc-sections", "-Wall", "-Wextra",
             "-o", os.path.join(BASE, cikti), os.path.join(BASE, "surat.c")]
    if test:
        komut.insert(-3, "-DSAHTE")
    else:
        komut.insert(6, "-mcpu=mips32")
    subprocess.run(komut, check=True)
    print(f"{cikti}: {os.path.getsize(os.path.join(BASE, cikti))} B")


if __name__ == "__main__":
    gomulu_yaz()
    derle("test" in sys.argv)
