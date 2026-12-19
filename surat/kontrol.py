"""Modem Surat kontrol menusu: ruh halini sec, yuz (telefon) ve LED'ler (modem) birlikte degisir.
Kullanim: python kontrol.py
"""
import json
import urllib.request

MODEM = "http://192.168.2.1:8080"
MODLAR = [("normal", "Normal"), ("mutlu", "Mutlu"), ("heyecanli", "Heyecanli"), ("merakli", "Merakli"),
          ("saskin", "Saskin"), ("kizgin", "Kizgin (kirmizi cakar)"), ("uzgun", "Uzgun"),
          ("uykulu", "Uykulu"), ("uyku", "Uyku (nefes)"), ("ask", "Ask (kalp atisi)")]


def iste(yol):
    try:
        with urllib.request.urlopen(f"{MODEM}{yol}", timeout=3) as r:
            return json.load(r)
    except OSError as e:
        print(f"  !! modeme ulasilamadi: {e}")
        return None


def gonder(ad):
    d = iste(f"/mod?ad={ad}")
    if d:
        print(f"  -> {d['mod'].upper()}  ({'otomatik' if d['oto'] else 'elle'})")


def ses_degistir():
    d = iste("/durum")
    if d:
        d = iste(f"/ses?ac={0 if d.get('ses', 1) else 1}")
        if d:
            print(f"  -> ses {'ACIK' if d['ses'] else 'KAPALI'}")


def main():
    while True:
        print("\n  MODEM SURAT - KONTROL")
        for i, (_, ad) in enumerate(MODLAR):
            print(f"   {i}  {ad}")
        print("   o  Otomatik (modem kendisi secer)\n   s  Piksel sesleri ac / kapat\n"
              "   q  Cik (modem otomatikte kalir)")
        s = input("  Secim: ").strip().lower()
        if s == "q":
            break
        if s == "o":
            gonder("otomatik")
        elif s == "s":
            ses_degistir()
        elif s.isdigit() and int(s) < len(MODLAR):
            gonder(MODLAR[int(s)][0])


if __name__ == "__main__":
    try:
        main()
    except (KeyboardInterrupt, EOFError):
        pass
