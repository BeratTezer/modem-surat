"""Bilgisayarda onizleme sayfasi uretir: yuz + bosta olaylar + ag katmani, ust tarafta deneme dugmeleri.

  python uyanis/araclar/onizleme_yap.py
  python -m http.server 8765 --directory uyanis      ->  http://localhost:8765/onizleme/olaylar_onizleme.html
"""
import os
import time

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))          # uyanis/
yuz = open(os.path.join(KOK, "..", "yuz", "index.html"), encoding="utf-8").read()
olaylar = ["kedi", "kedisevgi", "kedikesif", "kedikosu", "kedikus", "saat", "kus", "ruzgar", "yagmur", "kar", "dusun", "olum", "kim"]
dugme = "".join("<button onclick=\"olayBaslat('%s')\">%s</button> " % (a, a) for a in olaylar)
dugme += " | pil: " + "".join("<button onclick=\"pilDurum(%s)\">%s</button> " % (j, e) for j, e in
                              [("{y:55,s:true,k:'modem'}", "modem kablosu"), ("{y:55,s:false}", "cikar"), ("{y:9,s:false}", "%9")])
dugme += " | muzik: <button onclick=\"muzikDene(120)\">basla</button> <button onclick=\"muzikDene(0)\">bitir</button>"
dugme += " | hava: " + "".join("<button onclick=\"havaAyarla('%s')\">h:%s</button> " % (a, a) for a in ["yagmur", "kar", "ruzgar", "acik"])
s = str(int(time.time()))
ek = ('<div id="onizleme" style="position:fixed;left:8px;top:8px;z-index:9;font:13px sans-serif">' + dugme + '</div>\n'
      '<script>window.olayBeklemeSn = 20; window.OLAY_VARLIK = {"modeller/kedi.glb": "../modeller/kedi.glb", "modeller/kus.glb": "../modeller/kus.glb"};</script>\n'
      '<script src="../kutuphane/three.min.js"></script>\n<script src="../kutuphane/GLTFLoader.js"></script>\n'
      '<script src="../sayfalar/olaylar.js?' + s + '"></script>\n'
      '<script>window.pilBas = {y: 60, s: false}; window.uygAyar = {beyin:"kural", kisilik:"merakli", pcAltyazi:true, pcTepki:true, konusma:true, takmaAd:"{}"};</script>\n'
      '<script src="../sayfalar/ag_yuz.js?' + s + '"></script>\n</body>')
open(os.path.join(KOK, "onizleme", "olaylar_onizleme.html"), "w", encoding="utf-8").write(yuz.replace("</body>", ek))
print("onizleme/olaylar_onizleme.html yazildi")
