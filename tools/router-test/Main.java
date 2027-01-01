package app.papermap;

import java.io.File;
import java.util.HashMap;
import java.util.Map;

/** Runs the real engine with the app's own profiles on a small area (tests/data/router), and prints what it gives as one JSON object */
public class Main {

    /** args: the folder of areas, the folder of profiles */
    public static void main(String[] a) {
        double[][] pts = { { 50.0075, 8.7030 }, { 49.9960, 8.7230 } };
        String[][] all = { { "foot", "" }, { "foot", "trails" }, { "foot", "quiet" }, { "foot", "gentle" }, { "foot", "firm" }, { "foot", "marked" }, { "car", "" }, { "car", "avoid_motorways" }, { "trekking", "" }, { "trekking", "avoid_unsafe" }, { "trekking", "stick_to_cycleroutes" }, { "gravel", "" }, { "mtb", "" }, { "fastbike-verylowtraffic", "" } };
        StringBuilder s = new StringBuilder("{");
        for (String[] q : all) {
            Map<String, String> set = new HashMap<>();
            if (!q[1].isEmpty()) set.put(q[1], "1");
            s.append(s.length() > 1 ? "," : "").append('"').append(q[0]).append(':').append(q[1]).append("\":").append(new Router().route(new File(a[0]), new File(a[1], q[0] + ".brf"), set, 0, pts, null, 64, 60000));
        }
        // The same ends, with a square in the middle that is to be avoided (tests/ways.test.js looks whether the way stays out of it)
        double[][] no = { { 49.9984, 8.7094, 49.9984, 8.7110, 49.9994, 8.7110, 49.9994, 8.7094 } };
        s.append(",\"foot:around\":").append(new Router().route(new File(a[0]), new File(a[1], "foot.brf"), new HashMap<>(), 0, pts, no, 64, 60000));
        // An area that is not on the phone is told as an error, and so is a file that is not whole
        String said = "";
        try { new Router().route(new File(a[0]), new File(a[1], "foot.brf"), new HashMap<>(), 0, new double[][] { { 10, 10 }, { 10.01, 10 } }, null, 64, 60000); } catch (IllegalStateException e) { said = e.getMessage(); }
        s.append(",\"none\":\"").append(said.replace("\"", "'")).append("\",\"whole\":").append(Router.check(new File(a[0], "E5_N50.rd5")) == null).append(",\"names\":[").append(Router.named("W75_N40")).append(',').append(Router.named("../x")).append("]}");
        System.out.println(s);
    }
}
