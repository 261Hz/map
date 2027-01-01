package app.papermap;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.content.ContextCompat;
import androidx.work.Constraints;
import androidx.work.Data;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.WorkManager;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Travel: track recording, tile jobs, storage. Location permission is asked in context from the page.
 * Docs: https://developer.android.com/training/permissions/requesting
 * POST_NOTIFICATIONS on Android 13+: https://developer.android.com/develop/ui/views/notifications/notification-permission
 */
@CapacitorPlugin(
    name = "Travel",
    permissions = {
        @Permission(strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }, alias = "location"),
        @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "notify")
    }
)
public class TravelPlugin extends Plugin {

    /** Asks for the precise place, if it was not allowed yet */
    @PluginMethod
    public void askLocation(PluginCall call) {
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
            JSObject o = new JSObject();
            o.put("fine", true);
            call.resolve(o);
            return;
        }
        requestPermissionForAlias("location", call, "afterLocation");
    }

    /** The user has answered: precise, rough, or no */
    @PermissionCallback
    private void afterLocation(PluginCall call) {
        JSObject o = new JSObject();
        o.put("fine", ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED);
        o.put("coarse", ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED);
        call.resolve(o);
    }

    /** From Android 13 on a notification needs a yes */
    @PluginMethod
    public void askNotify(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) {
            call.resolve();
            return;
        }
        requestPermissionForAlias("notify", call, "afterNotify");
    }

    /** Whatever the answer, recording can go on; the notification may only be hidden */
    @PermissionCallback
    private void afterNotify(PluginCall call) {
        call.resolve();
    }

    /** Starts to record */
    @PluginMethod
    public void startTrack(PluginCall call) {
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            call.reject("precise location not allowed");
            return;
        }
        TrackService.start(getContext(), Boolean.TRUE.equals(call.getBoolean("he", false)), Boolean.TRUE.equals(call.getBoolean("fresh", true)));
        call.resolve();
    }

    /** Stops recording */
    @PluginMethod
    public void stopTrack(PluginCall call) {
        getContext().stopService(new Intent(getContext(), TrackService.class));
        call.resolve();
    }

    /** Gives the page what was recorded after a moment, also while the page was asleep */
    @PluginMethod
    public void readTrack(PluginCall call) {
        Long since = call.getLong("since", 0L);
        JSObject o = new JSObject();
        o.put("on", TrackService.running);
        o.put("pts", TrackService.read(getContext(), since == null ? 0L : since));
        call.resolve(o);
    }

    /** Lines up pictures of the map to be saved. Android fetches them in the background, and goes on after a break. The same picture is not lined up twice. */
    @PluginMethod
    public void downloadTiles(PluginCall call) {
        JSArray tiles = call.getArray("tiles");
        String layer = call.getString("layer", "topo");
        if (tiles == null) {
            call.reject("no tiles");
            return;
        }
        try {
            Constraints c = new Constraints.Builder()
                .setRequiredNetworkType(Boolean.TRUE.equals(call.getBoolean("wifi", false)) ? NetworkType.UNMETERED : NetworkType.CONNECTED)
                .setRequiresStorageNotLow(true)
                .build();
            WorkManager wm = WorkManager.getInstance(getContext());
            int n = 0;
            for (int i = 0; i < tiles.length(); i++) {
                JSONObject t = tiles.getJSONObject(i);
                Data d = new Data.Builder()
                    .putString("url", t.getString("url"))
                    .putString("layer", layer)
                    .putInt("z", t.getInt("z"))
                    .putInt("x", t.getInt("x"))
                    .putInt("y", t.getInt("y"))
                    .build();
                OneTimeWorkRequest req = new OneTimeWorkRequest.Builder(TileWorker.class).setConstraints(c).setInputData(d).addTag("topo").build();
                wm.enqueueUniqueWork("topo-" + layer + "-" + t.getInt("z") + "-" + t.getInt("x") + "-" + t.getInt("y"), ExistingWorkPolicy.KEEP, req);
                n++;
            }
            JSObject o = new JSObject();
            o.put("queued", n);
            call.resolve(o);
        } catch (Exception e) {
            call.reject("download: " + e.getMessage());
        }
    }

    /** How much room the saved things take, and where the pictures lie */
    @PluginMethod
    public void storage(PluginCall call) {
        JSObject o = new JSObject();
        o.put("root", TileWorker.root(getContext()).getAbsolutePath()); // so that the map can read the saved tiles
        o.put("topo", bytes(TileWorker.root(getContext())));
        o.put("travel", bytes(TrackService.folder(getContext())));
        o.put("free", getContext().getFilesDir().getUsableSpace());
        call.resolve(o);
    }

    /**
     * How many Wi-Fi transmitters are heard right now, for the counter of passing cars. No name and no address leaves this method: each is mixed with a random word that the page makes anew every minute, so that one minute cannot be joined to the next.
     * Android allows four looks in two minutes; when it refuses one, what it heard within the last 25 seconds is given.
     * https://developer.android.com/develop/connectivity/wifi/wifi-scan
     */
    @PluginMethod
    public void wifiLook(PluginCall call) {
        final String salt = call.getString("salt", "");
        final android.content.Context c = getContext().getApplicationContext();
        final android.net.wifi.WifiManager w = (android.net.wifi.WifiManager) c.getSystemService(android.content.Context.WIFI_SERVICE);
        if (salt.length() < 8) { call.reject("salt"); return; }
        if (w == null) { call.reject("none"); return; }
        if (ContextCompat.checkSelfPermission(c, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) { call.reject("permission"); return; }
        if (!w.isWifiEnabled() && !w.isScanAlwaysAvailable()) { call.reject("off"); return; }
        final android.os.Handler h = new android.os.Handler(android.os.Looper.getMainLooper());
        final boolean[] done = { false };
        final android.content.BroadcastReceiver[] r = new android.content.BroadcastReceiver[1];
        final Runnable give = () -> {
            if (done[0]) return;
            done[0] = true;
            try { c.unregisterReceiver(r[0]); } catch (Exception ignored) { }
            try {
                java.security.MessageDigest d = java.security.MessageDigest.getInstance("SHA-256");
                JSArray l = new JSArray();
                long now = android.os.SystemClock.elapsedRealtime();
                int old = 0;
                for (android.net.wifi.ScanResult q : w.getScanResults()) {
                    if (now - q.timestamp / 1000 > 25000) { old++; continue; }
                    if (q.level < -82 || q.BSSID == null) continue;
                    byte[] b = d.digest((salt + q.BSSID).getBytes(java.nio.charset.StandardCharsets.UTF_8));
                    StringBuilder s = new StringBuilder();
                    for (int i = 0; i < 6; i++) s.append(String.format(java.util.Locale.ROOT, "%02x", b[i]));
                    l.put(s.toString());
                }
                JSObject o = new JSObject();
                o.put("l", l);
                o.put("old", old);
                call.resolve(o);
            } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
        };
        r[0] = new android.content.BroadcastReceiver() {
            @Override public void onReceive(android.content.Context x, Intent i) { h.post(give); }
        };
        ContextCompat.registerReceiver(c, r[0], new android.content.IntentFilter(android.net.wifi.WifiManager.SCAN_RESULTS_AVAILABLE_ACTION), ContextCompat.RECEIVER_EXPORTED);
        boolean on = false;
        try { on = w.startScan(); } catch (Exception ignored) { }
        h.postDelayed(give, on ? 9000 : 300);
    }

    /** Deletes the saved pictures */
    @PluginMethod
    public void deleteTopo(PluginCall call) {
        wipe(TileWorker.root(getContext()));
        call.resolve();
    }

    /** The size of a folder with all that is in it */
    private static long bytes(File f) {
        if (f == null || !f.exists()) return 0;
        if (f.isFile()) return f.length();
        long n = 0;
        File[] l = f.listFiles();
        if (l != null) for (File c : l) n += bytes(c);
        return n;
    }

    /** Deletes a folder with all that is in it */
    private static void wipe(File f) {
        if (f == null || !f.exists()) return;
        File[] l = f.listFiles();
        if (l != null) for (File c : l) wipe(c);
        if (!f.delete() && f.exists()) android.util.Log.w("TravelPlugin", "kept " + f.getName());
    }
}
