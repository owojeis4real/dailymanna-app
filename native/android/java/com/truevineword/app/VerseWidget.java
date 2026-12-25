package com.truevineword.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Home screen widget: the verse of the day from truevineword.com. Keeps the last verse so it still shows offline. */
public class VerseWidget extends AppWidgetProvider {
    private static final String PREFS = "tv_widget";
    private static final String API = "https://www.truevineword.com/api/today";

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        draw(ctx, mgr, ids);                                   // show what we have straight away
        final PendingResult pr = goAsync();
        final Context app = ctx.getApplicationContext();
        new Thread(() -> {
            try { fetch(app); draw(app, AppWidgetManager.getInstance(app), ids); }
            catch (Exception ignored) { }
            finally { pr.finish(); }
        }).start();
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        super.onReceive(ctx, intent);
        if (Intent.ACTION_DATE_CHANGED.equals(intent.getAction()) || Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) {
            AppWidgetManager m = AppWidgetManager.getInstance(ctx);
            onUpdate(ctx, m, m.getAppWidgetIds(new ComponentName(ctx, VerseWidget.class)));
        }
    }

    private static String today() { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()); }

    private static void fetch(Context ctx) throws Exception {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (today().equals(p.getString("date", ""))) return;   // already have today's verse
        HttpURLConnection c = (HttpURLConnection) new URL(API).openConnection();
        c.setConnectTimeout(10000); c.setReadTimeout(15000);
        c.setRequestProperty("User-Agent", "Mozilla/5.0 (Android) TrueVineWordWidget");
        StringBuilder sb = new StringBuilder();
        try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"))) {
            String line; while ((line = r.readLine()) != null) sb.append(line);
        } finally { c.disconnect(); }
        JSONObject v = new JSONObject(sb.toString()).getJSONObject("votd");
        p.edit()
         .putString("date", today())
         .putString("text", v.optString("kjv", ""))
         .putString("ref", v.optString("ref", "") + " (KJV)")
         .putString("go", "#/read/" + v.optInt("book", 43) + "/" + v.optInt("ch", 3) + "/" + v.optInt("v1", 16))
         .apply();
    }

    private static void draw(Context ctx, AppWidgetManager mgr, int[] ids) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String text = p.getString("text", "For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.");
        String ref = p.getString("ref", "John 3:16 (KJV)");
        Intent open = new Intent(ctx, MainActivity.class);
        open.setAction(Intent.ACTION_VIEW);
        open.setData(Uri.parse("truevine://open/" + p.getString("go", "#/today")));
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        for (int id : ids) {
            RemoteViews rv = new RemoteViews(ctx.getPackageName(), R.layout.widget_verse);
            rv.setTextViewText(R.id.w_text, "\u201C" + text + "\u201D");
            rv.setTextViewText(R.id.w_ref, ref);
            rv.setOnClickPendingIntent(R.id.w_root, pi);
            mgr.updateAppWidget(id, rv);
        }
    }
}
