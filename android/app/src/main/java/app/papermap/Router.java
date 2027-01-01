package app.papermap;

import btools.mapaccess.PhysicalFile;
import btools.router.FormatJson;
import btools.router.OsmNogoPolygon;
import btools.router.OsmNodeNamed;
import btools.router.RoutingContext;
import btools.router.RoutingEngine;
import java.io.File;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Finds ways with BRouter (android/brouter, MIT license), on the phone and with no network.
 * Nothing of Android is used here, so that tools/router-test can try it on a computer.
 */
final class Router {

    /** The name of an area: the south-west corner of a square of five degrees, such as W75_N40 */
    private static final Pattern NAME = Pattern.compile("[EW]\\d{1,3}_[NS]\\d{1,2}");

    /** The search that runs now, so that it can be ended */
    private volatile RoutingEngine now;

    /** Whether this can be the name of an area. Anything else never reaches the disk. */
    static boolean named(String s) {
        return s != null && NAME.matcher(s).matches();
    }

    /** Null when an area file is whole, else what is wrong with it */
    static String check(File f) {
        try {
            return PhysicalFile.checkFileIntegrity(f);
        } catch (Exception e) {
            return String.valueOf(e.getMessage());
        }
    }

    /**
     * One way through all the points, as GeoJSON with what the map says of every piece.
     *
     * @param areas   the folder of the area files
     * @param profile the file that tells what each kind of road counts for; lookups.dat lies beside it
     * @param set     words of the profile that are set for this way
     * @param other   0 for the first way, 1 to 3 for others that differ from it
     * @param pts     latitude and longitude of each point
     * @param avoid   closed lines that the way stays out of, each latitude, longitude, latitude and so on; null for none
     * @param memory  megabytes that the search may use
     * @param most    milliseconds after which it gives up
     */
    String route(File areas, File profile, Map<String, String> set, int other, double[][] pts, double[][] avoid, int memory, long most) {
        RoutingContext c = new RoutingContext();
        c.localFunction = profile.getPath();
        c.keyValues = set;
        c.memoryclass = memory;
        c.setAlternativeIdx(other);
        List<OsmNodeNamed> l = new ArrayList<>();
        for (int i = 0; i < pts.length; i++) {
            OsmNodeNamed n = new OsmNodeNamed();
            n.name = i == 0 ? "from" : i == pts.length - 1 ? "to" : "via" + i;
            // millionths of a degree, counted from the south pole and from 180 west
            n.ilat = (int) Math.round((pts[i][0] + 90) * 1e6);
            n.ilon = (int) Math.round((pts[i][1] + 180) * 1e6);
            l.add(n);
        }
        if (avoid != null && avoid.length > 0) {
            List<OsmNodeNamed> no = new ArrayList<>();
            for (double[] r : avoid) {
                OsmNogoPolygon g = new OsmNogoPolygon(true);
                g.nogoWeight = Double.NaN; // closed, and not only dearer
                for (int i = 0; i + 1 < r.length; i += 2) g.addVertex((int) Math.round((r[i + 1] + 180) * 1e6), (int) Math.round((r[i] + 90) * 1e6));
                g.calcBoundingCircle();
                no.add(g);
            }
            c.nogopoints = no;
        }
        RoutingEngine e = new RoutingEngine(null, null, areas, l, c);
        e.quite = true; // no lines on the console
        now = e;
        try {
            e.doRun(most);
        } finally {
            now = null;
        }
        if (e.getErrorMessage() != null) throw new IllegalStateException(e.getErrorMessage());
        if (e.getFoundTrack() == null) throw new IllegalStateException("no track");
        return new FormatJson(c).format(e.getFoundTrack());
    }

    /** Ends the search that runs */
    void stop() {
        RoutingEngine e = now;
        if (e != null) e.terminate();
    }
}
