"""GLB modellerini telefon icin kucultur (Modem Surat: Uyanis).

  python araclar/glb_paketle.py

model_kaynak/munchkin_cat.glb  -> modeller/kedi.glb
  - 311 morph karesinden sadece gerekenler: bekleme (0-96, 3'te bir), kosu (207-222), yurume (255-282)
  - morph NORMAL'leri atilir (sadece konum), bozuk animasyon atilir
  - karelerin hangi klibe ait oldugu mesh.extras.klipler icine yazilir
model_kaynak/eurasian_robin__free_download.glb -> modeller/kus.glb
  - kaide ve zemin parcalari atilir, kullanilmayan animasyonlar atilir
  - kullanilmayan TEXCOORD_2/3 atilir
Her ikisinde dokular kucultulur (saydam olanlar PNG, digerleri JPEG).
"""
import io
import json
import os
import struct
import sys

import numpy as np
from PIL import Image

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MOD = os.path.join(KOK, "modeller")
KAYNAK = os.path.join(KOK, "model_kaynak")   # indirilen asil modeller (APK'ya girmez, git'e girmez)

TUR_BOY = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT2": 4, "MAT3": 9, "MAT4": 16}
BILESEN = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}


def glb_oku(yol):
    b = open(yol, "rb").read()
    sihir, _, _ = struct.unpack("<4sII", b[:12])
    assert sihir == b"glTF", yol
    jl, jt = struct.unpack("<I4s", b[12:20])
    j = json.loads(b[20:20 + jl])
    bl, bt = struct.unpack("<I4s", b[20 + jl:28 + jl])
    assert bt == b"BIN\x00"
    return j, b[28 + jl:28 + jl + bl]


def erisimci_oku(j, bin_, i):
    """Erisimciyi siki paketlenmis numpy dizisi olarak dondurur (stride gozetilir)."""
    A = j["accessors"][i]
    assert "sparse" not in A, "sparse erisimci desteklenmiyor"
    v = j["bufferViews"][A["bufferView"]]
    dt = np.dtype(BILESEN[A["componentType"]])
    k = TUR_BOY[A["type"]]
    n = A["count"]
    bas = v.get("byteOffset", 0) + A.get("byteOffset", 0)
    adim = v.get("byteStride", 0) or dt.itemsize * k
    ham = np.frombuffer(bin_, dtype=np.uint8, count=(n - 1) * adim + dt.itemsize * k, offset=bas)
    satirlar = np.lib.stride_tricks.as_strided(ham, shape=(n, dt.itemsize * k), strides=(adim, 1))
    return np.ascontiguousarray(satirlar).view(dt).reshape(n, k)


class Paket:
    """Yeni ikili tampon: her erisimci ve resim kendi bufferView'una siki yazilir."""

    def __init__(self):
        self.bin = bytearray()
        self.gorunumler = []
        self.erisimciler = []

    def _gorunum(self, veri, hedef=None):
        while len(self.bin) % 4:
            self.bin.append(0)
        g = {"buffer": 0, "byteOffset": len(self.bin), "byteLength": len(veri)}
        if hedef:
            g["target"] = hedef
        self.bin += veri
        self.gorunumler.append(g)
        return len(self.gorunumler) - 1

    def erisimci(self, eski, dizi, hedef=None, sinir=False):
        """eski: kaynak erisimci tanimi, dizi: veri. sinir: min/max yaz (POSITION ve animasyon zamani icin gerekli)."""
        A = {k: eski[k] for k in ("componentType", "type", "normalized") if k in eski}
        A["count"] = int(dizi.shape[0])
        A["bufferView"] = self._gorunum(np.ascontiguousarray(dizi).tobytes(), hedef)
        if sinir and dizi.size:
            A["min"] = [float(x) for x in dizi.min(axis=0)]
            A["max"] = [float(x) for x in dizi.max(axis=0)]
        self.erisimciler.append(A)
        return len(self.erisimciler) - 1

    def resim(self, veri, tur):
        return {"bufferView": self._gorunum(veri), "mimeType": tur}


