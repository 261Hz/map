"""Makes src/aerial-data.js: the official aerial photographs of countries and states, each with its outline.
From the Editor Layer Index (https://github.com/osmlab/editor-layer-index, CC BY-SA 3.0), of which only the sources named here are taken:
published by a government, and open to everyone. Those that are cleared only for mapping in OpenStreetMap, that need a key, or that run on volunteers' servers are left out.
Each address was opened in a browser on Dec 31, 2026 and gave a picture; Luxembourg, Poland, North Rhine-Westphalia, Saxony-Anhalt and Ontario did not answer, and are left out until they do.
Run: git clone --depth 1 https://github.com/osmlab/editor-layer-index FOLDER && python3 tools/imagery/make.py FOLDER"""
import json, sys, os
from shapely.geometry import shape, mapping
from shapely.ops import unary_union
# file of the index: [id, name, credit and licence]
TAKE = {
 'europe/fr/BDOrthoIGN': ['fr', 'France', 'IGN, Licence Ouverte 2.0'],
 'europe/nl/PDOK-Luchtfoto-Beeldmateriaal-OrthoHR-latest': ['nl', 'Netherlands', 'Beeldmateriaal Nederland, PDOK, CC BY 4.0'],
 'europe/ch/swisstopo_swissimage': ['ch', 'Switzerland', 'swisstopo'],
 'europe/es/PNOASpain-TMS': ['es', 'Spain', 'PNOA, IGN España, CC BY 4.0'],
 'europe/be/DV_OrthoPhoto': ['be-vl', 'Flanders', 'Digitaal Vlaanderen'],
 'europe/at/BasemapOrthofoto': ['at', 'Austria', 'basemap.at, CC BY 4.0'],
 'europe/cz/CzechCUZK_ortophoto': ['cz', 'Czechia', 'ČÚZK, CC BY 4.0'],
 'europe/pt/Orthophotos_mainland-25cm-2025': ['pt', 'Portugal', 'DGT, CC BY 4.0'],
 'europe/ee/EstoniaOrtho(Maaamet)': ['ee', 'Estonia', 'Maa- ja Ruumiamet'],
 'europe/it/SouthTyrol-Orthofoto-2023': ['it-bz', 'South Tyrol', 'Provincia di Bolzano, CC0'],
 'europe/de/Niedersachsen-DOP20': ['de-ni', 'Lower Saxony', 'LGLN, CC BY 4.0'],
 'europe/de/Brandenburg-DOP20c': ['de-bb', 'Brandenburg and Berlin', 'GeoBasis-DE/LGB, dl-de/by-2-0'],
 'europe/de/Saxony-DOP20-latest': ['de-sn', 'Saxony', 'GeoSN, dl-de/by-2-0'],
 'europe/de/Thueringen-DOP20': ['de-th', 'Thuringia', 'GDI-Th, dl-de/by-2-0'],
 'europe/de/Rheinland-Pfalz-DOP20': ['de-rp', 'Rhineland-Palatinate', 'GeoBasis-DE/LVermGeoRP, dl-de/by-2-0'],
 'europe/de/Baden-Württemberg-DOP20': ['de-bw', 'Baden-Württemberg', 'LGL, dl-de/by-2-0'],
 'europe/de/Hessen-DOP20': ['de-he', 'Hesse', 'HVBG, dl-de/zero-2-0'],
 'europe/de/Mecklenburg-Vorpommern-DOP20': ['de-mv', 'Mecklenburg-Vorpommern', 'GeoBasis-DE/M-V, CC BY 4.0'],
 'asia/jp/JapanGSIseamlessphotoImagery': ['jp', 'Japan', 'GSI Japan'],
 'asia/sg/Singapore-Orthophoto': ['sg', 'Singapore', 'OneMap, SLA'],
 'oceania/au/nsw/NSW-WebServices-Imagery': ['au-nsw', 'New South Wales', 'Spatial Services NSW, CC BY'],
 'oceania/au/qld/QLD-LatestStateProgram': ['au-qld', 'Queensland', 'State of Queensland, CC BY 4.0'],
 'south-america/ar/IGN-orthophotos_mosaic': ['ar', 'Argentina', 'IGN Argentina'],
 'north-america/us/md/MD_SixInchImagery': ['us-md', 'Maryland', 'Maryland iMAP'],
 'north-america/us/ct/CT_ECO_Ortho_2023_RGB': ['us-ct', 'Connecticut', 'CT ECO, UConn'],
 'north-america/us/nc/NC_Latest_Ortho_Natural': ['us-nc', 'North Carolina', 'NC OneMap'],
 'north-america/us/ks/Kansas_NG911_2024': ['us-ks', 'Kansas', 'State of Kansas'],
 'north-america/us/pa/Philadelphia_Ortho_2025_3in': ['us-phl', 'Philadelphia', 'City of Philadelphia'],
}
def main(folder):
    out, bad = [], []
    for f, (i, name, by) in TAKE.items():
        d = json.load(open(f'{folder}/sources/{f}.geojson', encoding='utf8')); p = d['properties']; g = shape(d['geometry']).buffer(0)
        # The outline a little coarser, and drawn inward a little: at the edge the world layer serves better than an empty picture
        s = g.simplify(.01).buffer(0); parts = [x for x in (s.geoms if hasattr(s, 'geoms') else [s]) if x.area > .0005]; parts = sorted(parts, key=lambda x: -x.area)[:14]
        rings = [[c for x, y in q.exterior.coords for c in (round(x, 2 if g.area > .2 else 3), round(y, 2 if g.area > .2 else 3))] for q in parts]
        url = p['url'].replace('{zoom}', '{z}'); r = g.representative_point()
        for k in ('{switch', '{apikey}'):
            if k in url: bad.append((i, k))
        if not url.startswith('https://'): bad.append((i, 'http'))
        out.append({'id': i, 'name': name, 'by': by, 'z': min(p.get('max_zoom') or 20, 21), 'year': (p.get('end_date') or '')[:4] if not str(p.get('end_date', '')).startswith('2027') else '', 'url': url, 'at': rings, '_t': (r.y, r.x)})
    assert not bad, bad
    return out
