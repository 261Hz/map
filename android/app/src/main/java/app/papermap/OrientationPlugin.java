package app.papermap;

import android.content.Context;
import android.hardware.GeomagneticField;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.common.ConnectionResult;
import com.google.android.gms.common.GoogleApiAvailability;
import com.google.android.gms.location.DeviceOrientation;
import com.google.android.gms.location.DeviceOrientationListener;
import com.google.android.gms.location.DeviceOrientationRequest;
import com.google.android.gms.location.FusedOrientationProviderClient;
import com.google.android.gms.location.LocationServices;
import java.util.Arrays;

/**
 * Streams 3D device attitude from Google Play services' Fused Orientation Provider (FOP),
 * converting its passive device-to-ENU quaternion [qx, qy, qz, qw] to a 3x3 rotation matrix.
 * Because DeviceOrientation does not report whether magnetic declination was applied, this
 * plugin also listens to raw TYPE_ROTATION_VECTOR (magnetic north) and compares azimuths.
 */
@CapacitorPlugin(name = "Orientation")
public class OrientationPlugin extends Plugin {

    private static final int DIFF_WINDOW = 25;
    private static final int MIN_SAMPLES = 8;
    private static final long RV_MAX_AGE_NS = 120_000_000L; // 120 ms max FOP/RV skew
    private static final long EMIT_MIN_INTERVAL_MS = 15L;   // every reading (they come each 20 ms) goes over the bridge
    private static final long FULL_INTERVAL_MS = 100L;      // telemetry (errors, field, declination check) ten times a second
    private static final float MIN_HORIZ = 0.35f;           // skip axes within ~20 deg of zenith/nadir
    private static final float MAX_SLEW_STEP_DEG = 3.0f;    // skip samples while the phone is turning fast

    private final Handler main = new Handler(Looper.getMainLooper());
    private FusedOrientationProviderClient fopClient;
    private boolean wantsRunning = false;
    private boolean fopActive = false;
    private boolean rvRegistered = false;
    private boolean rvAvailable = false;

    private boolean hasLocation = false;
    private float declDeg = 0f;

    private final float[] fopMat = new float[9];
    private final float[] rvMat = new float[9];
    private final float[] gameMat = new float[9];
    private final float[] oriTmp = new float[3];
    private long rvTimeNs = 0L;
    private long gameTimeNs = 0L;
    private long lastEmitMs = 0L;
    private long lastFullMs = 0L;
    private boolean gameRegistered = false;
    private boolean gameAvailable = false;

    private final float[] diffBuf = new float[DIFF_WINDOW];
    private int diffCount = 0;
    private int diffIdx = 0;
    private float diffMeanDeg = Float.NaN;
    private float lastRvHeadingDeg = Float.NaN;
    private float prevFopAz = Float.NaN;
    private float prevRvAz = Float.NaN;
    private boolean lastUseBackCam = true;
    private String declState = "unknown";

    // The earth's own field here, from the World Magnetic Model that Android carries, and the field the phone feels. Where they differ, metal or a magnet is near and the compass is bent.
    private float expField = Float.NaN;   // microtesla
    private float expDip = Float.NaN;     // degrees below the horizon
    private boolean magRegistered = false;
    private final float[] mag = new float[3];
    private boolean magSeen = false;
    private int magAccuracy = -1;

    /** Google's own reckoning of how the phone is held, made when it is first needed */
    private FusedOrientationProviderClient fop() {
        if (fopClient == null) {
            fopClient = LocationServices.getFusedOrientationProviderClient(getContext());
        }
        return fopClient;
    }

