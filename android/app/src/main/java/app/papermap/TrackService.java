package app.papermap;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;
import android.os.Looper;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;
import com.google.android.gms.common.ConnectionResult;
import com.google.android.gms.common.GoogleApiAvailability;
import com.google.android.gms.location.FusedLocationProviderClient;
import com.google.android.gms.location.LocationCallback;
import com.google.android.gms.location.LocationRequest;
import com.google.android.gms.location.LocationResult;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.location.Priority;
import java.io.BufferedWriter;
import java.io.File;
import java.io.FileWriter;
import java.io.IOException;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Records a walk, hike or drive while a visible notification is showing.
 * Foreground location only: Android shows the notification for as long as it runs, and this app never asks for location in the background.
 * Docs: https://developer.android.com/develop/sensors-and-location/location/permissions/runtime
 * Docs: https://developer.android.com/develop/background-work/services/fgs/service-types
 * Everyday fixes come from the fused provider:
 * https://developer.android.com/develop/sensors-and-location/location/retrieve-current
 */
public class TrackService extends Service {
    static final String CHANNEL = "track", STOP = "stop";
    static final int NOTE = 44;
    static volatile boolean running;
    static volatile Location last;

    private FusedLocationProviderClient client;
    private LocationCallback fixes;
    /** Android's own satellites, where there are no Google Play services or they refuse */
    private LocationListener plain;
    private boolean he;

    /** The folder of the recording */
    static File folder(Context c) {
        File f = new File(c.getFilesDir(), "travel");
        if (!f.isDirectory() && !f.mkdirs()) android.util.Log.w("TrackService", "no folder");
        return f;
    }

    /** The recording: one position on each line */
    static File trackFile(Context c) {
        return new File(folder(c), "track.jsonl");
    }

    /** Begins to record, anew or going on with what there is */
    static void start(Context c, boolean hebrew, boolean fresh) {
        if (fresh) {
            File f = trackFile(c);
            if (f.exists() && !f.delete()) android.util.Log.w("TrackService", "kept old track");
        }
        ContextCompat.startForegroundService(c, new Intent(c, TrackService.class).putExtra("he", hebrew));
    }

    /** The positions after a moment */
    static JSONArray read(Context c, long since) {
        JSONArray out = new JSONArray();
        File f = trackFile(c);
        if (!f.isFile()) return out;
        try (java.io.BufferedReader r = new java.io.BufferedReader(new java.io.FileReader(f))) {
            for (String s; (s = r.readLine()) != null; ) {
                // the phone may have died in the middle of a line: that line is lost, and not all that came after it
                try {
                    JSONObject o = new JSONObject(s);
                    if (o.optLong("t") > since) out.put(o);
                } catch (org.json.JSONException e) {
                    android.util.Log.w("TrackService", "a broken line in the track");
                }
            }
        } catch (Exception e) {
            return out;
        }
        return out;
    }

    /** Android made the service */
    @Override
    public void onCreate() {
        super.onCreate();
        client = LocationServices.getFusedLocationProviderClient(this);
    }

