/*
 * surat - MODEM SURAT senkron sunucusu (egitim amacli, kendi modemimiz: AirTies Air5650 v3)
 *
 * Modemde calisir ve "patron"dur:
 *   - Ruh halini o secer (otomatik ya da komutla).
 *   - 13 LED'in desenini modemin icinde, kendi saatiyle oynatir (Wi-Fi gecikmesi LED'i bozmaz).
 *   - Telefona yuz sayfasini sunar; telefon /durum ile ruh halini ve modemin saatini alir,
 *     goz ritimlerini (nefes, kalp, ziplama, kizginlik) ayni saate gore cizer.
 *
 *   surat [-d] [-p port]        -d: arka planda calis
 *
 * HTTP (port 8080):
 *   GET /                    yuz sayfasi (/tmp/yuz/index.html varsa o, yoksa gomulu)
 *   GET /durum[?s=N]         {"mod","oto","bas","simdi","p","s"}  s verilip degismemisse 3 sn bekler
 *   GET /mod?ad=X[&sure=ms]  ruh halini degistir (X = mod adi | otomatik | sonraki)
 *   GET /ses?ac=0|1          telefondaki piksel sesleri kapat / ac
 *   GET /etiket?ac=0|1       yuzun altindaki ruh hali yazisi (alt yazi) kapat / ac
 *   GET /oto?ac=0|1          otomatik ruh hali degisimini kapat (mod sabit kalir) / ac
 *   LAN1: acilista PHY izole + 100M sabit (LED icin LAN1e loopback fisi takilir; LAN1 veri tasimaz)
 * (Test paneli modemde degil, sadece Modem Surat uygulamasinin icinde.)
 *
 * v4 - AG DUYGULARI ve BEYIN (Modem Surat: Uyanis):
 *   Modem kendi agini olcer (/proc/net/dev, /proc/net/arp, conntrack, wl assoclist, port baglantilari,
 *   internete TCP yoklama) ve kurallarla ruh hali secer: trafik -> heyecanli, yeni cihaz -> merakli,
 *   cihaz gitti -> uzgun, ping yuksek -> kizgin, port takildi -> saskin, uzun sessizlik -> uykulu,
 *   internet koptu -> "olu" (olum korkusu), geri geldi -> "dirildi". Tek cihaz agi yiyorsa -> "supheli".
 *   Cihazlar disariya MAC/IP ile degil, MAC'ten uretilen 6 haneli kimlikle verilir (takma adlar telefonda).
 *   GET /ag[?duygu=0|1&hassas=0..2]   ag ozeti (JSON)
 *   GET /olay?ad=X[&mod=Y&sure=ms&soz=..&zorla=1]   dis olay (bilgisayardaki beyin, telefon)
 *   GET /soz?t=..            yuzun soyledigi cumle        GET /altyazi?t=..   bilgisayardaki altyazi
 *   GET /soru?q=..           telefondan soru               GET /soru[?s=N]     beyin soruyu alir
 *   GET /ayar?beyin=kural|llama|claude|duello&kisilik=..
 */
#define SURUM 9
#include <ctype.h>
#include <errno.h>
#include <fcntl.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/mman.h>
#include <sys/select.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/time.h>
#include <time.h>
#include <unistd.h>
#include <net/if.h>
#include <netinet/in.h>

#include "gomulu.h"   /* yap.py uretir: index_html[], uyanik_mp4[] */

/* ------------------------------------------------------------ zaman */
static uint32_t ms(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (uint32_t)ts.tv_sec * 1000u + (uint32_t)(ts.tv_nsec / 1000000);
}

/* ------------------------------------------------------------ LED'ler */
enum { L_POWER, L_BIR, L_ADSL, L_PPP, L_INT, L_WAN, L_LAN1, L_ETH1, L_ETH2, L_ETH3,
       L_WLAN, L_WPS, L_USB, L_SAYI };
#define B(x) (1u << (x))
#define KIRMIZI (B(L_BIR) | B(L_INT))

/* yuksek: 1 = IO_HI, 0 = IO_LO, -1 = GPIO degil (ozel) ;  2026-11-27 elle olculdu */
static const struct { signed char yuksek, bit, aktif_yuksek; } PIN[L_SAYI] = {
    [L_POWER] = {0, 20, 0}, [L_BIR] = {0, 21, 1},  [L_ADSL] = {0, 19, 0}, [L_PPP] = {0, 9, 0},
    [L_INT]   = {1, 3, 0},  [L_WAN] = {0, 23, 0},  [L_LAN1] = {-1, 0, 0}, [L_ETH1] = {0, 22, 0},
    [L_ETH2]  = {0, 14, 0}, [L_ETH3] = {0, 15, 0}, [L_WLAN] = {-1, 0, 0}, [L_WPS] = {0, 18, 0},
    [L_USB]   = {0, 8, 0},
};
/* yukaridan asagi 11 sira (yesil LED'ler); kirmizilar sira 0 (POWER) ve 2 (INT/PPP) */
static const int SIRA[11] = {L_POWER, L_ADSL, L_PPP, L_WAN, L_LAN1, L_ETH1, L_ETH2, L_ETH3,
                             L_WLAN, L_WPS, L_USB};
static uint32_t sira(int r) { return (r >= 0 && r < 11) ? B(SIRA[r]) : 0; }
/* Kirmizi LED'ler (1 ve INT) sadece ozel durumlarda: kizgin (cakar) ve ask (kalp atisi).
   Ileride: internet koptu gibi alarmlar. */

#define GPIO_TABAN 0x10000000u
#define DIR_HI 0xC0
#define DIR_LO 0xC4
#define IO_HI  0xC8
#define IO_LO  0xCC
static volatile uint32_t *gp;
#define REG(o) gp[(o) / 4]

#ifdef SAHTE
static uint32_t sahte_kayit[1024];
#endif

static int mii_fd = -1;
static struct ifreq mii_ifr;
static uint16_t mii_phy;
struct mii_data { uint16_t phy_id, reg_num, val_in, val_out; };

static void mii_yaz(uint16_t reg, uint16_t val) {
#ifndef SAHTE
    if (mii_fd < 0) return;
    struct mii_data *m = (struct mii_data *)&mii_ifr.ifr_ifru;
    m->phy_id = mii_phy; m->reg_num = reg; m->val_in = val;
    ioctl(mii_fd, 0x8949, &mii_ifr);
#else
    (void)reg; (void)val;
#endif
}

static void calistir(const char *komut) {      /* bekleme yok; cocuklar SIGCHLD=IGN ile toplanir */
#ifndef SAHTE
    pid_t p = fork();
    if (p == 0) { execl("/bin/sh", "sh", "-c", komut, (char *)0); _exit(127); }
#else
    (void)komut;
#endif
}

static uint32_t son_maske = 0xffffffffu;
static int log_acik = 0;

