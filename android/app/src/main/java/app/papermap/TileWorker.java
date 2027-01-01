package app.papermap;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Data;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Downloads one USGS tile into app-specific storage. WorkManager resumes unfinished work.
 * Docs: https://developer.android.com/develop/background-work/background-tasks/persistent
 * USGS tiles: https://basemap.nationalmap.gov — public domain, The National Map.
 */
public class TileWorker extends Worker {
    /** Android makes one of these for each picture */
    public TileWorker(@NonNull Context c, @NonNull WorkerParameters p) {
        super(c, p);
    }

    /** The folder of the saved pictures */
    static File root(Context c) {
        File f = new File(c.getFilesDir(), "topo");
        if (!f.isDirectory()) f.mkdirs();
        return f;
    }

    /** The file of one picture */
    static File tileFile(Context c, String layer, int z, int x, int y) {
        File d = new File(root(c), layer + "/" + z + "/" + x);
        if (!d.isDirectory()) d.mkdirs();
        return new File(d, y + ".tile");
    }

    /** Fetches it. A busy server or a lost signal means "try again later", and a picture that is there already is not fetched again. It is written under another name first, so that half a picture is never taken for a whole one. */
    @NonNull
    @Override
    public Result doWork() {
        String url = getInputData().getString("url");
        String layer = getInputData().getString("layer");
        int z = getInputData().getInt("z", 0), x = getInputData().getInt("x", 0), y = getInputData().getInt("y", 0);
        if (url == null || layer == null) return Result.failure();
        File out = tileFile(getApplicationContext(), layer, z, x, y);
        if (out.isFile() && out.length() > 0) return Result.success();
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(url).openConnection();
            conn.setConnectTimeout(20000);
            conn.setReadTimeout(30000);
            conn.setRequestProperty("User-Agent", "MapApp/1.0 (offline topo; USGS The National Map)");
            int code = conn.getResponseCode();
            if (code == 429 || code >= 500) return Result.retry();
            if (code != 200) return Result.failure();
            File tmp = new File(out.getAbsolutePath() + ".part");
            try (InputStream in = conn.getInputStream(); FileOutputStream fo = new FileOutputStream(tmp)) {
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) fo.write(buf, 0, n);
            }
            if (!tmp.renameTo(out)) return Result.retry();
            return Result.success(new Data.Builder().putLong("bytes", out.length()).build());
        } catch (Exception e) {
            return Result.retry();
        } finally {
            if (conn != null) conn.disconnect();
        }
    }
}
