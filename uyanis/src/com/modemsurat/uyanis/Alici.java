package com.modemsurat.uyanis;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Telefon acildiginda, uygulama guncellendiginde ve elektrik geldiginde calisir.
 * (Telefon tamamen kapaliyken elektrik gelip acilirsa "acildi" sinyali gelir; o da uyandirir.)
 * Telefon modemin USB pedlerinden beslendigi icin "elektrik geldi" = "modem acildi" demektir:
 * ekran hemen acilir ve modemin uyanmasi beklenir.
 */
public class Alici extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        UyanmaServisi.baslat(c);
        String a = i.getAction();
        boolean guc = Intent.ACTION_POWER_CONNECTED.equals(a) || Intent.ACTION_BOOT_COMPLETED.equals(a);
        if (guc && UyanmaServisi.otoUyanAcik(c)) {
            UyanmaServisi.uyandir(c, "guc");
        }
    }
}