static void uygula(uint32_t m) {
    if (m == son_maske) return;
    uint32_t los = 0, loc = 0, his = 0, hic = 0;
    for (int i = 0; i < L_SAYI; i++) {
        if (PIN[i].yuksek < 0) continue;
        int ac = (m >> i) & 1;
        uint32_t b = 1u << PIN[i].bit;
        int yuksek_seviye = (ac == PIN[i].aktif_yuksek);
        if (PIN[i].yuksek) { if (yuksek_seviye) his |= b; else hic |= b; }
        else               { if (yuksek_seviye) los |= b; else loc |= b; }
    }
    REG(IO_LO) = (REG(IO_LO) & ~loc) | los;
    REG(IO_HI) = (REG(IO_HI) & ~hic) | his;
    uint32_t degisen = m ^ son_maske;
    if (degisen & B(L_WLAN)) calistir((m & B(L_WLAN)) ? "wl ledbh 1 1" : "wl ledbh 1 0");
    if (degisen & B(L_LAN1)) mii_yaz(0x1d, (m & B(L_LAN1)) ? 0xC000 : 0xC018);
    if (log_acik) {
        char s[L_SAYI + 2];
        for (int i = 0; i < L_SAYI; i++) s[i] = (m >> i & 1) ? '#' : '.';
        s[L_SAYI] = '\n'; s[L_SAYI + 1] = 0;
        fputs(s, stdout); fflush(stdout);
    }
    son_maske = m;
}

static const char *LEDCTL_HEPSI = "power adsl ppp wan eth1 eth2 eth3 wps usb";

static int led_hazirla(void) {
#ifndef SAHTE
    int fd = open("/dev/mem", O_RDWR | O_SYNC);
    if (fd < 0) { fputs("/dev/mem acilamadi\n", stderr); return -1; }
    void *m = mmap(0, 4096, PROT_READ | PROT_WRITE, MAP_SHARED, fd, GPIO_TABAN);
    if (m == MAP_FAILED) { fputs("mmap basarisiz\n", stderr); return -1; }
    gp = (volatile uint32_t *)m;
    char k[256];
    snprintf(k, sizeof k, "for x in %s; do ledctl blinkoff $x; ledctl ledoff $x; done; "
             "wl ledbh 0 0; wl ledbh 1 0", LEDCTL_HEPSI);
    system(k);
    if ((REG(DIR_LO) & 0x00DCC300u) != 0x00DCC300u) {
        fprintf(stderr, "Beklenmeyen GPIO yonu 0x%08x - LED haritasi bu modeme uymuyor\n", REG(DIR_LO));
        return -1;
    }
    REG(IO_LO) &= ~B(21); REG(DIR_LO) |= B(21);   /* LED 1: cikis, sonuk  */
    REG(IO_HI) |= B(3);   REG(DIR_HI) |= B(3);    /* INT:   cikis, sonuk  */
    mii_fd = socket(AF_INET, SOCK_DGRAM, 0);
    memset(&mii_ifr, 0, sizeof mii_ifr);
    strncpy(mii_ifr.ifr_name, "eth0", IFNAMSIZ - 1);
    if (mii_fd < 0 || ioctl(mii_fd, 0x8947, &mii_ifr) < 0) { mii_fd = -1; fputs("MII yok, LAN1 kontrol edilemez\n", stderr); }
    else mii_phy = ((struct mii_data *)&mii_ifr.ifr_ifru)->phy_id;
    /* LAN1 (BCM5241) LED'i sadece baglanti varken yanar. LAN1'e takili loopback fisiyle baglanti kurulur;
     * PHY "izole" (0x0400) edilir ki fisten geri donen paketler modemin agini karistirmasin.
     * 0x2500 = 100M sabit + tam cift yonlu + izole (oto-anlasma kapali: loopback'te kesin baglanti). */
    mii_yaz(0x00, 0x2500);
#else
    gp = sahte_kayit;
#endif
    return 0;
}

static void fabrika(void) {
#ifndef SAHTE
    char k[320];
    REG(IO_LO) &= ~B(21); REG(DIR_LO) &= ~B(21);
    REG(IO_HI) |= B(3);   REG(DIR_HI) &= ~B(3);
    mii_yaz(0x1d, 0xC000);
    /* v8: LAN1 izole BIRAKILIR. Kaldirilirsa (guncelleme ya da yeniden baslatma aninda) LAN1-LAN2 kablosu
       kopru dongusu yapip butun agi kilitliyordu. LAN1 zaten veri tasimiyor, sadece LED icin. */
    snprintf(k, sizeof k, "for x in %s; do ledctl ledoff $x; done; ledctl ledon power green; "
             "wl ledbh 0 2; wl ledbh 1 5", LEDCTL_HEPSI);
    system(k);
#endif
}

/* ------------------------------------------------------------ ruh halleri ve desenler */
static const char *MOD_AD[] = {"normal", "mutlu", "heyecanli", "merakli", "saskin",
                               "kizgin", "uzgun", "uykulu", "uyku", "ask",
                               "olu", "dusunuyor", "supheli", "yorgun", "dans"};
#define MOD_SAYI 15
#define ESKI_MOD_SAYI 10     /* otomatik rastgele secim sadece ilk 10 moddan (yenileri olaylarla gelir) */
enum { M_NORMAL, M_MUTLU, M_HEYECANLI, M_MERAKLI, M_SASKIN, M_KIZGIN, M_UZGUN, M_UYKULU, M_UYKU, M_ASK,
       M_OLU, M_DUSUN, M_SUPHELI, M_YORGUN, M_DANS };
/* her desenin periyodu (ms) - telefon ayni periyodu /durum'dan alir */
static const uint32_t PERIYOT[MOD_SAYI] = {6000, 2400, 900, 1600, 1100, 1320, 3000, 4000, 10800, 1000,
                                           2500, 1200, 2400, 1400, 500};

static uint32_t karistir(uint32_t a, uint32_t b) {
    uint32_t h = a * 2654435761u ^ b * 40503u;
    h ^= h >> 13; h *= 0x5bd1e995u; h ^= h >> 15;
    return h;
}

/* 0..1000..0 ucgen dalga */
static uint32_t ucgen(uint32_t x, uint32_t p) {
    uint32_t y = (uint32_t)((uint64_t)x * 2000u / p);
    return y <= 1000 ? y : 2000 - y;
}

