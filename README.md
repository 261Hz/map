# Paper Map

An Android map for walking, driving and the field, in English and Hebrew.

- **Map:** topographic, satellite and road pictures, up to zoom 22, with layers for radar, wind, warnings, public land, steepness, airplanes and more
- **Routes:** drawn by hand along trails, by bicycle, or by car with up to three ways, the traffic ahead, ice, works and signs
- **Compass:** to your goal, the sun or the moon, or true and magnetic north, in degrees or mils
- **Track:** recorded with the phone locked, taken in and out as GPX, with the satellites heard
- **How the position comes about:** each source with its error to scale, the satellites about you as in the sky or as lines, beside GPS, Wi-Fi/cell and Android's blend. Orbits: BKG, IGS
- **Two maps at once:** a drawn map and a photograph, moved together or each by itself
- **Your own screen:** the units, the numbers under the map, the buttons and the compass over it are chosen in Settings
- **Radio signals:** Wi-Fi, Bluetooth and cell transmitters, how far they are, and a position where their rings cross
- **Spoken directions:** the next turn, leaving the route, and a GPS that cannot be gone by, in English
- **A route by your own rules:** past a golf course or a building you name, out of areas and streets, in the shortest or your own order; three routes side by side; works in a saved area with no signal
- **Hard turns drawn large** from the real shape of the roads
- **Ways to compare:** by trails, quiet streets, climbing or firm ground, six kinds of riding, motorcycle and scooter, on the phone with BRouter (MIT license) and areas fetched ahead, or online by Valhalla or OSRM; one is taken and changed by hand
- **Whom to call:** the emergency numbers of the country you are in, and your place in the ways its rescuers and maps write it, read aloud
- **By azimuth and distance:** a route told leg by leg, with what runs beside it and what lies behind its end, in plain words or in the sounds of the radio alphabet
- **Marked trails:** of the whole world, by Waymarked Trails
- **Where am I, by a junction:** the directions of the roads that leave it are looked for among the junctions of the map
- **Your own map:** a photographed or paper map laid over the map; GPX, KML, KMZ and GeoJSON in and out
- **Outside receiver:** NMEA by Bluetooth's serial port or by TCP, RTK too
- **Back by:** the phone asks at an hour you set, and tells someone when you do not answer, by text, WhatsApp, Telegram, Signal or another app
- **Share with a group:** places between phones on one Wi-Fi or hotspot, closed with a word of the group; no server
- **Fire and police calls** of Seattle, Austin and San Francisco, and **roads seen from the air** in some 235 countries (not checked by anyone)
- **With no signal:** areas saved ahead, a position by steps when there is no GPS, a route card by azimuth, distance and paces, finding yourself by two landmarks, and the last position when the GPS is lost
- **Radar in its own blocks:** NOAA's super-resolution sweeps in the United States, RainViewer's squares elsewhere; which way the rain goes, when it reaches you, and the path of a storm under your finger with its hours
- **Clouds from space:** GOES, Himawari and Meteosat, by warmth
- **Alerts of every kind:** GDACS, USGS, NASA EONET, the National Weather Service, Environment Canada, Germany's NINA, Israel, Ukraine (own key), and the official feeds in the register of the World Meteorological Organization; each source is named, and one that did not answer is told
- **How far you can see, worldwide:** what airports measure (fog, smoke, sand, dust, ash), and the next day by Open-Meteo and CAMS
- **Around you now:** Bluetooth and Wi-Fi devices close by, seen from above, with distance, whether they come closer, and speed, each with its bounds; which side they are on after one turn about yourself. Two phones of a group give the speed and way of what passes. A recording by a road shows how much of it works there. Most cars send nothing, and one phone hardly notices a car before it passes
- **What the camera sees:** with the phone in a holder, cars, trucks, buses, people, bicycles, stop signs and traffic lights with their color ahead, drawn from above with distance, speed toward you and the time until they are here; recognized on the phone (YOLOX-Nano, Apache 2.0, by ONNX Runtime, MIT), no picture kept or sent. It can miss some and is no safety device
- **Photos from the street** about a point: Panoramax, and Mapillary with your own free token; where each was taken, which way it looks, when and by whom
- **Air and pollen:** the index of the American EPA, fine dust, ozone, sun, and the next 24 hours, worldwide; pollen in Europe (Copernicus by Open-Meteo)
- **Where rivers flood:** worldwide by a model of the European Commission, and river by river by the USGS in the United States
- **Sirens** heard by the microphone. It misses more than half of short ones and says so
- **Finer heights** where a country has measured its ground by laser and given it away (Mapterhorn, more than a hundred surveys)
- **Animals and plants seen** near the middle of the map, from iNaturalist
- **Way back by counting:** steps in each direction, and fences, streams or doors passed, turned round; no GPS needed
- **More maps:** what countries, states and cities publish for the place on the screen, new and old, trail maps, bare ground, sea and air charts (Editor Layer Index, CC BY-SA 3.0), and your own by address
- **Find things:** some fifty kinds, any tag of OpenStreetMap or a question in Overpass QL; on the screen, near you or along your route; only where several stand together, which also tells where you may be. Wikipedia, free photographs, and errors reported on the map
- **Lists:** pasted from text or from links of other maps, or kept from a search; with no signal too
- **Over open ground:** ways where no path is mapped, by slope, water and cliffs: direct, with little climbing, gentle, out of sight of a point, or carrying someone; blocked places, and flat ground
- **Leave the car:** where a car can stop for a place no car reaches, looked for from the goal outward
- **What can be seen** from a point, by the heights of the ground
- **Search for someone:** how far they can have gone over this ground, lines to walk, and how much your track has passed
- **Message for rescuers**, and a screen that stays on when you choose
- **What is coming:** buses, phones of your group and drones that tell their place, with side, speed and seconds; lights, bumps, crossings and railways ahead by the map. Cars and people round a corner are not seen, and it says so
- **Inside a building:** floors and rooms where OpenStreetMap has them, and the floor you are on by the barometer
- **Blocked roads:** under construction by the map everywhere; live closures, crashes and floods with your own TomTom key; works, message signs and road sensors of the US states
- **Passing cars:** the speed of a car from its sound

