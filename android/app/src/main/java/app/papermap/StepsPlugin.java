package app.papermap;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * The phone's own step sensors, for the position by steps when there is no GPS. Exposed to the page as Capacitor.Plugins.Steps.
 * The detector tells each step; the counter runs on while the app is in the back, so that the steps that were not followed are known.
 * Docs: https://developer.android.com/develop/sensors-and-location/sensors/sensors_motion
 */
@CapacitorPlugin(name = "Steps", permissions = { @Permission(strings = { Manifest.permission.ACTIVITY_RECOGNITION }, alias = "steps") })
public class StepsPlugin extends Plugin implements SensorEventListener {

    /** The user wants steps; kept while the app is in the back */
    private boolean wanted = false;
    /** The sensors are being listened to now */
    private boolean on = false;
    /** What the counter said last, or below zero before it has said anything */
    private long counted = -1;
    /** Steps that the detector told since then */
    private long told = 0;
    /** The next word of the counter is the first after a pause */
    private boolean back = false;

    /** Android's list of sensors */
    private SensorManager sensors() {
        return (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
    }

    /** One of the two sensors, or null */
    private Sensor sensor(int type) {
        SensorManager m = sensors();
        return m == null ? null : m.getDefaultSensor(type);
    }

    /** Before Android 10 no permission was needed */
    private boolean allowed() {
        return Build.VERSION.SDK_INT < 29 || ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED;
    }

    /** Whether the phone has the sensor, and whether the user allowed it */
    @PluginMethod
    public void status(PluginCall call) {
        JSObject o = new JSObject();
        o.put("available", sensor(Sensor.TYPE_STEP_DETECTOR) != null);
        o.put("allowed", allowed());
        call.resolve(o);
    }

    /** Asks the user, if it was not allowed yet */
    @PluginMethod
    public void ask(PluginCall call) {
        if (allowed()) status(call);
        else requestPermissionForAlias("steps", call, "answered");
    }

    /** The user has answered */
    @PermissionCallback
    private void answered(PluginCall call) {
        status(call);
    }

    /** Begins to listen */
    @PluginMethod
    public void start(PluginCall call) {
        if (sensor(Sensor.TYPE_STEP_DETECTOR) == null || !allowed()) {
            call.reject("no step sensor, or not allowed");
            return;
        }
        wanted = true;
        listen();
        call.resolve();
    }

    /** Registers both sensors */
    private void listen() {
        SensorManager m = sensors();
        if (on || m == null || !allowed()) return;
        Handler h = new Handler(Looper.getMainLooper());
        // no batching: a step must meet the direction that the phone had when it was taken
        on = m.registerListener(this, sensor(Sensor.TYPE_STEP_DETECTOR), SensorManager.SENSOR_DELAY_FASTEST, 0, h);
        Sensor c = sensor(Sensor.TYPE_STEP_COUNTER);
        if (on && c != null) m.registerListener(this, c, SensorManager.SENSOR_DELAY_NORMAL, 0, h);
    }

    /** Lets both go */
    private void letGo() {
        SensorManager m = sensors();
        if (m != null) m.unregisterListener(this);
        on = false;
    }

    /** One step, or a new count */
    @Override
    public void onSensorChanged(SensorEvent e) {
        if (e.sensor.getType() == Sensor.TYPE_STEP_DETECTOR) {
            told++;
            JSObject o = new JSObject();
            // the sensor counts from when the phone was switched on; the page needs the time of day
            o.put("t", System.currentTimeMillis() - Math.max(0, (SystemClock.elapsedRealtimeNanos() - e.timestamp) / 1000000L));
            notifyListeners("step", o);
            return;
        }
        long now = (long) e.values[0];
        if (back && counted >= 0 && now - counted - told > 0) {
            JSObject o = new JSObject();
            o.put("n", now - counted - told);
            notifyListeners("missed", o);
        }
        back = false;
        counted = now;
        told = 0;
    }

    /** The sensors have no accuracy to tell */
    @Override
    public void onAccuracyChanged(Sensor s, int a) {}

    /** The app went to the back: there is no direction there, so steps cannot be followed */
    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        letGo();
    }

    /** It is in front again */
    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (!wanted) return;
        back = true;
        listen();
    }

    /** It is closed */
    @Override
    protected void handleOnDestroy() {
        letGo();
        super.handleOnDestroy();
    }
}
