#!/usr/bin/env python3
"""Fetch OSM layers for Vasilyevsky Island / Vasileostrovsky district via Overpass.

Runs on a GitHub Actions runner (full internet). Writes GeoJSON FeatureCollections
to data/*.geojson with stripped properties (only what the 3D scene needs).
"""
import json, time, urllib.parse, urllib.request, os, sys

# Vasilyevsky island + Neva banks context (south, west, north, east)
BBOX = "59.907,30.163,59.966,30.330"
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "data")
os.makedirs(OUT, exist_ok=True)

INSTANCES = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
]

KEEP_BUILDING = {"building", "building:levels", "height", "roof:height",
                 "min_height", "name", "amenity", "heritage", "building:use"}
KEEP_ROAD = {"highway", "name", "bridge", "tunnel", "layer"}
KEEP_RAIL = {"railway", "name", "tunnel"}
KEEP_WATER = {"natural", "water", "name", "waterway"}
KEEP_GREEN = {"leisure", "landuse", "natural", "name", "leaf_type"}


def overpass(query, tries=5):
    data = urllib.parse.urlencode({"data": query}).encode()
    for i in range(tries):
        for url in INSTANCES:
            try:
                req = urllib.request.Request(url, data=data,
                                             headers={"User-Agent": "osm-extract-bot/1.0"})
                with urllib.request.urlopen(req, timeout=240) as r:
                    return json.loads(r.read().decode("utf-8"))
            except Exception as e:
                print(f"  fail {url}: {e}", flush=True)
                time.sleep(8 + i * 12)
    raise SystemExit("Overpass failed: " + query[:80])


def props(el, keep):
    t = el.get("tags", {}) or {}
    return {k: v for k, v in t.items() if k in keep}


def way_coords(w):
    g = w.get("geometry") or []
    if len(g) < 2:
        return None
    return [[round(p["lon"], 7), round(p["lat"], 7)] for p in g]


def is_closed(c):
    return len(c) > 3 and c[0] == c[-1]


def chain(ways):
    """Chain way geometries into maximal polylines by exact endpoints."""
    segs = [c for c in (way_coords(w) for w in ways) if c]
    if not segs:
        return []
    # map endpoint -> list of segment indices
    def key(p):
        return (p[0], p[1])
    from collections import defaultdict
    ends = defaultdict(list)
    for i, s in enumerate(segs):
        ends[key(s[0])].append((i, 0))
        ends[key(s[-1])].append((i, 1))
    used = [False] * len(segs)
    lines = []
    for i in range(len(segs)):
        if used[i]:
            continue
        used[i] = True
        line = list(segs[i])
        # extend forward
        for _ in range(len(segs)):
            k = key(line[-1])
            nxt = [(j, e) for (j, e) in ends[k] if not used[j]]
            if not nxt:
                break
            j, e = nxt[0]
            used[j] = True
            seg = segs[j] if e == 0 else segs[j][::-1]
            line.extend(seg[1:])
        # extend backward
        for _ in range(len(segs)):
            k = key(line[0])
            nxt = [(j, e) for (j, e) in ends[k] if not used[j]]
            if not nxt:
                break
            j, e = nxt[0]
            used[j] = True
            seg = segs[j] if e == 1 else segs[j][::-1]
            line = seg[:-1] + line
        lines.append(line)
    return lines


def polys_from(elements, keep, multipoly=False):
    """Closed ways -> Polygon features; relations (multipolygon) -> assembled."""
    feats = []
    for el in elements:
        if el["type"] == "way":
            c = way_coords(el)
            if c and is_closed(c) and len(c) >= 4:
                feats.append({"type": "Feature",
                              "properties": props(el, keep),
                              "geometry": {"type": "Polygon", "coordinates": [c]}})
        elif multipoly and el["type"] == "relation":
            outers, inners = [], []
            for m in el.get("members", []):
                if m.get("type") != "way" or not m.get("geometry"):
                    continue
                c = way_coords(m)
                if not c:
                    continue
                (outers if m.get("role") in ("outer", "") else inners).append(c)
            if not outers:
                continue
            # group each outer with nothing else (holes: attach if inside — rare, skip precision)
            rings = chain([{"geometry": [{"lon": p[0], "lat": p[1]} for p in o]} for o in outers])
            polys = [r for r in rings if is_closed(r)]
            if not polys:
                # outers themselves may already be closed single ways
                polys = [o for o in outers if is_closed(o)]
            if not polys:
                continue
            coords = []
            for p in polys:
                ring = p if p[0] == p[-1] else p + [p[0]]
                coords.append(ring)
            geom = {"type": "Polygon", "coordinates": coords} if len(coords) == 1 else \
                   {"type": "MultiPolygon", "coordinates": [[c] for c in coords]}
            # attach inner rings to first polygon if they exist
            if inners and geom["type"] == "Polygon":
                for it in inners:
                    ring = it if it[0] == it[-1] else it + [it[0]]
                    if len(ring) >= 4:
                        geom["coordinates"].append(ring)
            feats.append({"type": "Feature",
                          "properties": props(el, keep),
                          "geometry": geom})
    return feats


