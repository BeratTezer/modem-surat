// Modem Surat kutusu: Taban, P1 kart tutucu, P2 telefon yuvasi, P3 basamakli on kapak
// Kaynak: ../kutu_tasarim.md + onayli 2D (gorsel/kutu_2d.png) + 2026-12-06 kararlari
//   (hava payi 10 mm, isik tasiyici ucu O3 x 3 mm, delikli plaka P3'te, basamak ustu cerceveli)
//
// Kullanim (komut satiri):
//   openscad -D 'part="p1"' -o p1_kart_tutucu.stl modem_surat_kutu.scad
//   part = "p1" | "p2" | "p3" | "taban" | "montaj" | "patlak" | test: "t_p2" | "t_p3" | "t_sablon"
//
// Koordinatlar (kart koordinati, mm): orijin kartin sol ust kosesi (onden bakis),
//   x saga, y ASAGI, z arka plakanin arka yuzunden one dogru.
// Parcalar bu koordinatta modellenir, sonra y aynalanir (gercek geometri) ve baski yonune cevrilir.

part = "montaj";
$fn = 40;
e = 0.01;

// ---------- Genel olculer ----------
t_wall   = 3;        // yan ve ust duvar
X0 = -7.2;  X1 = 152.4;        // dis genislik 159,6
Y0 = -8;                        // ust dis yuz
YP = 105.2;                     // P1/P2/P3 alt kenari = tabanin ustu
YT = 156.5;                     // taban alt dis yuz
foot_h = 5;                     // taban ayaklari (51,3'un disinda)

// ---------- Kart ----------
card_w = 145.25; card_h = 105.2;
holes = [[6,6],[139,6],[12,78],[133,78]];
leds_x = [45.5,51.5,57.5,63.5,69.5,75.5,81.5,87.5,93.5,99.5,105.5];
led_y = 4.0;   // 3,5 idi; PLA sablon testinde LED'ler 0,5 mm asagida (2026-12-06)

// ---------- z katmanlari ----------
z_plate  = 5;               // arka plaka
z_leg    = 20;              // ayak ucu = PCB arka yuzu
z_pcb    = 21.6;            // PCB on yuzu
z_parts  = 33;              // en yuksek parca (PCB arkasindan 13)
air_gap  = 10;              // parcalar ile telefon yuvasi arasi hava
z_wall   = z_parts + air_gap;     // 43: P2 arka duvar
t_pwall  = 2;
z_pocket = z_wall + t_pwall;      // 45: telefon cebi arkasi
pocket_d = 9.4;
z_p3     = z_pocket + pocket_d;   // 54.4: P3 arka yuzu
t_p3     = 2.5;
z_front  = z_p3 + t_p3;           // 56.9: on yuz

// ---------- Isik tasiyici ve basamak ----------
led_top    = 22.2;
lp_body    = 20;   lp_sq = 3.7;  lp_tip = 3;  lp_tip_d = 3;
z_lp_rear  = led_top + 0.8;               // 23.0 (LED ustunde 0,8 pay)
z_step     = z_lp_rear + lp_body;         // 43.0: delikli plaka arka yuzu
t_step     = lp_tip;                      // 3: plaka kalinligi = uc boyu (uc yuzeyle ayni hizada)
chan       = 4.2;                         // kare kanal (3,9 PLA testte cok sikiydi, 2026-12-06)
step_x0 = 39; step_x1 = 112;              // basamak tepsisi dis olcu
step_y0 = -3; step_y1 = 10;               // ustte 5 mm cerceve (Y0..-3)
tray_t  = 1.6;
clr     = 0.3;                            // tepsi / yuva bosluk

