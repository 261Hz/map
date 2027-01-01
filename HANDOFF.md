# Notes on how the map is made

The first part is the state of the app now. What follows is older, from before the page was split into parts: what it calls `index.html` is now `src/app.js` and `src/travel-host.js`.

## Now (Dec 31, 2026)
- **Owner's wishes:** no labels over the map for aircraft and traffic; place and heading in full under it; satellites, their strength and Android's sources laid out as on an instrument, nothing decorative; no made-up data, no guesses shown as facts.
- **The voice on the way** (`prompt-core.js`, `VO` and `vo*` in `travel-ui.js`, tests `prompt.test.js` and `tools/ui-tests/voice.py`; Jan 1, 2027): each turn 30 s before it, and again 8 s before by car or at the place on foot and by bicycle; off the route; GPS lost, jammed or in disagreement. On by default, a button beside the next turn switches it. English only. It speaks only with the app in front, since the position stops with the screen. Music goes quieter (`duck` in `SpeechPlugin.java`). A turn is a change of road: a bend, or a turn within a road of one name, is not told. Never tried on a phone.
- **While a route is followed** one row stands under the map; a tap on it opens the numbers and the buttons (`ST.navMore`). He wrote that not enough of the map was shown. Meanwhile `quiet()` leaves the satellites, the circles of the sources and the sun's line off the map, unless the GPS is in question, and `navZoom` keeps the next turn on the screen (15 to 17) until someone zooms by hand.
- **A vehicle that stops** (`rider` in `heading-core.js`): he saw that the direction was right while moving and off at a stop. The way driven is kept and the gyroscope follows the turns; the compass takes over when the phone is tipped, after six steps, or after five minutes. The compass page always shows the compass.
- **A route by one's own rules** (`tour-core.js`, `tour-ui.js`, tests `tour.test.js` and `tools/ui-tests/tour.py`; Jan 1, 2027; his "routes by bellingcat"): places by kind or name with their real outlines; the point on a road within so many meters by which the way grows least becomes a fixed point of the route; what each adds is worked out on the phone. How near the finished route really passes is measured and told. Areas and streets to avoid (`PL.avoid`) are left out of our own nets (`shut`), given to BRouter as closed no-go polygons and to Valhalla as `exclude_polygons`; OSRM knows none, so every way is checked afterwards (`broken`). A street is closed by a small square in the middle of each block, so that it can be crossed. Order: Held and Karp, up to ten places.
- **Three routes** (primary, alternate, backup; `pm-travel-three`): drawn beside one another, and `join` takes one over from where one is. After a missed turn by car the places already passed are not gone back to (`ahead`).
- **Junction view** (`bend-core.js`, `BEND` in `travel-ui.js`): 30 s before a turn where an arrow may mislead: two roads within 50 degrees, a turn of 110 or more, five roads, a roundabout, or a second turn within 60 m. Shapes and directions are the map's; only the width is exaggerated.
- **A saved area** now holds landmarks and the roads for cars as well. Areas saved before this do not. No server of our own is used or wanted (his decision, Jan 1, 2027).
- **From his notes, not built:** making streets beside a kind of place cheaper instead of fixing a point (a factor under 1 would break the A* search as it stands; the others would have to be made dearer), a spatial index (an area is small enough to be read through), and the search in a Web Worker.
- **More engines** (`ways-core.js`, `ways-ui.js`; he asked for more engines and routes): OSRM beside BRouter and Valhalla, up to three ways; from Valhalla also the shortest, lit streets on foot, and "another like it". Both servers belong to FOSSGIS: one question a second, a link to report map mistakes, no heavy use; asked only by a button. GraphHopper and openrouteservice need a key and are not in. A second engine that works with no signal would have to be built into the app (Valhalla has one for Android); not tried.
- **The compass has no arrow by itself** (`cmpPick`): it used to point at the sun when there was no goal, and was taken for a wrong north.
- `src/position-ui.js`: the panel under the map (`panelHtml`, up to six numbers chosen in Settings) and the page Position (`SAY`: pos, dir, sat, sen). A missing number is a line.
- `layerState` in `travel-ui.js` says under each layer how it is doing. Over the map stand only warnings that change what you do now (`mapChips`).
- Signs take their room in order (`room`, `RANK`, `NEAR_ENOUGH`), so none covers another.
- Android's three sources (`listenToSources` in `TravelGnssPlugin`): satellites alone, network, fused, each with its own error; layer `prov` draws them to scale.
- `range` in `TravelGnssPlugin` reckons the distance to a satellite from the raw times. A position of our own by weighted least squares (as in Google's GnssLogger) would need the satellites' orbits, which the app does not have.
- Android lets the satellites go when the app is put away; `wake` asks for them again and forgets what was heard before.

## Photographs (Dec 31, 2026)
- **Owner's wish:** better resolution than Sentinel-2's 10 m, free, "but global too".
- Layer `sharp`: the official photograph of a country or state (`src/aerial-data.js`, made by `tools/imagery/make.py`) over Esri's world picture, from zoom 13. Elsewhere in the United States NAIP by USGS. A server that does not answer leaves the world picture.
- `ST.when`: New York's flights by year since 2000, or any edition of Esri's world picture since 2014 (Wayback). An edition's day is not the day of the photograph, and the page says so.
- Relief past zoom 16 in the United States: 3DEP bare ground at 1 m, lit from several sides. Abroad: Esri World Hillshade.
- Sources that did not answer on Dec 31, 2026, to be tried again: Luxembourg, Poland, North Rhine-Westphalia, Saxony-Anhalt, Ontario. Not tried: Massachusetts, Delaware, Rhode Island.

## What the owner's lists of professional tools still ask for (Dec 31, 2026)
He sent lists by another AI on imagery, OSINT, military, emergency, hunting, hiking, driving, sea and air, and the page of TAK (tak.gov). Check every claim in them before building on it.
- **Here already:** slope shading and avalanche slopes, sight between two points, public land and parcels, wildfires and warnings, hospitals and AEDs, trails, off-trail ways, wind, GPX, areas with no signal, work zones (WZDx), low bridges by OpenStreetMap, MGRS, range and bearing.
- **The name** is Paper Map, in Hebrew מפת נייר (the owner's, Dec 31, 2026). The app ID is `app.papermap` since build 16. Before that it had another one, so build 16 stands beside the older app and does not replace it; a copy saved in the old one opens in the new one.
- **Route card** (`src/card-core.js`, the sheet `card` in `travel-ui.js`, tests `card.test.js` and `tools/ui-tests/card.py`): legs by magnetic, grid or true azimuth, back azimuth, distance and paces, in degrees or mils; a leg by azimuth and distance, by a grid, or by a finger on the map. Method: FM 3-25.26 (2001, public). The pace count is empty until he enters his own. He asked for military methods as ideas, not for a copy of any program's look; weapons and fires are left out.
- **Where the idea began:** the chat "Building a map app" (May 2026), then named KnowYourWay (repository `knowYourWay`: a server and a Flutter page with a plain map; nothing in it is needed here). Its aim was to "reintroduce thinking into navigation": a paper map, north up, several routes at once, a panel of numbers, and the map beside the satellite picture. The first four are here. Two maps side by side are not built. The full plan was written with Gemini and was not to be read from here.
- **The crossing of the distances** (`src/fix-core.js`, `ownFix`/`drawLines` in `travel-ui.js`, `orbits` in `travel-host.js`, tests `fix.test.js` and `tools/ui-tests/crossing.py`): he asked twice for the trilateration, with GnssLogger's map as the example. The app works out a position of its own from the raw distances and BKG's broadcast orbits (1 MB, asked for only when it is shown, once an hour), by weighted least squares, and draws a line for each satellite where its distance alone puts the phone, beside the circles of GPS, Wi-Fi/cell and fused. Proven on real recordings: GPS station 0759, 120 moments, half within 1.2 m and 95 of 100 within 1.8 m; Galileo station CEDA with only four or five satellites, half within 13 m (its clock was 3 s off, old leap seconds, and was set right first). BeiDou has not been proven on a recording. Without internet there are no orbits; reading them from the satellites' own messages would mend that.
- **Two maps at once** (`ov.split`; `drawMap` calls `drawPane` twice, `secondLayer`): the original wish for a map beside the satellite picture. One under the other, side by side on a wide screen; `ST.fromPx`/`toPx` go by the half that is touched.
- **Wi-Fi and cell transmitters** (`src/signals-core.js`, `SignalsPlugin.java`, part `sig` of the page Position, tests `signals.test.js` and `tools/ui-tests/signals.py`): he asked for the distance and position of whatever is sensed. Measured by Wi-Fi round-trip time and by the timing advance of 4G and 2G; otherwise worked out from strength heard in 8 places or more, and shown only when the readings settle. 5G timing is left out: Android's pages disagree on its unit. Addresses that change (mostly people's phones) and `_nomap` names get no position. Nothing is saved or sent. Bluetooth is left out, since it is mostly things that people carry. Never tried on a phone.
- **Kp**: the present storm number is NOAA's minute estimate, the highest of three hours. Before, the forecast file was read and a predicted value (4.7, when 3.0 was measured) stood as the present one; he noticed it beside NOAA's own compass, with which the headings agreed to 2 degrees.
- **Wording:** he asked for neutral language (Dec 31, 2026). The app states what was measured and which source is used: "GPS check", "Differences found", "possible interference", "low confidence"; not "false", "believed", "doubtful". `sourceSay()` is the one place that names where a position comes from.
- **When the GPS is lost** (30 s without a position) or has not yet answered, `baseSpot()` gives the last good position with `last: true` and `saved: true`: no speed, no direction, a white marker, and its age in words. It is kept under `pm-last-fix`, which a copy of the data leaves out.
- **Jammed or false GPS** (`src/trust-core.js`, `trustNow` in `travel-ui.js`, rows on the page Position, tests `trust.test.js` and `tools/ui-tests/trust.py`). He was once where it was jammed or spoofed and Google Maps was lost. Four comparisons; `bad` makes `baseSpot()` go by Wi-Fi and cell (`net: true`) or hold the last good place; `doubt` only tells. The user can overrule it. The limits are our own and are named at the top of the file; they were never tried under real interference. Such points are marked doubtful in a track (`gps_false`).
- **Another app that sets the position** (Dec 31, 2026): he tried the check with Fake GPS. The leap to France was caught, but Wi-Fi/cell was set by the app as well, so the two agreed and it passed. Now Android's own mark (`isMock`) is read, and the raw distances are worked out and compared as soon as anything differs; the map goes by them, or by the last good place.
- **The live position on a phone** starts with the map (`liveSoon`), if location was allowed. Until Dec 31, 2026 it began only when the button of one's own place was pressed.
- **From his lists on finding oneself without GPS** (Dec 31, 2026; written by another AI, so each number in them is to be checked before use). Done: position against Wi-Fi and cell, jumps, time, gain with strength, two-point resection, the last place held.
  - Done as well: walking on by steps (`src/steps-core.js`, `StepsPlugin.java`, tests `steps.test.js` and `tools/ui-tests/steps.py`). No step length is assumed: his own pace count, or 100 m of straight walk measured by GPS (`pm-travel-step`). The error shown grows by the compass error, the length error, and a whole step for each step without a direction. Only with the app in front; steps with the screen off are counted and added to the error. Not after a ride. "I am at this point" and the two-landmark fix begin it anew. The phone has to point the way one walks. Never tried on a phone.
  - A phone can do, in this order: one bearing where one stands on a trail or road (modified resection); a satellite heard strongly though a hill hides it, by the heights already used for `sight`; a step in the receiver's clock (`FullBiasNanos`); each system of satellites solved by itself and compared (`crossing-core.js` has the distances); GPS height against the barometer; aiming off, attack point and catching feature on the route card; direction by the sun; the skyline against the heights; turns against saved roads.
  - Needs more than a phone: Starlink or Iridium Doppler (a radio receiver), AM nulls (a radio), wheel speed (a plug in the car). Wi-Fi and cell look-up with no internet needs a database on the phone; its size and license are not checked.
- **From his pictures of ATAK 5.6** (Dec 31, 2026): tools in a grid (done, under More); layers with an eye to hide each; one box with grid, height, magnetic heading, speed and error, and "NO GPS" in red; bearing and distance written along the line to a target, with the magnetic sign; a GNSS receiver by Bluetooth; the last place kept when there is no GPS.
- **Next, free and worldwide:** all that can be seen from a point (viewshed); a cross-section of the ground along a line; recent satellite pictures by date (NASA GIBS); fires worldwide (GIBS or FIRMS); KML in and out, so that TAK, Google Earth and CalTopo can open it; blending two base maps; search sectors.
- **Next, United States:** heights and weights of bridges (FHWA National Bridge Inventory) for a vehicle's own height and weight; flood zones (FEMA NFHL); PAD-US.
- **Large:** offline vector maps (Protomaps, PMTiles).
- **Not fitting:** paid imagery and parcels (Maxar, Regrid, Nearmap), PC*MILER, sharing live positions with a team, which needs a server or a radio.

## Travel: a map and a compass (Dec 30, 2026)

- **Owner's wish:** Travel is a map, the compass is a compass; usable for hiking, hunting, emergency services and military; explanations kept, but apart. Both fill the screen (`.tv-full`). The Travel tab opens `travel/map`; `travel/hub` is now "More". Mock-up: the design canvas "Travel map and compass".
- **Map** (`mapHtml`, `mapStats`, `navTarget`, `pickHtml`): three buttons below (Mark spot, Record, More), two at the side (layers, me). "Me" goes: center, turn the map the way you face (`ST.turn`), north up. A finger held on the map gives the point's MGRS/USNG, lat/lon, DMS, distance, bearing in degrees and mils, with Go, Mark and Share (`placeText`). The line of three figures opens the same for your own place. Going somewhere, or back to the start, takes one arrow and one turn. `ST.byHand`: only a map moved by hand means its middle; after the app fits the way on the screen, Mark spot still marks where you stand.
- **You are an arrowhead,** black with a white edge, never a blue dot (owner). With no direction it is a ring.
- **Compass** (`compassHtml`, `drawCompass`): a switch between your goal and "True & magnetic" (two rings after NOAA's calculator, our own drawing, without NOAA's name or sign), degrees or 6,400 mils. The page that hid the heading when the field looked bent was turned down by the owner: the heading always shows, with one line under it on how good it is.
- **Why it differed from NOAA's compass on the same phone (about 5 degrees):** `PMHead.heading` leans toward the back camera as soon as the top is raised. Pitch 40 and roll 9 make 6.4 degrees. `PMHead.compass` gives the top edge up to 55 degrees and goes over to the camera by 75. The finder and the sky keep `heading`.
- **180 from Google's orientation means "no valid figure"** (DeviceOrientation reference), not half a circle of doubt; it is now said as "Error not known yet", and the beam is drawn only from a known error.
- Not tried on a phone: the field really measured there (dip off by 84 degrees beside grade 3 of 3) is not explained.
- **Times** far from the chosen place use that place's own time zone.
- **Routing, weighed from the owner’s notes (Dec 30); snapping by hand is built (see below), the rest is not:** let the app plan by itself only on mapped roads and trails (Valhalla inside the app through `valhalla-mobile`, or BRouter; region files made beforehand). Off them, by hand: draw the way, and have the app measure and check it (climb, time, slope, daylight). No boat or flight navigation. Road closures (USDOT WZDx) could be a layer. Versions, sizes and licenses in the notes are unchecked.

## Travel: routes, radar and wind on the map (Dec 30, 2026)

- **A route of one's own** (`src/route-core.js` = `PMRoute`, `PL`/`plan*` in `travel-ui.js`): the route button, tap to add, drag to move. Pieces snap to OpenStreetMap trails and roads within 60 m (switch in the details), else a straight line, drawn broken. Ways tagged private or closed to walkers are never used for snapping. The way is worked out on the phone; Overpass is asked for a box rounded outward to 0.01 degree, never for the points. Six boxes stay in IDB (`travelosm`) for use with no signal.
- **What it says:** distance, climb (rises under 3 m left out), walking time (Tobler 1993, 3/5 off a mapped path), steepest piece, water without a bridge, cliffs, arrival against sunset, turn-back time (`turnBack`), forecast at the hour one gets there, directions.
- **Unknown is said, never passed over:** no terrain is NaN, "water and cliffs not checked" is a warning. It never calls a line safe.
- **Weather:** radar (NEXRAD in the US, else RainViewer) with its time, a warning color past 30 minutes; the wind arrows show where the forecast wind goes.
- **From the owner's notes, not built:** motor vehicles (bridge loads, soil), slope shading. Weather "go / no go" colors were left out: the limits differ by person and have no one source.
- Not tried on a phone. The screens were checked with stand-in OSM, terrain and forecast data.

## Travel: whose land, and areas for no signal (Dec 30, 2026)

- **Public land** (`src/land-core.js` = `PMLand`): USGS PAD-US "Public Access" service, squares of 0.2 degree. Planning boundaries ("Proclamation") and designations are left out, since they lie over private land too; the bases of the armed forces are found only there and stay. Four kinds: open, restricted, closed, not recorded, told apart by color and by dashes. Where records overlap the strictest is named. No record is "take it as private", never "free to enter". Open to visit is not open to hunt.
- **Property lines:** NY, NJ, CT, PA, VT, MD, WI, MT. Each service was asked for a real place on Dec 30, 2026 and answered; Massachusetts did not. Squares of 0.02 degree, from zoom 15. **Only outlines and row numbers are asked for, never owners' names, mailing addresses or values** (NJ redacts names by law; do not add them).
- **Along a route:** `PMLand.along` divides the way by land; a square that did not come is "not checked".
- **Areas for no signal** (`tvAreaSave` in index.html, "Save an area for no signal"): trails and water (whole box), heights at z13, public land, on wish property lines; the map pictures go on by the Travel plugin (USGS only). What did not come is listed as missing. `areas`: IDB `travelareas`; squares `land:US:i/j`, `lots:XX:i/j`; list `landidx` keeps 60 outside saved areas. Weather is never kept there.
- The report of a fault now has a line "Travel" (no place in it).
- Not tried on a phone; the drawing was checked with stand-in outlines, the services themselves in a browser.
- **Danger areas on a route, all countries** (`PMRoute.queryDanger`, `danger`, `meets`): firing and training areas, minefields, bases from OpenStreetMap, asked apart from the trails. `is_in` finds a zone so large that its border is far away; tried live on Dec 30, 2026 in the Negev (IDF zones 520 and 600). The days on which a firing zone is open are not known to the map and that is said. Crime or "bad neighborhood" flags are not made.
- **Zoom** (owner, Dec 30): to 22. World aerial has real tiles to 21 in places, asked with `blankTile=false` so that a missing one is a 404 and `drawLayer` shows the next one down; USGS Aerial past 16 is cut from USGSNAIPPlus. Past the sharpest tile the picture is only enlarged.
- **Saved map pictures were never drawn** until now: `TileWorker` stored them, and the map drew nothing with no signal. `storage()` now tells the folder and `drawLayer` reads the files through `Capacitor.convertFileSrc`. Must be tried on a phone in airplane mode.
- Compass next to NOAA's on the owner's phone, Dec 30: 330 against 331 true, 343 against 344 magnetic. On a small dial the inner ring has marks in place of numbers.

## Travel: warnings, help, and the map alone (Dec 30, 2026)

- **Hide button** (owner): the crossed-out eye puts away everything but the map, the arrow and the scale; a warning still shows. The eye or Back brings it back (`ST.bare`).
- **Official warnings on a route** (`planWarn`): api.weather.gov at up to five rounded points, with what the authorities send through it (evacuation, hazardous materials, shelter in place, police, 911 outage). US only; elsewhere "not checked". Never from an old copy. Layer "Warnings and wildfires": storm polygons (IEM) in one color with their names, and wildfire perimeters (WFIGS, under 100% contained, copy at most an hour old).
- **Help nearby** (`helpHtml`, `PMRoute.queryHelp`): emergency number (911 US; 101/100/102 Israel; else 112), one's own position to read out, nearest hospital, AED, fire station, police and so on, from OpenStreetMap; part of a saved area. Private AEDs and hospitals marked `emergency=no` are not offered.
- **Emergency vehicles:** no free public feed tells where cars and trucks are (HAAS Alert and the like are commercial). Helicopters are heard by their own radio and are shown, see below.
- **Start** (owner could not find how to start, Dec 30): the route's bar has Undo, Details, Close, Start; a drawn route that is not followed shows "Start" above the buttons of the map. A tap on a warning sign opens what it warns of.
- **Saves the area by itself** (owner): on Wi-Fi, with the Travel map open and a GPS fix within 300 m, a box 3 km each way, and round a route when it is started; the last three are kept; switch in "Area with no signal"; no map pictures once they fill 300 MB.
- **Real data, owner's phone, Dec 30:** a way through a city followed the streets much as Google's. It is a walking way; driving (one-way streets, turn bans, traffic) is not built. For that, Valhalla on the phone is the engine to weigh first.

## Travel: by car (Dec 30, 2026)

- `src/drive-core.js` (`PMDrive`), on the phone, from OpenStreetMap: search over pieces of road (so that forbidden turns hold), one-way streets, limits, private and closed roads, barriers, "local traffic only" (free at the ends, four times its time in passing), unpaved roads, tolls, lowest clearance, 10 s a traffic light, 5 s a corner. Nets: all roads up to 400 km²; tertiary and up to 2,500 km² with every road near the ends; primary and up in boxes along the way to 30,000 km²; farther, Google Maps. The last three nets stay on the phone (IDB `travelroads`).
- **Not known, and said so:** works, most closures, hours (traffic: see "The traffic ahead") (`:conditional`), forbidden turns by way of another street (`via` a way), limits of weight. "Open in Google Maps" is there for live traffic; it is the one place where exact points leave the phone, by the user's own press.
- **Following** (`planAt`, `planStep`): one's place is measured along the way, not by nearness to a corner, so a fast car does not jump over a turn. By car, 8 s off the way (over 40 m) and the way is found again from the net on the phone. The arrow shows the coming turn by car, the direction of the next place on foot. `PMTravelUI.onFix` is open for test drives.
- One engine of our own was taken and not GraphHopper, Valhalla or OSRM: the data is asked for each trip, and none of them runs on such data without building its own files first. For whole regions without signal, weigh Valhalla with tiles.
- Across open ground with no trail: built, see the next section.
- **Up to three ways by car** (`PMDrive.routes`, owner's notes): streets already used are made dearer and the search is run again; kept only when at most 60% of its time is shared and it is at most 35% longer. Times shown are the true ones.
- **Direction without the magnet:** moving in a car (over 2.5 m/s) the direction is that of travel from GPS, not the compass. Layer "Line to the sun": a ray to the sun and a dashed one along the shadow.
- Speeds learned from one's own drives, 511 and WZDx closures: weighed, not built.

## Travel: open ground, sight, bearings, aircraft (Dec 30, 2026)

- `src/field-core.js` (`PMField`), all worked out on the phone. Tests: `tests/field-core.test.js`.
- **A way with no trail** (`route`, `planOver` in travel-ui.js): when no trail joins two points, or always with "Leave the trail where open ground is quicker". A grid of at most some 40,000 squares joined to every trail point in it, so a trail is entered and left wherever that is quicker. Cost: Tobler's walking time, 3/5 of it off a path. Walls, tested as lines and not as squares: lakes, rivers and canals, cliffs, motorways, danger areas, wildfires, land recorded as closed (not for a mapped trail through it), slopes over 45°. Trails may cross water. A stream is no wall and is told of. Nothing outside the box that was read is entered. To 15 km between two points.
- An end that lies on closed ground is still reached, and that is said. When no way is found the straight line stays, with the reason; "the straight line is not a way".
- **Not known, and said so:** brush, swamp, fences, crops, whether private land lets one in.
- **"Hidden from me?"** (`sight`): bare ground only, earth's curve with 7/6 of its radius for the bending of light, eyes 1.7 m up. Not "I can see it": trees and houses are not in the heights.
- **Where am I, with no GPS** (`resect`): two to four landmarks held on the map, their bearings by the phone or typed. It tells how far one degree of error moves the place. Bearings that do not cross ahead give no place.
- **Helicopters and airplanes** (layer, off at first): adsb.fi or adsb.lol, every 12 s while the map is open, place rounded to 0.1°. A helicopter that turned one and a half times within 3.5 km is marked as circling (`circles`). Shown is only what the aircraft sends and what the list calls it. **It is never called police by guess from a call sign or a flag** (owner's notes did so): news, rescue and survey helicopters circle too.
- **From the owner's notes, not built:** scanner decoding (P25, DMR, Whisper) needs a radio receiver on the phone, and following the signals of encrypted police radios or single units is left out on purpose. NOAA Weather Radio alerts are the same ones that come from api.weather.gov. Open 911 lists exist city by city (Seattle's fire list); not built.
- Not tried on a phone or on real ground. The screens were checked with stand-in data.

## Travel: finding places and the tools of the field (Dec 30, 2026, night)
- **Owner's wish:** "search for place etc, anything hunting, hiking, military maps have." `src/ground-core.js` = `PMGround`; in travel-ui.js `findHtml`/`findGo` (own marks, Nominatim, Open-Meteo, coordinates, MGRS, UTM), a point by bearing and distance, `measureHtml` (length and area; acres, sq ft, or dunam), layers "How steep the ground is" (`drawSteep`: classes of avalanche maps from 27°, mean over 20 m or more) and "Water, shelters, camps, trailheads, peaks" (`drawSpots`: also hunting stands, caves, fords, gates, old mines), kinds of marks (`MK`, kept as `sym` in the GPX), "Way by car / on foot" to any point. Tests: `tests/ground-core.test.js`, `tools/ui-tests/ground.py`.
- A canvas in Hebrew turns the single letters N, E, S, W into words, so signs on the map must not be one of them alone.
- **Not built:** hunting seasons, units and legal hours (each state its own, no one source), property owners' names (left out on purpose), other people's trail reports, the owner's own PDF maps (next).
- **Daylight left** (owner): the first cell under the Travel map (`lightLeft`, `lightCell`): to sunset, then to the end of civil twilight (sun 6° down), then to first light and sunrise. Light only. Hills are not known to it.

**From a recording of the phone itself (GnssLogger, December 31, 2026, 61 s)**: the receiver check gave no alarm. Put through the sum of `fix-core.js`, the residuals of the first frequency (L1, E1, B1) place the phone 10 m from the reference of GnssLogger, those of the second (L5, E5a, B2a) 5 m, and GPS with Galileo on the second 4 m. A fake location app was on; it does not reach the raw data, but the reference of GnssLogger may have come from the phone's position. It was not checked, so this compares the two and proves neither. The ± is therefore twice the figure of the sum. The second frequency of GPS and Galileo is now in the sum, with its own clock and the air times (f1/f5) squared; that of BeiDou is not, since its delays are not in the orbit file.

**Against surveyed places, on real phones** (public samples of the Google Smartphone Decimeter Challenge, with the satellite places from the sample's own table and not from our orbits): Pixel 7 Pro, 5 moments, 2 to 4 m off with both frequencies; another phone of 2022, 6 moments, 2 to 6 m. All inside the ±. The second frequency made it steadier, not clearly closer.

**True north under a false position**: the compass is told of the place through `tellCompass()` (before, only when it started). While the phone's position is not believed, the angle that Android put on is taken off by the mean difference between its two compasses. Not tried on a phone.

**Signing (since Dec 31, 2026)**: the key is not in this repository and must never be. The key that stood in the history before (`map.keystore`) is dead: the app is no longer signed with it. GitHub builds `map-unsigned.apk`; it is signed elsewhere with the owner's `paper-map.p12` (alias `map`) by Android's `apksigner`, whose source is on GitHub (LineageOS/android_tools_apksig). With the secrets `MAP_KEY` (the file in base64) and `MAP_KEY_PASSWORD` set, GitHub signs by itself and gives `map.apk`.

## Signals and ways (Dec 31, 2026)

- **Owner's wishes:** distance of Wi-Fi by strength; every radio signal that tells the position, crossed on the map, from anywhere; routing engines that can be fetched; routes to choose from and to change by hand, and not by "fastest" or "shortest". No way is called the best, and the order says nothing.
- **Signals** (`signals-core.js`, `SignalsPlugin.java`): Wi-Fi, Bluetooth, cells. By strength alone `byLevel`: ITU-R P.1238-3, N 28, scatter 8 dB, power 20 dBm until five known senders tell better; shown as ≈ with bounds of 68 of 100. Places that were learned are kept (`pm-signal-sites`, at most 3000). `locate` weighs all known senders at once (`likely`); in the simulation of `signals.test.js` half the positions are within 19 m. It counts as Wi-Fi and cell when the GPS is lost (`netNow`). beaconDB only by its button; random addresses and `_nomap` names are never sent. Cells have a distance only by timing advance. FM, AM and TV are not open to apps.
- **Ways** (`ways-core.js`, `ways-ui.js`, `RouterPlugin.java`, `Router.java`, `android/brouter`): BRouter in the app; areas of five degrees from brouter.de, by a button. `foot.brf` is ours, with five characters. `tools/router-test/run.sh` runs the real engine on a small real area (Dreieich, from BRouter's own test map) and the build compares it with `tests/data/ways.json`. Valhalla of FOSSGIS is the second engine, by choice, points rounded to four decimals.
- **After a way is taken** its character stays (`PL.like`), and a piece that is moved is worked out by it. Points that a way put in are marked `auto`; they are not sent as places to pass when ways are compared again.
- **Not tried on a phone:** all of it. Not known: how large the areas are, and how long a search takes over a long distance.
- Next: by bicycle (BRouter's strength; the map has no such mode yet), names of roads (BRouter's files have none), other weights set by hand.
- **History:** rewritten on Dec 31, 2026, to take out the old key and places from the tests. Tests use open country west of Albany and Dreieich.

## Countries, legs, bicycles, trails (Dec 31, 2026, night)

- **Whom to call** (`country-core.js`, `emergency-data.js`, `guide-ui.js`): the country by place, offline (`@rapideditor/country-coder`, ISC). Numbers: Android's own list, `packages/services/Telephony/ecc/input/eccdata.txt`, revision 2. Other lists differ for some countries (Morocco: 19 and 15 from a landline, 190 and 150 here). The country of the cell network is asked too (`Apps.phone`), and both are shown when they differ.
- **Telling the place:** degrees, degrees and minutes, US National Grid or MGRS, Plus Code, and the country's own: Ordnance Survey, ITM, LV95, and GCJ-02 in mainland China. Checked against PROJ. what3words is left out: it is closed and needs a license.
- **Which countries receive the phone's place by themselves** (`AML`): a list of October 2024. Renew it from eena.org.
- **Legs** (`speak-core.js`, `SpeechPlugin.java`): after FM 3-25.26 (2001, public). TC 3-25.26 (2013) has restricted distribution and was not used. The voice is the phone's own; English only.
- **Bicycle:** BRouter's own profiles, unchanged (trekking, gravel, mtb, fastbike-verylowtraffic); their time is the engine's. Motorcycle and scooter only by Valhalla, since BRouter calls its moped profile a trial.
- **Emergency vehicles:** no public source gives the places of ambulances, fire trucks or police cars. Aircraft are marked by their flight sign and owner's name (`PMPlanes.role`). Some cities publish fire calls (Seattle, Austin, San Francisco, San Diego, Winnipeg): not built.
- **Also from his notes:** a place of one's own as the origin of a grid where there is no map (camp, entrance); marks that run out; a sketch or a photographed paper map laid on the map.
- **Not tried on a phone:** all of it.

## Tools that stand for themselves (Dec 31, 2026, late)

- **Owner's wish:** "Build everything else": all that was listed as missing. Each is a sheet in `src/tools-ui.js`, with its numbers in a file of its own and a test.
- **Junction** (`junction-core.js`): all that fit are listed; "fit about equally" is said. Needs the roads on the phone (a saved area, or the last ones asked for).
- **Files** (`files-core.js`): read by what is in them. The old GPX import and export on the page Track were broken (the track was left out of the file, and not taken in): both go through working code now.
- **Photographed map** (`paper-core.js`): two pins turn and size it, three or more stretch it. A strong slant is not undone.
- **Outside receiver** (`nmea-core.js`, `ReceiverPlugin.java`): the phone's own position is left aside while it speaks. Not USB, not Bluetooth LE. Without GST its error is told as rough (HDOP times 5 m).
- **Back by** (`Checkin.java`, `CheckinPlugin.java`): alarms that outlive the app and a restart. The text message goes by itself only when switched on (SEND_SMS). If the phone was off at the hour, it gives five minutes before it sends.
- **Group** (`team-core.js`, `TeamPlugin.java`): UDP to all, port 47474, AES-GCM with a key from the group's word. Android 17 asks for ACCESS_LOCAL_NETWORK. Only while the app is open.
- **City calls** (`calls-core.js`): three cities; medical calls are left out on purpose. Winnipeg, San Diego and Richmond publish too, in other forms.
- **Roads from the air** (`airroads-entry.mjs`, joined by esbuild in the build): the size is told before they are fetched; those that OpenStreetMap has are left out when its roads can be asked for (up to 400 km²).
- **Countries:** nothing is made for one country. Checked by name: Egypt, Israel, Canada, Brazil, Argentina, Chile, Colombia, Bolivia, Peru, Ecuador, Venezuela, Uruguay, French Guiana, Morocco, China, Britain, the US.
- **Not built:** judging a country from a photo (needs a large trained model), the skyline by the camera, the barometer against the terrain, photos on a mark, fuel and charging, a printed sheet.
- **Not tried on a phone:** all of it, and above all Bluetooth, the text message and the group, which a browser cannot try.

## A calmer map (Dec 31, 2026, late)

- **Owner's wish:** "Map screen is cluttered. We have to show critical info and hide others", "easier way to clear directions and track", and the page More went to its top after a tap.
- **Over the map** stands the speed limit and one line, the most urgent (`mapChips`); "+2" opens the rest. The key of the crossing is four dots until it is tapped. Do not add a chip that is not urgent: say it under its layer.
- **Beside the map:** find, layers, center. With a sheet open only center. Route is in the row below; "Only the map" and "Turn all layers off" are in Layers.
- **Under the map:** the place in one line; the numbers open by the arrow and stay as they were left (`pm-travel-tiles`).
- **Clearing** (`wipeRoute`, `wipeTrack`): one tap, no question, twelve seconds to undo. `pm-travel-wiped` keeps the phone's own recording from coming back.
- **Scrolling:** a page or sheet drawn again stays where it was (`render`); More and Settings are found again at the same place (`DOWN` in app.js). A sheet opened from More goes back to More.
- **Text messages:** Newer Android refuses SEND_SMS to apps that were not installed from a store, until "Allow restricted settings" is pressed on the app's page. "Back by" says so and opens that page.

## Satellites without lines, and other message apps (Dec 31, 2026)

- **Owner's wish:** "is there a different way to show satellites? Not lines?", with GnssLogger's map as the example ("Hate to copy"), "Or military?", and "different messaging apps".
- **Satellites on the map** (`drawSky`, `ST.satAs`, chosen in Layers): about you as in the sky (the default), as lines, or hidden. The ring is the horizon and has no meters in it; the sheet says so.
- **The raw position's error is an oval** (`oval` in `fix-core.js`), from the covariance of the solution, for 68 of 100, like Android's circles. Military figures are often CEP, 50 of 100; do not mix the two without saying so.
- **Back by through other apps** (`via` in `Checkin.java`): WhatsApp (`wa.me`) and Telegram (`tg://resolve?phone=`) open at the number with the text; Signal gets only the text, and the user picks the person; "Another app" is Android's list. None of them can send without a tap, and the sheet says it. Not tried on a phone.

## Radar, alerts, sightings, counting (Dec 31, 2026)

- **Owner's wishes:** "radar scope style blocks ... storm paths to see if it intersects with you" (with two pictures of RadarScope as the example, not to be copied), "any alert. Bombs, natural disaster, artificial disasters, security alert", "Animal spotting", "step count, any count etc in order to retrace yourself".
- **Radar** (`src/scope-core.js`, `scope` in `travel-host.js`, `SC` in `travel-ui.js`): Level III product 153 (N0B) from `unidata-nexrad-level3`, unpacked by our own bzip2; checked against MetPy on real files in `tests/data/radar` (same count, sum and top). Airport radars (T...) do not send N0B and are not in the list. Below zoom 7 the national picture is drawn as before.
- **The way of the rain** (`motion`): two sweeps 8 to 30 minutes apart laid over each other, 2 km cells. `comes` reads the sweep upstream of you for the next hour. In the radar's storm table the direction is the one a storm comes FROM (checked against the forecast places in a real NST file).
- **RainViewer** allows one color scheme and zoom 7; colors are turned back to dBZ by its published table.
- **Clouds** (`clouds`): NASA GIBS and EUMETSAT, looked for from half an hour back.
- **Alerts** (`src/alerts-core.js`, `alerts` in `travel-host.js`, `src/watch-ui.js`): official senders, except the relay Tzofar for Israel, since the Home Front Command answers only inside the country. FEMA's own feed (IPAWS) needs an agreement with FEMA. Asked only while the app is open; every 15 s in Israel, else every 3 minutes. Not a siren, and the sheet says so.
- **Counting** (`src/retrace-core.js`): a turn is taken when six steps in a row point elsewhere. Kept through a restart (`pm-retrace`).
- Not tried on a phone: all of this section.
- **Visibility** (`src/sight-core.js`, `sight` in `travel-host.js`): "Visibility issues. Sand smoke etc", "Worldwide". METAR by box from aviationweather.gov (distance in miles; "10+" and "6+" mean at least), Open-Meteo `visibility`, CAMS dust and fine particles. Over the map only when an airport within 60 km measured under a mile.
- **Sun and moon** stand on the rim of both dials and in the sky of satellites (`drawSunMoon`, `bead`): "keep the sun position and moon", on the compass and not as lines on the map. Checked against PyEphem.

## Each map by itself, units, and what stands on the screen (Dec 31, 2026, night)

- **Owner's words:** "Ability to control maps independently. Add different units of measure toggle on settings. Choose what to show on bottom display and hide buttons but show stats. Show compass on top."
- **Two free maps** (`ST.two`, `camSwap`, `touchPane`): the fields of `ST` (follow, turn, pan, zoom) always belong to the map that was touched last; the other one's are kept in `ST.two.other` and put in only while it is drawn. While it is drawn `ST.quiet` is set, and whatever fetches by the middle of the map must return at once then, or the two would ask in turn without end.
- **Units** (`unitsNow` in `app.js`, `units()` in `travel-ui.js`): four sets, or each by itself. `host().us` now means only "miles".
- **Under and over the map** (`prefsOf`): `place`, `btns`, `top`, and up to nine numbers.
- **Arabic:** he asked for all the text so as to translate it. The table was made from the code by `t('English', 'Hebrew')`; when it comes back, the third language needs `t()` to look the English up in a table, right to left like Hebrew.
- **No scent, and no fixed places** (owner): the wind is told by its direction only; the examples in the search box are made from the place where one is. What names a state or a city now is only the source of its data.

## Before going, and when one is lost (Jan 1, 2027)

- **Owner's wish:** the next build with all that was listed. Made on the branch `next-build`, beside the build of the same night that added the maps of the world and the finder, so nearly all of it stands in files of its own.
- `src/ready-ui.js` (`PMReady`, `READY` in travel-ui.js): a number of sheets. Reached from More ("Before you go", "When you need it"), from a held point ("Ways out, signal, river, tides" under "More for this point", which sets `P.at`; from More it is always oneself), from My places ("Photo, note") and from "Fix with no GPS".
- **Ways out** (`out-core.js`, `byTrail`, `byDirection`): only roads where cars drive; tracks, service and private roads are no way out. The straight lines tell of rivers, water and cliffs, and say that they know nothing of brush and fences.
- **Signal** (`cover-core.js`): what was measured is kept apart from what was reckoned. Measured only while "Radio signals" is on, in squares of 55 m (`pm-cover`, on the phone only). The limits of the bars are Android's own (`CarrierConfigManager`). A mast of unknown height counts as having none.
- **Pack the route** (`kit-core.js`, `boxes`): one box round the whole route up to 390 km², since `osm()` looks for one area that holds all of a question; else boxes one after the other, twelve at most.
- **How old is it** (`agesOf` in travel-ui.js): a layer that is added must be added there as well. The maps of the finder are not in it yet.
- **On a trail, no GPS:** one bearing, or the height by the barometer, which is set where one's place is known (`pm-baro-zero`). Its ± begins at 8 m, our own figure, and grows with the trend of the pressure when that is known.
- **How not to miss it:** aiming off, attack point, catching feature (FM 3-25.26, 2001). The degrees are the compass's own error or the user's; none is made up.
- **Print:** `#rd-paper` with its own rules in map.css; `Apps.print` is Android's own printing (also PDF). Checked as a PDF in Chrome: 190 mm came out as 190 mm. The Java has not been compiled here.
- **Photos on marks:** `markpic:<id>` in the phone's store, not in the copy of the data. `until` on a mark takes it off the map, and it stays in the list.
- **Not tried on a phone:** all of it. Tests: `out`, `cover`, `kit` and `tools/ui-tests/ready.py`.

## Small failures of the GPS, and data for the whole world (Jan 1, 2027)

- **Owner's wish:** a critique he sent (by another AI) of apps that lose the GPS, and then: "We just need more data and now that we know whats out there, we can fill in the gaps".
- **Small failures** (`hold-core.js`, `HOLD` in travel-ui.js): `trust-core.js` takes only leaps over 2 km. Now the position is compared with the GPS's own speed over 20 s: a leap of about 50 m or more past the errors, or a position that stands still while one moves. It only tells (`k: 'doubt'`, `small`) and moves nothing. **A slow drift is not noticed by it**, and a test says so; only Wi-Fi/cell shows it, past 500 m.
- **Check the GPS** (sheet `check`): height against the ground (geoid counted), satellites heard through hills, the field about the compass. By a button, since it needs heights.
- **Practice:** five failures put in on purpose in `onFix`, 15 s after the press, five minutes at most, with a warning over the map. Nothing of it is kept (`HOLD.p` is asked in `lastKeep` and where the track is recorded). It is the way to measure outdoors what really is noticed.
- **World layers** (`world-core.js`): months with water (JRC, to zoom 13), trees in the year 2000 (Hansen), fires and heat of yesterday (GIBS). Rivers: GloFAS by Open-Meteo's flood service (free for non-commercial use only). Landmarks: OpenStreetMap, with "I see it" into "Fix with no GPS".
- **Looked at and left out:** GIBS flood map (`MODIS_Combined_Flood_3-Day`): an empty picture, not understood. GPSJAM: made from ADS-B Exchange, whose terms forbid derived works. Withheld satellites (`classfd.tle`): says nothing about where one is.
- **From his lists, still open:** nothing (all built on Jan 1, below). His lists name files that are not in this repository (`wayfinder-backend`, `sat_sidecar.py`, `provenance-core.js`).

## Maps, finding, open ground and searching (December 31, 2026)
- `src/atlas-data.js` is made by `tools/atlas/make.py` from the Editor Layer Index and from the list `MORE` in that file. Each map of `MORE` gave a picture in a browser; those of the index were not all asked. `tools/atlas/check.py` asks each for a tile and needs the open internet. The app tells when a chosen map gives no picture, and the usual map lies under it. Maps that need a key or run on volunteers' servers are left out, but for CyclOSM and OpenTopoMap.
- A base map with `more: true` stays out of the short list (`PMTopo.bases`).
- Overpass is asked with a box round a rounded place. Wikidata was not used: its server refused the test, and Wikipedia's own search serves.
- `src/terrain-core.js` cuts the land into at most some 190 by 190 squares, so on a long way one square is wide (60 m on 8 km) and a narrow gap can be missed. The forest, fences and mud are not known to it. Its speeds are Tobler's.
- The distances at which lost people of each kind are found (ISRID) are a database that is sold, and are not here.
- The screen is kept on by `AppsPlugin.keepScreen`, a flag of the window: no permission, and it ends by itself when the app is left.
- Not tried on a phone yet.

## Joined, tides, and Arabic (Jan 1, 2027)

- The branch `next-build` holds the build of 23:27 as well. Where both had made the same thing (what can be seen, search patterns), the sheets of `find-ui.js` were kept and the others taken out.
- **Tides** (`world-core.js`, `tides` in travel-host.js, sheet `tide`): the nearest of NOAA's stations within 40 km in the United States and its territories, otherwise Open-Meteo's model of the sea, whose turns are found by a parabola through three hours. Two zero heights: lower low water at NOAA, mean sea level in the model. Both servers were asked on Dec 31, 2026 and answered.
- **Arabic:** the code keeps `t('English', 'Hebrew')`. `src/lang/ar.txt` holds the Arabic by its English, and `scripts/arabic.mjs` puts it in while the page is built; the build says how many phrases have none. **A new or changed English phrase needs its Arabic there**, or it stands in English. His own lines stand first in the file; the rest was translated by machine and nobody who speaks Arabic has read it. Names of maps (atlas) and of sources stay as they are. `tools/ui-tests/arabic.py` looks at every page and sheet.
- `he()` still asks only for Hebrew. For "right to left" use `rtl()`, for dates `loc()`.

## The saved map over the chosen one, and the deeper things (Jan 1, 2027)

- **The bug:** in `drawPane` the saved USGS squares were drawn last, over any other map, with a signal too. Now what was saved stands in only for squares that did not come (`SEEN`), or is sharper and of the same map. Pictures that failed are asked for again after 15, 30, 60 and 120 s (they never were), and the store of pictures drops the one unused for the longest time (900, was 400 by age). The report tells for each server how many pictures came and how many did not.
- **Newest clear satellite** (`fresh-core.js`, layer `fresh`): Sentinel-2, 10 m, through Microsoft's Planetary Computer, no key; by day, with clouds, and three ways of color. "Satellite, yesterday" is 375 m a dot and says so.
- **Drawn map** (`vector-core.js`, layer `vector`): OpenFreeMap's squares, painted on the phone, names upright and by language. It lies under everything when there is no signal. Saved with an area only when a person saves it, since the server asks that (3000 squares at most, four at a time, a name in User-Agent). `tests/mvt-make.js` makes squares for tests.
- **Overture** (overlay `overture`): roads that the drawn map lacks, in magenta, and house numbers, from PMTiles in parts. Overture says that these files are for looking, not for production, and keeps two editions: the newest is looked up in the store's list.
- **Galileo's signature** (`osnma-core.js`, sheet `signed`): tested on messages that were really sent (2022, 2023). Android must hand over I/NAV pages, and many phones do not: then the sheet says that none came. SHA3 and CMAC chains are not read (not in use when written). `TravelGnssPlugin` sends the bytes as `hex`.
- **Gyroscope** (`keeper` in heading-core.js): leads while the field is bent; its drift is measured, not assumed. Also after north was found by hills.
- **Steps on trails** (`onWays` in steps-core.js; a switch on the sheet `trailfix`), **hills by camera** (`ridge-core.js`; permission CAMERA), **between houses** (`gaps-core.js`), **flat open ground**, **repeaters**, **airspace** (United States), **recordings** (`replay-core.js`): sheets in `deep-ui.js`.
- **Turning round** (`turn-core.js`): the body shades satellites one after another; false ones from one transmitter all at once. The phone is held with the screen toward the person, since the heading is that of its back.
- **GPS of the aircraft** (`watcher` in air-core.js): half an hour back, aircraft that never had it good are left out, three bad ones at least, 2 and 10 of 100 as limits; leaps and heights as signs of false signals. It is about the sky, not the ground, and changes nothing in the app's own checks.
- **Not built:** ships (AIS; every free feed needs a key), airspace outside the United States (OpenAIP needs a key), snow and soil from echoes, water vapor from delays, place by the hum of the power grid: each needs long recordings at rest or a reference that is not free. Zenodo's recordings could not be fetched here, so the replay was tried on made files only.
- **Not tried on a phone, and the Java is not compiled here.**
- **Next:** an offline switch that stops all asking, a short message as a QR code, floors by the barometer.
