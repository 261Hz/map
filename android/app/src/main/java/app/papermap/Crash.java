package app.papermap;

import android.content.Context;
import android.util.Log;

/** Keeps the last crash of the Android side, so that the page Diagnostics can show it next time. */
final class Crash {

    private Crash() {}

    /** Begins to watch. Whatever Android itself does after a crash still happens. */
    static void watch(Context any) {
        Context c = any.getApplicationContext();
        Thread.UncaughtExceptionHandler was = Thread.getDefaultUncaughtExceptionHandler();
        if (was instanceof Keep) return;
        Thread.setDefaultUncaughtExceptionHandler(new Keep(c, was));
    }

    /** The last crash, as text, or nothing */
    static String last(Context c) {
        return c.getSharedPreferences("crash", Context.MODE_PRIVATE).getString("last", "");
    }

    /** Writes the crash down, and then passes it on */
    private static final class Keep implements Thread.UncaughtExceptionHandler {
        final Context c;
        final Thread.UncaughtExceptionHandler then;

        Keep(Context c, Thread.UncaughtExceptionHandler then) {
            this.c = c;
            this.then = then;
        }

        @Override
        public void uncaughtException(Thread t, Throwable e) {
            try {
                String s = Log.getStackTraceString(e);
                c.getSharedPreferences("crash", Context.MODE_PRIVATE).edit().putString("last", new java.util.Date() + "\n" + s.substring(0, Math.min(4000, s.length()))).commit();
            } catch (Throwable ignored) { /* the crash itself matters more */ }
            if (then != null) then.uncaughtException(t, e);
        }
    }
}