// ---------- Telefon ----------
pocket_x0 = (X0+X1)/2 - 153.6/2;   // -4.2
pocket_x1 = pocket_x0 + 153.6;     // 149.4
pocket_y0 = 11.7;  pocket_y1 = 87.7;
phone_x0 = -3.9;                    // telefon cepte ortali
phone_y0 = pocket_y1 - 75.4;        // 12.3: telefon alt raya oturur (agirlik)
btn_x0 = phone_x0 + 85 - 1;  btn_x1 = phone_x0 + 125 + 1;   // yan tuslar (alt uzun kenar, 85..125)
usbc_y = pocket_y1 - 37.5;          // Type-C merkezi (sol alt koseden 33..42 yukari)
usbc_z = z_pocket + pocket_d/2; usbc_w = 11; usbc_h = 7;    // fis 10 x 6
screen = [phone_x0+15, phone_x0+15+120, phone_y0+3, phone_y0+3+67];

// ---------- Vidalar ----------
m3_d = 3.4;  m3_nut_f = 5.9;  m3_nut_c = 6.8;  m3_nut_t = 2.6;
m4_d = 4.4;  m4_nut_f = 7.3;  m4_nut_t = 3.5;
corner = [[-3.6,2],[148.85,2],[-3.6,100],[148.85,100]];   // M3 x 32, P3 -> P2 -> P1
z_cnut = 27.5;                                             // P1 kule somun yuvasi alti
// taban -> P1 (arka) ve P2 (on), M3 x 22, alttan yukari
tb_back  = [[-1.2, 11], [card_w + 1.2, 11]];
tb_front = [[3.5, usbc_z], [card_w - 3.5, usbc_z]];

// ================= yardimcilar =================
module box(x0,x1,y0,y1,z0,z1) translate([x0,y0,z0]) cube([x1-x0,y1-y0,z1-z0]);
module cyl_z(x,y,z0,z1,d) translate([x,y,z0]) cylinder(d=d,h=z1-z0);
module cyl_y(x,z,y0,y1,d) translate([x,y0,z]) rotate([-90,0,0]) cylinder(d=d,h=y1-y0);
module cyl_x(y,z,x0,x1,d) translate([x0,y,z]) rotate([0,90,0]) cylinder(d=d,h=x1-x0);
module hex_z(x,y,z0,z1,f) translate([x,y,z0]) cylinder(r=f/2/cos(30),h=z1-z0,$fn=6);

// ================= P1: kart tutucu =================
module tower_block(cx, cy, top) {
    left = cx < 0;
    bx0 = left ? X0+t_wall-e : card_w+0.4;
    bx1 = left ? -0.4 : X1-t_wall+e;
    by0 = top ? Y0+t_wall-e : 95.8;
    by1 = top ? 6.5 : YP;
    wx  = left ? bx0 : bx1;                   // duvar yuzu
    box(bx0,bx1,by0,by1,24,z_parts);
    hull() {                                  // 45 derece destek (baski icin)
        box(left?wx-e:wx, left?wx:wx+e, by0,by1, 20,24);
        box(bx0,bx1,by0,by1,24-e,24);
    }
}
module p1() {
    difference() {
        union() {
            box(X0,X1,Y0,YP,0,z_plate);                           // arka plaka
            box(X0,X0+t_wall,Y0,YP,0,z_parts);                    // sol duvar
            box(X1-t_wall,X1,Y0,YP,0,z_parts);                    // sag duvar
            box(X0,X1,Y0,Y0+t_wall,0,z_parts);                    // ust duvar
            for (h=holes) cyl_z(h[0],h[1],z_plate-e,z_leg,9);     // 4 ayak
            for (c=corner) tower_block(c[0],c[1],c[1]<50);        // M3 kuleleri
            box(X0+t_wall-e,3,85,YP,z_plate-e,17);                // taban vidasi bosu (sol)
            box(card_w-3,X1-t_wall+e,85,YP,z_plate-e,17);         // (sag)
        }
        // kart vidalari M4 + arka yuzde somun
        for (h=holes) { cyl_z(h[0],h[1],-1,z_leg+1,m4_d); hex_z(h[0],h[1],-1,m4_nut_t,m4_nut_f); }
        // arka plaka hava yariklari (islemci arkasi)
        for (x=[36:6:108]) box(x,x+3,22,82,-1,z_plate+1);
        // ust duvar yariklari
        for (x=[2:6:140]) box(x,x+3,Y0-1,Y0+t_wall+1,8,30);
        // sag duvar: WLAN / WPS anahtar yuvalari (onden acik)
        for (r=[[60.05,68.5],[73.05,81.5]]) box(X1-t_wall-1,X1+1,r[0],r[1],19,z_parts+1);
        // sol duvar: telefon kablosu U kanal (onden acik)
        box(X0-1,X0+t_wall+1,93.0,95.4,19,z_parts+1);
        // kule delikleri + somun yuvalari (y yonunden surulur)
        for (c=corner) {
            cyl_z(c[0],c[1],15,z_parts+1,m3_d);
            // ust kuleler: somun ust yuzden asagi surulur; alt kuleler: P1 alt kenarindan yukari
            top = c[1] < 50;
            box(c[0]-m3_nut_f/2, c[0]+m3_nut_f/2,
                top ? Y0-1 : c[1]-m3_nut_c/2,
                top ? c[1]+m3_nut_c/2 : YP+1,
                z_cnut, z_cnut+m3_nut_t);
        }
        // taban vidalari (y yonunde) + somun yuvasi (onden surulur)
        for (b=tb_back) {
            cyl_y(b[0],b[1],86,YP+1,m3_d);
            box(b[0]-m3_nut_f/2,b[0]+m3_nut_f/2,90,90+m3_nut_t,b[1]-m3_nut_c/2,17+1);
        }
    }
}