    /** Called at the start, and by the button Stop in the notification. Android wants the notification to be there within seconds. */
    @Override
    public int onStartCommand(Intent i, int flags, int id) {
        if (i != null && STOP.equals(i.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        he = i != null && i.getBooleanExtra("he", false);
        try {
            // Android 10 (API 29) and later: pass the location type into startForeground.
            ServiceCompat.startForeground(this, NOTE, note(), Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION : 0);
        } catch (RuntimeException e) {
            android.util.Log.w("TrackService", "not started: " + e.getMessage());
            stopSelf();
            return START_NOT_STICKY;
        }
        listen();
        return START_REDELIVER_INTENT;
    }

    /** Asks for a position every second */
    @SuppressLint("MissingPermission")
    private void listen() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            stopSelf();
            return;
        }
        if (fixes != null || plain != null) return;
        if (GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(this) != ConnectionResult.SUCCESS) {
            listenPlain();
            return;
        }
        fixes = new LocationCallback() {
            @Override
            public void onLocationResult(@NonNull LocationResult r) {
                if (fixes != this) return; // it was already on its way when Stop was pressed
                for (Location l : r.getLocations()) write(l);
            }
        };
        // High accuracy, one hertz while recording. Battery: interval is 1 s only while the user asked to record.
        LocationRequest q = new LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 1000L)
            .setMinUpdateIntervalMillis(1000L)
            .setWaitForAccurateLocation(false)
            .build();
        running = true;
        final LocationCallback mine = fixes;
        client.requestLocationUpdates(q, mine, Looper.getMainLooper())
            .addOnSuccessListener(x -> { if (fixes != mine) client.removeLocationUpdates(mine); }) // stopped before Android had answered
            .addOnFailureListener(e -> { if (fixes != mine) return; android.util.Log.w("TrackService", "no updates: " + e.getMessage()); fixes = null; listenPlain(); });
    }

    /** Asks Android itself for the satellites' position every second: for phones without Google Play services */
    @SuppressLint("MissingPermission")
    private void listenPlain() {
        LocationManager m = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        // Before Android 11 the other three have no body of their own, and a phone that calls one would stop the app
        plain = new LocationListener() {
            @Override
            public void onLocationChanged(@NonNull Location l) {
                if (plain == this) write(l);
            }

            @Override
            public void onProviderEnabled(@NonNull String p) { /* it goes on by itself */ }

            @Override
            public void onProviderDisabled(@NonNull String p) { /* and waits while location is off */ }

            @Override
            @SuppressWarnings("deprecation")
            public void onStatusChanged(String p, int s, Bundle b) { /* said by old phones only */ }
        };
        try {
            m.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000L, 0f, plain, Looper.getMainLooper());
            running = true;
        } catch (RuntimeException e) { // no satellites on this phone, or no permission any more
            android.util.Log.w("TrackService", "no satellites: " + e.getMessage());
            plain = null;
            running = false;
            stopSelf();
        }
    }

    /** Writes one position. A thing that the phone did not give is left out, and not written as zero. */
    private void write(Location l) {
        if (Double.isNaN(l.getLatitude()) || Double.isNaN(l.getLongitude())) return;
        last = l;
        Checkin.seen(this, l.getLatitude(), l.getLongitude(), l.hasAccuracy() ? l.getAccuracy() : 0, l.getTime());
        try (BufferedWriter w = new BufferedWriter(new FileWriter(trackFile(this), true))) {
            JSONObject o = new JSONObject();
            o.put("t", l.getTime());
            o.put("lat", l.getLatitude());
            o.put("lon", l.getLongitude());
            if (l.hasAccuracy()) o.put("acc", l.getAccuracy());
            if (Build.VERSION.SDK_INT >= 26 && l.hasVerticalAccuracy()) o.put("vacc", l.getVerticalAccuracyMeters());
            if (l.hasAltitude()) o.put("alt", l.getAltitude());
            if (l.hasSpeed()) o.put("speed", l.getSpeed());
            if (Build.VERSION.SDK_INT >= 26 && l.hasSpeedAccuracy()) o.put("sacc", l.getSpeedAccuracyMetersPerSecond());
            if (l.hasBearing()) o.put("bearing", l.getBearing());
            if (Build.VERSION.SDK_INT >= 26 && l.hasBearingAccuracy()) o.put("bacc", l.getBearingAccuracyDegrees());
            w.write(o.toString());
            w.newLine();
        } catch (IOException | org.json.JSONException e) {
            android.util.Log.w("TrackService", "write: " + e.getMessage());
        }
    }

    /** The notification that shows while it records, with Stop */
    private Notification note() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, he ? "מעקב דרך" : "Track recording", NotificationManager.IMPORTANCE_LOW));
        }
        Intent open = new Intent(this, MainActivity.class).putExtra("page", "travel/track").addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent tap = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Intent stop = new Intent(this, TrackService.class).setAction(STOP);
        PendingIntent halt = PendingIntent.getService(this, 1, stop, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_track)
            .setContentTitle(he ? "מקליטים את הדרך" : "Recording the track")
            .setContentText(he ? "המיקום נשאר בטלפון. עצרו מכאן." : "Location stays on the phone. Stop from here.")
            .setContentIntent(tap)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .addAction(0, he ? "עצור" : "Stop", halt)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .build();
    }

    /** Recording is over */
    @Override
    public void onDestroy() {
        running = false;
        if (client != null && fixes != null) client.removeLocationUpdates(fixes);
        fixes = null;
        if (plain != null) ((LocationManager) getSystemService(Context.LOCATION_SERVICE)).removeUpdates(plain);
        plain = null;
        super.onDestroy();
    }

    /** Nobody binds to this service */
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
