# What R8 must not rename or throw out, because it is found by its name and not by a call in the code.

# Android components are named in the manifest and created by the framework.
-keep class app.papermap.MainActivity { *; }
-keep class app.papermap.TrackService { *; }
-keep class app.papermap.Checkin { *; }

# Capacitor discovers these by their annotation and invokes methods by plugin method name.
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
# BRouter picks its way of reckoning by the name of the class
-keep class * extends btools.router.OsmPathModel { public <init>(); }

# What the page may call inside the web view
-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }

# WorkManager (the saved map pictures) makes these by reflection
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class * extends androidx.work.InputMerger { <init>(); public * merge(...); }
-keep class * extends androidx.work.ListenableWorker { public <init>(android.content.Context, androidx.work.WorkerParameters); }
-keep class * implements androidx.startup.Initializer { <init>(); }