// ================= P2: telefon yuvasi =================
module p2() {
    zb = z_parts; zf = z_p3;
    difference() {
        union() {
            box(X0,X0+t_wall,Y0,YP,zb,zf);                        // sol duvar
            box(X1-t_wall,X1,Y0,YP,zb,zf);                        // sag duvar
            box(X0,X1,Y0,step_y1,zb,zf);                          // LED bandi
            box(pocket_x0-e,pocket_x1+e,step_y1-e,pocket_y0,z_pocket-e,zf);   // ust ray
            box(pocket_x0-e,pocket_x1+e,pocket_y1,pocket_y1+2,z_wall,zf);     // alt ray
            box(pocket_x0-e,pocket_x1+e,step_y1-e,90,z_wall,z_pocket);         // arka duvar
            box(X0,0,92,YP,zb,zf);                                // alt kose bloklari
            box(card_w,X1,92,YP,zb,zf);
            box(-1,8,pocket_y1,YP,zb,zf);                         // taban vidasi bloklari (on)
            box(card_w-8,card_w+1,pocket_y1,YP,zb,zf);
        }
        // P3 tepsisi icin yuva (cerceveli: ustte Y0..-3 kalir)
        box(step_x0-clr,step_x1+clr,step_y0-clr,step_y1+clr,z_step-clr,zf+1);
        // isik kanallari 3,9 x 3,9
        for (x=leds_x) box(x-chan/2,x+chan/2,led_y-chan/2,led_y+chan/2,zb-1,z_step);
        // LED bandindan yukari hava cikisi (kanal bolgesinin disinda)
        for (x=concat([for(i=[3:6:33]) i],[for(i=[118:6:140]) i])) box(x,x+3,Y0-1,step_y1+e,zb+1.5,z_wall-1.5);
        // arka duvar yariklari
        for (x=[0:8:142]) box(x,x+3,18,82,z_wall-1,z_pocket+1);
        // telefon cebi
        box(pocket_x0,pocket_x1,pocket_y0,pocket_y1,z_pocket,zf+1);
        // yan tuslar icin alt rayda bosluk
        box(btn_x0,btn_x1,pocket_y1-1,pocket_y1+2+1,z_pocket,zf+1);
        // Type-C fis deligi (sol duvar)
        box(X0-1,X0+t_wall+1,usbc_y-usbc_w/2,usbc_y+usbc_w/2,usbc_z-usbc_h/2,usbc_z+usbc_h/2);
        // kose vidalari
        for (c=corner) cyl_z(c[0],c[1],zb-1,zf+1,m3_d);
        // taban vidalari (on) + somun yuvasi (arkadan surulur)
        for (b=tb_front) {
            cyl_y(b[0],b[1],89,YP+1,m3_d);
            left = b[0] < 50;                                     // somun yandan (bosluk tarafindan) surulur
            box(left ? b[0]-m3_nut_c/2 : card_w-8-1, left ? 8+1 : b[0]+m3_nut_c/2,
                93,93+m3_nut_t, b[1]-m3_nut_f/2, b[1]+m3_nut_f/2);
        }
    }
}

