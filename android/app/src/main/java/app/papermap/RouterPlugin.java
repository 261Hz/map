package app.papermap;

import android.app.ActivityManager;
import android.content.Context;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Arrays;
import java.util.List;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Ways found on the phone by BRouter, and the areas that it needs: squares of five degrees made every week from OpenStreetMap, at brouter.de.
 * An area is fetched only when the user asks for it. The server learns which square was asked for and nothing of the points.
 */
@CapacitorPlugin(name = "Router")
public class RouterPlugin extends Plugin {

    private static final String FROM = "https://brouter.de/brouter/segments4/";
    /** After this long a search is given up */
    private static final long MOST = 90000;

    /** One search at a time, and one fetch at a time beside it */
    private final ExecutorService search = Executors.newSingleThreadExecutor();
    private final ExecutorService fetch = Executors.newSingleThreadExecutor();
    private final Router router = new Router();
    /** The area that is being fetched, or null; and whether it is to end */
    private volatile String getting = null;
    private volatile boolean halt = false;

    /** Where the areas lie. Not in the phone's backup: they are large and can be fetched again. */
    private File areas() {
        File d = new File(getContext().getNoBackupFilesDir(), "router/areas");
        d.mkdirs();
        return d;
    }

    /** What the engine reads: the words of the map, and one profile for each way of going */
    private static final List<String> NAMES = Arrays.asList("lookups.dat", "foot.brf", "car.brf", "trekking.brf", "gravel.brf", "mtb.brf", "fastbike-verylowtraffic.brf");

    /** The profiles, copied out of the app once for each version, since the engine reads files */
    private synchronized File profiles() throws IOException {
        File d = new File(getContext().getNoBackupFilesDir(), "router/profiles");
        long made = new File(getContext().getPackageCodePath()).lastModified();
        File mark = new File(d, "made-" + made);
        if (mark.exists()) return d;
        d.mkdirs();
        File[] old = d.listFiles();
        if (old != null) for (File f : old) f.delete();
        for (String n : NAMES.toArray(new String[0])) {
            try (InputStream in = getContext().getAssets().open("router/" + n); OutputStream out = new FileOutputStream(new File(d, n))) {
                byte[] b = new byte[16384];
                for (int k; (k = in.read(b)) > 0;) out.write(b, 0, k);
            }
        }
        mark.createNewFile();
        return d;
    }

    /** The areas on the phone, the one that is being fetched, and the room that is left */
    @PluginMethod
    public void areas(PluginCall call) {
        JSArray l = new JSArray();
        File[] all = areas().listFiles();
        if (all != null) {
            for (File f : all) {
                if (!f.getName().endsWith(".rd5")) continue;
                JSObject o = new JSObject();
                o.put("name", f.getName().replace(".rd5", ""));
                o.put("bytes", f.length());
                o.put("t", f.lastModified());
                l.put(o);
            }
        }
        JSObject r = new JSObject();
        r.put("list", l);
        r.put("getting", getting == null ? "" : getting);
        r.put("room", areas().getUsableSpace());
        call.resolve(r);
    }

    /** How large an area is, before it is fetched: {bytes}, or 0 when there is none, as over the sea */
    @PluginMethod
    public void size(PluginCall call) {
        String n = call.getString("name");
        if (!Router.named(n)) { call.reject("name"); return; }
        fetch.execute(() -> {
            HttpURLConnection c = null;
            try {
                c = open(n);
                c.setRequestMethod("HEAD");
                int code = c.getResponseCode();
                if (code != 200 && code != 404) throw new IOException("HTTP " + code);
                JSObject r = new JSObject();
                r.put("bytes", code == 404 ? 0 : c.getContentLengthLong());
                r.put("t", c.getLastModified());
                call.resolve(r);
            } catch (Exception e) {
                call.reject(String.valueOf(e.getMessage()));
            } finally {
                if (c != null) c.disconnect();
            }
        });
    }

