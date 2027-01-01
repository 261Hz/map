package app.papermap;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.Settings;
import android.telephony.TelephonyManager;
import android.view.WindowManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

/** What the page needs of the phone besides its sensors: the country of its network, writing a file to be shared, and the last crash. */
@CapacitorPlugin(name = "Apps")
public class AppsPlugin extends Plugin {

    /** The page that a notification asked for, until the web page takes it. */
    static volatile String page = null;

    /** The country of the cell network the phone is on ("us"), or empty without one. It needs no permission, and it is known where GPS is not. */
    @PluginMethod
    public void phone(PluginCall call) {
        TelephonyManager m = (TelephonyManager) getContext().getSystemService(Context.TELEPHONY_SERVICE);
        String net = m == null ? null : m.getNetworkCountryIso();
        JSObject r = new JSObject();
        r.put("net", net == null ? "" : net);
        call.resolve(r);
    }

    /** Keeps the screen lit while this app is in front, or leaves it to the phone again. It needs no permission, and Android lets go by itself when the app is left. */
    @PluginMethod
    public void keepScreen(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }

    /** Opens this app's own page in Android's settings, where its permissions are */
    @PluginMethod
    public void settings(PluginCall call) {
        getContext().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getContext().getPackageName(), null)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        call.resolve();
    }

    /** Gives the page that a notification asked for, once. */
    @PluginMethod
    public void launchPage(PluginCall call) {
        JSObject r = new JSObject();
        r.put("page", page == null ? "" : page);
        page = null;
        call.resolve(r);
    }

    /**
     * Writes text into a file and answers with its address, so that a track can be shared as a file and not as pages of text.
     * The file lies in the cache, which Android empties by itself; the folder is cleared before each new one.
     */
    @PluginMethod
    public void writeFile(PluginCall call) {
        String text = call.getString("text");
        // Only the last part of the name, so that no name can lead out of the folder
        String name = new File(call.getString("name", "map.txt")).getName();
        if (text == null) {
            call.reject("no text");
            return;
        }
        // Off the main thread: a long track is some megabytes
        new Thread(() -> {
            try {
                File dir = new File(getContext().getCacheDir(), "shared");
                File[] old = dir.listFiles();
                if (old != null) for (File f : old) if (!f.delete()) android.util.Log.w("AppsPlugin", "kept " + f.getName());
                if (!dir.isDirectory() && !dir.mkdirs()) throw new java.io.IOException("no folder");
                File out = new File(dir, name);
                try (FileOutputStream w = new FileOutputStream(out)) {
                    w.write(text.getBytes(StandardCharsets.UTF_8));
                }
                JSObject r = new JSObject();
                r.put("uri", Uri.fromFile(out).toString());
                call.resolve(r);
            } catch (Exception e) {
                call.reject("not written: " + e.getMessage());
            }
        }).start();
    }

    /** Opens Android's own printing with the page as it stands; its rules for print (map.css) leave only the sheet of paper. There it can also be kept as a PDF. */
    @PluginMethod
    public void print(PluginCall call) {
        // The app's own context cannot print: Android asks for a screen
        PrintManager m = getActivity() == null ? null : (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
        if (m == null) {
            call.reject("no printing");
            return;
        }
        String name = call.getString("name", "Map");
        getActivity().runOnUiThread(() -> {
            try {
                m.print(name, getBridge().getWebView().createPrintDocumentAdapter(name), new PrintAttributes.Builder().build());
                call.resolve();
            } catch (Exception e) {
                call.reject("not printed: " + e.getMessage());
            }
        });
    }

    /** The last crash of the Android side, for the page Diagnostics. Empty when there was none. */
    @PluginMethod
    public void crash(PluginCall call) {
        JSObject r = new JSObject();
        r.put("last", Crash.last(getContext()));
        call.resolve(r);
    }
}
