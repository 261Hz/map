package app.papermap;

import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Reads the phone's air-pressure sensor (hPa), only while the app is open. Exposed to the page as Capacitor.Plugins.Barometer. */
@CapacitorPlugin(name = "Barometer")
public class BarometerPlugin extends Plugin {

    /** So many samples make one reading. */
    private static final int SAMPLES = 5;
    /** After this many milliseconds the sensor is taken to be silent. */
    private static final long PATIENCE = 4000;

    /** Android's list of sensors */
    private SensorManager sensors() {
        return (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
    }

    /** The pressure sensor, or null */
    private Sensor barometer() {
        SensorManager m = sensors();
        return m == null ? null : m.getDefaultSensor(Sensor.TYPE_PRESSURE);
    }

    /** Whether this phone has a barometer at all; many do not. */
    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject r = new JSObject();
        r.put("available", barometer() != null);
        call.resolve(r);
    }

    /** One reading: the mean of the first few samples. The sensor is let go as soon as they are in. */
    @PluginMethod
    public void read(PluginCall call) {
        final SensorManager m = sensors();
        final Sensor s = barometer();
        if (m == null || s == null) {
            call.reject("No barometer on this device");
            return;
        }
        final Handler h = new Handler(Looper.getMainLooper());
        final double[] sum = {0};
        final int[] n = {0};
        final boolean[] done = {false};
        final SensorEventListener[] ear = new SensorEventListener[1];
        // Called by the last sample or by the clock, whichever is first; the second call does nothing
        final Runnable end = () -> {
            if (done[0]) return;
            done[0] = true;
            m.unregisterListener(ear[0]);
            if (n[0] == 0) {
                call.reject("No reading from the barometer");
                return;
            }
            JSObject r = new JSObject();
            r.put("hPa", sum[0] / n[0]);
            r.put("time", System.currentTimeMillis());
            call.resolve(r);
        };
        ear[0] = new SensorEventListener() {
            @Override
            public void onSensorChanged(SensorEvent e) {
                if (done[0]) return;
                sum[0] += e.values[0];
                if (++n[0] >= SAMPLES) end.run();
            }

            @Override
            public void onAccuracyChanged(Sensor x, int a) { /* the mean is taken whatever it says */ }
        };
        if (!m.registerListener(ear[0], s, SensorManager.SENSOR_DELAY_NORMAL, h)) {
            call.reject("The barometer did not start");
            return;
        }
        h.postDelayed(end, PATIENCE);
    }
}
