# What R8 must not rename or throw out, because it is found by its name and not by a call in the code.

# Our plugins and services: the page calls them by name, and the manifest names them
-keep class app.papermap.** { *; }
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
