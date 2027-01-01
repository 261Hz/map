package app.papermap;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.telephony.SmsManager;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.text.DateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.Locale;

/**
 * "Back by": at the hour that was set the phone asks whether one is back. When no answer comes within the time of grace, a text message with the last known place is sent, or made ready to be sent by hand.
 * Works with the app closed. It cannot work when the phone is off or has no signal, and the page says so.
 */
public class Checkin extends BroadcastReceiver {

    static final String ASK = "ask", LATE = "late", FINE = "fine", SENT = "sent";
    private static final String CHANNEL = "checkin";
    private static final int NOTE = 45;

    /** What was set, and how it stands */
    static SharedPreferences kept(Context c) {
        return c.getSharedPreferences("checkin", Context.MODE_PRIVATE);
    }

    /** An alarm or a button that comes back to this class */
    private static PendingIntent own(Context c, String what, int code) {
        return PendingIntent.getBroadcast(c, code, new Intent(c, Checkin.class).setAction(what), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Sets the two alarms by what is kept. Where Android does not allow an exact one it may come some minutes late. */
    static void arm(Context c) {
        SharedPreferences k = kept(c);
        String stage = k.getString("stage", "");
        if (!stage.equals("on") && !stage.equals("asked")) return;
        long at = k.getLong("at", 0), late = at + k.getLong("grace", 0);
        AlarmManager m = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (stage.equals("on")) set(m, at, own(c, ASK, 1));
        // When the phone was off at that hour, one still gets five minutes to answer
        set(m, Math.max(late, System.currentTimeMillis() + 300000), own(c, LATE, 2));
    }

    /** One alarm, which wakes the phone */
    private static void set(AlarmManager m, long at, PendingIntent p) {
        if (Build.VERSION.SDK_INT < 31 || m.canScheduleExactAlarms()) m.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
        else m.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
    }

    /** One is back, or changed one's mind: nothing more will be asked or sent */
    static void clear(Context c, String stage) {
        AlarmManager m = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        m.cancel(own(c, ASK, 1));
        m.cancel(own(c, LATE, 2));
        kept(c).edit().putString("stage", stage).apply();
        ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(NOTE);
    }

    /** Keeps the last place, while a time is set. t is when it was measured. */
    static void seen(Context c, double lat, double lon, float acc, long t) {
        SharedPreferences k = kept(c);
        String stage = k.getString("stage", "");
        if (!stage.equals("on") && !stage.equals("asked") || t <= k.getLong("t", 0)) return;
        k.edit().putString("lat", String.format(Locale.US, "%.5f", lat)).putString("lon", String.format(Locale.US, "%.5f", lon)).putFloat("acc", acc).putLong("t", t).apply();
    }

    /** The message: the user's own words, and then the last place with its hour */
    static String words(Context c) {
        SharedPreferences k = kept(c);
        String s = k.getString("text", ""), lat = k.getString("lat", "");
        boolean he = k.getBoolean("he", false);
        if (lat.isEmpty()) return s + (he ? " מיקום אחרון אינו ידוע." : " Last position not known.");
        String when = DateFormat.getDateTimeInstance(DateFormat.SHORT, DateFormat.SHORT, he ? Locale.forLanguageTag("he") : Locale.US).format(new Date(k.getLong("t", 0)));
        return s + (he ? " מיקום אחרון ידוע: " : " Last known position: ") + lat + "," + k.getString("lon", "") + " (" + Math.round(k.getFloat("acc", 0)) + " m), " + when + ". https://www.openstreetmap.org/?mlat=" + lat + "&mlon=" + k.getString("lon", "");
    }

    /** An alarm rang, a button was pressed, a message went out, or the phone was started anew */
    @Override
    public void onReceive(Context c, Intent i) {
        String what = i.getAction(), stage = kept(c).getString("stage", "");
        boolean he = kept(c).getBoolean("he", false);
        if (what == null) return;
        switch (what) {
            case Intent.ACTION_BOOT_COMPLETED:
            case Intent.ACTION_MY_PACKAGE_REPLACED:
                // An alarm whose hour has passed while the phone was off rings at once
                arm(c);
                break;
            case ASK:
                if (!stage.equals("on")) return;
                kept(c).edit().putString("stage", "asked").apply();
                note(c, he ? "חזרת?" : "Are you back?", he ? "לחץ ״חזרתי״, או שתוכן הודעה " + kept(c).getString("to", "") : "Press “I’m fine”, or a message will be made. " + kept(c).getString("to", ""), true, null);
                break;
            case FINE:
                clear(c, "fine");
                break;
            case LATE:
                if (!stage.equals("on") && !stage.equals("asked")) return;
                late(c, he);
                break;
            case SENT:
                boolean ok = getResultCode() == android.app.Activity.RESULT_OK;
                // A message of several parts answers for each of them; one that failed is enough to say so
                if (!ok || !stage.equals("failed")) kept(c).edit().putString("stage", ok ? "sent" : "failed").apply();
                if (ok && !stage.equals("failed")) note(c, he ? "ההודעה נשלחה" : "The message was sent", kept(c).getString("to", ""), false, null);
                else note(c, he ? "ההודעה לא נשלחה" : "The message was NOT sent", he ? "הקש כדי לשלוח ביד" : "Tap to send it by hand", false, byHand(c));
                break;
            default:
        }
    }

    /** No answer came: the message goes out by itself when the user allowed that, and otherwise waits for a tap */
    private void late(Context c, boolean he) {
        SharedPreferences k = kept(c);
        boolean may = k.getBoolean("auto", false) && k.getString("via", "sms").equals("sms") && ContextCompat.checkSelfPermission(c, Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED;
        if (may) {
            try {
                SmsManager m = Build.VERSION.SDK_INT >= 31 ? c.getSystemService(SmsManager.class) : SmsManager.getDefault();
                ArrayList<String> parts = m.divideMessage(words(c));
                ArrayList<PendingIntent> told = new ArrayList<>();
                for (int n = 0; n < parts.size(); n++) told.add(own(c, SENT, 10 + n));
                k.edit().putString("stage", "sending").apply();
                m.sendMultipartTextMessage(k.getString("to", ""), null, parts, told, null);
                return;
            } catch (RuntimeException e) {
                android.util.Log.w("Checkin", "not sent: " + e.getMessage());
            }
        }
        k.edit().putString("stage", may ? "failed" : "late").apply();
        note(c, he ? "הזמן עבר" : "You are past the time you set", he ? "הקש כדי לשלוח את ההודעה" : "Tap to send the message", true, byHand(c));
    }

    /** The apps that can be named, and how Android calls them. WhatsApp has two. */
    private static final String[][] APPS = { { "whatsapp", "com.whatsapp" }, { "whatsapp", "com.whatsapp.w4b" }, { "telegram", "org.telegram.messenger" }, { "signal", "org.thoughtcrime.securesms" } };

    /** The package of an app that is installed, or nothing */
    static String installed(Context c, String via) {
        for (String[] a : APPS) if (a[0].equals(via) && c.getPackageManager().getLaunchIntentForPackage(a[1]) != null) return a[1];
        return null;
    }

    /** Opens the chosen app with the message in it. WhatsApp and Telegram open at the number. Signal and the others take only the text, and one picks the person there. An app that is gone by then gives way to Android's list. */
    static Intent hand(Context c) {
        String via = kept(c).getString("via", "sms"), to = kept(c).getString("to", ""), text = words(c), app = installed(c, via);
        if (via.equals("sms")) return new Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + Uri.encode(to))).putExtra("sms_body", text);
        String number = to.replaceAll("[^0-9]", "").replaceFirst("^00", "");
        if (app != null && via.equals("whatsapp")) return new Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/" + number + "?text=" + Uri.encode(text))).setPackage(app);
        if (app != null && via.equals("telegram")) return new Intent(Intent.ACTION_VIEW, Uri.parse("tg://resolve?phone=" + number + "&text=" + Uri.encode(text))).setPackage(app);
        Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
        return app != null ? i.setPackage(app) : Intent.createChooser(i, null);
    }

    /** The same, for a tap on the notification */
    private static PendingIntent byHand(Context c) {
        return PendingIntent.getActivity(c, 3, hand(c).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** The notification. fine: with the button that ends it all; tap: what a tap opens, otherwise the app */
    private static void note(Context c, String title, String text, boolean fine, PendingIntent tap) {
        NotificationManager m = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        boolean he = kept(c).getBoolean("he", false);
        m.createNotificationChannel(new NotificationChannel(CHANNEL, he ? "חזרה בשעה" : "Back by", NotificationManager.IMPORTANCE_HIGH));
        PendingIntent open = tap != null ? tap : PendingIntent.getActivity(c, 4, new Intent(c, MainActivity.class).putExtra("page", "travel/map"), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CHANNEL).setSmallIcon(R.drawable.ic_stat_track).setContentTitle(title).setContentText(text).setStyle(new NotificationCompat.BigTextStyle().bigText(text))
            .setCategory(NotificationCompat.CATEGORY_ALARM).setPriority(NotificationCompat.PRIORITY_MAX).setContentIntent(open).setAutoCancel(!fine).setOngoing(fine);
        if (fine) b.addAction(0, he ? "חזרתי" : "I’m fine", own(c, FINE, 5));
        m.notify(NOTE, b.build());
    }
}