// ================= P3: on kapak =================
module p3() {
    difference() {
        union() {
            box(X0,X1,Y0,YP,z_p3,z_front);                                    // kapak plakasi
            box(step_x0,step_x1,step_y0,step_y1,z_step,z_p3+e);               // basamak tepsisi
        }
        box(screen[0],screen[1],screen[2],screen[3],z_p3-1,z_front+1);        // ekran 120 x 67
        box(step_x0+tray_t,step_x1-tray_t,step_y0+tray_t,step_y1-tray_t,
            z_step+t_step,z_front+1);                                         // basamak icin acik
        for (x=leds_x) cyl_z(x,led_y,z_step-1,z_step+t_step+1,lp_tip_d+0.4);  // 11 x O3 delik (3,4)
        for (c=corner) cyl_z(c[0],c[1],z_p3-1,z_front+1,m3_d);
    }
}

// ================= Taban =================
module taban() {
    zf = z_front; yb = YT - t_wall;
    difference() {
        union() {
            box(X0,X0+t_wall,YP,YT,0,zf);                         // sol duvar
            box(X1-t_wall,X1,YP,YT,0,zf);                         // sag duvar
            box(X0,X1,YP,YT,zf-t_wall,zf);                        // on duvar
            box(X0,X1,yb,YT,0,zf);                                // alt plaka
            box(X0+t_wall-e,1.5,YP,YP+4,0,zf-t_wall+e);           // P1 oturma raylari
            box(card_w-1.5,X1-t_wall+e,YP,YP+4,0,zf-t_wall+e);
            box(-1,8,YP,YP+6,z_pocket,zf-t_wall+e);               // P2 vida pedleri
            box(card_w-8,card_w+1,YP,YP+6,z_pocket,zf-t_wall+e);
        }
        // power / reset erisimi (on yuz)
        box(110,128,107,121,zf-t_wall-1,zf+1);
        // alt hava yariklari (ayak ve vida erisimlerinin disinda)
        for (x=[25:6:116]) box(x,x+3,yb-1,YT+1,8,zf-8);
        // vida delikleri ve tornavida erisimi
        for (b=concat(tb_back,tb_front)) {
            cyl_y(b[0],b[1],YP-1,YP+7,m3_d);
            cyl_y(b[0],b[1],yb-1,YT+1,8);
        }
    }
}

module taban_feet() for (fx=[[14,22],[card_w-22,card_w-14]]) box(fx[0],fx[1],YT-0.5,YT+foot_h,0,z_front);

// ================= Yuvarlatma (dis kenarlar R4) =================
r_edge = 4;
module envelope() hull() for (x=[X0+r_edge,X1-r_edge], y=[Y0+r_edge,YT-r_edge], z=[r_edge,z_front-r_edge])
    translate([x,y,z]) sphere(r=r_edge+0.05,$fn=32);   // +0,05: cokgen yuzeyler kutu yuzeyine tam otursun
module rnd() intersection() { children(); envelope(); }
module P1()    rnd() p1();
module P2()    rnd() p2();
module P3()    rnd() p3();
module TABAN() { rnd() taban(); taban_feet(); }