static uint32_t desen(int mod, uint32_t t) {
    uint32_t P = PERIYOT[mod], x = t % P, m = 0;
    int r;
    if (mod == M_OLU) {                             /* olu: LED'ler yukaridan asagi tek tek soner (3 sn), */
        if (t < 3300) {                             /* sonra sadece kirmizi 1 LED'i zayif bir kalp gibi atar */
            for (r = (int)(t / 300); r < 11; r++) m |= sira(r);
            return m;
        }
        x = (t - 3300) % P;
        return (x < 90 || (x >= 260 && x < 330)) ? B(L_BIR) : 0;
    }
    switch (mod) {
    case 0: {                                       /* normal: yavas tek isik gezer */
        int p10 = (int)(ucgen(x, P) / 10);          /* 0..100 = sira*10 */
        for (r = 0; r < 11; r++) if (abs(r * 10 - p10) < 7) m |= sira(r);
        break; }
    case 1: {                                       /* mutlu: dalga, yukaridan dolar/bosalir */
        uint32_t y = P / 2;
        if (x < y) { int k = (int)(x * 12 / y); for (r = 0; r < k && r < 11; r++) m |= sira(r); }
        else       { int k = (int)((x - y) * 12 / y); for (r = k; r < 11; r++) m |= sira(r); }
        break; }
    case 2: {                                       /* heyecanli: yildizli gece (sadece yesil) */
        uint32_t s = t / 110;
        for (r = 0; r < 11; r++) if (karistir(s, (uint32_t)r) % 3 == 0) m |= sira(r);
        break; }
    case 3: {                                       /* merakli: iki LED'lik tarayici */
        int p = (int)((ucgen(x, P) * 9 + 500) / 1000);
        m = sira(p) | sira(p + 1);
        break; }
    case 4: {                                       /* saskin: ortadan patlama */
        uint32_t a = P * 45 / 100;
        int rad = -1;
        if (x < a) rad = (int)(x * 6 / a);
        else if (x < 2 * a) rad = 5 - (int)((x - a) * 6 / a);
        for (r = 0; r < 11; r++) if (rad >= 0 && abs(r - 5) <= rad) m |= sira(r);
        break; }
    case 5: {                                       /* kizgin: cakar - ustten 1. ve 3. (kirmizilar) <-> alttan 1. ve 3. (yesil) */
        int s = (int)(x / 110);                     /* 12 dilim: 0-5 kirmizilar 3 kez, 6-11 karsi uctakiler 3 kez */
        if (s % 2 == 0) m = (s < 6) ? KIRMIZI : (sira(10) | sira(8));   /* USB + WLAN (sondan 1. ve 3.) */
        break; }
    case 6: {                                       /* uzgun: tek yesil isik yavasca asagi suzulur (gozyasi) */
        r = (int)(x * 11 / P);
        m = sira(r);
        break; }
    case 7: {                                       /* uykulu: ortadan nefes */
        int rad = (int)(ucgen(x, P) * 6 / 1000);
        for (r = 0; r < 11; r++) if (abs(r - 5) <= rad) m |= sira(r);
        break; }
    case 8: {                                       /* uyku: yavas nefes 3-2-1-0-1-2-(3) */
        static const int ADET[6] = {3, 2, 1, 0, 1, 2};   /* her adim P/6 = 1,8 sn, periyot 10,8 sn */
        int k = ADET[x / (P / 6) % 6];
        for (r = 0; r < k; r++) m |= sira(r);       /* POWER, DSL, PPP; alttan soner, alttan yanar */
        break; }
    case 9:                                         /* ask: kalp atisi + asagi akan nabiz */
        if (x < 120 || (x >= 220 && x < 340)) m = KIRMIZI | B(L_POWER) | B(L_PPP);
        else if (x >= 340) { r = 1 + (int)((x - 340) / 50); if (r <= 10) m = sira(r); }
        break;
    case M_DUSUN: {                                 /* dusunuyor: alttan yukari kosan iki isik (yukleniyor) */
        r = 10 - (int)(x * 13 / P);
        m = sira(r) | sira(r + 1) | sira(r + 2);
        break; }
    case M_SUPHELI: {                               /* supheli: ortadaki uclu yavasca saga sola kayar (yan bakis) */
        int p = 3 + (int)((ucgen(x, P) * 4 + 500) / 1000);
        m = sira(p) | sira(p + 1) | sira(p + 2);
        break; }
    case M_DANS: {                                  /* dans: muzik ekolayzeri - her vurusta alttan rastgele yukseklige firlar, iner */
        uint32_t vurus = t / P, h = 3 + karistir(vurus, 77u) % 9;      /* 3..11 LED */
        uint32_t kalan = h - (h * x) / P;                               /* vurus icinde yavasca duser */
        for (r = 0; r < 11; r++) if (10 - r < (int)kalan) m |= sira(r);
        if (x < 70) m |= B(L_BIR);                                      /* vurus aninda kirmizi kalp */
        break; }
    case M_YORGUN: {                                /* yorgun: ust yari / alt yari nefes nefese */
        int ust = x < P / 2;
        for (r = 0; r < 11; r++) if ((r < 5) == ust && (karistir(t / 350, (uint32_t)r) % 4 != 0)) m |= sira(r);
        break; }
    }
    return m;
}

static int mod = 0, oto = 1, ses = 1;   /* ses: telefondaki piksel sesler acik mi */
static int etiket = 0;                  /* yuzun altindaki ruh hali yazisi (alt yazi); varsayilan kapali */
static uint32_t bas, sure, donus;    /* donus: elle secilen mod bitince otomatik'e donus zamani (0 = yok) */
static int32_t sayac = 0;

static void mod_ayarla(int m, uint32_t simdi) {
    mod = m; bas = simdi; sayac++;
    /* v5: daha sakin - normal yuz 20-45 sn kalir, diger ifadeler 6-10 sn */
    sure = (m == 0) ? 20000 + (uint32_t)(rand() % 25000) : 6000 + (uint32_t)(rand() % 4000);
}

static void otomatik_adim(uint32_t simdi) {
    if (donus && (int32_t)(simdi - donus) >= 0) { donus = 0; oto = 1; mod_ayarla(0, simdi); return; }
    if (!oto || simdi - bas < sure) return;
    if (mod != 0) { mod_ayarla(0, simdi); return; }
    /* agirlikli secim: yumusak ifadeler sik, kizgin/uzgun nadir, uyku hic (o sadece sessiz saatlerde) */
    static const unsigned char AGIRLIK[ESKI_MOD_SAYI] = {0, 4, 2, 4, 2, 1, 1, 2, 0, 2};
    int top = 0, i;
    for (i = 0; i < ESKI_MOD_SAYI; i++) top += AGIRLIK[i];
    int r = rand() % top;
    for (i = 0; i < ESKI_MOD_SAYI; i++) { r -= AGIRLIK[i]; if (r < 0) break; }
    mod_ayarla(i < ESKI_MOD_SAYI ? i : 1, simdi);
}

/* ------------------------------------------------------------ metin yardimcilari */
static void url_coz(char *s) {                  /* %C4%9F ve + cozulur (yerinde) */
    char *o = s;
    for (; *s; s++) {
        if (*s == '+') *o++ = ' ';
        else if (*s == '%' && isxdigit((unsigned char)s[1]) && isxdigit((unsigned char)s[2])) {
            char h[3] = {s[1], s[2], 0};
            *o++ = (char)strtol(h, 0, 16); s += 2;
        } else *o++ = *s;
    }
    *o = 0;
}
static void utf8_kirp(char *s) {                /* sonda yarim kalan cok baytli harfi at */
    size_t n = strlen(s), i = n;
    while (i > 0 && ((unsigned char)s[i - 1] & 0xC0) == 0x80) i--;
    if (i == 0) return;
    unsigned char c = (unsigned char)s[i - 1];
    size_t gerek = c >= 0xF0 ? 4 : c >= 0xE0 ? 3 : c >= 0xC0 ? 2 : 1;
    if (n - (i - 1) < gerek) s[i - 1] = 0;
}
static size_t jkac(char *o, size_t sz, const char *s) {   /* JSON icin kacisli kopya (tirnaksiz) */
    size_t n = 0;
    for (; *s && n + 3 < sz; s++) {
        unsigned char ch = (unsigned char)*s;
        if (ch == '"' || ch == '\\') { o[n++] = '\\'; o[n++] = (char)ch; }
        else if (ch < 0x20) o[n++] = ' ';
        else o[n++] = (char)ch;
    }
    o[n] = 0;
    return n;
}

