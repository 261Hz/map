"""Makes src/atlas-data.js: the maps of countries, states and cities, new and old, each with its outline.
From the Editor Layer Index (https://github.com/osmlab/editor-layer-index, CC BY-SA 3.0): what it calls map, historic map and elevation.
Left out: what needs a key, what has no secure address, what runs on volunteers' own servers, and what is named in dead.json if check.py was run; the app says of a map that does not answer that it does not.
Run: git clone --depth 1 https://github.com/osmlab/editor-layer-index FOLDER && python3 tools/atlas/make.py FOLDER"""
import glob, json, os, re, subprocess, sys
from shapely.geometry import shape
HERE = os.path.dirname(os.path.abspath(__file__))
# Servers that volunteers pay for, and addresses that carry someone's key
NOT = re.compile(r'apikey|api_key|access_token|mapbox|thunderforest|skobbler|4001b369|stamen|wmflabs|osm\.ch|workers\.dev|cycle\.travel|openstreetmap|osm-tools|mblaine|michreichert|caltopo|urbigis|waymarkedtrails|opentopomap|openseamap|opensnowmap|memomaps|wikimedia|cyclosm|openrailwaymap|openptmap|token=')
# What the app has already, or what is no map of the land: plots, borders, names alone
SKIP = re.compile(r'USGSTheNationalMapTopo|Landlot|CatastroSpain|boundaries|Cadastre|cadastral|_av_wms|annotations|ALKIS_CP|_HYN|_DVG|Flchenwidmung|Street_Names|Eixos|LocatorOverlay|Overlay')
WORLD = [-180, -85, 180, -85, 180, 85, -180, 85, -180, -85]
# A box as an outline
box = lambda w, s, e, n: [[w, s, e, s, e, n, w, n, w, s]]
US = box(-125, 24, -66.5, 49.5) + box(-170, 51, -129, 71.5) + box(-161, 18.5, -154.5, 22.5) + box(-67.5, 17.6, -64.5, 18.7); IL = box(34.2, 29.4, 35.95, 33.4)
IGN = 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=%s&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/%s'
IHM = 'Israel Hiking Map, CC BY-NC-SA 3.0, OpenStreetMap contributors'
ESP = 'https://www.ign.es/wmts/%s?service=WMTS&request=GetTile&version=1.0.0&layer=%s&style=default&tilematrixset=GoogleMapsCompatible&tilematrix={z}&tilerow={y}&tilecol={x}&format=image/jpeg'
# Maps that the index lacks or has only behind an old address. Each gave a picture in a browser on Dec 31, 2026; Canada's Toporama, Poland and Mexico did not, and are left out.
# [id, name, kind, closest zoom, credit, address, outline or the country whose outline src/aerial-data.js holds, year of an old map]
MORE = [
 ['il-he', 'Israel Hiking Map', 'trail', 16, IHM, 'https://israelhiking.osm.org.il/Hebrew/Tiles/{z}/{x}/{y}.png', IL],
 ['il-en', 'Israel Hiking Map, English names', 'trail', 16, IHM, 'https://israelhiking.osm.org.il/English/Tiles/{z}/{x}/{y}.png', IL],
 ['il-mtb', 'Israel Hiking Map, for bicycles', 'trail', 16, IHM, 'https://israelhiking.osm.org.il/Hebrew/mtbTiles/{z}/{x}/{y}.png', IL],
 ['cyclosm', 'CyclOSM, for bicycles', 'trail', 19, 'CyclOSM, OpenStreetMap contributors', 'https://a.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png', [WORLD]],
 ['us-oldtopo', 'USGS topographic sheets', 'old', 15, 'USGS, National Geographic Society, i-cubed, by Esri', 'https://services.arcgisonline.com/ArcGIS/rest/services/USA_Topo_Maps/MapServer/tile/{z}/{y}/{x}', US],
 ['us-noaa', 'NOAA nautical chart', 'way', 18, 'NOAA Office of Coast Survey, public domain. Not for navigation at sea', 'https://gis.charttools.noaa.gov/arcgis/rest/services/MCS/NOAAChartDisplay/MapServer/exts/MaritimeChartService/WMSServer?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=0,1,2,3,4,5,6,7&STYLES=&CRS=EPSG:3857&BBOX={bbox}&WIDTH=256&HEIGHT=256&FORMAT=image/png', US],
 ['us-vfr', 'FAA sectional flight chart', 'way', 12, 'FAA Aeronautical Information Services, public domain. Not for flying', 'https://tiles.arcgis.com/tiles/ssFJjBXIUyZDrSYZ/arcgis/rest/services/VFR_Sectional/MapServer/tile/{z}/{y}/{x}', US],
 ['us-ifr', 'FAA low altitude airways', 'way', 11, 'FAA Aeronautical Information Services, public domain. Not for flying', 'https://tiles.arcgis.com/tiles/ssFJjBXIUyZDrSYZ/arcgis/rest/services/IFR_AreaLow/MapServer/tile/{z}/{y}/{x}', US],
 ['today', 'Satellite, yesterday', 'space', 9, 'NASA GIBS, VIIRS on NOAA-20. A dot is 375 m', 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/{day}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg', [WORLD]],
 ['ocean', 'Sea floor', 'way', 10, 'Esri Ocean Basemap: GEBCO, NOAA, National Geographic, Garmin and others', 'https://services.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}', [WORLD]],
 ['cover', 'What covers the land', 'space', 14, 'Green trees, tan grass and bushes, yellow crops, red buildings, blue water. 10 m a dot. Impact Observatory, Esri, ESA Sentinel-2, CC BY 4.0', 'https://ic.imagery1.arcgis.com/arcgis/rest/services/Sentinel2_10m_LandCover/ImageServer/exportImage?bbox={bbox}&bboxSR=3857&imageSR=3857&size=256,256&format=png&f=image', [WORLD]],
 ['rocks', 'Geology: rocks and faults', 'way', 15, 'Macrostrat, CC BY 4.0', 'https://tiles.macrostrat.org/carto/{z}/{x}/{y}.png', [WORLD]],
 ['night', 'Lights at night', 'space', 8, 'NASA Black Marble 2016, GIBS', 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png', [WORLD]],
 ['fr', 'Plan IGN', 'map', 18, 'IGN, Licence Ouverte 2.0', IGN % ('GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', 'png'), 'fr'],
 ['de', 'TopPlusOpen', 'map', 18, 'BKG, dl-de/by-2-0', 'https://sgx.geodatenzentrum.de/wmts_topplus_open/tile/1.0.0/web/default/WEBMERCATOR/{z}/{y}/{x}.png', box(5.8, 47.2, 15.1, 55.1)],
 ['es', 'Mapa Topográfico Nacional', 'map', 17, 'IGN España, CC BY 4.0', ESP % ('mapa-raster', 'MTN'), 'es'],
 ['nl', 'BRT Achtergrondkaart', 'map', 19, 'Kadaster, CC BY 4.0', 'https://service.pdok.nl/brt/achtergrondkaart/wmts/v2_0/standaard/EPSG:3857/{z}/{x}/{y}.png', 'nl'],
 ['ch', 'Landeskarte', 'map', 18, 'swisstopo', 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe/default/current/3857/{z}/{x}/{y}.jpeg', 'ch'],
 ['cz', 'Základní topografická mapa', 'map', 18, 'ČÚZK, CC BY 4.0', 'https://ags.cuzk.gov.cz/arcgis1/rest/services/ZTM_WM/MapServer/tile/{z}/{y}/{x}', 'cz'],
 ['au', 'National topographic map', 'map', 16, 'Geoscience Australia, CC BY 4.0', 'https://services.ga.gov.au/gis/rest/services/Topographic_Base_Map/MapServer/tile/{z}/{y}/{x}', box(112.9, -43.7, 153.7, -10)],
 ['ch-dufour', 'Dufourkarte', 'old', 15, 'swisstopo', 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.hiks-dufour/default/current/3857/{z}/{x}/{y}.png', 'ch', '1865'],
 ['fr-cassini', 'Carte de Cassini', 'old', 14, 'IGN, EHESS, BnF', IGN % ('BNF-IGNF_GEOGRAPHICALGRIDSYSTEMS.CASSINI', 'png'), 'fr', '1790'],
 ['fr-etatmajor', 'Carte de l’état-major', 'old', 15, 'IGN', IGN % ('GEOGRAPHICALGRIDSYSTEMS.ETATMAJOR40', 'jpeg'), 'fr', '1866'],
 ['es-first', 'Mapa Topográfico Nacional, first edition', 'old', 16, 'IGN España, CC BY 4.0', ESP % ('primera-edicion-mtn', 'mtn50-edicion1'), 'es', '1950'],
]
TRAIL = re.compile(r'hikingroutes|cyclingroutes|Sentiers')
KIND = {'map': 'map', 'historicmap': 'old', 'elevation': 'ground'}

def outline(g):
    """The outline of a map, coarser for a large one, as lists of lon, lat"""
    big = g.area > 4; s = g.buffer(0).simplify(.05 if big else .01 if g.area > .2 else .0015).buffer(0)
    parts = sorted([x for x in (s.geoms if hasattr(s, 'geoms') else [s]) if x.area > 0], key=lambda x: -x.area); top = parts[0].area; n = 2 if g.area > .2 else 4
    return [[c for x, y in q.exterior.coords for c in (round(x, n), round(y, n))] for q in parts[:12] if q.area > top / 400]

def main(folder):
    """All the maps that pass, as the app wants them"""
    dead = json.load(open(HERE + '/dead.json')) if os.path.exists(HERE + '/dead.json') else []; out = []
    for f in sorted(glob.glob(folder + '/sources/**/*.geojson', recursive=True)):
        d = json.load(open(f, encoding='utf8')); p = d['properties']; url = p.get('url', ''); key = f.split('/sources/')[1][:-8]; old = 'NLS' in key and p.get('end_date') or p.get('end_date') and int(p['end_date'][:4]) < 1995
        if p.get('category') not in KIND or p['type'] not in ('tms', 'wms') or not d.get('geometry') or NOT.search(url) or SKIP.search(key) or not url.startswith('https://'): continue
        if p['type'] == 'wms' and not ({'EPSG:3857', 'EPSG:900913'} & set(p.get('available_projections', []))): continue
        # A list of servers that hold the same: the first is taken
        url = re.sub(r'\{switch:([^,}]+)[^}]*\}', r'\1', url).replace('{zoom}', '{z}')
        if re.search(r'\{(?!z\}|x\}|y\}|-y\}|bbox\}|width\}|height\}|proj\}|wkid\})', url): continue
        q = {'id': 'at-' + re.sub(r'[^a-z0-9]+', '-', key.split('/', 1)[1].lower()).strip('-'), 'name': p['name'], 'kind': 'old' if old else 'trail' if TRAIL.search(key) else 'way' if 'Nautical' in key else KIND[p['category']], 'z': min(p.get('max_zoom') or 19, 21), 'by': (p.get('attribution') or {}).get('text', ''), 'url': url, 'at': outline(shape(d['geometry']))}
        if old: q['year'] = p['end_date'][:4]
        if p.get('min_zoom', 0) > 1: q['min'] = p['min_zoom']
        if q['id'] not in dead: out.append(q)
    near = {q['id']: q['at'] for q in json.loads(subprocess.check_output(['node', '-e', "process.stdout.write(JSON.stringify(require('%s/../../src/aerial-data.js')))" % HERE]))}
    for i, name, kind, z, by, url, at, *year in MORE: out.append({'id': 'at-' + i, 'name': name, 'kind': kind, 'z': z, 'by': by, 'url': url, 'at': near[at] if isinstance(at, str) else at, **({'year': year[0]} if year else {})})
    ids = [q['id'] for q in out]; assert len(ids) == len(set(ids)), 'two maps with one name'
    return out

if __name__ == '__main__':
    L = main(sys.argv[1]); head = '/* Made by tools/atlas/make.py: do not edit. Maps of countries, states and cities, new and old: address, closest zoom, credit, and outline [lon, lat, lon, lat, ...].\n * From the Editor Layer Index, CC BY-SA 3.0, https://github.com/osmlab/editor-layer-index */\n'
    js = head + "(function (root, d) { if (typeof module === 'object' && module.exports) module.exports = d; else root.PM_ATLAS = d; })(typeof self !== 'undefined' ? self : this, " + json.dumps(L, ensure_ascii=False, separators=(',', ':')) + ');\n'
    open(HERE + '/../../src/atlas-data.js', 'w', encoding='utf8').write(js); print(len(L), 'maps', len(js) // 1024, 'KB')