// ================= Hayalet parcalar (sadece montaj) =================
module ghosts() {
    color("seagreen",0.9) box(0,card_w,0,card_h,z_leg,z_pcb);
    color("dimgray",0.9)  box(phone_x0,phone_x0+153,phone_y0,phone_y0+75.4,z_pocket+0.2,z_pocket+9.2);
    for (x=leds_x) color("gold") {
        box(x-lp_sq/2,x+lp_sq/2,led_y-lp_sq/2,led_y+lp_sq/2,z_lp_rear,z_step);
        cyl_z(x,led_y,z_step,z_step+lp_tip,lp_tip_d);
    }
}

// ================= Cikti =================
module real() mirror([0,1,0]) children();        // kart koordinati (y asagi) -> gercek geometri

if (part=="p1")    real() P1();                                               // arka yuz tablada
if (part=="p2")    real() translate([0,0,-z_parts]) P2();                     // arka yuz tablada (cep alti destekli)
if (part=="p3")    rotate([180,0,0]) real() translate([0,0,-z_front]) P3();   // on yuz tablada
if (part=="taban") rotate([180,0,0]) real() translate([0,0,-z_front]) TABAN();// on yuz tablada
if (part=="montaj") {
    ex = 0;  // patlatma payi
    rotate([90,0,0]) real() {
        color("lightsteelblue") P1();
        color("rosybrown") translate([0,0,ex]) P2();
        color("whitesmoke") translate([0,0,2*ex]) P3();
        color("tan") translate([0,ex,0]) TABAN();
        ghosts();
    }
}
if (part=="patlak") {
    ex = 25;
    rotate([90,0,0]) real() {
        color("lightsteelblue") P1();
        color("rosybrown") translate([0,0,ex]) P2();
        color("whitesmoke") translate([0,0,2*ex]) P3();
        color("tan") translate([0,ex,0]) TABAN();
        ghosts();
    }
}

// ================= Taban v2: egim ayarli sehpa (2026-12-07) =================
// Kasanin altina iki "kulak" vidalanir (mevcut 4 x M3 x 22 noktasi). Kulaklar sehpanin iki dikmesi arasinda
// M4 eksen etrafinda doner; topuz sikilinca surtunmeyle istenen acida kalir (geriye 0..30 derece, kademesiz).
// Kasanin alti tamamen acik: kablolar, LAN1-LAN2 kisa kablo, power/reset elle erisilir.
piv_y = YP + 20;  piv_z = 28;  piv_r = 11;     // donme ekseni (kasa altinin 20 mm alti, derinligin ortasi)
desk_y = 158;                                   // masa yuzu (port agzinin ~50 mm alti)
bar_t = 6;                                      // kulak kirisi (M3 x 22 boyuna gore: uc y = 89,2)
ear_t = 4;  ear_boss_t = 8;  ear_boss_r = 9;    // kulak plakasi, eksen gobegi (ic yuzde M4 somun)
gap_s = 0.5;  up_t = 6;                         // kulak-dikme arasi, dikme kalinligi
sf_h = 8;  foot_z0 = -45;  foot_z1 = 75;      // ayaklar (geriye 30 derecede agirlik merkezi ~z -5)
k_r = 12;  k_nut = 3.5;  k_floor = 3;  k_head = 5;   // topuz
tilt = 0;                                       // montaj gorunumu icin egim (derece, geriye +)

