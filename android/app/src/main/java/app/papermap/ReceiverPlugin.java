package app.papermap;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.Closeable;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

/**
 * An outside GPS receiver, by Bluetooth (the serial port profile) or by the network, whose lines of text go to the page as they come.
 * Nothing is written to the receiver. src/nmea-core.js reads the lines.
 */
@CapacitorPlugin(
    name = "Receiver",
    permissions = {
        @Permission(alias = "bluetooth", strings = { Manifest.permission.BLUETOOTH_CONNECT }),
        @Permission(alias = "local", strings = { "android.permission.ACCESS_LOCAL_NETWORK" })
    }
)
public class ReceiverPlugin extends Plugin {

    /** The name of the serial port in Bluetooth, the same for every device */
    private static final UUID SERIAL = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    /** The line that is open now, or null */
    private volatile Closeable open;
    /** Goes up with every opening and closing, so that an older reader ends and says nothing more */
    private volatile int turn;

    /** Was a permission given? */
    private boolean may(String p) {
        return ContextCompat.checkSelfPermission(getContext(), p) == PackageManager.PERMISSION_GRANTED;
    }

    /** The devices that were paired in Android's settings: {list: [{name, addr}], off: true when Bluetooth is off} */
    @PluginMethod
    public void paired(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 31 && !may(Manifest.permission.BLUETOOTH_CONNECT)) requestPermissionForAlias("bluetooth", call, "answeredPaired");
        else list(call);
    }

    /** The user answered about Bluetooth */
    @PermissionCallback
    private void answeredPaired(PluginCall call) {
        if (may(Manifest.permission.BLUETOOTH_CONNECT)) list(call);
        else call.reject("permission");
    }

    /** Gives the paired devices */
    @SuppressLint("MissingPermission")
    private void list(PluginCall call) {
        BluetoothManager m = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        BluetoothAdapter a = m == null ? null : m.getAdapter();
        JSObject r = new JSObject();
        JSArray l = new JSArray();
        r.put("off", a == null || !a.isEnabled());
        if (a != null && a.isEnabled()) {
            for (BluetoothDevice d : a.getBondedDevices()) {
                JSObject o = new JSObject();
                o.put("name", d.getName() == null ? d.getAddress() : d.getName());
                o.put("addr", d.getAddress());
                l.put(o);
            }
        }
        r.put("list", l);
        call.resolve(r);
    }

    /** Opens a receiver: {addr} of a paired device, or {host, port} in the network */
    @PluginMethod
    public void open(PluginCall call) {
        boolean net = call.getString("host") != null;
        // From Android 17 on an app may speak to devices of its own network only when it is allowed to
        if (net && Build.VERSION.SDK_INT >= 37 && !may("android.permission.ACCESS_LOCAL_NETWORK")) requestPermissionForAlias("local", call, "answeredOpen");
        else if (!net && Build.VERSION.SDK_INT >= 31 && !may(Manifest.permission.BLUETOOTH_CONNECT)) requestPermissionForAlias("bluetooth", call, "answeredOpen");
        else begin(call);
    }

    /** The user answered. Without the permission the connection fails and says so. */
    @PermissionCallback
    private void answeredOpen(PluginCall call) {
        begin(call);
    }

    /** Connects on a thread of its own and reads until it is closed or breaks off */
    @SuppressLint("MissingPermission")
    private void begin(PluginCall call) {
        shut();
        int mine = ++turn;
        String addr = call.getString("addr"), host = call.getString("host");
        int port = call.getInt("port", 0);
        new Thread(() -> {
            boolean told = false;
            try {
                InputStream in;
                if (host != null) {
                    Socket s = new Socket();
                    open = s;
                    s.connect(new InetSocketAddress(host, port), 10000);
                    in = s.getInputStream();
                } else {
                    BluetoothManager m = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
                    BluetoothSocket s = m.getAdapter().getRemoteDevice(addr).createRfcommSocketToServiceRecord(SERIAL);
                    open = s;
                    s.connect();
                    in = s.getInputStream();
                }
                if (mine != turn) return;
                told = true;
                call.resolve();
                byte[] b = new byte[4096];
                for (int n; mine == turn && (n = in.read(b)) > 0;) {
                    JSObject o = new JSObject();
                    o.put("text", new String(b, 0, n, StandardCharsets.ISO_8859_1));
                    notifyListeners("text", o);
                    // Gathers what comes within a fifth of a second, so that the page is not called for every few letters
                    Thread.sleep(200);
                }
                end(mine, "ended");
            } catch (InterruptedException e) {
                end(mine, "ended");
            } catch (IOException | RuntimeException e) {
                if (!told) call.reject(String.valueOf(e.getMessage()));
                end(mine, String.valueOf(e.getMessage()));
            }
        }, "receiver").start();
    }

    /** Tells the page that the line is over, unless it closed it itself */
    private void end(int mine, String why) {
        if (mine != turn) return;
        shut();
        JSObject o = new JSObject();
        o.put("why", why);
        notifyListeners("end", o);
    }

    /** Closes what is open; the reader then ends by itself */
    private void shut() {
        Closeable c = open;
        open = null;
        if (c != null) {
            try {
                c.close();
            } catch (IOException e) {
                android.util.Log.w("ReceiverPlugin", "not closed: " + e.getMessage());
            }
        }
    }

    /** Lets the receiver go */
    @PluginMethod
    public void close(PluginCall call) {
        turn++;
        shut();
        call.resolve();
    }

    /** The app closes */
    @Override
    protected void handleOnDestroy() {
        turn++;
        shut();
    }
}