## Building

Node 24 is needed.

    npm ci
    npm test             # the numbers
    npm run build        # makes www/index.html
    python3 tools/ui-tests/app.py    # the page in a real browser; the other tests are beside it
    npx cap sync android # then open android/ in Android Studio

Every push to `main` is tested and built on GitHub. The APK is under Releases, unsigned unless the key is in the repository's secrets.

## Where things are

| | |
|---|---|
| `src/index.html` | the page, and the order in which its parts are loaded |
| `src/app.js` | which page is open, the settings, the first start, and what the map is given |
| `src/travel-ui.js` | everything that is seen of the map |
| `src/position-ui.js` | the numbers under the map, and the page Position: place, direction, satellites, sensors |
| `src/travel-host.js` | what the map asks for: heights, roads, land, warnings, saved areas |
| `src/net-core.js` | all fetching, and the store on the phone |
| `src/*-core.js` | the numbers; each has a test of the same name |
| `android/brouter` | BRouter, the engine that finds ways, as its authors wrote it |
| `android/app/src/main/java` | the phone's own side: recording, satellites, sensors, files |

## Rules

- No made-up data. What is not known is said to be not known. Pretended satellites and the like exist only in `tools/ui-tests`.
- Over the map stands only what changes what you do now. How a layer is doing is said under its name in Layers, and a sign is drawn only where there is room for it.
- An error circle is always to scale.
- No server of our own, and no key in the app. A key is the user's, and stays on the phone.
- An outside service is asked about an area or a rounded place wherever that will do, and not about the exact position.

## What it is built on

BRouter and its profiles (MIT), country-coder (ISC), Android's list of emergency numbers (The Android Open Source Project, Apache 2.0), map data © OpenStreetMap contributors (ODbL), marked trails by Waymarked Trails (CC BY-SA), hyparquet and fzstd (MIT), Microsoft Road Detections by way of Source Cooperative (ODbL).
