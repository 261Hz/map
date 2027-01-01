package app.papermap;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothManager;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanRecord;
import android.bluetooth.le.ScanSettings;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.net.wifi.ScanResult;
import android.net.wifi.WifiManager;
import android.net.wifi.rtt.RangingRequest;
import android.net.wifi.rtt.RangingResult;
import android.net.wifi.rtt.RangingResultCallback;
import android.net.wifi.rtt.ResponderLocation;
import android.net.wifi.rtt.WifiRttManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.telephony.CellIdentityGsm;
import android.telephony.CellIdentityLte;
import android.telephony.CellIdentityNr;
import android.telephony.CellIdentityWcdma;
import android.telephony.CellInfo;
import android.telephony.CellInfoGsm;
import android.telephony.CellInfoLte;
import android.telephony.CellInfoNr;
import android.telephony.CellInfoWcdma;
import android.telephony.TelephonyManager;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Wi-Fi access points, Bluetooth senders and cell sites that the phone hears, with their distance where the phone can measure one.
 * Listens only between start and stop, and only while the app is in front. Nothing is kept or sent.
 * Wi-Fi distance: round-trip time (802.11mc and az), https://developer.android.com/develop/connectivity/wifi/wifi-rtt
 * Cell distance: the timing advance of the site in use, 2G and 4G. For 5G Android's own pages disagree on the unit, so it is not given.
 * Looks for Wi-Fi: four in two minutes, https://developer.android.com/develop/connectivity/wifi/wifi-scan
 */
@CapacitorPlugin(
    name = "Signals",
    permissions = {
        @Permission(strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }, alias = "location"),
        @Permission(strings = { Manifest.permission.NEARBY_WIFI_DEVICES }, alias = "nearby"),
        @Permission(strings = { Manifest.permission.BLUETOOTH_SCAN }, alias = "bluetooth")
    }
)
public class SignalsPlugin extends Plugin {

    /** Between two looks for Wi-Fi, so that Android does not refuse them */
    private static final long LOOK = 31000;
    private static final long LOOK_OFTEN = 4000;
    /** Between two measurements of distance */
    private static final long RANGE = 2000;
    /** Between two questions about the cells */
    private static final long CELLS = 5000;
    /** Between two tellings of the Bluetooth heard */
    private static final long NEAR = 3000;
    private static final long QUICK = 1000;

    /** Everything runs on the main thread */
    private final Handler h = new Handler(Looper.getMainLooper());
    /** The user wants it; kept while the app is in the back */
    private boolean wanted = false;
    /** It runs now */
    private boolean on = false;
    /** The access points that can measure distance, from the last look */
    private final List<ScanResult> able = new ArrayList<>();
    /** A measurement is under way */
    private boolean ranging = false;

    /** Whether the user allowed something */
    private boolean may(String p) {
        return ContextCompat.checkSelfPermission(getContext(), p) == PackageManager.PERMISSION_GRANTED;
    }

    /** From Android 13 on, distances need a permission of their own */
    private boolean mayRange() {
        return Build.VERSION.SDK_INT < 33 || may(Manifest.permission.NEARBY_WIFI_DEVICES);
    }

    /** From Android 12 on, listening to Bluetooth needs a permission of its own */
    private boolean mayBluetooth() {
        return Build.VERSION.SDK_INT < 31 || may(Manifest.permission.BLUETOOTH_SCAN);
    }

    /** The phone's Bluetooth, or null when it has none or it is off */
    private BluetoothLeScanner bluetooth() {
        BluetoothManager m = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        BluetoothAdapter a = m == null ? null : m.getAdapter();
        return a == null || !a.isEnabled() ? null : a.getBluetoothLeScanner();
    }

