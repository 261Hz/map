package app.papermap;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.pm.PackageManager;
import android.location.GnssClock;
import android.location.GnssMeasurement;
import android.location.GnssMeasurementRequest;
import android.location.GnssMeasurementsEvent;
import android.location.GnssNavigationMessage;
import android.location.GnssStatus;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

/**
 * Raw GNSS while precise tracking is on. Unregistered on stop or pause.
 * Reference for the measurement fields: Android GnssMeasurement and google/gps-measurement-tools (Apache-2.0).
 * Docs: https://developer.android.com/reference/android/location/GnssMeasurementsEvent
 * Docs: https://developer.android.com/reference/android/location/GnssMeasurement
 * Dual-frequency and AccumulatedDeltaRange are reported when the phone supplies them.
 */
@CapacitorPlugin(name = "TravelGnss")
public class TravelGnssPlugin extends Plugin {
    private final Handler main = new Handler(Looper.getMainLooper());
    private GnssMeasurementsEvent.Callback meas;
    private GnssStatus.Callback sats;
    private GnssNavigationMessage.Callback nav;
    /** One for each source of positions that this phone has */
    private final List<LocationListener> sources = new ArrayList<>();

    /** Android's service of positions */
    private LocationManager lm() {
        return (LocationManager) getContext().getSystemService(android.content.Context.LOCATION_SERVICE);
    }

    /** Bytes as letters and digits, two for each */
    private static String hex(byte[] b) {
        StringBuilder s = new StringBuilder(b.length * 2);
        for (byte x : b) s.append(Character.forDigit((x >> 4) & 15, 16)).append(Character.forDigit(x & 15, 16));
        return s.toString();
    }

    private static final long SECOND = 1_000_000_000L, DAY = 86_400L * SECOND, WEEK = 7 * DAY;
    private static final double LIGHT_M_PER_NS = 0.299792458;

    /**
     * The measured distance to a satellite in meters: how long its signal was on the way, times the speed of light. NaN when the phone did not read the whole time of sending.
     * The time of receiving is by the phone's own clock as it has set itself by the satellites, so a small error that is the same for all of them stays in it.
     * Each system counts its time in its own way: GPS, Galileo and QZSS from the start of the week; BeiDou 14 seconds behind; GLONASS from midnight in Moscow, with leap seconds.
     * As in Google's gps-measurement-tools and the GSA white paper "Using GNSS raw measurements on Android devices" (2017). Whole nanoseconds, since the numbers are too long for a double.
     */
    private static double range(GnssClock k, GnssMeasurement g) {
        if (!k.hasFullBiasNanos()) return Double.NaN;
        long got = k.getTimeNanos() + Math.round(g.getTimeOffsetNanos()) - k.getFullBiasNanos() - (k.hasBiasNanos() ? Math.round(k.getBiasNanos()) : 0);
        int system = g.getConstellationType(), state = g.getState();
        boolean week = (state & (GnssMeasurement.STATE_TOW_DECODED | GnssMeasurement.STATE_TOW_KNOWN)) != 0;
        long turn = WEEK;
        if (system == GnssStatus.CONSTELLATION_GLONASS) {
            if ((state & (GnssMeasurement.STATE_GLO_TOD_DECODED | GnssMeasurement.STATE_GLO_TOD_KNOWN)) == 0 || !k.hasLeapSecond()) return Double.NaN;
            turn = DAY;
            got += 3 * 3600 * SECOND - k.getLeapSecond() * SECOND;
        } else if (!week) return Double.NaN;
        else if (system == GnssStatus.CONSTELLATION_BEIDOU) got -= 14 * SECOND;
        else if (system != GnssStatus.CONSTELLATION_GPS && system != GnssStatus.CONSTELLATION_GALILEO && system != GnssStatus.CONSTELLATION_QZSS) return Double.NaN;
        long way = Math.floorMod(got, turn) - g.getReceivedSvTimeNanos();
        if (way < -turn / 2) way += turn; // the week or the day turned while the signal was on its way
        double m = way * LIGHT_M_PER_NS;
        return m > 1.8e7 && m < 4.5e7 ? m : Double.NaN; // no satellite of these systems is nearer or farther than that
    }