if __name__ == '__main__':
    L = main(sys.argv[1])
    for q in L: q.pop('_t')
    # New York is not in the index. The state's own service, as its page tells: newest 2022 to 2025, 6 to 12 inches, and one service for each year of flight since 2000.
    # Its outline here is coarse on purpose: where the state has no picture the answer is empty, and the world layer under it shows.
    L.insert(0, {'id': 'us-ny', 'name': 'New York', 'by': 'NYS ITS Geospatial Services', 'z': 21, 'year': '', 'url': 'https://orthos.its.ny.gov/arcgis/rest/services/wms/Latest/MapServer/export?bbox={bbox}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&f=image',
        'years': [y for y in range(2025, 1999, -1) if y != 2019],
        'at': [[-79.77, 42.0, -75.35, 42.0, -74.7, 41.36, -73.9, 41.0, -74.26, 40.49, -73.4, 40.52, -71.8, 41.0, -72.3, 41.2, -73.63, 40.99, -73.5, 41.2, -73.55, 41.3, -73.49, 42.05, -73.26, 42.75, -73.25, 43.6, -73.4, 44.1, -73.33, 45.01, -74.7, 45.0, -76.3, 44.2, -76.8, 43.63, -79.07, 43.28, -78.9, 42.87, -79.77, 42.27]]})
    head = "/* Made by tools/imagery/make.py: do not edit. Official aerial photographs by country and state: address, sharpest zoom, credit, and outline [lon, lat, lon, lat, ...].\n * Outlines and addresses from the Editor Layer Index, CC BY-SA 3.0, https://github.com/osmlab/editor-layer-index */\n"
    js = head + "(function (root, d) { if (typeof module === 'object' && module.exports) module.exports = d; else root.PM_AERIAL = d; })(typeof self !== 'undefined' ? self : this, " + json.dumps(L, ensure_ascii=False, separators=(',', ':')) + ");\n"
    dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/aerial-data.js'); open(dst, 'w', encoding='utf8').write(js); print(len(L), 'sources', len(js) // 1024, 'KB')