    /** What the phone has and what was allowed */
    private JSObject state() {
        PackageManager p = getContext().getPackageManager();
        WifiManager w = wifi();
        JSObject o = new JSObject();
        o.put("location", may(Manifest.permission.ACCESS_FINE_LOCATION));
        o.put("nearby", mayRange());
        o.put("bt", mayBluetooth() && bluetooth() != null);
        o.put("wifi", w != null && (w.isWifiEnabled() || w.isScanAlwaysAvailable()));
        o.put("rtt", Build.VERSION.SDK_INT >= 28 && p.hasSystemFeature(PackageManager.FEATURE_WIFI_RTT));
        o.put("cell", p.hasSystemFeature(PackageManager.FEATURE_TELEPHONY));
        return o;
    }

    /** Android's Wi-Fi */
    private WifiManager wifi() {
        return (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
    }

    /** Begins. Asks for what was not allowed yet. */
    @PluginMethod
    public void start(PluginCall call) {
        if (!may(Manifest.permission.ACCESS_FINE_LOCATION)) requestPermissionForAlias("location", call, "answered");
        else if (!mayRange()) requestPermissionForAlias("nearby", call, "answeredNearby");
        else askBluetooth(call);
    }

    /** The user answered about the place; the distances are asked for next */
    @PermissionCallback
    private void answered(PluginCall call) {
        if (may(Manifest.permission.ACCESS_FINE_LOCATION) && !mayRange()) requestPermissionForAlias("nearby", call, "answeredNearby");
        else askBluetooth(call);
    }

    /** The user answered about the distances; without them the strength is still told */
    @PermissionCallback
    private void answeredNearby(PluginCall call) {
        askBluetooth(call);
    }

    /** Asks for Bluetooth, once the place is allowed */
    private void askBluetooth(PluginCall call) {
        if (may(Manifest.permission.ACCESS_FINE_LOCATION) && !mayBluetooth()) requestPermissionForAlias("bluetooth", call, "answeredBluetooth");
        else begin(call);
    }

    /** The user answered about Bluetooth; without it the rest is still told */
    @PermissionCallback
    private void answeredBluetooth(PluginCall call) {
        begin(call);
    }

    /** Runs, when the place was allowed */
    private void begin(PluginCall call) {
        wanted = may(Manifest.permission.ACCESS_FINE_LOCATION);
        if (wanted) run();
        call.resolve(state());
    }

    /** Ends */
    @PluginMethod
    public void stop(PluginCall call) {
        wanted = false;
        rest();
        call.resolve();
    }

    /** Hears that a look has ended, ours or that of another app */
    private final BroadcastReceiver looked = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            tellWifi();
        }
    };

    /** The three rounds */
    private final Runnable look = new Runnable() {
        @Override
        @SuppressWarnings("deprecation") // the only way to ask for a look; Android has named no other
        public void run() {
            try { wifi().startScan(); } catch (Exception ignored) { /* the last look is used */ }
            h.postDelayed(this, quick && !held() ? LOOK_OFTEN : LOOK);
        }
    };
    private final Runnable range = new Runnable() {
        @Override
        public void run() {
            measure();
            h.postDelayed(this, RANGE);
        }
    };
    private final Runnable cells = new Runnable() {
        @Override
        public void run() {
            askCells();
            h.postDelayed(this, CELLS);
        }
    };

    /** The Bluetooth senders heard since the last telling, the latest of each */
    private final Map<String, JSObject> near = new HashMap<>();
    /** Sum and count of the strengths since the last telling */
    private final Map<String, double[]> mean = new HashMap<>();
    /** Whether a sheet is open that follows who comes and goes: then every second, and the receiver listens all the time, which costs battery */
    private boolean quick = false;
    /** The listening that runs, so that the same one is ended */
    private BluetoothLeScanner ears = null;
    private final ScanCallback hears = new ScanCallback() {
        @Override
        public void onScanResult(int kind, android.bluetooth.le.ScanResult q) {
            JSObject o = sender(q);
            // a drone says who it is and where it is in turns: each kind is kept, or one would wipe out the other
            String d = o.getString("rid", "");
            String key = o.getString("id") + (d.length() > 5 ? "/" + d.charAt(4) : "");
            // the mean of all that came since the last telling: one reading alone wanders by several dB
            double[] m = mean.get(key);
            if (m == null) mean.put(key, m = new double[2]);
            m[0] += q.getRssi();
            m[1]++;
            o.put("mean", m[0] / m[1]);
            o.put("n", (int) m[1]);
            near.put(key, o);
        }
    };
    private final Runnable tellNear = new Runnable() {
        @Override
        public void run() {
            if (!near.isEmpty()) {
                JSArray l = new JSArray();
                for (JSObject o : near.values()) l.put(o);
                near.clear();
                mean.clear();
                JSObject r = new JSObject();
                r.put("list", l);
                notifyListeners("bt", r);
            }
            h.postDelayed(this, quick ? QUICK : NEAR);
        }
    };

    /**
     * One Bluetooth sender. A beacon is known by the number it sends, which stays the same, and tells how strong it is a meter away (iBeacon) or where it starts (Eddystone).
     * Of the rest the address is given; most of them change it, so only a public address counts as staying, and Android tells that from version 15 on.
     */
    private static JSObject sender(android.bluetooth.le.ScanResult q) {
        JSObject o = new JSObject();
        ScanRecord r = q.getScanRecord();
        String id = q.getDevice().getAddress();
        boolean fixed = Build.VERSION.SDK_INT >= 35 && q.getDevice().getAddressType() == android.bluetooth.BluetoothDevice.ADDRESS_TYPE_PUBLIC;
        if (r != null) {
            byte[] a = r.getManufacturerSpecificData(0x004C);
            if (a != null && a.length >= 23 && a[0] == 0x02 && a[1] == 0x15) {
                id = "ib:" + hex(a, 2, 20);
                fixed = true;
                o.put("one", (int) a[22]);
                o.put("beacon", "iBeacon");
            }
            byte[] e = r.getServiceData(android.os.ParcelUuid.fromString("0000FEAA-0000-1000-8000-00805F9B34FB"));
            if (e != null && e.length >= 18 && e[0] == 0x00) {
                id = "ed:" + hex(e, 2, 16);
                fixed = true;
                o.put("one", e[1] - 41); // it tells the strength at no distance; 41 dB are lost over the first meter, by Google's description of it
                o.put("beacon", "Eddystone");
            }
            // Remote ID of drones (ASTM F3411): read in near-core.js
            byte[] d = r.getServiceData(android.os.ParcelUuid.fromString("0000FFFA-0000-1000-8000-00805F9B34FB"));
            if (d != null && d.length >= 27) o.put("rid", hex(d, 0, 27));
            // what it says it is (Bluetooth's "appearance", type 0x19 of its message), and the number of the company that made it
            byte[] all = r.getBytes();
            for (int i = 0; all != null && i + 1 < all.length && all[i] != 0; i += (all[i] & 255) + 1)
                if (all[i + 1] == 0x19 && i + 3 < all.length) o.put("look", (all[i + 2] & 255) | (all[i + 3] & 255) << 8);
            android.util.SparseArray<byte[]> by = r.getManufacturerSpecificData();
            if (by != null && by.size() > 0) o.put("co", by.keyAt(0));
            if (r.getDeviceName() != null) o.put("name", r.getDeviceName());
            if (r.getTxPowerLevel() != Integer.MIN_VALUE) o.put("power", r.getTxPowerLevel());
        }
        o.put("id", id);
        o.put("fixed", fixed);
        o.put("dbm", q.getRssi());
        o.put("t", clock(q.getTimestampNanos() / 1000000L));
        return o;
    }

    /** Bytes as letters and digits */
    private static String hex(byte[] b, int from, int n) {
        StringBuilder s = new StringBuilder();
        for (int i = from; i < from + n; i++) s.append(String.format("%02x", b[i]));
        return s.toString();
    }

    /** Begins to listen to Bluetooth, where it is there and allowed */
    @SuppressLint("MissingPermission")
    private void listenNear() {
        if (!mayBluetooth()) return;
        try {
            ears = bluetooth();
            if (ears == null) return;
            ears.startScan(null, new ScanSettings.Builder().setScanMode(quick ? ScanSettings.SCAN_MODE_LOW_LATENCY : ScanSettings.SCAN_MODE_BALANCED).build(), hears);
            h.postDelayed(tellNear, quick ? QUICK : NEAR);
        } catch (Exception e) {
            ears = null;
        }
    }

    /** Ends that */
    @SuppressLint("MissingPermission")
    private void deafNear() {
        h.removeCallbacks(tellNear);
        try { if (ears != null) ears.stopScan(hears); } catch (Exception ignored) { /* Bluetooth was switched off meanwhile */ }
        ears = null;
        near.clear();
        mean.clear();
    }

    /** Whether Android holds Wi-Fi to four looks in two minutes. The user can switch that off in the Developer options */
    private boolean held() {
        WifiManager w = wifi();
        return Build.VERSION.SDK_INT < 30 || w == null || w.isScanThrottleEnabled();
    }

    /** {on}: listen to Bluetooth all the time and tell every second, or as before. Android refuses a sixth beginning within half a minute, so the page does not switch often. */
    @PluginMethod
    public void quick(PluginCall call) {
        boolean want = Boolean.TRUE.equals(call.getBoolean("on", false));
        h.post(() -> {
            if (want != quick) {
                quick = want;
                if (on) {
                    deafNear();
                    listenNear();
                    h.removeCallbacks(look);
                    if (quick && !held()) h.post(look);
                    else h.postDelayed(look, LOOK);
                }
            }
            JSObject r = new JSObject();
            r.put("held", held());
            call.resolve(r);
        });
    }

    /** Begins the rounds */
    private void run() {
        if (on) return;
        on = true;
        ContextCompat.registerReceiver(getContext(), looked, new IntentFilter(WifiManager.SCAN_RESULTS_AVAILABLE_ACTION), ContextCompat.RECEIVER_EXPORTED);
        tellWifi();
        h.post(look);
        h.postDelayed(range, RANGE);
        h.post(cells);
        listenNear();
    }

    /** Ends them */
    private void rest() {
        if (!on) return;
        on = false;
        h.removeCallbacks(look);
        h.removeCallbacks(range);
        h.removeCallbacks(cells);
        deafNear();
        try { getContext().unregisterReceiver(looked); } catch (Exception ignored) { /* was not registered */ }
    }

    /** The time of day of something that was counted from when the phone was switched on */
    private static long clock(long sinceBootMs) {
        return System.currentTimeMillis() - Math.max(0, SystemClock.elapsedRealtime() - sinceBootMs);
    }

    /** Tells the page what Wi-Fi was heard */
    @SuppressLint("MissingPermission")
    @SuppressWarnings("deprecation") // SSID is a plain string on every version of Android
    private void tellWifi() {
        try {
            JSArray l = new JSArray();
            able.clear();
            for (ScanResult q : wifi().getScanResults()) {
                if (q.BSSID == null) continue;
                boolean can = q.is80211mcResponder() || (Build.VERSION.SDK_INT >= 35 && q.is80211azNtbResponder());
                if (can) able.add(q);
                JSObject o = new JSObject();
                o.put("id", q.BSSID);
                o.put("name", q.SSID == null ? "" : q.SSID);
                o.put("dbm", q.level);
                o.put("mhz", q.frequency);
                o.put("can", can);
                o.put("t", clock(q.timestamp / 1000));
                // how many are connected to it, where it says so (802.11, element 11, "BSS Load": two bytes, the lower first)
                if (Build.VERSION.SDK_INT >= 30) {
                    for (ScanResult.InformationElement e : q.getInformationElements()) {
                        if (e.getId() != 11 || e.getBytes().remaining() < 5) continue;
                        java.nio.ByteBuffer b = e.getBytes().duplicate();
                        o.put("busy", (b.get() & 255) | (b.get() & 255) << 8);
                        break;
                    }
                }
                l.put(o);
            }
            JSObject r = new JSObject();
            r.put("list", l);
            notifyListeners("wifi", r);
        } catch (Exception ignored) { /* a permission was taken back; the page shows that nothing comes */ }
    }

    /** Measures the distance to the access points that can */
    @SuppressLint("MissingPermission")
    private void measure() {
        if (Build.VERSION.SDK_INT < 28 || ranging || able.isEmpty() || !mayRange()) return;
        WifiRttManager m = (WifiRttManager) getContext().getSystemService(Context.WIFI_RTT_RANGING_SERVICE);
        if (m == null || !m.isAvailable()) return;
        List<ScanResult> best = new ArrayList<>(able);
        best.sort((a, b) -> b.level - a.level);
        RangingRequest.Builder b = new RangingRequest.Builder();
        for (int i = 0; i < Math.min(best.size(), RangingRequest.getMaxPeers()); i++) b.addAccessPoint(best.get(i));
        ranging = true;
        try {
            m.startRanging(b.build(), ContextCompat.getMainExecutor(getContext()), new RangingResultCallback() {
                @Override
                public void onRangingFailure(int code) {
                    ranging = false;
                }

                @Override
                public void onRangingResults(List<RangingResult> got) {
                    ranging = false;
                    tellRanges(got);
                }
            });
        } catch (Exception e) {
            ranging = false;
        }
    }

    /** Tells the page the distances that came, and the place that an access point says it stands at, if it says one */
    private void tellRanges(List<RangingResult> got) {
        if (Build.VERSION.SDK_INT < 28) return;
        JSArray l = new JSArray();
        for (RangingResult q : got) {
            if (q.getStatus() != RangingResult.STATUS_SUCCESS || q.getMacAddress() == null) continue;
            JSObject o = new JSObject();
            o.put("id", q.getMacAddress().toString());
            o.put("m", q.getDistanceMm() / 1000.0);
            o.put("sd", q.getDistanceStdDevMm() / 1000.0);
            o.put("t", clock(q.getRangingTimestampMillis()));
            if (Build.VERSION.SDK_INT >= 29) {
                ResponderLocation p = q.getUnverifiedResponderLocation();
                if (p != null && p.isLciSubelementValid()) {
                    o.put("lat", p.getLatitude());
                    o.put("lon", p.getLongitude());
                    o.put("unc", Math.max(p.getLatitudeUncertainty(), p.getLongitudeUncertainty()) * 111195);
                }
            }
            l.put(o);
        }
        if (l.length() == 0) return;
        JSObject r = new JSObject();
        r.put("list", l);
        notifyListeners("ranges", r);
    }

    /** Asks for the cells anew; before Android 10 the last ones are given */
    @SuppressLint("MissingPermission")
    private void askCells() {
        TelephonyManager m = (TelephonyManager) getContext().getSystemService(Context.TELEPHONY_SERVICE);
        if (m == null || !may(Manifest.permission.ACCESS_FINE_LOCATION)) return;
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                m.requestCellInfoUpdate(ContextCompat.getMainExecutor(getContext()), new TelephonyManager.CellInfoCallback() {
                    @Override
                    public void onCellInfo(List<CellInfo> l) {
                        tellCells(l);
                    }
                });
            } else {
                tellCells(m.getAllCellInfo());
            }
        } catch (Exception ignored) { /* no radio, or a phone without one */ }
    }

    /** What Android puts where it knows nothing */
    private static boolean known(long v) {
        return v != Integer.MAX_VALUE && v != Long.MAX_VALUE && v >= 0;
    }

    /** The numbers of the country and of the network */
    private static void net(JSObject o, String mcc, String mnc) {
        if (mcc != null) o.put("mcc", mcc);
        if (mnc != null) o.put("mnc", mnc);
    }

    /** Tells the page the cells. `ta` is the timing advance as the network gives it, in its own steps. */
    private void tellCells(List<CellInfo> got) {
        if (got == null || !on) return;
        JSArray l = new JSArray();
        for (CellInfo c : got) {
            JSObject o = new JSObject();
            int dbm = Integer.MAX_VALUE;
            if (c instanceof CellInfoLte) {
                CellIdentityLte i = ((CellInfoLte) c).getCellIdentity();
                dbm = ((CellInfoLte) c).getCellSignalStrength().getDbm();
                int ta = ((CellInfoLte) c).getCellSignalStrength().getTimingAdvance();
                o.put("k", "lte");
                if (known(i.getCi())) o.put("cell", i.getCi());
                if (known(i.getTac())) o.put("lac", i.getTac());
                if (Build.VERSION.SDK_INT >= 28) net(o, i.getMccString(), i.getMncString());
                if (known(i.getPci())) o.put("pci", i.getPci());
                if (known(i.getEarfcn())) o.put("ch", i.getEarfcn());
                if (known(ta)) o.put("ta", ta);
            } else if (c instanceof CellInfoGsm) {
                CellIdentityGsm i = ((CellInfoGsm) c).getCellIdentity();
                dbm = ((CellInfoGsm) c).getCellSignalStrength().getDbm();
                int ta = ((CellInfoGsm) c).getCellSignalStrength().getTimingAdvance();
                o.put("k", "gsm");
                if (known(i.getLac())) o.put("lac", i.getLac());
                if (Build.VERSION.SDK_INT >= 28) net(o, i.getMccString(), i.getMncString());
                if (known(i.getCid())) o.put("cell", i.getCid());
                if (known(i.getArfcn())) o.put("ch", i.getArfcn());
                if (known(ta)) o.put("ta", ta);
            } else if (c instanceof CellInfoWcdma) {
                CellIdentityWcdma i = ((CellInfoWcdma) c).getCellIdentity();
                dbm = ((CellInfoWcdma) c).getCellSignalStrength().getDbm();
                o.put("k", "wcdma");
                if (known(i.getLac())) o.put("lac", i.getLac());
                if (Build.VERSION.SDK_INT >= 28) net(o, i.getMccString(), i.getMncString());
                if (known(i.getCid())) o.put("cell", i.getCid());
                if (known(i.getPsc())) o.put("pci", i.getPsc());
                if (known(i.getUarfcn())) o.put("ch", i.getUarfcn());
            } else if (Build.VERSION.SDK_INT >= 29 && c instanceof CellInfoNr) {
                CellIdentityNr i = (CellIdentityNr) ((CellInfoNr) c).getCellIdentity();
                dbm = ((CellInfoNr) c).getCellSignalStrength().getDbm();
                o.put("k", "nr");
                if (known(i.getNci())) o.put("cell", i.getNci());
                if (known(i.getPci())) o.put("pci", i.getPci());
                if (known(i.getNrarfcn())) o.put("ch", i.getNrarfcn());
            } else {
                continue;
            }
            if (Build.VERSION.SDK_INT >= 28 && c.getCellIdentity() != null && c.getCellIdentity().getOperatorAlphaLong() != null) o.put("name", c.getCellIdentity().getOperatorAlphaLong().toString());
            if (dbm != Integer.MAX_VALUE) o.put("dbm", dbm);
            o.put("used", c.isRegistered());
            o.put("t", clock(Build.VERSION.SDK_INT >= 30 ? c.getTimestampMillis() : c.getTimeStamp() / 1000000L));
            l.put(o);
        }
        JSObject r = new JSObject();
        r.put("list", l);
        notifyListeners("cells", r);
    }

    /** The app went to the back */
    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        rest();
    }

    /** It is in front again */
    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (wanted) run();
    }

    /** It is closed */
    @Override
    protected void handleOnDestroy() {
        rest();
        super.handleOnDestroy();
    }
}