def lines_from(elements, keep):
    feats = []
    for el in elements:
        if el["type"] != "way":
            continue
        c = way_coords(el)
        if c and not is_closed(c) and len(c) >= 2:
            feats.append({"type": "Feature",
                          "properties": props(el, keep),
                          "geometry": {"type": "LineString", "coordinates": c}})
        elif c and is_closed(c) and len(c) >= 4 and el.get("tags", {}).get("highway"):
            # closed road loop (roundabout etc.) -> keep as line anyway
            feats.append({"type": "Feature",
                          "properties": props(el, keep),
                          "geometry": {"type": "LineString", "coordinates": c}})
    return feats


def write(name, feats):
    fc = {"type": "FeatureCollection", "features": feats}
    path = os.path.join(OUT, name)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(fc, f, ensure_ascii=False, separators=(",", ":"))
    print(f"  {name}: {len(feats)} features, {os.path.getsize(path)//1024} KB", flush=True)


def q(inner, timeout=180):
    return f"[out:json][timeout:{timeout}];{inner};out geom;"


B = BBOX
print("== buildings", flush=True)
j = overpass(q(f'(way["building"]({B});relation["building"]({B});)'))
write("buildings.geojson", polys_from(j["elements"], KEEP_BUILDING, multipoly=True))

print("== roads", flush=True)
j = overpass(q(f'way["highway"]({B})'))
write("roads.geojson", lines_from(j["elements"], KEEP_ROAD))

print("== coastline", flush=True)
j = overpass(q(f'way["natural"="coastline"]({B})', timeout=90))
lines = []
for line in chain([e for e in j["elements"] if e["type"] == "way"]):
    if len(line) >= 2:
        lines.append({"type": "Feature", "properties": {},
                      "geometry": {"type": "LineString", "coordinates": line}})
write("coast.geojson", lines)

print("== water", flush=True)
j = overpass(q(f'(way["natural"="water"]({B});relation["natural"="water"]({B});'
               f'way["waterway"="riverbank"]({B});)', timeout=120))
write("water.geojson", polys_from(j["elements"], KEEP_WATER, multipoly=True))

print("== green", flush=True)
j = overpass(q(f'(way["leisure"~"park|garden|playground|pitch"]({B});'
               f'way["landuse"~"grass|forest|recreation_ground|meadow|village_green"]({B});'
               f'way["natural"="wood"]({B});)', timeout=120))
write("green.geojson", polys_from(j["elements"], KEEP_GREEN))

print("== rail", flush=True)
j = overpass(q(f'way["railway"~"rail|subway|tram|light_rail"]({B})', timeout=90))
write("rail.geojson", lines_from(j["elements"], KEEP_RAIL))

print("== island boundary (relation 1576083)", flush=True)
j = overpass("relation(1576083);out geom;", timeout=60)
feats = []
for el in j["elements"]:
    if el["type"] != "relation":
        continue
    outers = [m for m in el.get("members", []) if m.get("role") in ("outer", "") and m.get("geometry")]
    rings = chain(outers)
    for r in rings:
        if len(r) >= 4:
            ring = r if r[0] == r[-1] else r + [r[0]]
            feats.append({"type": "Feature",
                          "properties": {"name": el.get("tags", {}).get("name", "Васильевский остров")},
                          "geometry": {"type": "Polygon", "coordinates": [ring]}})
write("island.geojson", feats)

print("DONE", flush=True)