    /** Android's list of sensors */
    private SensorManager sensors() {
        return (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
    }

    /** Does this phone have what that reckoning needs: Google Play services, and the sensors of movement, turning and magnetism? */
    private boolean canRunFop() {
        Context ctx = getContext();
        int gms = GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(ctx);
        if (gms != ConnectionResult.SUCCESS) return false;
        SensorManager sm = sensors();
        return sm != null
            && sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) != null
            && sm.getDefaultSensor(Sensor.TYPE_GYROSCOPE) != null
            && sm.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD) != null;
    }

    /** The place changed: the magnetic field that belongs to it, by Android's World Magnetic Model */
    private void updateDeclination(double lat, double lon, double alt) {
        GeomagneticField g = new GeomagneticField(
            (float) lat,
            (float) lon,
            (float) alt,
            System.currentTimeMillis()
        );
        declDeg = g.getDeclination();
        expField = g.getFieldStrength() / 1000f; // given in nanotesla
        expDip = g.getInclination();
        hasLocation = true;
        resetDeclCheck();
    }

    /** Forgets what was found so far about true and magnetic north */
    private void resetDeclCheck() {
        diffCount = 0;
        diffIdx = 0;
        diffMeanDeg = Float.NaN;
        prevFopAz = Float.NaN;
        prevRvAz = Float.NaN;
        lastUseBackCam = true;
        declState = "unknown";
    }

    /** An angle brought between -180 and 180 degrees */
    private static float wrap180(float d) {
        float x = ((d + 540f) % 360f);
        if (x < 0f) x += 360f;
        return x - 180f;
    }

    /** An angle brought between 0 and 360 degrees */
    private static float wrap360(float d) {
        float x = d % 360f;
        return x < 0f ? x + 360f : x;
    }

    /**
     * Azimuth (clockwise from north, degrees) of the device axis (-z back camera or +y top)
     * with the larger horizontal projection, avoiding gimbal lock both upright and flat.
     */
    private static float bestAxisAzimuth(float[] r, boolean useBackCam) {
        float e = useBackCam ? -r[2] : r[1];
        float n = useBackCam ? -r[5] : r[4];
        if (Math.hypot(e, n) < MIN_HORIZ) return Float.NaN;
        return wrap360((float) Math.toDegrees(Math.atan2(e, n)));
    }

    /** Compares the two compasses at one moment. If they differ by the declination, Google's is from true north; if they agree, it is from magnetic north. The mean of up to 25 moments decides. */
    private void recordDeclSample(float[] fopR, float[] rvR) {
        if (!hasLocation || !Float.isFinite(declDeg)) return;
        double yh = Math.hypot(fopR[1], fopR[4]);
        double zh = Math.hypot(-fopR[2], -fopR[5]);
        boolean useBackCam = lastUseBackCam ? (yh <= zh + 0.08) : (zh > yh + 0.08);
        if (useBackCam != lastUseBackCam) {
            lastUseBackCam = useBackCam;
            prevFopAz = Float.NaN;
            prevRvAz = Float.NaN;
        }
        float azFop = bestAxisAzimuth(fopR, useBackCam);
        float azRv = bestAxisAzimuth(rvR, useBackCam);
        if (!Float.isFinite(azFop) || !Float.isFinite(azRv)) return;
        if (Float.isFinite(prevFopAz) && Float.isFinite(prevRvAz)) {
            if (Math.abs(wrap180(azFop - prevFopAz)) > MAX_SLEW_STEP_DEG || Math.abs(wrap180(azRv - prevRvAz)) > MAX_SLEW_STEP_DEG) {
                prevFopAz = azFop;
                prevRvAz = azRv;
                return;
            }
        } else {
            prevFopAz = azFop;
            prevRvAz = azRv;
            return;
        }
        prevFopAz = azFop;
        prevRvAz = azRv;

        float diff = wrap180(azFop - azRv); // +decl when FOP applied declination, ~0 when magnetic north
        diffBuf[diffIdx] = diff;
        diffIdx = (diffIdx + 1) % DIFF_WINDOW;
        if (diffCount < DIFF_WINDOW) diffCount++;

        double sinSum = 0.0, cosSum = 0.0;
        for (int i = 0; i < diffCount; i++) {
            double rad = Math.toRadians(diffBuf[i]);
            sinSum += Math.sin(rad);
            cosSum += Math.cos(rad);
        }
        diffMeanDeg = (float) Math.toDegrees(Math.atan2(sinSum, cosSum));

        if (diffCount < MIN_SAMPLES || Math.abs(declDeg) < 2.0f) {
            declState = "unknown";
            return;
        }
        float errDecl = Math.abs(wrap180(diffMeanDeg - declDeg));
        float errZero = Math.abs(diffMeanDeg);
        float tol = Math.max(4.0f, Math.abs(declDeg) * 0.6f);
        if (errDecl + 1.0f < errZero && errDecl < tol) {
            declState = "applied";
        } else if (errZero + 1.0f < errDecl && errZero < tol) {
            declState = "not-applied";
        } else {
            declState = "ambiguous";
        }
    }

    /** Android's plain compass, always from magnetic north */
    private final SensorEventListener rvListener = new SensorEventListener() {
        @Override
        public void onSensorChanged(SensorEvent e) {
            if (e.values == null || e.values.length < 3) return;
            try {
                float[] v = e.values.length > 4 ? Arrays.copyOf(e.values, 4) : e.values;
                SensorManager.getRotationMatrixFromVector(rvMat, v);
                SensorManager.getOrientation(rvMat, oriTmp);
                lastRvHeadingDeg = wrap360((float) Math.toDegrees(oriTmp[0]));
                rvTimeNs = SystemClock.elapsedRealtimeNanos();
            } catch (IllegalArgumentException ignored) {
                // Ignore malformed vendor sensor vectors.
            }
        }

        @Override
        public void onAccuracyChanged(Sensor sensor, int accuracy) {}
    };

    /** How the phone turns, by the gyroscope and without the magnet: smooth, and blind to iron */
    private final SensorEventListener gameListener = new SensorEventListener() {
        @Override
        public void onSensorChanged(SensorEvent e) {
            if (e.values == null || e.values.length < 3) return;
            try {
                float[] v = e.values.length > 4 ? Arrays.copyOf(e.values, 4) : e.values;
                SensorManager.getRotationMatrixFromVector(gameMat, v);
                gameTimeNs = SystemClock.elapsedRealtimeNanos();
            } catch (IllegalArgumentException ignored) {
                // Ignore malformed vendor sensor vectors.
            }
        }

        @Override
        public void onAccuracyChanged(Sensor sensor, int accuracy) {}
    };

    /** The strength of the magnetic field, as the phone feels it */
    private final SensorEventListener magListener = new SensorEventListener() {
        @Override
        public void onSensorChanged(SensorEvent e) {
            if (e.values == null || e.values.length < 3) return;
            for (int i = 0; i < 3; i++) mag[i] = magSeen ? mag[i] + 0.12f * (e.values[i] - mag[i]) : e.values[i]; // smoothed over about half a second
            magSeen = true;
        }

        @Override
        public void onAccuracyChanged(Sensor sensor, int accuracy) {
            magAccuracy = accuracy; // the phone's own word on its calibration: 0 unreliable, 1 low, 2 medium, 3 high
        }
    };

    /** Each new reading goes to the page: how the phone is held every time, and the rest ten times a second */
    private final DeviceOrientationListener fopListener = (DeviceOrientation o) -> {
        float[] q = o.getAttitude();
        if (q == null || q.length < 4) return;
        SensorManager.getRotationMatrixFromVector(fopMat, q);

        long sampleNs = o.getElapsedRealtimeNs();
        if (sampleNs <= 0L) sampleNs = SystemClock.elapsedRealtimeNanos();
        if (rvAvailable && rvTimeNs > 0L && Math.abs(sampleNs - rvTimeNs) <= RV_MAX_AGE_NS) {
            recordDeclSample(fopMat, rvMat);
        }

        long nowMs = SystemClock.elapsedRealtime();
        if (nowMs - lastEmitMs < EMIT_MIN_INTERVAL_MS) return;
        lastEmitMs = nowMs;

        JSArray mat = new JSArray();
        for (float val : fopMat) {
            if (!Float.isFinite(val)) return;
            mat.put(Double.valueOf(val));
        }
        JSObject ret = new JSObject();
        ret.put("matrix", mat);
        // how old the reading already is, so the page can match it with the gyroscope of the same moment
        long nowSysNs = SystemClock.elapsedRealtimeNanos();
        ret.put("age", Math.max(0.0, (nowSysNs - sampleNs) / 1e6));
        if (gameAvailable && gameTimeNs > 0L && Math.abs(sampleNs - gameTimeNs) <= RV_MAX_AGE_NS) {
            JSArray gmat = new JSArray();
            boolean ok = true;
            for (float val : gameMat) {
                if (!Float.isFinite(val)) { ok = false; break; }
                gmat.put(Double.valueOf(val));
            }
            if (ok) {
                ret.put("gameMatrix", gmat);
                ret.put("gameAge", Math.max(0.0, (nowSysNs - gameTimeNs) / 1e6));
            }
        }
        if (nowMs - lastFullMs < FULL_INTERVAL_MS) {
            notifyListeners("orientation", ret);
            return;
        }
        lastFullMs = nowMs;
        float hd = o.getHeadingDegrees();
        if (Float.isFinite(hd)) ret.put("heading", hd);
        float herr = o.getHeadingErrorDegrees();
        if (Float.isFinite(herr)) ret.put("headingError", herr);
        if (o.hasConservativeHeadingErrorDegrees()) {
            float cerr = o.getConservativeHeadingErrorDegrees();
            if (Float.isFinite(cerr)) ret.put("conservativeHeadingError", cerr);
        }
        if (Float.isFinite(lastRvHeadingDeg)) ret.put("rvHeading", lastRvHeadingDeg);
        if (Float.isFinite(diffMeanDeg)) ret.put("diff", diffMeanDeg);
        if (hasLocation && Float.isFinite(declDeg)) ret.put("declination", declDeg);
        if (magSeen && hasLocation && Float.isFinite(expField)) {
            // how far below the horizon the field points: its part along the vertical, by the way the phone lies
            float up = fopMat[6] * mag[0] + fopMat[7] * mag[1] + fopMat[8] * mag[2];
            float all = (float) Math.sqrt(mag[0] * mag[0] + mag[1] * mag[1] + mag[2] * mag[2]);
            if (Float.isFinite(all) && all > 0f) {
                ret.put("field", all);
                ret.put("dip", Math.toDegrees(Math.asin(Math.max(-1f, Math.min(1f, -up / all)))));
                ret.put("expField", expField);
                ret.put("expDip", expDip);
                if (magAccuracy >= 0) ret.put("magAccuracy", magAccuracy);
            }
        }
        ret.put("declState", declState);
        ret.put("samples", diffCount);
        ret.put("rvAvailable", rvAvailable);
        notifyListeners("orientation", ret);
    };

    /** Lets go of every sensor */
    private void stopInternal() {
        if (fopActive && fopClient != null) {
            fopClient.removeOrientationUpdates(fopListener);
            fopActive = false;
        }
        if (rvRegistered) {
            SensorManager sm = sensors();
            if (sm != null) sm.unregisterListener(rvListener);
            rvRegistered = false;
        }
        if (gameRegistered) {
            SensorManager sm = sensors();
            if (sm != null) sm.unregisterListener(gameListener);
            gameRegistered = false;
        }
        if (magRegistered) {
            SensorManager sm = sensors();
            if (sm != null) sm.unregisterListener(magListener);
            magRegistered = false;
        }
    }

    /** Starts them all from a clean state. `call` is null when the app only comes back to the front. */
    private void startInternal(PluginCall call) {
        if (!canRunFop()) {
            if (call != null) call.reject("Fused Orientation Provider unavailable");
            return;
        }
        stopInternal();
        resetDeclCheck();
        rvTimeNs = 0L;
        gameTimeNs = 0L;
        lastEmitMs = 0L;
        lastFullMs = 0L;
        lastRvHeadingDeg = Float.NaN;

        SensorManager sm = sensors();
        Sensor rv = sm == null ? null : sm.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
        rvAvailable = rv != null;
        if (rvAvailable) {
            rvRegistered = sm.registerListener(rvListener, rv, SensorManager.SENSOR_DELAY_GAME, main);
        }

        Sensor gv = sm == null ? null : sm.getDefaultSensor(Sensor.TYPE_GAME_ROTATION_VECTOR);
        gameAvailable = gv != null;
        if (gameAvailable) {
            gameRegistered = sm.registerListener(gameListener, gv, SensorManager.SENSOR_DELAY_GAME, main);
        }

        Sensor mf = sm == null ? null : sm.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD);
        magSeen = false;
        if (mf != null) magRegistered = sm.registerListener(magListener, mf, SensorManager.SENSOR_DELAY_UI, main);

        DeviceOrientationRequest req = new DeviceOrientationRequest.Builder(
            DeviceOrientationRequest.OUTPUT_PERIOD_DEFAULT
        ).build();
        fopActive = true;
        fop().requestOrientationUpdates(req, main::post, fopListener)
            .addOnSuccessListener(unused -> {
                if (call != null) {
                    JSObject ret = new JSObject();
                    ret.put("started", true);
                    ret.put("rvAvailable", rvAvailable);
                    if (hasLocation && Float.isFinite(declDeg)) ret.put("declination", declDeg);
                    call.resolve(ret);
                }
            })
            .addOnFailureListener(e -> {
                stopInternal();
                wantsRunning = false;
                if (call != null) {
                    call.reject("FOP failed: " + (e != null ? e.getMessage() : "unknown"));
                }
            });
    }

    /** Can this phone do it? */
    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("available", canRunFop());
        call.resolve(ret);
    }

    /** Tells the place, for the declination, and gives that back */
    @PluginMethod
    public void setLocation(PluginCall call) {
        Double lat = call.getDouble("lat");
        Double lon = call.getDouble("lon");
        double alt = call.getDouble("alt", 0.0);
        if (lat != null && lon != null && Double.isFinite(lat) && Double.isFinite(lon)) {
            updateDeclination(lat, lon, alt);
        }
        JSObject ret = new JSObject();
        if (hasLocation && Float.isFinite(declDeg)) ret.put("declination", declDeg);
        call.resolve(ret);
    }

    /** Starts the readings; they come to the page as "orientation" */
    @PluginMethod
    public void start(PluginCall call) {
        Double lat = call.getDouble("lat");
        Double lon = call.getDouble("lon");
        double alt = call.getDouble("alt", 0.0);
        if (lat != null && lon != null && Double.isFinite(lat) && Double.isFinite(lon)) {
            updateDeclination(lat, lon, alt);
        }
        wantsRunning = true;
        startInternal(call);
    }

    /** Stops them */
    @PluginMethod
    public void stop(PluginCall call) {
        wantsRunning = false;
        stopInternal();
        call.resolve();
    }

    /** The app went to the back: the sensors rest, to save the battery */
    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        stopInternal();
    }

    /** It is in front again */
    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (wantsRunning && !fopActive) {
            startInternal(null);
        }
    }

    /** It is closed */
    @Override
    protected void handleOnDestroy() {
        wantsRunning = false;
        stopInternal();
        super.handleOnDestroy();
    }
}
