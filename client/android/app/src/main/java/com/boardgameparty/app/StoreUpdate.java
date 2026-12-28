package com.boardgameparty.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import org.json.JSONObject;

/**
 * Begent Store 업데이트 확인 (https://store.begentgroup.com/docs/update-api).
 * 12시간에 한 번 스토어 최신 버전을 확인하고, 새 버전이 있으면 대화상자를 띄운다.
 * 실패는 모두 조용히 무시한다.
 */
final class StoreUpdate {
    private static final String STORE = "https://store.begentgroup.com";
    private static final String SLUG = "app-b08d52";
    private static final long INTERVAL_MS = 12L * 3600_000L;

    private StoreUpdate() {}

    static void check(final Activity activity) {
        final SharedPreferences prefs = activity.getSharedPreferences("store_update", 0);
        final long now = System.currentTimeMillis();
        if (now - prefs.getLong("checked_at", 0) < INTERVAL_MS) return;
        final String current;
        try {
            current = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0).versionName;
        } catch (Exception e) {
            return;
        }
        if (current == null) return;

        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(STORE + "/api/v1/apps/" + SLUG + "/version?platform=android&current="
                        + URLEncoder.encode(current, "UTF-8"));
                conn = (HttpURLConnection) url.openConnection();
                conn.setConnectTimeout(5000);
                conn.setReadTimeout(5000);
                if (conn.getResponseCode() != 200) return;
                StringBuilder sb = new StringBuilder();
                try (BufferedReader r = new BufferedReader(new InputStreamReader(conn.getInputStream(), "UTF-8"))) {
                    String line;
                    while ((line = r.readLine()) != null) sb.append(line).append('\n');
                }
                JSONObject json = new JSONObject(sb.toString());
                prefs.edit().putLong("checked_at", now).apply();
                if (!json.optBoolean("update_available")) return;
                JSONObject latest = json.getJSONObject("latest");
                final String version = latest.getString("version");
                if (version.equals(prefs.getString("skipped", null))) return;
                final String pageUrl = latest.optString("page_url", STORE + "/app/" + SLUG);
                String notes = latest.optString("notes", "").trim();
                final String message = notes.isEmpty() ? "새 버전이 나왔습니다. 스토어에서 받으세요." : notes;

                activity.runOnUiThread(() -> {
                    if (activity.isFinishing() || activity.isDestroyed()) return;
                    new AlertDialog.Builder(activity)
                            .setTitle("새 버전 " + version)
                            .setMessage(message)
                            .setPositiveButton("업데이트", (d, w) -> {
                                try {
                                    activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(pageUrl)));
                                } catch (Exception ignored) {
                                }
                            })
                            .setNegativeButton("나중에", (d, w) ->
                                    prefs.edit().putString("skipped", version).apply())
                            .show();
                });
            } catch (Exception ignored) {
                // 무시
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }
}
