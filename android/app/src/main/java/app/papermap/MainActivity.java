package app.papermap;

import android.content.Intent;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

/** The one screen of the app: a web page (src/) with the phone's sensors, satellites and files beside it. */
public class MainActivity extends BridgeActivity {

    /** The app is opened */
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        // Before anything else, so that a crash in the lines below is kept too
        Crash.watch(this);
        // Capacitor finds its own plugins by itself; ours must be named before super.onCreate starts the page
        registerPlugin(AppsPlugin.class);
        registerPlugin(BarometerPlugin.class);
        registerPlugin(CheckinPlugin.class);
        registerPlugin(OrientationPlugin.class);
        registerPlugin(ReceiverPlugin.class);
        registerPlugin(RouterPlugin.class);
        registerPlugin(SensorsPlugin.class);
        registerPlugin(SignalsPlugin.class);
        registerPlugin(SpeechPlugin.class);
        registerPlugin(StepsPlugin.class);
        registerPlugin(TeamPlugin.class);
        registerPlugin(TravelPlugin.class);
        registerPlugin(TravelGnssPlugin.class);
        keepPage(getIntent());
        super.onCreate(savedInstanceState);
        // The map is drawn under the phone's bars; app.css keeps words and buttons out of them
        EdgeToEdge.enable(this);
    }

    /** A tap on the notification of a recording names the page to open. The web page asks AppsPlugin for it when it is ready. */
    private static void keepPage(Intent i) {
        String p = i == null ? null : i.getStringExtra("page");
        if (p != null) AppsPlugin.page = p;
    }

    /** The app was open already and is called again, by its icon or by a notification */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        keepPage(intent);
        // The app was already open, so the page will not start again and has to be told
        if (getBridge() != null && intent.getStringExtra("page") != null) getBridge().triggerWindowJSEvent("mapPage");
    }
}