/* ------------------------------------------------------------ ag duygulari (v4) */
static int ag_duygu = 1, hassas = 1;            /* hassas: 0 az, 1 orta, 2 cok tepki */
static char lan_ad[16] = "br0";
static char olay_ad[40] = "", soz[256] = "", altyazi[200] = "", soru[256] = "";
static int32_t olay_s = 0, soru_s = 0;
static char beyin[12] = "kural", kisilik[20] = "sevimli";
static int olum = 0;                            /* internet koptu ve "oldu" */

#define CIHAZ_MAX 32
static struct cihaz {
    uint8_t mac[6]; uint32_t ip; char id[8];
    int var, yok_say, wifi, bag, gor;           /* gor: bu taramada goruldu */
    uint64_t bayt; uint32_t hiz, son;
} CZ[CIHAZ_MAX];
static int cz_n = 0;

static struct {
    uint64_t rx, tx; int ilk, wanli;
    uint32_t indir, yukle;                      /* B/s, yumusatilmis */
    int cihaz, bag, hesap;                      /* hesap: conntrack bayt sayiyor mu */
    int ic, gec, hata;                          /* ic: -1 bilinmiyor, 0 yok, 1 var; gec: ms */
    uint32_t bas, son_olc, son_cz, son_ct, son_prob, sakin_bas;
    int port[5];
    uint32_t b_trafik, b_cihaz, b_ping, b_sikil, b_port, b_kim;   /* tekrar bekleme sonlari */
} AG;
static int prob_fd = -1, prob_sira = 0;
static uint32_t prob_bas;

static int gecti(uint32_t simdi, uint32_t t) { return (int32_t)(simdi - t) >= 0; }

/* ayarlar program yeniden baslasa da kalir (modem yeniden baslarsa /tmp silinir, telefon yeniden gonderir) */
#define AYAR_DOSYA "/tmp/surat.ayar"
static void ayar_kaydet(void) {
    FILE *f = fopen(AYAR_DOSYA, "w");
    if (!f) return;
    fprintf(f, "%s\n%s\n%d\n%d\n", beyin, kisilik, hassas, ag_duygu);
    fclose(f);
}
static void ayar_yukle(void) {
    FILE *f = fopen(AYAR_DOSYA, "r");
    if (!f) return;
    char a[32], b[32]; int h, d;
    if (fscanf(f, "%31s %31s %d %d", a, b, &h, &d) == 4) {
        snprintf(beyin, sizeof beyin, "%s", a); snprintf(kisilik, sizeof kisilik, "%s", b);
        if (h >= 0 && h <= 2) hassas = h;
        ag_duygu = d ? 1 : 0;
    }
    fclose(f);
}

static void olay(const char *ad, int m, uint32_t sure_ms, int zorla, uint32_t simdi) {
    snprintf(olay_ad, sizeof olay_ad, "%s", ad);
    olay_s++; sayac++;
    if (m < 0) return;
    if (zorla || (oto && ag_duygu && donus == 0)) { mod_ayarla(m, simdi); sure = sure_ms; }
}

static uint32_t kimlik(const uint8_t *mac) {    /* MAC -> 24 bit kimlik (geri cevrilemez, sabit) */
    uint32_t h = 2166136261u ^ 0x5a7au;
    for (int i = 0; i < 6; i++) { h ^= mac[i]; h *= 16777619u; }
    h ^= h >> 15; h *= 0x2c1b3c6du; h ^= h >> 12;
    return h & 0xffffffu;
}

static struct cihaz *cihaz_bul(const uint8_t *mac, uint32_t simdi, int *yeni) {
    *yeni = 0;
    for (int i = 0; i < cz_n; i++) if (!memcmp(CZ[i].mac, mac, 6)) return &CZ[i];
    int k = cz_n;
    if (cz_n == CIHAZ_MAX) {                    /* dolu: en eski gorunmeyeni at */
        k = -1;
        for (int i = 0; i < cz_n; i++) if (!CZ[i].var && (k < 0 || CZ[i].son < CZ[k].son)) k = i;
        if (k < 0) return 0;
    } else cz_n++;
    memset(&CZ[k], 0, sizeof CZ[k]);
    memcpy(CZ[k].mac, mac, 6);
    snprintf(CZ[k].id, sizeof CZ[k].id, "%06x", (unsigned)kimlik(mac));
    CZ[k].son = simdi;
    *yeni = 1;
    return &CZ[k];
}

static int mac_oku(const char *s, uint8_t *m) {
    unsigned a[6];
    if (sscanf(s, "%x:%x:%x:%x:%x:%x", &a[0], &a[1], &a[2], &a[3], &a[4], &a[5]) != 6) return 0;
    for (int i = 0; i < 6; i++) m[i] = (uint8_t)a[i];
    return (m[0] | m[1] | m[2] | m[3] | m[4] | m[5]) != 0;
}
static uint32_t ip_oku(const char *s) {
    unsigned a, b, c, d;
    if (sscanf(s, "%u.%u.%u.%u", &a, &b, &c, &d) != 4) return 0;
    return (a << 24) | (b << 16) | (c << 8) | d;
}

static uint64_t fark(uint64_t yeni, uint64_t eski) {   /* 32 bit sayac tasmasi */
    if (yeni >= eski) return yeni - eski;
    if (eski < 4294967296ull) return yeni + 4294967296ull - eski;
    return 0;
}

/* trafik: WAN arayuzu (ppp, yoksa nas/atm/ptm/ewan) varsa ondan, yoksa LAN koprusunden (ters yonde) */
static void trafik_olc(uint32_t simdi) {
    FILE *f = fopen("/proc/net/dev", "r");
    if (!f) return;
    char l[256];
    uint64_t prx = 0, ptx = 0, wrx = 0, wtx = 0, lrx = 0, ltx = 0;
    int ppp = 0, wan = 0;
    while (fgets(l, sizeof l, f)) {
        char *iki = strchr(l, ':');
        if (!iki) continue;
        *iki = 0;
        char *ad = l; while (*ad == ' ') ad++;
        unsigned long long v[9];
        if (sscanf(iki + 1, "%llu %llu %llu %llu %llu %llu %llu %llu %llu",
                   &v[0], &v[1], &v[2], &v[3], &v[4], &v[5], &v[6], &v[7], &v[8]) != 9) continue;
        if (!strncmp(ad, "ppp", 3)) { ppp = 1; prx += v[0]; ptx += v[8]; }
        else if (!strncmp(ad, "nas", 3) || !strncmp(ad, "atm", 3) || !strncmp(ad, "ptm", 3) ||
                 !strncmp(ad, "ewan", 4) || !strncmp(ad, "wan", 3) || !strncmp(ad, "veip", 4)) {
            wan = 1; wrx += v[0]; wtx += v[8];
        }
        if (!strcmp(ad, lan_ad)) { lrx = v[0]; ltx = v[8]; }
    }
    fclose(f);
    uint64_t rx, tx; int wanli = 1;
    if (ppp) { rx = prx; tx = ptx; }
    else if (wan) { rx = wrx; tx = wtx; }
    else { rx = ltx; tx = lrx; wanli = 0; }     /* LAN'da: istemcilere giden = indirme */
    uint32_t dt = simdi - AG.son_olc;
    if (AG.ilk && AG.wanli == wanli && dt > 200) {
        uint32_t i = (uint32_t)(fark(rx, AG.rx) * 1000u / dt), y = (uint32_t)(fark(tx, AG.tx) * 1000u / dt);
        AG.indir = (AG.indir + i) / 2; AG.yukle = (AG.yukle + y) / 2;
    }
    AG.rx = rx; AG.tx = tx; AG.ilk = 1; AG.wanli = wanli; AG.son_olc = simdi;
}

