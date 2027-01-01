// R8 must preserve framework/plugin entry points without disabling shrinking for the whole app package.
const a = require('node:assert/strict'), fs = require('node:fs');
const rules = fs.readFileSync('android/app/proguard-rules.pro', 'utf8');
const gradle = fs.readFileSync('android/app/build.gradle', 'utf8');
const manifest = fs.readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
a.ok(/minifyEnabled\s+true/.test(gradle), 'release minification stays enabled');
a.ok(/shrinkResources\s+true/.test(gradle), 'release resource shrinking stays enabled');
a.ok(!/-keep\s+class\s+app\.papermap\.\*\*/.test(rules), 'do not keep every application class');
for (const name of ['MainActivity', 'TrackService', 'Checkin']) {
  a.ok(rules.includes(`app.papermap.${name}`), `${name} has an explicit framework keep rule`);
  a.ok(manifest.includes(`.${name}`), `${name} is still a manifest component`);
}
a.ok(rules.includes('-keep @com.getcapacitor.annotation.CapacitorPlugin class *'), 'Capacitor plugin entry points are preserved');
a.ok(rules.includes('-keep class * extends btools.router.OsmPathModel'), "BRouter reflective profile models are preserved");
console.log('android-config: all checks passed');