    /** Starts listening. The page is told of four things: "source", where each of Android's own sources puts the phone; "meas", what was measured of each satellite; "sats", where each stands and whether it is used; "nav", what they send about themselves. */
    @SuppressLint("MissingPermission")
    @PluginMethod
    public void start(PluginCall call) {
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            call.reject("precise location not allowed");
            return;
        }
        main.post(() -> {
            stopNow();
            LocationManager m = lm();
            if (m == null) {
                call.reject("no location manager");
                return;
            }
            meas = new GnssMeasurementsEvent.Callback() {
                @Override
                public void onGnssMeasurementsReceived(@NonNull GnssMeasurementsEvent e) {
                    JSArray list = new JSArray();
                    Collection<GnssMeasurement> ms = e.getMeasurements();
                    double sum = 0;
                    int n = 0, dual = 0;
                    for (GnssMeasurement g : ms) {
                        JSObject o = new JSObject();
                        o.put("c", g.getConstellationType());
                        o.put("id", g.getSvid());
                        o.put("cn0", g.getCn0DbHz());
                        o.put("rate", g.getPseudorangeRateMetersPerSecond());
                        o.put("rateUnc", g.getPseudorangeRateUncertaintyMetersPerSecond());
                        o.put("state", g.getState());
                        o.put("adrState", g.getAccumulatedDeltaRangeState());
                        o.put("adr", g.getAccumulatedDeltaRangeMeters());
                        o.put("adrUnc", g.getAccumulatedDeltaRangeUncertaintyMeters());
                        if (g.hasCarrierFrequencyHz()) {
                            o.put("mhz", g.getCarrierFrequencyHz() / 1e6);
                            if (g.getCarrierFrequencyHz() < 1.3e9) dual++;
                        }
                        if (Build.VERSION.SDK_INT >= 29 && g.hasCodeType()) o.put("code", g.getCodeType());
                        if (Build.VERSION.SDK_INT >= 26 && g.hasAutomaticGainControlLevelDb()) o.put("agc", g.getAutomaticGainControlLevelDb());
                        double range = range(e.getClock(), g);
                        if (!Double.isNaN(range)) {
                            o.put("range", range);
                            o.put("rangeUnc", g.getReceivedSvTimeUncertaintyNanos() * LIGHT_M_PER_NS);
                        }
                        list.put(o);
                        if (g.getCn0DbHz() > 0) { sum += g.getCn0DbHz(); n++; }
                    }
                    JSObject out = new JSObject();
                    out.put("meas", list);
                    out.put("n", ms.size());
                    out.put("cn0", n == 0 ? 0 : sum / n);
                    out.put("l5", dual);
                    JSObject clock = new JSObject();
                    if (e.getClock().hasDriftNanosPerSecond()) clock.put("driftNsS", e.getClock().getDriftNanosPerSecond());
                    // when this was received, in seconds since GPS began: the distances are of use only with it
                    GnssClock k = e.getClock();
                    if (k.hasFullBiasNanos()) clock.put("gps", (k.getTimeNanos() - k.getFullBiasNanos() - (k.hasBiasNanos() ? k.getBiasNanos() : 0)) / 1e9);
                    out.put("clock", clock);
                    notifyListeners("meas", out);
                }
            };
            sats = new GnssStatus.Callback() {
                @Override
                public void onSatelliteStatusChanged(@NonNull GnssStatus s) {
                    JSArray list = new JSArray();
                    for (int i = 0; i < s.getSatelliteCount(); i++) {
                        if (s.getCn0DbHz(i) <= 0f) continue;
                        JSObject o = new JSObject();
                        o.put("c", s.getConstellationType(i));
                        o.put("id", s.getSvid(i));
                        o.put("az", s.getAzimuthDegrees(i));
                        o.put("el", s.getElevationDegrees(i));
                        o.put("cn0", s.getCn0DbHz(i));
                        o.put("used", s.usedInFix(i));
                        o.put("mhz", s.hasCarrierFrequencyHz(i) ? s.getCarrierFrequencyHz(i) / 1e6 : 0);
                        list.put(o);
                    }
                    JSObject out = new JSObject();
                    out.put("sats", list);
                    notifyListeners("sats", out);
                }
            };
            nav = new GnssNavigationMessage.Callback() {
                @Override
                public void onGnssNavigationMessageReceived(@NonNull GnssNavigationMessage message) {
                    JSObject o = new JSObject();
                    o.put("c", message.getType() >> 8);
                    o.put("id", message.getSvid());
                    o.put("type", message.getType());
                    // Galileo's pages go to the page whole, for the check of their signature: src/osnma-core.js
                    if (message.getType() == GnssNavigationMessage.TYPE_GAL_I) {
                        o.put("hex", hex(message.getData()));
                        o.put("at", System.currentTimeMillis());
                    }
                    notifyListeners("nav", o);
                }
            };
            try {
                if (Build.VERSION.SDK_INT >= 31) {
                    m.registerGnssMeasurementsCallback(new GnssMeasurementRequest.Builder().setFullTracking(true).build(), main::post, meas);
                } else {
                    m.registerGnssMeasurementsCallback(meas, main);
                }
                m.registerGnssStatusCallback(sats, main);
                m.registerGnssNavigationMessageCallback(nav, main);
                listenToSources(m);
                JSObject ret = new JSObject();
                ret.put("ok", true);
                ret.put("adr", true);
                call.resolve(ret);
            } catch (Exception e) {
                stopNow();
                call.reject("start: " + e.getMessage());
            }
        });
    }

    /**
     * Android's three sources, each asked by itself, so that they can be laid beside one another: "gps" is the satellites alone,
     * "network" is Wi-Fi and cell towers, "fused" is Android's own blend of everything. Each gives its own error (68 of 100 times).
     */
    @SuppressLint("MissingPermission")
    private void listenToSources(LocationManager m) {
        for (String name : new String[] {"gps", "network", "fused"}) {
            if (!m.getAllProviders().contains(name)) continue;
            LocationListener l = new LocationListener() {
                @Override
                @SuppressWarnings("deprecation") // isFromMockProvider, for Android before 12
                public void onLocationChanged(@NonNull Location p) {
                    JSObject o = new JSObject();
                    o.put("k", name);
                    o.put("lat", p.getLatitude());
                    o.put("lon", p.getLongitude());
                    o.put("t", p.getTime());
                    if (p.hasAccuracy()) o.put("acc", p.getAccuracy());
                    // Android marks a position that another app has put in the place of the real one
                    if (Build.VERSION.SDK_INT >= 31 ? p.isMock() : p.isFromMockProvider()) o.put("mock", true);
                    notifyListeners("source", o);
                }

                // Android before 11 calls these three, and stops the app when they are missing
                @Override
                public void onProviderEnabled(@NonNull String provider) {}

                @Override
                public void onProviderDisabled(@NonNull String provider) {}

                @Override
                @SuppressWarnings("deprecation")
                public void onStatusChanged(String provider, int status, android.os.Bundle extras) {}
            };
            try {
                m.requestLocationUpdates(name, name.equals("network") ? 5000 : 1000, 0, l, Looper.getMainLooper());
                sources.add(l);
            } catch (Exception e) { /* this source is not to be had now; the others are still listened to */ }
        }
    }

    /** Stops listening */
    @PluginMethod
    public void stop(PluginCall call) {
        main.post(() -> {
            stopNow();
            call.resolve();
        });
    }

    /** Lets go of whatever was started */
    private void stopNow() {
        LocationManager m = lm();
        if (m != null) {
            if (meas != null) m.unregisterGnssMeasurementsCallback(meas);
            if (sats != null) m.unregisterGnssStatusCallback(sats);
            if (nav != null) m.unregisterGnssNavigationMessageCallback(nav);
            for (LocationListener l : sources) m.removeUpdates(l);
        }
        meas = null;
        sats = null;
        nav = null;
        sources.clear();
    }

    /** The app went to the back */
    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        stopNow();
    }

    /** It is closed */
    @Override
    protected void handleOnDestroy() {
        stopNow();
        super.handleOnDestroy();
    }
}
