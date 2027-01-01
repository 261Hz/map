#!/bin/sh
# Compiles BRouter and the app's Router.java on this computer and writes what they give to a file. Usage: sh tools/router-test/run.sh out.json
set -e
cd "$(dirname "$0")/../.."
d=$(mktemp -d)
javac -nowarn -d "$d" $(find android/brouter/java -name '*.java') android/app/src/main/java/app/papermap/Router.java tools/router-test/Main.java
java -cp "$d" app.papermap.Main tests/data/router android/app/src/main/assets/router > "$1"
rm -r "$d"