static void cihaz_tara(uint32_t simdi, int sessiz) {
    char l[256];
    uint8_t mac[6];
    int yeni;
    for (int i = 0; i < cz_n; i++) { CZ[i].gor = 0; CZ[i].wifi = 0; }
    FILE *f = fopen("/proc/net/arp", "r");
    if (f) {
        if (fgets(l, sizeof l, f)) {
            while (fgets(l, sizeof l, f)) {
                char ip[20], tur[12], bay[12], hw[24], mask[24], dev[20];
                if (sscanf(l, "%19s %11s %11s %23s %23s %19s", ip, tur, bay, hw, mask, dev) != 6) continue;
                if (strcmp(dev, lan_ad) || !(strtol(bay, 0, 16) & 2) || !mac_oku(hw, mac)) continue;
                struct cihaz *c = cihaz_bul(mac, simdi, &yeni);
                if (!c) continue;
                c->gor = 1; c->ip = ip_oku(ip);
                if (yeni) c->var = 0;
            }
        }
        fclose(f);
    }
#ifndef SAHTE
    FILE *p = popen("wl assoclist 2>/dev/null", "r");
    if (p) {
        while (fgets(l, sizeof l, p)) {
            char *m = strchr(l, ' ');
            if (!m || !mac_oku(m + 1, mac)) continue;
            struct cihaz *c = cihaz_bul(mac, simdi, &yeni);
            if (c) { c->gor = 1; c->wifi = 1; }
        }
        pclose(p);
    }
#endif
    int n = 0;
    for (int i = 0; i < cz_n; i++) {
        struct cihaz *c = &CZ[i];
        if (c->gor) {
            c->yok_say = 0; c->son = simdi;
            if (!c->var) {
                c->var = 1;
                if (!sessiz && gecti(simdi, AG.b_cihaz)) {
                    char a[40]; snprintf(a, sizeof a, "yeni:%s", c->id);
                    olay(a, M_MERAKLI, 6000, 0, simdi); AG.b_cihaz = simdi + 8000;
                }
            }
        } else if (c->var && ++c->yok_say >= 3) {   /* ~3 tarama boyunca yok: gitti */
            c->var = 0; c->bag = 0; c->hiz = 0;
            if (!sessiz && gecti(simdi, AG.b_cihaz)) {
                char a[40]; snprintf(a, sizeof a, "gitti:%s", c->id);
                olay(a, M_UZGUN, 5000, 0, simdi); AG.b_cihaz = simdi + 8000;
            }
        }
        if (c->var) n++;
    }
    AG.cihaz = n;
}

/* conntrack: hangi cihaz kac baglanti acmis, (sayiliyorsa) kac bayt tasimis */
static void baglanti_say(uint32_t simdi) {
    FILE *f = fopen("/proc/net/nf_conntrack", "r");
    if (!f) f = fopen("/proc/net/ip_conntrack", "r");
    if (!f) return;
    static uint64_t yeni_bayt[CIHAZ_MAX];
    int bag[CIHAZ_MAX];
    memset(bag, 0, sizeof bag); memset(yeni_bayt, 0, sizeof yeni_bayt);
    char l[400];
    int top = 0, satir = 0, hesap = 0;
    while (fgets(l, sizeof l, f) && satir++ < 4000) {
        char *s = strstr(l, "src=");
        if (!s) continue;
        top++;
        uint32_t ip = ip_oku(s + 4);
        int k = -1;
        for (int i = 0; i < cz_n; i++) if (CZ[i].var && CZ[i].ip == ip) { k = i; break; }
        if (k < 0) continue;
        bag[k]++;
        for (char *b = strstr(l, "bytes="); b; b = strstr(b + 6, "bytes=")) { yeni_bayt[k] += strtoull(b + 6, 0, 10); hesap = 1; }
    }
    fclose(f);
    uint32_t dt = simdi - AG.son_ct;
    for (int i = 0; i < cz_n; i++) {
        CZ[i].bag = bag[i];
        if (hesap && dt > 500 && dt < 60000) {
            uint64_t d = yeni_bayt[i] > CZ[i].bayt ? yeni_bayt[i] - CZ[i].bayt : 0;
            CZ[i].hiz = (CZ[i].hiz + (uint32_t)(d * 1000u / dt)) / 2;
        }
        CZ[i].bayt = yeni_bayt[i];
    }
    AG.bag = top; AG.hesap = hesap; AG.son_ct = simdi;
}

static void port_bak(uint32_t simdi, int sessiz) {
    for (int i = 1; i <= 4; i++) {
        char yol[48], b[4] = "";
        snprintf(yol, sizeof yol, "/sys/class/net/eth%d/carrier", i);
        int f = open(yol, O_RDONLY), v = -1;
        if (f >= 0) { if (read(f, b, 2) > 0) v = b[0] == '1'; close(f); }
        int eski = AG.port[i];
        AG.port[i] = v;
        if (sessiz || eski < 0 || v < 0 || eski == v || !gecti(simdi, AG.b_port)) continue;
        olay(v ? "port_takildi" : "port_cikti", v ? M_SASKIN : M_UZGUN, 4000, 0, simdi);
        AG.b_port = simdi + 4000;
    }
}