def resim_kucult(ham, en_fazla, saydam_tut):
    im = Image.open(io.BytesIO(ham))
    im.load()
    if max(im.size) > en_fazla:
        o = en_fazla / max(im.size)
        im = im.resize((max(1, round(im.size[0] * o)), max(1, round(im.size[1] * o))), Image.LANCZOS)
    alfa = im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info)
    if alfa and saydam_tut:
        if im.mode != "RGBA":
            im = im.convert("RGBA")
        if im.getchannel("A").getextrema()[0] < 250:          # gercekten saydam kisim var
            c = io.BytesIO(); im.save(c, "PNG", optimize=True)
            return c.getvalue(), "image/png"
    c = io.BytesIO(); im.convert("RGB").save(c, "JPEG", quality=86, optimize=True)
    return c.getvalue(), "image/jpeg"


def glb_yaz(yol, j, bin_):
    while len(bin_) % 4:
        bin_.append(0)
    j["buffers"] = [{"byteLength": len(bin_)}]
    js = json.dumps(j, separators=(",", ":")).encode("utf-8")
    while len(js) % 4:
        js += b" "
    toplam = 12 + 8 + len(js) + 8 + len(bin_)
    with open(yol, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, toplam))
        f.write(struct.pack("<I4s", len(js), b"JSON")); f.write(js)
        f.write(struct.pack("<I4s", len(bin_), b"BIN\x00")); f.write(bin_)
    print(os.path.basename(yol), round(toplam / 1e6, 2), "MB")


def sabit_kanallari_at(j, bin_, a):
    """Klip boyunca hic degismeyen ve dugumun kendi duragan degerine esit olan kanallari atar (dosya kuculur, gorunum ayni)."""
    VARS = {"translation": [0, 0, 0], "rotation": [0, 0, 0, 1], "scale": [1, 1, 1]}
    kalan, kullanilan = [], set()
    for c in a["channels"]:
        yol = c["target"]["path"]
        if yol in VARS and "node" in c["target"]:
            cik = erisimci_oku(j, bin_, a["samplers"][c["sampler"]]["output"]).astype(np.float64)
            dugum = j["nodes"][c["target"]["node"]]
            dur = np.array(dugum.get(yol, VARS[yol]), dtype=np.float64)
            if np.ptp(cik, axis=0).max() < 1e-5 and np.abs(cik[0] - dur).max() < 1e-4:
                continue
        kalan.append(c)
        kullanilan.add(c["sampler"])
    eski_no = sorted(kullanilan)
    yeni_no = {e: y for y, e in enumerate(eski_no)}
    a["samplers"] = [a["samplers"][e] for e in eski_no]
    for c in kalan:
        c["sampler"] = yeni_no[c["sampler"]]
    a["channels"] = kalan


def ortak_yeniden_paketle(j, bin_, attr_sec, hedef_sec, anim_sec, resim_boy, saydam_tut=True):
    """Kullanilan her seyi yeni tampona tasir. attr_sec(mesh_i, ad) -> tut mu; hedef_sec(mesh_i) -> secilen morph indeksleri;
    anim_sec(anim) -> tut mu."""
    P = Paket()
    eski_acc = j["accessors"]
    eslem = {}

    def tasi(i, hedef=None, sinir=False):
        if i in eslem:
            return eslem[i]
        eslem[i] = P.erisimci(eski_acc[i], erisimci_oku(j, bin_, i), hedef, sinir)
        return eslem[i]

    for mi, m in enumerate(j["meshes"]):
        for p in m["primitives"]:
            p["attributes"] = {k: tasi(v, 34962, k == "POSITION") for k, v in p["attributes"].items() if attr_sec(mi, k)}
            if "indices" in p:
                p["indices"] = tasi(p["indices"], 34963)
            if "targets" in p:
                sec = hedef_sec(mi)
                yeni = []
                for ti in sec:
                    t = p["targets"][ti]
                    yeni.append({"POSITION": P.erisimci(eski_acc[t["POSITION"]], erisimci_oku(j, bin_, t["POSITION"]), 34962, True)})
                p["targets"] = yeni
        if "weights" in m and hedef_sec(mi) is not None:
            m["weights"] = [0.0] * len(hedef_sec(mi))
    for s in j.get("skins", []):
        if "inverseBindMatrices" in s:
            s["inverseBindMatrices"] = tasi(s["inverseBindMatrices"])
    animler = []
    for a in j.get("animations", []):
        if not anim_sec(a):
            continue
        sabit_kanallari_at(j, bin_, a)
        for smp in a["samplers"]:
            # kareleri yariya indir (her 2. kare + son kare); aralari dogrusal/kuresel ara degerle dolar
            zaman = erisimci_oku(j, bin_, smp["input"])
            sec = list(range(0, len(zaman), 2))
            if sec[-1] != len(zaman) - 1:
                sec.append(len(zaman) - 1)
            anahtar = ("zaman", zaman[sec].tobytes())            # ayni zaman dizisi tek kez yazilir
            if anahtar not in eslem:
                eslem[anahtar] = P.erisimci(eski_acc[smp["input"]], zaman[sec], None, True)
            cikti = erisimci_oku(j, bin_, smp["output"])
            if smp.get("interpolation", "LINEAR") != "CUBICSPLINE":
                cikti = cikti[sec]
            else:
                sec = list(range(len(zaman)))          # kubik egride kare atlanmaz
                eslem[anahtar] = tasi(smp["input"], None, True)
            smp["input"] = eslem[anahtar]
            smp["output"] = P.erisimci(eski_acc[smp["output"]], cikti)
        animler.append(a)
    if animler:
        j["animations"] = animler
    else:
        j.pop("animations", None)
    for im in j.get("images", []):
        v = j["bufferViews"][im["bufferView"]]
        ham = bin_[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]]
        veri, tur = resim_kucult(ham, resim_boy, saydam_tut)
        yeni = P.resim(veri, tur)
        im.clear(); im.update(yeni)
    j["accessors"] = P.erisimciler
    j["bufferViews"] = P.gorunumler
    return P.bin