module kulak(right) {
    xo = right ? X1 : X0;  s = right ? -1 : 1;    // dis yuz, iceri yon
    xin = function(d) xo + s*d;
    module bx(a,b,y0,y1,z0,z1) box(min(xin(a),xin(b)),max(xin(a),xin(b)),y0,y1,z0,z1);
    difference() {
        intersection() {
            union() {
                // kasa altina oturan kiris + on vida pedi
                bx(0, right ? X1-(card_w-1.5) : 1.5-X0, YP, YP+bar_t, 0, z_front);
                bx(0, right ? X1-(card_w-8) : 8-X0, YP, YP+bar_t, 44, z_front);
                // plaka: kiristen eksene (vida baslarindan uzak: z 17..39)
                hull() {
                    bx(0, ear_t, YP, YP+bar_t, 17, 39);
                    translate([min(xo,xin(ear_t)),0,0]) cyl_x(piv_y, piv_z, 0, ear_t, 2*piv_r);
                }
                translate([min(xo,xin(ear_boss_t)),0,0]) cyl_x(piv_y, piv_z, 0, ear_boss_t, 2*ear_boss_r);
            }
            envelope();
        }
        tb = right ? [tb_back[1], tb_front[1]] : [tb_back[0], tb_front[0]];
        for (b=tb) cyl_y(b[0], b[1], YP-1, YP+bar_t+1, m3_d);
        cyl_x(piv_y, piv_z, X0-20, X1+20, m4_d);
        // M4 somun yuvasi gobegin ic yuzunde
        translate([right ? xin(ear_boss_t)-e : xin(ear_boss_t)-m4_nut_t+e, piv_y, piv_z]) rotate([0,90,0])
            rotate([0,0,30]) cylinder(r=m4_nut_f/2/cos(30), h=m4_nut_t, $fn=6);
    }
}

module sehpa() {
    yf = desk_y - sf_h;
    module side(right) {
        xi = right ? X1+gap_s : X0-gap_s;  xa = right ? xi+up_t : xi-up_t;
        x0 = min(xi,xa); x1 = max(xi,xa);
        hull() { cyl_x(piv_y, piv_z, x0, x1, 2*piv_r); box(x0, x1, yf, yf+e, 2, 54); }       // dikme
        box(right ? card_w+3 : x0, right ? x1 : -3, yf, desk_y, foot_z0, foot_z1);           // ayak
    }
    difference() {
        union() {
            side(false); side(true);
            box(X0-gap_s-up_t, X1+gap_s+up_t, yf, desk_y, foot_z1-12, foot_z1);              // on travers
        }
        cyl_x(piv_y, piv_z, X0-20, X1+20, m4_d);
    }
}

module topuz() difference() {
    h = k_nut + k_floor + k_head;
    union() {
        cylinder(r=k_r-2.5, h=h);
        for (a=[0:45:315]) rotate([0,0,a]) translate([k_r-2.5,0,0]) cylinder(r=2.5, h=h);
    }
    translate([0,0,-1]) cylinder(d=m4_d, h=h+2);
    translate([0,0,-e]) cylinder(r=m4_nut_f/2/cos(30), h=k_nut, $fn=6);                    // kilit somunu (alt)
    translate([0,0,k_nut+k_floor]) cylinder(d=8.6, h=k_head+1);                            // vida basi (ust)
}

module KULAK(right) kulak(right);
module SEHPA() sehpa();
// hayalet: M4 eksen vidalari + topuzlar (montaj ve kontrol)
module g_pivot() for (right=[false,true]) {
    xo = right ? X1+gap_s+up_t : X0-gap_s-up_t;  s = right ? 1 : -1;
    hb = xo + s*(k_nut+k_floor);                                       // vida basi alti
    translate([0,piv_y,piv_z]) {
        translate([min(hb, hb-s*22),0,0]) rotate([0,90,0]) cylinder(d=4, h=22);
        translate([min(xo, xo+s*(k_nut+k_floor+k_head)),0,0]) rotate([0,90,0]) cylinder(r=k_r, h=k_nut+k_floor+k_head);
    }
}
module tilted() translate([0,piv_y,piv_z]) rotate([tilt,0,0]) translate([0,-piv_y,-piv_z]) children();