/* internet yoklamasi: 1.1.1.1 / 8.8.8.8 port 53'e bloklamasiz TCP baglantisi; sure = gecikme */
static void prob_sonuc(int ok, uint32_t gec, uint32_t simdi) {
    if (ok) {
        AG.hata = 0;
        AG.gec = AG.gec > 0 ? (int)((AG.gec * 3 + (int)gec) / 4) : (int)gec;
        if (AG.ic == 0 && olum) {               /* geri geldi: yeniden dogus */
            olum = 0;
            olay("dirildi", M_HEYECANLI, 9000, 1, simdi);   /* zorla: elle sabitlenmisse bile olu kalmasin */
        }
        AG.ic = 1;
    } else if (++AG.hata >= 2 && AG.ic != 0) {
        int onceki = AG.ic;
        AG.ic = 0; AG.gec = 0;
        if (onceki == 1) { olum = 1; olay("olum", M_OLU, 0x7fffffffu, 0, simdi); }
    }
}
#ifdef SAHTE
static int sahte_kopuk = 0;                     /* PC testi: /sahte?kopuk=1 internet kopmus gibi */
#endif
static void prob_baslat(uint32_t simdi) {
    static const uint32_t HEDEF[2] = {0x01010101u, 0x08080808u};
#ifdef SAHTE
    if (sahte_kopuk) { prob_sonuc(0, 0, simdi); return; }
#endif
    int fd = socket(AF_INET, SOCK_STREAM, 0);
    if (fd < 0) return;
    fcntl(fd, F_SETFL, fcntl(fd, F_GETFL) | O_NONBLOCK);
    struct sockaddr_in a;
    memset(&a, 0, sizeof a);
    a.sin_family = AF_INET; a.sin_port = htons(53); a.sin_addr.s_addr = htonl(HEDEF[prob_sira++ & 1]);
    if (connect(fd, (struct sockaddr *)&a, sizeof a) == 0) { close(fd); prob_sonuc(1, 1, simdi); return; }
    if (errno != EINPROGRESS) { close(fd); prob_sonuc(0, 0, simdi); return; }
    prob_fd = fd; prob_bas = simdi;
}
static void prob_bitti(uint32_t simdi, int zaman_asimi) {
    int hata = 0; socklen_t n = sizeof hata;
    if (!zaman_asimi) getsockopt(prob_fd, SOL_SOCKET, SO_ERROR, &hata, &n);
    close(prob_fd); prob_fd = -1;
    /* ECONNREFUSED da cevap demektir: karsi taraf ulasilabilir */
    prob_sonuc(!zaman_asimi && (hata == 0 || hata == ECONNREFUSED), simdi - prob_bas, simdi);
}

static void ag_adim(uint32_t simdi) {
    if (!AG.bas) { AG.bas = simdi; AG.ic = -1; for (int i = 0; i < 5; i++) AG.port[i] = -1; AG.sakin_bas = simdi; }
    int sessiz = simdi - AG.bas < 15000;        /* acilista her sey "yeni"; ilk 15 sn olay yok */
    if (simdi - AG.son_olc >= 2000) {             /* v8: 2 sn (modemi yormasin) */
        trafik_olc(simdi);
        port_bak(simdi, sessiz);
        if (!sessiz) {
            static const uint32_t ESIK[3] = {3000000, 1000000, 300000};     /* B/s */
            static const uint32_t PING[3] = {700, 400, 220};                /* ms */
            static const uint32_t SIKIL[3] = {1200000, 600000, 300000};     /* ms sessizlik */
            uint32_t es = ESIK[hassas], top = AG.indir + AG.yukle;
            if (top > es && gecti(simdi, AG.b_trafik)) {
                /* kim yavaslatiyor: tek cihaz trafigin / baglantilarin cogunu aliyorsa */
                int k = -1; uint64_t t2 = 0;
                for (int i = 0; i < cz_n; i++) if (CZ[i].var) {
                    uint64_t v = AG.hesap ? CZ[i].hiz : (uint64_t)CZ[i].bag;
                    t2 += v;
                    if (k < 0 || v > (AG.hesap ? CZ[k].hiz : (uint64_t)CZ[k].bag)) k = i;
                }
                uint64_t kv = k < 0 ? 0 : (AG.hesap ? CZ[k].hiz : (uint64_t)CZ[k].bag);
                if (k >= 0 && AG.cihaz >= 2 && top > es * 2 && kv * 10 >= t2 * 6 && gecti(simdi, AG.b_kim)) {
                    char a[40]; snprintf(a, sizeof a, "kim:%s", CZ[k].id);
                    olay(a, M_SUPHELI, 9000, 0, simdi); AG.b_kim = simdi + 120000;
                } else olay("trafik", M_HEYECANLI, 6000, 0, simdi);
                AG.b_trafik = simdi + 30000 + 30000u * (uint32_t)(2 - hassas);
            }
            if (AG.ic == 1 && AG.gec > (int)PING[hassas] && gecti(simdi, AG.b_ping)) {
                olay("ping", M_KIZGIN, 5000, 0, simdi); AG.b_ping = simdi + 120000;
            }
            if (top > 3000) AG.sakin_bas = simdi;
            else if (simdi - AG.sakin_bas > SIKIL[hassas] && gecti(simdi, AG.b_sikil)) {
                olay("sikildi", M_UYKULU, 8000, 0, simdi); AG.b_sikil = simdi + 600000; AG.sakin_bas = simdi;
            }
        }
    }
    if (simdi - AG.son_cz >= 10000) { cihaz_tara(simdi, sessiz); AG.son_cz = simdi; }   /* wl komutu agir: 10 sn */
    if (simdi - AG.son_ct >= 10000) baglanti_say(simdi);
    if (prob_fd >= 0 && simdi - prob_bas > 3000) prob_bitti(simdi, 1);
    if (prob_fd < 0 && simdi - AG.son_prob >= (AG.ic == 0 ? 3000u : 5000u)) { AG.son_prob = simdi; prob_baslat(simdi); }
    /* olu yuz: internet yokken (olum) mod olu kalir; dirilince olay() mod'u degistirir */
}

/* ------------------------------------------------------------ HTTP */
#define MAXI 12
static struct istemci { int fd, n, bekle; int32_t s; uint32_t son; char b[2048]; } I[MAXI];

static void kapat(struct istemci *c) { if (c->fd >= 0) close(c->fd); c->fd = -1; c->n = 0; c->bekle = 0; }

static void yolla(int fd, const void *v, size_t n) {
    const char *p = v;
    while (n) {
        ssize_t k = send(fd, p, n, MSG_NOSIGNAL);
        if (k < 0) { if (errno == EINTR) continue; return; }
        p += k; n -= (size_t)k;
    }
}

static void cevap(int fd, const char *durum, const char *tur, const void *govde, size_t n) {
    char h[256];
    int k = snprintf(h, sizeof h, "HTTP/1.0 %s\r\nContent-Type: %s\r\nContent-Length: %u\r\n"
                     "Cache-Control: no-store\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n",
                     durum, tur, (unsigned)n);
    yolla(fd, h, (size_t)k);
    yolla(fd, govde, n);
}

static void durum_yolla(int fd) {
    char j[1600], a[600], b[420], o[90];
    jkac(a, sizeof a, soz); jkac(b, sizeof b, altyazi); jkac(o, sizeof o, olay_ad);
    int k = snprintf(j, sizeof j, "{\"mod\":\"%s\",\"oto\":%d,\"bas\":%u,\"simdi\":%u,\"p\":%u,\"s\":%d,\"ses\":%d,\"etiket\":%d,\"v\":%d,"
                     "\"olay\":\"%s\",\"os\":%d,\"soz\":\"%s\",\"alt\":\"%s\",\"ic\":%d}",
                     MOD_AD[mod], oto, bas, ms(), PERIYOT[mod], (int)sayac, ses, etiket, SURUM,
                     o, (int)olay_s, a, b, AG.ic);
    if (k >= (int)sizeof j) k = (int)sizeof j - 1;
    cevap(fd, "200 OK", "application/json", j, (size_t)k);
}

