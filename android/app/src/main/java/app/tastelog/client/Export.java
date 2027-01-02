package app.tastelog.client;

import android.app.Activity;
import android.net.Uri;
import android.webkit.CookieManager;
import android.widget.Toast;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;

/** Only the two same-origin owner exports may receive the session cookie. */
final class Export {
    private Export() {}

    static boolean accepts(String site, String url) {
        if (site == null) return false;
        String endpoint = site + "/api/library/export";
        return endpoint.equals(url) || (endpoint + "?format=csv").equals(url);
    }

    static void save(Activity activity, String url, Uri destination) {
        String cookie = CookieManager.getInstance().getCookie(url);
        if (cookie == null || cookie.isEmpty()) {
            Toast.makeText(activity,"Sign in to download a backup.",Toast.LENGTH_LONG).show();
            return;
        }
        new Thread(() -> {
            boolean ok = copy(activity, url, destination, cookie);
            activity.runOnUiThread(() -> Toast.makeText(activity.getApplicationContext(),
                ok ? "Export saved." : "Download incomplete. Keep your previous backup and retry.",
                Toast.LENGTH_LONG).show());
        },"TasteLog export").start();
    }

    private static boolean copy(Activity activity, String url, Uri file, String cookie) {
        HttpsURLConnection conn = null;
        try {
            conn = (HttpsURLConnection)new URL(url).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(30000);
            conn.setUseCaches(false);
            conn.setRequestProperty("Cookie", cookie);
            String type = url.endsWith("format=csv") ? "text/csv" : "application/json";
            if (conn.getResponseCode() != 200 || conn.getContentType() == null ||
                !type.equalsIgnoreCase(conn.getContentType().split(";")[0].trim())) return false;
            try (InputStream in = conn.getInputStream();
                 OutputStream out = activity.getContentResolver().openOutputStream(file,"wt")) {
                if (out == null) return false;
                byte[] data = new byte[32768];
                long total = 0;
                int count;
                while ((count=in.read(data)) != -1) {
                    out.write(data,0,count);
                    total += count;
                }
                return total > 0 && (conn.getContentLengthLong() < 0 || conn.getContentLengthLong() == total);
            }
        } catch (java.io.IOException | RuntimeException failed) {
            return false;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }
}