if (part=="kulak_sol") translate([0,0,-X0]) rotate([0,-90,0]) real() KULAK(false);
if (part=="kulak_sag") translate([0,0,X1])  rotate([0,90,0])  real() KULAK(true);
if (part=="sehpa")     translate([0,0,desk_y]) rotate([90,0,0]) real() SEHPA();
if (part=="topuz")     topuz();
if (part=="a_kulak")   { KULAK(false); KULAK(true); }
if (part=="a_sehpa")   SEHPA();
if (part=="a_pivot")   g_pivot();
if (part=="montaj2") rotate([90,0,0]) real() {
    color("burlywood") SEHPA();
    color("dimgray") g_pivot();
    tilted() {
        color("lightsteelblue") P1(); color("rosybrown") P2(); color("whitesmoke") P3();
        color("tan") { KULAK(false); KULAK(true); }
        ghosts();
    }
}

// ================= Test parcalari (uzun baskidan once) =================
// t_p2: P2'nin LED bandi dilimi (11 kanal + tepsi yuvasi), gercek P2 ile ayni yonde basilir
// t_p3: P3'un ayni dilimi (tepsi + O3 delikler), gercek P3 ile ayni yonde basilir
// t_sablon: kartin on yuzune sol ust koseden oturan 1,2 mm sablon; LED'ler O2,5 deliklerin ortasinda gorunmeli
t_x0 = 36; t_x1 = 115;
module T_P2() intersection() { P2(); box(t_x0,t_x1,Y0-1,pocket_y0,z_parts-1,z_p3+1); }
module T_P3() intersection() { P3(); box(t_x0,t_x1,Y0-1,pocket_y0,z_step-1,z_front+1); }
module T_SABLON() {
    zp0 = led_top; zp1 = led_top + 1.2; lip = 1.2; zl = z_leg - 0.5;
    difference() {
        union() {
            box(-lip, step_x1, -lip, 8, zp0, zp1);              // plaka (LED ustlerine oturur)
            box(-lip, 0, -lip, 8, zl, zp1);                     // sol dudak: kartin sol kenari
            box(-lip, step_x1, -lip, 0, zl, zp1);               // ust dudak: kartin ust kenari
        }
        for (x=leds_x) cyl_z(x, led_y, zp0-1, zp1+1, 2.5);
    }
}
if (part=="t_p2")     real() translate([0,0,-z_parts]) T_P2();
if (part=="t_p3")     rotate([180,0,0]) real() translate([0,0,-z_front]) T_P3();
if (part=="t_sablon") rotate([180,0,0]) real() translate([0,0,-(led_top+1.2)]) T_SABLON();
if (part=="a_t_p2") T_P2();
if (part=="a_t_p3") T_P3();
if (part=="a_t_sablon") T_SABLON();

