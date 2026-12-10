package com.perseveer.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.nio.charset.StandardCharsets;

/** The home-screen widget: today's musts, read from the file the app writes (widget.json). A tap opens the app. */
public class TodayWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) mgr.updateAppWidget(id, build(ctx));
    }

    static void updateAll(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, TodayWidget.class));
        for (int id : ids) mgr.updateAppWidget(id, build(ctx));
    }

    static RemoteViews build(Context ctx) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.today_widget);
        String head = "Perseveer";
        StringBuilder body = new StringBuilder();
        try {
            File f = new File(ctx.getFilesDir(), "widget.json");
            if (f.exists()) {
                byte[] b = new byte[(int) f.length()];
                try (FileInputStream in = new FileInputStream(f)) {
                    int n = 0;
                    while (n < b.length) { int r = in.read(b, n, b.length - n); if (r < 0) break; n += r; }
                }
                JSONObject j = new JSONObject(new String(b, StandardCharsets.UTF_8));
                head = j.optBoolean("won") ? "Day " + j.optInt("day") + " · Won." : "Day " + j.optInt("day") + " · " + j.optInt("done") + " of " + j.optInt("total");
                JSONArray m = j.optJSONArray("musts");
                if (m != null) for (int i = 0; i < m.length() && i < 6; i++) {
                    JSONObject t = m.getJSONObject(i);
                    body.append(t.optBoolean("d") ? "■  " : "□  ").append(t.optString("t")).append('\n');
                }
                if (m == null || m.length() == 0) body.append("Nothing planned yet.");
            } else body.append("Open Perseveer to start the day.");
        } catch (Exception e) {
            body.append("Open Perseveer.");
        }
        v.setTextViewText(R.id.w_head, head);
        v.setTextViewText(R.id.w_body, body.toString().trim());
        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.w_root, pi);
        return v;
    }
}