/* ag ozeti: istek yapan cihaz "sen":1 ile isaretlenir (telefon ve bilgisayar kendini tanir) */
static void ag_yolla(int fd) {
    static char j[4096];
    struct sockaddr_in k; socklen_t kn = sizeof k;
    uint32_t sen = 0;
    if (getpeername(fd, (struct sockaddr *)&k, &kn) == 0) sen = ntohl(k.sin_addr.s_addr);
    char kis[48]; jkac(kis, sizeof kis, kisilik);
    int n = snprintf(j, sizeof j, "{\"v\":%d,\"ic\":%d,\"gec\":%d,\"indir\":%u,\"yukle\":%u,\"wan\":%d,\"cihaz\":%d,"
                     "\"bag\":%d,\"hesap\":%d,\"duygu\":%d,\"hassas\":%d,\"beyin\":\"%s\",\"kisilik\":\"%s\","
                     "\"mod\":\"%s\",\"olay\":\"%s\",\"os\":%d,\"cihazlar\":[",
                     SURUM, AG.ic, AG.gec, AG.indir, AG.yukle, AG.wanli, AG.cihaz, AG.bag, AG.hesap, ag_duygu, hassas,
                     beyin, kis, MOD_AD[mod], olay_ad, (int)olay_s);
    int ilk = 1;
    for (int i = 0; i < cz_n && n < (int)sizeof j - 120; i++) {
        struct cihaz *c = &CZ[i];
        if (!c->var) continue;
        n += snprintf(j + n, sizeof j - (size_t)n, "%s{\"id\":\"%s\",\"wifi\":%d,\"bag\":%d,\"hiz\":%d,\"sen\":%d}",
                      ilk ? "" : ",", c->id, c->wifi, c->bag, AG.hesap ? (int)c->hiz : -1, sen && c->ip == sen);
        ilk = 0;
    }
    n += snprintf(j + n, sizeof j - (size_t)n, "]}");
    cevap(fd, "200 OK", "application/json", j, (size_t)n);
}


static int parametre(const char *q, const char *ad, char *out, size_t sz) {
    size_t n = strlen(ad);
    while (q && *q) {
        if (!strncmp(q, ad, n) && q[n] == '=') {
            q += n + 1;
            size_t i = 0;
            while (*q && *q != '&' && i + 1 < sz) out[i++] = *q++;
            out[i] = 0;
            return 1;
        }
        q = strchr(q, '&');
        if (q) q++;
    }
    return 0;
}

/* metin parametresi: URL cozulur, boyuta sigdirilir, yarim harf atilir */
static int metin(const char *q, const char *ad, char *out, size_t sz) {
    char t[1600];
    if (!parametre(q, ad, t, sizeof t)) return 0;
    url_coz(t);
    snprintf(out, sz, "%s", t);
    utf8_kirp(out);
    return 1;
}

static int dosya_yolla(int fd, const char *yol, const char *tur) {
    int f = open(yol, O_RDONLY);
    if (f < 0) return 0;
    struct stat st;
    if (fstat(f, &st) < 0 || st.st_size > 512 * 1024) { close(f); return 0; }
    char *b = malloc((size_t)st.st_size + 1);
    ssize_t k = b ? read(f, b, (size_t)st.st_size) : -1;
    close(f);
    if (k != st.st_size) { free(b); return 0; }
    cevap(fd, "200 OK", tur, b, (size_t)k);
    free(b);
    return 1;
}

static void isle(struct istemci *c, uint32_t simdi) {
    char yontem[8] = "", yol[1600] = "";
    c->b[c->n] = 0;
    sscanf(c->b, "%7s %1599s", yontem, yol);
    char *q = strchr(yol, '?');
    if (q) *q++ = 0;
    char d[32];

    if (!strcmp(yol, "/") || !strcmp(yol, "/index.html")) {
        if (!dosya_yolla(c->fd, "/tmp/yuz/index.html", "text/html; charset=utf-8"))
            cevap(c->fd, "200 OK", "text/html; charset=utf-8", index_html, sizeof index_html - 1);
    } else if (!strcmp(yol, "/uyanik.mp4")) {
        cevap(c->fd, "200 OK", "video/mp4", uyanik_mp4, sizeof uyanik_mp4);
    } else if (!strcmp(yol, "/durum")) {
        if (parametre(q, "s", d, sizeof d) && atoi(d) == sayac) {   /* degisiklik yok: bekle */
            c->bekle = 1; c->s = sayac; c->son = simdi + 3000;
            return;
        }
        durum_yolla(c->fd);
    } else if (!strcmp(yol, "/mod") && parametre(q, "ad", d, sizeof d)) {
        int yeni = -1;
        if (!strcmp(d, "otomatik")) { oto = 1; donus = 0; mod_ayarla(0, simdi); }
        else {
            if (!strcmp(d, "sonraki")) yeni = (mod + 1) % MOD_SAYI;
            for (int i = 0; i < MOD_SAYI; i++) if (!strcmp(d, MOD_AD[i])) yeni = i;
            if (yeni < 0) { cevap(c->fd, "400 Bad Request", "text/plain", "bilinmeyen mod\n", 15); kapat(c); return; }
            /* otomatik kapatilmissa (oto=0 ve donus yok) yuze dokunmak otomatigi geri acmasin */
            int oto_kapali = (oto == 0 && donus == 0);
            oto = 0;
            mod_ayarla(yeni, simdi);
            donus = 0;
            if (!oto_kapali && parametre(q, "sure", d, sizeof d)) { donus = simdi + (uint32_t)atoi(d); if (!donus) donus = 1; }
        }
        durum_yolla(c->fd);
    } else if (!strcmp(yol, "/ses") && parametre(q, "ac", d, sizeof d)) {
        ses = atoi(d) ? 1 : 0;
        sayac++;                                  /* bekleyen telefonlara hemen haber ver */
        durum_yolla(c->fd);
    } else if (!strcmp(yol, "/oto") && parametre(q, "ac", d, sizeof d)) {
        if (atoi(d)) { oto = 1; donus = 0; mod_ayarla(0, simdi); }   /* ac: modem yine kendisi secer */
        else { oto = 0; donus = 0; sayac++; }                         /* kapat: su anki mod sabit kalir */
        durum_yolla(c->fd);
    } else if (!strcmp(yol, "/etiket") && parametre(q, "ac", d, sizeof d)) {
        etiket = atoi(d) ? 1 : 0;
        sayac++;
        durum_yolla(c->fd);
    } else if (!strcmp(yol, "/ag")) {
        if (parametre(q, "duygu", d, sizeof d)) ag_duygu = atoi(d) ? 1 : 0;
        if (parametre(q, "hassas", d, sizeof d)) { hassas = atoi(d); if (hassas < 0) hassas = 0; if (hassas > 2) hassas = 2; }
        if (q && *q) ayar_kaydet();
        ag_yolla(c->fd);
    } else if (!strcmp(yol, "/ayar")) {
        char t[32];
        if (metin(q, "beyin", t, sizeof t)) snprintf(beyin, sizeof beyin, "%s", t);
        if (metin(q, "kisilik", t, sizeof t)) snprintf(kisilik, sizeof kisilik, "%s", t);
        ayar_kaydet();
        sayac++;
        ag_yolla(c->fd);
    } else if (!strcmp(yol, "/olay") && parametre(q, "ad", d, sizeof d)) {
        char ad[40]; int m = -1;
        metin(q, "ad", ad, sizeof ad);
        if (parametre(q, "mod", d, sizeof d)) for (int i = 0; i < MOD_SAYI; i++) if (!strcmp(d, MOD_AD[i])) m = i;
        uint32_t sr = parametre(q, "sure", d, sizeof d) ? (uint32_t)atoi(d) : 6000;
        int zorla = parametre(q, "zorla", d, sizeof d) && atoi(d);
        metin(q, "soz", soz, sizeof soz);
        /* dis olay ag duygularina bagli degil: beyin konusunca yuz her zaman tepki verir (elle sabitlenmemisse) */
        if (m >= 0 && !zorla && oto && donus == 0) zorla = 1;
        olay(ad, m, sr ? sr : 6000, zorla, simdi);
        durum_yolla(c->fd);
    } else if (!strcmp(yol, "/soz")) {
        if (!metin(q, "t", soz, sizeof soz)) soz[0] = 0;
        sayac++;
        durum_yolla(c->fd);
    } else if (!strcmp(yol, "/altyazi")) {
        if (!metin(q, "t", altyazi, sizeof altyazi)) altyazi[0] = 0;
        sayac++;
        cevap(c->fd, "200 OK", "text/plain", "ok\n", 3);
#ifdef SAHTE
    } else if (!strcmp(yol, "/sahte") && parametre(q, "kopuk", d, sizeof d)) {
        sahte_kopuk = atoi(d);
        durum_yolla(c->fd);
#endif
    } else if (!strcmp(yol, "/soru")) {
        char j[700], a[600];
        if (metin(q, "q", soru, sizeof soru)) soru_s++;
        jkac(a, sizeof a, soru);
        int k = snprintf(j, sizeof j, "{\"s\":%d,\"q\":\"%s\"}", (int)soru_s, a);
        cevap(c->fd, "200 OK", "application/json", j, (size_t)k);
    } else {
        cevap(c->fd, "404 Not Found", "text/plain", "yok\n", 4);
    }
    kapat(c);
}