def kedi():
    j, bin_ = glb_oku(os.path.join(KAYNAK, "munchkin_cat.glb"))
    bekle = list(range(0, 207, 3))           # 69 kare: tam bekleme (8,6 sn, kafayi bize sonra yana cevirir; kendi icinde doner)
    kos = list(range(207, 223))               # 16 karelik dongu
    yuru = list(range(255, 283))              # 28 karelik dongu
    secim = bekle + kos + yuru
    klipler = {"bekle": [0, len(bekle)], "kos": [len(bekle), len(bekle) + len(kos)],
               "yuru": [len(bekle) + len(kos), len(secim)]}
    for m in j["meshes"]:
        m["extras"] = {"targetNames": ["k%d" % i for i in secim], "klipler": klipler, "kaynakKare": secim}
    yeni = ortak_yeniden_paketle(j, bin_, lambda mi, k: True, lambda mi: secim, lambda a: False, 1024)
    glb_yaz(os.path.join(MOD, "kedi.glb"), j, yeni)


def kus():
    j, bin_ = glb_oku(os.path.join(KAYNAK, "eurasian_robin__free_download.glb"))
    # kaide (Cylinder) ve zemin (Plane) parcalarini sahneden cikar
    atilan = {i for i, m in enumerate(j["meshes"]) if m["name"].startswith(("Cylinder", "Plane"))}
    for n in j["nodes"]:
        if n.get("mesh") in atilan:
            del n["mesh"]
    # mesh indekslerini yeniden numarala
    kalan = [i for i in range(len(j["meshes"])) if i not in atilan]
    yeni_no = {e: y for y, e in enumerate(kalan)}
    j["meshes"] = [j["meshes"][i] for i in kalan]
    for n in j["nodes"]:
        if "mesh" in n:
            n["mesh"] = yeni_no[n["mesh"]]
    TUT = {"land_idle_A0", "land_idle_A1", "land_hop_start", "land_hop_1", "land_hop_end",
           "land_fly_start_A", "land_fly_end_A", "air_fly_A0", "air_fly_A1"}
    # TANGENT atilir: three.js normal haritayi teget olmadan da (ekran turevleriyle) uygular
    yeni = ortak_yeniden_paketle(j, bin_, lambda mi, k: k not in ("TEXCOORD_2", "TEXCOORD_3", "TANGENT"), lambda mi: None,
                                 lambda a: a["name"].split("|")[-1] in TUT, 512)
    glb_yaz(os.path.join(MOD, "kus.glb"), j, yeni)


if __name__ == "__main__":
    hangisi = sys.argv[1:] or ["kedi", "kus"]
    if "kedi" in hangisi:
        kedi()
    if "kus" in hangisi:
        kus()