// ================= Kontrol ciktilari (kart koordinati, cakisma testi icin) =================
module nut_m3() cylinder(r=5.5/2/cos(30),h=2.4,$fn=6);
module g_card() {
    box(0,card_w,0,card_h,z_leg,z_pcb);                                      // PCB
    box(0,card_w,0,card_h,z_pcb,z_parts);                                    // parca zarfi (en yuksek 13)
    for (r=[[60.55,68],[73.55,81]]) box(card_w,card_w+6,r[0],r[1],z_pcb,26); // WLAN/WPS anahtarlari
    cyl_x(94.2,z_pcb+1,X0-2,0.5,2);                                          // telefon kablosu (duvardan cikis)
    for (p=[[4,17,3.35,35],[22.45,83.45,3.35,35],[83.45,98.45,3.35,35],[114,117,0.1,24],
            [115,123,9,28],[133,142,3.2,33]]) box(p[0],p[1],card_h-e,card_h+p[2],z_pcb,p[3]);  // alt kenar parcalari
    box(22.45,98.45,card_h+3.35,card_h+30,z_pcb,35);                         // Ethernet fisleri (alttan)
}
module g_phone() box(phone_x0,phone_x0+153,phone_y0,phone_y0+75.4,z_pocket+0.2,z_pocket+9.2);
module g_lp() for (x=leds_x) {
    box(x-lp_sq/2,x+lp_sq/2,led_y-lp_sq/2,led_y+lp_sq/2,z_lp_rear,z_step);
    cyl_z(x,led_y,z_step,z_step+lp_tip,lp_tip_d);
}
module g_screws() {
    for (h=holes) { cyl_z(h[0],h[1],-0.4,z_pcb,4); cyl_z(h[0],h[1],z_pcb,z_pcb+2.8,7);
                    translate([h[0],h[1],0.3]) cylinder(r=7/2/cos(30),h=3.2,$fn=6); }
    for (c=corner) { cyl_z(c[0],c[1],z_front-32,z_front,3); cyl_z(c[0],c[1],z_front,z_front+2,5.5);
                     translate([c[0],c[1],z_cnut+0.1]) rotate([0,0,90]) nut_m3(); }
    for (b=tb_back) { cyl_y(b[0],b[1],YP+4-22,YP+4,3); cyl_y(b[0],b[1],YP+4,YP+6,5.5);
                      translate([b[0],90.1,b[1]]) rotate([-90,0,0]) rotate([0,0,90]) nut_m3(); }
    for (b=tb_front) { cyl_y(b[0],b[1],YP+6-22,YP+6,3); cyl_y(b[0],b[1],YP+6,YP+8,5.5);
                       translate([b[0],93.1,b[1]]) rotate([-90,0,0]) nut_m3(); }
}
if (part=="a_p1") P1();
if (part=="a_p2") P2();
if (part=="a_p3") P3();
if (part=="a_taban") TABAN();
if (part=="g_card") g_card();
if (part=="g_phone") g_phone();
if (part=="g_lp") g_lp();
if (part=="g_screws") g_screws();
// ---- takma yolu taramalari (kontrol) ----
module sweep(v) hull() { children(); translate(v) children(); }
module s_card() {                                     // kart onden ayaklara iner
    sweep([0,0,40]) box(0,card_w,0,card_h,z_leg,z_pcb);
    for (r=[[60.55,68],[73.55,81]]) sweep([0,0,40]) box(card_w,card_w+6,r[0],r[1],z_pcb,26);
}
module s_cable() sweep([0,0,40]) cyl_x(94.2,z_pcb+1,X0-2,0.5,2);
module s_nuts_p1() {
    for (c=corner) { top=c[1]<50;
        sweep([0, top ? -30 : 30, 0]) translate([c[0],c[1],z_cnut+0.1]) rotate([0,0,90]) nut_m3(); }
    for (b=tb_back) sweep([0,0,30]) translate([b[0],90.1,b[1]]) rotate([-90,0,0]) rotate([0,0,90]) nut_m3();
}
module s_nuts_p2() for (b=tb_front) sweep([b[0]<50 ? 30 : -30,0,0]) translate([b[0],93.1,b[1]]) rotate([-90,0,0]) nut_m3();
module s_lp() for (x=leds_x) {
    sweep([0,0,40]) box(x-lp_sq/2,x+lp_sq/2,led_y-lp_sq/2,led_y+lp_sq/2,z_lp_rear,z_step);
    sweep([0,0,40]) cyl_z(x,led_y,z_step,z_step+lp_tip,lp_tip_d);
}
module s_p3() for (d=[1,3,6,10,15]) translate([0,0,d]) P3();
module s_phone() sweep([0,0,30]) g_phone();
module s_driver() for (b=concat(tb_back,tb_front)) cyl_y(b[0],b[1],YP+9,YT+40,5);   // tornavida sapi (O5)
if (part=="s_card") s_card();
if (part=="s_cable") s_cable();
if (part=="s_nuts_p1") s_nuts_p1();
if (part=="s_nuts_p2") s_nuts_p2();
if (part=="s_lp") s_lp();
if (part=="s_p3") s_p3();
if (part=="s_phone") s_phone();
if (part=="s_driver") s_driver();
module s_plug() box(X0-25,phone_x0,usbc_y-5,usbc_y+5,usbc_z-3,usbc_z+3);   // Type-C fis basi 10 x 6
if (part=="s_plug") s_plug();