/* ------------------------------------------------------------ ana dongu */
static volatile sig_atomic_t cik = 0;
static void sinyal(int s) { (void)s; cik = 1; }

int main(int argc, char **argv) {
    int port = 8080, arka = 0;
    for (int i = 1; i < argc; i++) {
        if (!strcmp(argv[i], "-d")) arka = 1;
        else if (!strcmp(argv[i], "-v")) log_acik = 1;
        else if (!strcmp(argv[i], "-p") && i + 1 < argc) port = atoi(argv[++i]);
        else if (!strcmp(argv[i], "-l") && i + 1 < argc) snprintf(lan_ad, sizeof lan_ad, "%s", argv[++i]);
    }
    int ls = socket(AF_INET, SOCK_STREAM, 0);
    int bir = 1;
    setsockopt(ls, SOL_SOCKET, SO_REUSEADDR, &bir, sizeof bir);
    struct sockaddr_in a;
    memset(&a, 0, sizeof a);
    a.sin_family = AF_INET; a.sin_port = htons((uint16_t)port); a.sin_addr.s_addr = htonl(INADDR_ANY);
    if (bind(ls, (struct sockaddr *)&a, sizeof a) < 0 || listen(ls, 8) < 0) {
        fprintf(stderr, "port %d acilamadi (zaten calisiyor olabilir)\n", port);
        return 1;
    }
    if (led_hazirla() < 0) return 1;

    if (arka) {
        if (fork() > 0) _exit(0);
        setsid();
        int n = open("/dev/null", O_RDWR);
        dup2(n, 0); dup2(n, 1); dup2(n, 2);
        log_acik = 0;
    }
    signal(SIGPIPE, SIG_IGN);
    signal(SIGCHLD, SIG_IGN);
    signal(SIGHUP, arka ? SIG_IGN : sinyal);
    signal(SIGINT, sinyal);
    signal(SIGTERM, sinyal);
    srand(ms());
    for (int i = 0; i < MAXI; i++) I[i].fd = -1;
    ayar_yukle();
    mod_ayarla(0, ms());
    if (!arka) printf("surat: port %d, Ctrl+C ile cik (LED'ler fabrika haline doner)\n", port);
    fflush(stdout);

    while (!cik) {
        fd_set r, w;
        FD_ZERO(&r); FD_ZERO(&w);
        FD_SET(ls, &r);
        int enb = ls;
        for (int i = 0; i < MAXI; i++)
            if (I[i].fd >= 0) { FD_SET(I[i].fd, &r); if (I[i].fd > enb) enb = I[i].fd; }
        if (prob_fd >= 0) { FD_SET(prob_fd, &w); if (prob_fd > enb) enb = prob_fd; }
        struct timeval tv = {0, 10000};
        int k = select(enb + 1, &r, &w, 0, &tv);
        uint32_t simdi = ms();
        if (k > 0 && prob_fd >= 0 && FD_ISSET(prob_fd, &w)) prob_bitti(simdi, 0);
        if (k > 0 && FD_ISSET(ls, &r)) {
            int fd = accept(ls, 0, 0);
            if (fd >= 0) {
                int i;
                for (i = 0; i < MAXI && I[i].fd >= 0; i++) ;
                if (i == MAXI) close(fd);
                else { I[i].fd = fd; I[i].n = 0; I[i].bekle = 0; I[i].son = simdi + 5000; }
            }
        }
        for (int i = 0; k > 0 && i < MAXI; i++) {
            struct istemci *c = &I[i];
            if (c->fd < 0 || !FD_ISSET(c->fd, &r)) continue;
            ssize_t n = recv(c->fd, c->b + c->n, sizeof c->b - 1 - (size_t)c->n, 0);
            if (n <= 0) { kapat(c); continue; }
            if (c->bekle) continue;                      /* bekleyen istemciden fazlasi gelmez */
            c->n += (int)n;
            c->b[c->n] = 0;
            if (strstr(c->b, "\r\n\r\n") || c->n >= (int)sizeof c->b - 1) isle(c, simdi);
        }
        ag_adim(simdi);
        otomatik_adim(simdi);
        uygula(desen(mod, simdi - bas));
        for (int i = 0; i < MAXI; i++) {
            struct istemci *c = &I[i];
            if (c->fd < 0) continue;
            if (c->bekle) {
                if (c->s != sayac || (int32_t)(simdi - c->son) >= 0) { durum_yolla(c->fd); kapat(c); }
            } else if ((int32_t)(simdi - c->son) >= 0) kapat(c);   /* yarim istek: zaman asimi */
        }
    }
    for (int i = 0; i < MAXI; i++) kapat(&I[i]);
    fabrika();
    return 0;
}