    /** A connection to the file of one area */
    private static HttpURLConnection open(String name) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(FROM + name + ".rd5").openConnection();
        c.setConnectTimeout(20000);
        c.setReadTimeout(30000);
        c.setRequestProperty("User-Agent", "PaperMap");
        c.setRequestProperty("Accept-Encoding", "identity"); // as it is, so that its length is known
        return c;
    }

    /** Fetches an area. Tells how far it is by "area" events: {name, done, total}, at the end {name, ok} or {name, err}. */
    @PluginMethod
    public void get(PluginCall call) {
        String n = call.getString("name");
        if (!Router.named(n)) { call.reject("name"); return; }
        call.resolve();
        fetch.execute(() -> {
            getting = n;
            halt = false;
            JSObject end = new JSObject();
            end.put("name", n);
            try {
                pull(n);
                end.put("ok", true);
            } catch (Exception e) {
                end.put("err", halt ? "stopped" : String.valueOf(e.getMessage()));
            } finally {
                getting = null;
                notifyListeners("area", end);
            }
        });
    }

    /** Reads the file into a piece beside its place; a piece that was begun is gone on with, if the server still has the same file */
    private void pull(String name) throws IOException {
        File part = new File(areas(), name + ".part"), stamp = new File(areas(), name + ".stamp"), whole = new File(areas(), name + ".rd5");
        long have = part.exists() && stamp.exists() ? part.length() : 0;
        HttpURLConnection c = open(name);
        try {
            if (have > 0) {
                c.setRequestProperty("Range", "bytes=" + have + "-");
                // The day of the file is kept as the day of the stamp: another day is another file, and it is begun anew
                c.setIfModifiedSince(0);
                c.setRequestProperty("If-Range", day(stamp.lastModified()));
            }
            int code = c.getResponseCode();
            if (code != 200 && code != 206) throw new IOException("HTTP " + code);
            if (code == 200) have = 0;
            long total = have + c.getContentLengthLong();
            if (total - have > areas().getUsableSpace() - 50000000L) throw new IOException("room");
            if (code == 200) {
                stamp.createNewFile();
                stamp.setLastModified(c.getLastModified());
            }
            long told = 0;
            try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(part, code == 206)) {
                byte[] b = new byte[65536];
                for (int k; (k = in.read(b)) > 0;) {
                    if (halt) throw new IOException("stopped");
                    out.write(b, 0, k);
                    have += k;
                    if (System.currentTimeMillis() - told > 500) {
                        told = System.currentTimeMillis();
                        JSObject o = new JSObject();
                        o.put("name", name);
                        o.put("done", have);
                        o.put("total", total);
                        notifyListeners("area", o);
                    }
                }
            }
            if (have != total) throw new IOException("short");
            String bad = Router.check(part);
            if (bad != null) {
                part.delete();
                throw new IOException(bad);
            }
            if (!part.renameTo(whole)) throw new IOException("rename");
            whole.setLastModified(c.getLastModified());
            stamp.delete();
        } finally {
            c.disconnect();
        }
    }

    /** A time as HTTP writes it */
    private static String day(long ms) {
        java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("EEE, dd MMM yyyy HH:mm:ss 'GMT'", java.util.Locale.US);
        f.setTimeZone(java.util.TimeZone.getTimeZone("GMT"));
        return f.format(new java.util.Date(ms));
    }

    /** Ends the fetch. What came so far is kept, to go on from. */
    @PluginMethod
    public void halt(PluginCall call) {
        halt = true;
        call.resolve();
    }

    /** Takes an area off the phone */
    @PluginMethod
    public void drop(PluginCall call) {
        String n = call.getString("name");
        if (!Router.named(n)) { call.reject("name"); return; }
        for (String x : new String[] { ".rd5", ".part", ".stamp" }) new File(areas(), n + x).delete();
        call.resolve();
    }

    /** Finds one way: {pts: [[lat, lon], …], profile: one of NAMES without its ending, set: {word: value}, other: 0 to 3, avoid: [[lat, lon, lat, lon, …], …]}. Gives {json}. */
    @PluginMethod
    public void route(PluginCall call) {
        JSONArray p = call.getArray("pts");
        // Only a name from the list, so that no other file can be asked for
        String asked = call.getString("profile") + ".brf", profile = NAMES.contains(asked) ? asked : "foot.brf";
        JSONObject set = call.getObject("set", new JSObject());
        JSONArray no = call.getArray("avoid", new JSArray());
        int other = Math.max(0, Math.min(3, call.getInt("other", 0)));
        search.execute(() -> {
            try {
                double[][] pts = new double[p.length()][];
                for (int i = 0; i < pts.length; i++) pts[i] = new double[] { p.getJSONArray(i).getDouble(0), p.getJSONArray(i).getDouble(1) };
                double[][] avoid = new double[no.length()][];
                for (int i = 0; i < avoid.length; i++) {
                    JSONArray r = no.getJSONArray(i);
                    avoid[i] = new double[r.length()];
                    for (int k = 0; k < avoid[i].length; k++) avoid[i][k] = r.getDouble(k);
                }
                Map<String, String> words = new HashMap<>();
                for (Iterator<String> k = set.keys(); k.hasNext();) {
                    String w = k.next();
                    words.put(w, set.getString(w));
                }
                int memory = ((ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE)).getMemoryClass();
                JSObject r = new JSObject();
                r.put("json", router.route(areas(), new File(profiles(), profile), words, other, pts, avoid, Math.max(64, Math.min(256, memory / 2)), MOST));
                call.resolve(r);
            } catch (OutOfMemoryError e) {
                call.reject("memory");
            } catch (Exception e) {
                call.reject(String.valueOf(e.getMessage()));
            }
        });
    }

    /** Ends the search that runs */
    @PluginMethod
    public void stop(PluginCall call) {
        router.stop();
        call.resolve();
    }

    /** The app is closed */
    @Override
    protected void handleOnDestroy() {
        halt = true;
        router.stop();
        search.shutdownNow();
        fetch.shutdownNow();
        super.handleOnDestroy();
    }
}
