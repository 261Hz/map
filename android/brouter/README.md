# BRouter

The engine that finds ways on the phone: https://github.com/abrensch/brouter, commit a53f122 (December 26, 2026), MIT license (LICENSE).
Taken as it is from its parts util, codec, expressions, mapaccess and core. Left out: `Rd5Download`, the `Rd5Diff` tools, `ProfileComparator` and `IntegrityCheckProfile`, which the app does not use.
The profiles are in `android/app/src/main/assets/router`: `lookups.dat` and `car.brf` (its `car-vario.brf`) are BRouter's, `foot.brf` is ours.
