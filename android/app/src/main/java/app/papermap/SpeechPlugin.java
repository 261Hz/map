package app.papermap;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;
import org.json.JSONException;

/** Reads sentences aloud in English with the voice that is on the phone. The page's own speech does not work inside an Android app. */
@CapacitorPlugin(name = "Speech")
public class SpeechPlugin extends Plugin {

    /** The voice, once it was asked for the first time; null before that and after the app closes */
    private TextToSpeech voice;
    /** How many sentences were given last, to know the last of them */
    private volatile int count;
    /** Goes up with every new list, so that an old one that is broken off tells nothing more */
    private volatile int turn;

    /** What the voice is to Android: directions, which are heard over music */
    private static final AudioAttributes GUIDANCE = new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
        .build();
    /** Asks that music grows quieter while the voice speaks */
    private static final AudioFocusRequest QUIETER = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
        .setAudioAttributes(GUIDANCE)
        .build();

    /** Makes music quieter, or gives it its loudness back */
    private void duck(boolean on) {
        AudioManager m = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (m == null) return;
        if (on) m.requestAudioFocus(QUIETER);
        else m.abandonAudioFocusRequest(QUIETER);
    }

    /** Says the sentences of "list" one after the other. Rejects when the phone has no English voice. */
    @PluginMethod
    public void say(PluginCall call) {
        JSArray list = call.getArray("list");
        if (list == null || list.length() == 0) {
            call.reject("nothing to say");
            return;
        }
        getBridge().executeOnMainThread(() -> {
            if (voice != null) {
                begin(call, list);
                return;
            }
            // The voice needs a moment to start; it answers here when it is ready
            voice = new TextToSpeech(getContext().getApplicationContext(), status -> getBridge().executeOnMainThread(() -> {
                if (voice == null || status != TextToSpeech.SUCCESS || voice.setLanguage(Locale.US) < TextToSpeech.LANG_AVAILABLE) {
                    if (voice != null) voice.shutdown();
                    voice = null;
                    call.reject("no voice");
                    return;
                }
                voice.setAudioAttributes(GUIDANCE);
                voice.setSpeechRate(0.9f);
                voice.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String id) { tell(id, false); }
                    @Override public void onDone(String id) { tell(id, true); }
                    @Override public void onError(String id) { tell(id, true); }
                });
                begin(call, list);
            }));
        });
    }

    /** Puts the sentences into the voice's line, in place of what it was saying */
    private void begin(PluginCall call, JSArray list) {
        int mine = ++turn;
        count = list.length();
        duck(true);
        try {
            for (int i = 0; i < count; i++) {
                int r = voice.speak(list.getString(i), i == 0 ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, null, mine + ":" + i);
                if (r != TextToSpeech.SUCCESS) {
                    duck(false);
                    call.reject("not said");
                    return;
                }
            }
            call.resolve();
        } catch (JSONException e) {
            duck(false);
            call.reject("not text");
        }
    }

    /** Tells the page which sentence begins (its place in the list), and -1 after the last */
    private void tell(String id, boolean done) {
        String[] p = id.split(":");
        if (Integer.parseInt(p[0]) != turn) return;
        int i = Integer.parseInt(p[1]);
        if (done && i < count - 1) return;
        if (done) duck(false);
        JSObject o = new JSObject();
        o.put("i", done ? -1 : i);
        notifyListeners("at", o);
    }

    /** Stops in the middle of a sentence */
    @PluginMethod
    public void stop(PluginCall call) {
        turn++;
        if (voice != null) voice.stop();
        duck(false);
        call.resolve();
    }

    /** Lets the voice go when the app closes */
    @Override
    protected void handleOnDestroy() {
        if (voice != null) voice.shutdown();
        voice = null;
        duck(false);
    }
}
