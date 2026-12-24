#!/usr/bin/env python3
"""Fetch OSM layers for Vasilyevsky island (SPb) via Overpass. Stdlib only.

Runs on GitHub Actions. Writes GeoJSON to data/*.geojson and data/fetch.log.
Each layer is fetched independently — a failure of one layer doesn't kill the rest.
"""
import json, time, urllib.parse, urllib.request, os, sys, traceback

BBOX = "59.907,30.163,59.966,30.330"  # south, west, north, east
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(
    os.path.abspath(__file__)))), "data")
os.makedirs(OUT, exist_ok=True)

INSTANCES = [
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://overpass-api.de/api/interpreter",
]

LOG = []


def log(msg):
    print(msg, flush=True)
    LOG.append(str(msg))


def overpass(query, tries=3):
    data = urllib.parse.urlencode({"data": query}).encode()
    last = None
    for i in range(tries):
        for url in INSTANCES:
            try:
                req = urllib.request.Request(
                    url, data=data,
                    headers={"User-Agent": "spb-osm-extract/1.0 (GitHub Actions)"})
                t0 = time.time()
                with urllib.request.urlopen(req, timeout=240) as r:
                    raw = r.read()
                log(f"    ok {url.split('/')[2]} {len(raw)//1024}KB "
                    f"{time.time()-t0:.0f}s")
                return json.loads(raw.decode("utf-8"))
            except Exception as e:
                last = e
                log(f"    fail {url.split('/')[2]}: {type(e).__name__}: {e}")
                time.sleep(4 + 4 * i)
    raise RuntimeError(f"overpass failed after {tries} tries: {last}")


def props(el, keep):
    t = el.get("tags") or {}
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
    from collections import defaultdict
    segs = [c for c in (way_coords(w) for w in ways) if c]
    if not segs:
        return []
    ends = defaultdict(list)
    key = lambda p: (p[0], p[1])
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
        for _ in range(len(segs)):
            nxt = [(j, e) for (j, e) in ends[key(line[-1])] if not used[j]]
            if not nxt:
                break
            j, e = nxt[0]
            used[j] = True
            seg = segs[j] if e == 0 else segs[j][::-1]
            line.extend(seg[1:])
        for _ in range(len(segs)):
            nxt = [(j, e) for (j, e) in ends[key(line[0])] if not used[j]]
            if not nxt:
                break
            j, e = nxt[0]
            used[j] = True
            seg = segs[j] if e == 1 else segs[j][::-1]
            line = seg[:-1] + line
        lines.append(line)
    return lines


def polys_from(elements, keep, multipoly=False):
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
            rings = chain([{"geometry": [{"lon": p[0], "lat": p[1]} for p in o]}
                           for o in outers])
            polys = [r for r in rings if is_closed(r)]
            if not polys:
                polys = [o for o in outers if is_closed(o)]
            if not polys:
                continue
            coords = []
            for p in polys:
                ring = p if p[0] == p[-1] else p + [p[0]]
                coords.append(ring)
            if len(coords) == 1:
                geom = {"type": "Polygon", "coordinates": coords}
                for it in inners:
                    ring = it if it[0] == it[-1] else it + [it[0]]
                    if len(ring) >= 4:
                        geom["coordinates"].append(ring)
            else:
                geom = {"type": "MultiPolygon", "coordinates": [[c] for c in coords]}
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
        if c and len(c) >= 2:
            feats.append({"type": "Feature",
                          "properties": props(el, keep),
                          "geometry": {"type": "LineString", "coordinates": c}})
    return feats


def write(name, feats):
    fc = {"type": "FeatureCollection", "features": feats}
    path = os.path.join(OUT, name)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(fc, f, ensure_ascii=False, separators=(",", ":"))
    log(f"  -> {name}: {len(feats)} features, {os.path.getsize(path)//1024} KB")


def q(inner, timeout=180):
    return f"[out:json][timeout:{timeout}];{inner};out geom;"


KEEP_BUILDING = {"building", "building:levels", "height", "roof:height",
                 "min_height", "name", "amenity", "heritage"}
KEEP_ROAD = {"highway", "name", "bridge", "tunnel", "layer"}
KEEP_RAIL = {"railway", "name", "tunnel"}
KEEP_WATER = {"natural", "water", "name", "waterway"}
KEEP_GREEN = {"leisure", "landuse", "natural", "name"}

B = BBOX
LAYERS = [
    ("buildings.geojson",
     q(f'(way["building"]({B});relation["building"]({B});)'),
     lambda els: polys_from(els, KEEP_BUILDING, multipoly=True)),
    ("roads.geojson",
     q(f'way["highway"]({B})'),
     lambda els: lines_from(els, KEEP_ROAD)),
    ("coast.geojson",
     q(f'way["natural"="coastline"]({B})', timeout=90),
     lambda els: [{"type": "Feature", "properties": {},
                   "geometry": {"type": "LineString", "coordinates": ln}}
                  for ln in chain([e for e in els if e["type"] == "way"])
                  if len(ln) >= 2]),
    ("water.geojson",
     q(f'(way["natural"="water"]({B});relation["natural"="water"]({B});'
       f'way["waterway"="riverbank"]({B});)', timeout=120),
     lambda els: polys_from(els, KEEP_WATER, multipoly=True)),
    ("green.geojson",
     q(f'(way["leisure"~"park|garden|playground|pitch"]({B});'
       f'way["landuse"~"grass|forest|recreation_ground|meadow|village_green"]({B});'
       f'way["natural"="wood"]({B});)', timeout=120),
     lambda els: polys_from(els, KEEP_GREEN)),
    ("rail.geojson",
     q(f'way["railway"~"rail|subway|tram|light_rail"]({B})', timeout=90),
     lambda els: lines_from(els, KEEP_RAIL)),
    ("island.geojson",
     "relation(1576083);out geom;",
     lambda els: [
         {"type": "Feature",
          "properties": {"name": el.get("tags", {}).get("name", "Васильевский остров")},
          "geometry": {"type": "Polygon", "coordinates": [
              r if r[0] == r[-1] else r + [r[0]]]}
         }
         for el in els if el["type"] == "relation"
         for r in chain([m for m in el.get("members", [])
                         if m.get("type") == "way" and m.get("role") in ("outer", "")
                         and m.get("geometry")])
         if len(r) >= 4]),
]

CORE = {"buildings.geojson", "roads.geojson", "coast.geojson"}


def main():
    log(f"bbox={BBOX}  instances={len(INSTANCES)}")
    failed = set()
    for name, query, builder in LAYERS:
        log(f"== {name}")
        try:
            j = overpass(query)
            feats = builder(j.get("elements", []))
            if not feats:
                log(f"  WARNING: {name} is empty")
            write(name, feats)
        except Exception as e:
            log(f"  ERROR {name}: {type(e).__name__}: {e}")
            traceback.print_exc(file=sys.stdout)
            failed.add(name)
    missing_core = CORE & failed
    if missing_core:
        log(f"FATAL: core layers missing: {sorted(missing_core)}")
        return 1
    log("DONE" + (f" (non-core failed: {sorted(failed - CORE)})" if failed - CORE else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
