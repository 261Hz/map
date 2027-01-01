package app.papermap;

import android.Manifest;
import android.content.SharedPreferences;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** The page's side of "Back by": sets it, ends it, and tells how it stands. Checkin.java does the work. */
@CapacitorPlugin(
    name = "Checkin",
    permissions = {
        @Permission(alias = "notes", strings = { Manifest.permission.POST_NOTIFICATIONS }),
        @Permission(alias = "sms", strings = { Manifest.permission.SEND_SMS })
    }
)
public class CheckinPlugin extends Plugin {

    /** Sets it: {at: ms, grace: ms, to: a telephone number, text, via: sms | whatsapp | telegram | signal | any, auto: send by itself (texts only), he}. Asks for what it needs first. */
    @PluginMethod
    public void set(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notes") != PermissionState.GRANTED) requestPermissionForAlias("notes", call, "answeredNotes");
        else askSms(call);
    }

    /** Without notifications it could not ask, and so it is not set */
    @PermissionCallback
    private void answeredNotes(PluginCall call) {
        if (getPermissionState("notes") == PermissionState.GRANTED) askSms(call);
        else call.reject("notes");
    }

    /** Only when the message should go out by itself */
    private void askSms(PluginCall call) {
        if (call.getBoolean("auto", false) && getPermissionState("sms") != PermissionState.GRANTED) requestPermissionForAlias("sms", call, "answeredSms");
        else begin(call);
    }

    /** Without that permission it is set all the same, and the message waits for a tap. The state tells it. */
    @PermissionCallback
    private void answeredSms(PluginCall call) {
        begin(call);
    }

    /** Keeps it and sets the alarms */
    private void begin(PluginCall call) {
        Long at = call.getLong("at"), grace = call.getLong("grace", 0L);
        if (at == null || at <= System.currentTimeMillis()) {
            call.reject("past");
            return;
        }
        Checkin.clear(getContext(), "");
        Checkin.kept(getContext()).edit().clear().putLong("at", at).putLong("grace", grace == null ? 0 : grace).putString("to", call.getString("to", "")).putString("text", call.getString("text", "")).putString("via", call.getString("via", "sms"))
            .putBoolean("auto", call.getBoolean("auto", false) && getPermissionState("sms") == PermissionState.GRANTED).putBoolean("he", call.getBoolean("he", false)).putString("stage", "on").apply();
        Checkin.arm(getContext());
        state(call);
    }

    /** How it stands: {stage: '' | on | asked | late | sending | sent | failed | fine, at, grace, to, via, auto, t: when the last place was measured} */
    @PluginMethod
    public void state(PluginCall call) {
        SharedPreferences k = Checkin.kept(getContext());
        JSObject r = new JSObject();
        r.put("stage", k.getString("stage", ""));
        r.put("at", k.getLong("at", 0));
        r.put("grace", k.getLong("grace", 0));
        r.put("to", k.getString("to", ""));
        r.put("via", k.getString("via", "sms"));
        r.put("auto", k.getBoolean("auto", false));
        r.put("t", k.getLong("t", 0));
        call.resolve(r);
    }

    /** Which of the apps that can be named are installed */
    @PluginMethod
    public void apps(PluginCall call) {
        JSObject r = new JSObject();
        for (String via : new String[] { "whatsapp", "telegram", "signal" }) r.put(via, Checkin.installed(getContext(), via) != null);
        call.resolve(r);
    }

    /** Opens the waiting message in its app, for when the notification is gone */
    @PluginMethod
    public void hand(PluginCall call) {
        try {
            getActivity().startActivity(Checkin.hand(getContext()));
            call.resolve();
        } catch (RuntimeException e) {
            call.reject("none");
        }
    }

    /** One is back */
    @PluginMethod
    public void clear(PluginCall call) {
        Checkin.clear(getContext(), "");
        state(call);
    }

    /** The last place, while a time is set */
    @PluginMethod
    public void seen(PluginCall call) {
        Double lat = call.getDouble("lat"), lon = call.getDouble("lon"), acc = call.getDouble("acc", 0.0);
        Long t = call.getLong("t");
        if (lat != null && lon != null && t != null) Checkin.seen(getContext(), lat, lon, acc == null ? 0 : acc.floatValue(), t);
        call.resolve();
    }
}
