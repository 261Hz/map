package app.papermap;

import android.content.Context;
import android.content.pm.PackageManager;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.util.Base64;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.IOException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.util.Arrays;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Small packets to all phones on the same Wi-Fi or hotspot, and from them. What is in them is closed by the page (src/team-core.js); here they are only carried.
 * Nothing leaves the local network, and it is open only between start and stop.
 */
@CapacitorPlugin(name = "Team", permissions = { @Permission(alias = "local", strings = { "android.permission.ACCESS_LOCAL_NETWORK" }) })
public class TeamPlugin extends Plugin {

    /** The port on which the phones of a group meet */
    private static final int PORT = 47474;
    /** The open socket, or null */
    private volatile DatagramSocket socket;
    /** Without it Android's Wi-Fi drops packets that are meant for all */
    private WifiManager.MulticastLock lock;
    /** Sends one after the other, off the main thread */
    private final ExecutorService out = Executors.newSingleThreadExecutor();

    /** Opens the port. From Android 17 on the user is asked whether the app may speak to devices near by. */
    @PluginMethod
    public void start(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 37 && ContextCompat.checkSelfPermission(getContext(), "android.permission.ACCESS_LOCAL_NETWORK") != PackageManager.PERMISSION_GRANTED) requestPermissionForAlias("local", call, "answered");
        else begin(call);
    }

    /** The user answered */
    @PermissionCallback
    private void answered(PluginCall call) {
        if (ContextCompat.checkSelfPermission(getContext(), "android.permission.ACCESS_LOCAL_NETWORK") == PackageManager.PERMISSION_GRANTED) begin(call);
        else call.reject("permission");
    }

    /** Listens on a thread of its own */
    private void begin(PluginCall call) {
        shut();
        try {
            DatagramSocket s = new DatagramSocket(null);
            s.setReuseAddress(true);
            s.setBroadcast(true);
            s.bind(new InetSocketAddress(PORT));
            socket = s;
            WifiManager w = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (w != null) {
                lock = w.createMulticastLock("paper-map-team");
                lock.setReferenceCounted(false);
                lock.acquire();
            }
            new Thread(() -> listen(s), "team").start();
            call.resolve();
        } catch (IOException | RuntimeException e) {
            shut();
            call.reject(String.valueOf(e.getMessage()));
        }
    }

    /** Gives every packet that begins with our four signs to the page */
    private void listen(DatagramSocket s) {
        byte[] b = new byte[1500];
        while (!s.isClosed()) {
            try {
                DatagramPacket p = new DatagramPacket(b, b.length);
                s.receive(p);
                int n = p.getLength();
                if (n < 33 || n > 1400 || b[0] != 0x50 || b[1] != 0x4d || b[2] != 0x30 || b[3] != 0x31) continue;
                JSObject o = new JSObject();
                o.put("data", Base64.encodeToString(Arrays.copyOf(b, n), Base64.NO_WRAP));
                notifyListeners("packet", o);
            } catch (IOException e) {
                if (!s.isClosed()) android.util.Log.w("TeamPlugin", "not heard: " + e.getMessage());
                else return;
            }
        }
    }

    /** Sends one packet into every network the phone is in, its own hotspot too. Gives {to}: into how many. */
    @PluginMethod
    public void send(PluginCall call) {
        DatagramSocket s = socket;
        String data = call.getString("data");
        if (s == null || data == null) {
            call.reject("not open");
            return;
        }
        out.execute(() -> {
            int to = 0;
            String why = "";
            try {
                byte[] b = Base64.decode(data, Base64.NO_WRAP);
                for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                    if (!n.isUp() || n.isLoopback()) continue;
                    for (InterfaceAddress a : n.getInterfaceAddresses()) {
                        InetAddress all = a.getBroadcast();
                        // Cell networks and tunnels have no address for all, and so are left out
                        if (all == null) continue;
                        try {
                            s.send(new DatagramPacket(b, b.length, all, PORT));
                            to++;
                        } catch (IOException e) {
                            why = String.valueOf(e.getMessage());
                        }
                    }
                }
            } catch (IOException | IllegalArgumentException e) {
                why = String.valueOf(e.getMessage());
            }
            JSObject r = new JSObject();
            r.put("to", to);
            r.put("why", why);
            call.resolve(r);
        });
    }

    /** Closes the port and lets Android's Wi-Fi rest again */
    private void shut() {
        DatagramSocket s = socket;
        socket = null;
        if (s != null) s.close();
        if (lock != null && lock.isHeld()) lock.release();
        lock = null;
    }

    /** Ends the sharing */
    @PluginMethod
    public void stop(PluginCall call) {
        // After the packets that wait, so that the farewell is still sent
        out.execute(() -> {
            shut();
            call.resolve();
        });
    }

    /** The app closes */
    @Override
    protected void handleOnDestroy() {
        shut();
        out.shutdown();
    }
}
