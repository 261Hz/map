package app.papermap;

import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.List;

/** What sensors this phone has, and one reading of those that feel the air and the light. Exposed to the page as Capacitor.Plugins.Sensors. */
@CapacitorPlugin(name = "Sensors")
public class SensorsPlugin extends Plugin {

    /** The four that Android calls environment sensors: light in lux, air temperature in C, humidity in percent, pressure in hPa. */
    private static final int[] TYPES = {Sensor.TYPE_LIGHT, Sensor.TYPE_AMBIENT_TEMPERATURE, Sensor.TYPE_RELATIVE_HUMIDITY, Sensor.TYPE_PRESSURE};
    private static final String[] NAMES = {"light", "temp", "humidity", "pressure"};

    /** Android's list of sensors */
    private SensorManager sensors() {
        return (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
    }

    /** Every sensor the phone says it has. */
    @PluginMethod
    public void list(PluginCall call) {
        JSArray out = new JSArray();
        SensorManager sm = sensors();
        List<Sensor> all = sm == null ? new java.util.ArrayList<>() : sm.getSensorList(Sensor.TYPE_ALL);
        for (Sensor s : all) {
            JSObject o = new JSObject();
            o.put("type", s.getType());
            o.put("name", s.getName());
            o.put("vendor", s.getVendor());
            o.put("resolution", (double) s.getResolution());
            o.put("max", (double) s.getMaximumRange());
            out.put(o);
        }
        JSObject r = new JSObject();
        r.put("sensors", out);
        call.resolve(r);
    }

    /** How warm the phone is, as Android tells it: {level: 0 none, 1 light, 2 moderate, 3 severe, 4 critical and over}. Empty before Android 10. */
    @PluginMethod
    public void heat(PluginCall call) {
        JSObject r = new JSObject();
        android.os.PowerManager p = (android.os.PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        if (android.os.Build.VERSION.SDK_INT >= 29 && p != null) r.put("level", p.getCurrentThermalStatus());
        call.resolve(r);
    }

    /** The lens of the first back camera, which is the one that the page opens: {f: focal length, w, h: size of the sensor}, in mm. Empty when the phone does not tell. */
    @PluginMethod
    public void lens(PluginCall call) {
        JSObject r = new JSObject();
        try {
            android.hardware.camera2.CameraManager m = (android.hardware.camera2.CameraManager) getContext().getSystemService(Context.CAMERA_SERVICE);
            for (String id : m.getCameraIdList()) {
                android.hardware.camera2.CameraCharacteristics c = m.getCameraCharacteristics(id);
                Integer side = c.get(android.hardware.camera2.CameraCharacteristics.LENS_FACING);
                if (side == null || side != android.hardware.camera2.CameraCharacteristics.LENS_FACING_BACK) continue;
                float[] f = c.get(android.hardware.camera2.CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS);
                android.util.SizeF s = c.get(android.hardware.camera2.CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE);
                if (f != null && f.length > 0 && s != null) {
                    r.put("f", (double) f[0]);
                    r.put("w", (double) s.getWidth());
                    r.put("h", (double) s.getHeight());
                }
                break;
            }
        } catch (Exception ignored) { /* then the page takes an ordinary lens, and says so */ }
        call.resolve(r);
    }

    /** One reading of each environment sensor the phone has: the mean of what comes in two seconds. A sensor that stayed silent is left out. The listener is taken off at the end. */
    @PluginMethod
    public void env(PluginCall call) {
        final SensorManager sm = sensors();
        if (sm == null) {
            call.reject("No sensors");
            return;
        }
        final double[] sum = new double[TYPES.length];
        final int[] n = new int[TYPES.length], acc = {-1, -1, -1, -1};
        final Handler h = new Handler(Looper.getMainLooper());
        final SensorEventListener l = new SensorEventListener() {
            @Override
            public void onSensorChanged(SensorEvent e) {
                for (int i = 0; i < TYPES.length; i++) {
                    if (e.sensor.getType() == TYPES[i] && !Float.isNaN(e.values[0])) {
                        sum[i] += e.values[0];
                        n[i]++;
                        acc[i] = e.accuracy;
                    }
                }
            }

            @Override
            public void onAccuracyChanged(Sensor s, int a) {}
        };
        int found = 0;
        for (int t : TYPES) {
            Sensor s = sm.getDefaultSensor(t);
            if (s != null && sm.registerListener(l, s, SensorManager.SENSOR_DELAY_UI, h)) found++;
        }
        if (found == 0) {
            JSObject none = new JSObject();
            none.put("time", System.currentTimeMillis());
            call.resolve(none);
            return;
        }
        h.postDelayed(() -> {
            sm.unregisterListener(l);
            JSObject r = new JSObject();
            r.put("time", System.currentTimeMillis());
            for (int i = 0; i < TYPES.length; i++) {
                if (n[i] == 0) continue;
                r.put(NAMES[i], sum[i] / n[i]);
                r.put(NAMES[i] + "Accuracy", acc[i]);
            }
            call.resolve(r);
        }, 2000);
    }
}
