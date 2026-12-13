"""Does `spec/geometry/` still describe the teeth the templates draw?

Two things can go wrong when SVG is reduced to points, and only one of them is
visible in a diff:

1. The published file stops matching the templates. That is a byte comparison,
   and it is checked here AND, without Python, by `spec-geometry.test.ts`.
2. The published polyline stops matching the CURVE it replaced. No comparison of
   generated output against itself can see that — the generator would have to be
   wrong in the same way twice. So the deviation test below ignores the
   flattener's own subdivision criterion entirely: it samples the original
   Bezier and measures how far each sample lies from the published polygon.
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from toothgen import build_geometry, geometry, svgpath  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
MEASURED = ROOT / "src" / "assets" / "teeth-svgs" / "measured"
OUT = ROOT / "spec" / "geometry"

#: Worst case a coordinate moves when rounded to `PRECISION` decimals, in both
#: axes at once. The deviation bound has to allow it: rounding happens after
#: subdivision, so it adds to whatever the subdivision left.
ROUNDING_SLACK = math.sqrt(2) * 0.5 * 10 ** -geometry.PRECISION


@pytest.fixture(scope="module")
def published() -> dict[str, dict]:
    files = sorted(p for p in OUT.glob("*.json") if p.name != "index.json")
    assert files, f"no geometry published in {OUT} — run build_geometry.py"
    return {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in files}


# --------------------------------------------------------------------------
# the published files are what the generator produces, from these templates
# --------------------------------------------------------------------------


def test_published_geometry_is_current():
    """`--check`'s assertion, as a test: nothing on disk differs."""
    files = build_geometry.build()
    for rel, text in sorted(files.items()):
        path = OUT / rel
        assert path.exists(), f"{rel} missing — run: python3 tools/toothgen/build_geometry.py"
        assert path.read_text(encoding="utf-8") == text, (
            f"{rel} differs from the generator — run: python3 tools/toothgen/build_geometry.py"
        )
    assert {p.name for p in OUT.glob("*.json")} == set(files)


def test_the_build_is_deterministic():
    """Two runs agree byte for byte.

    Flattening recurses and the output is keyed off dict iteration in places; a
    build that is not reproducible makes every freshness check above a coin
    toss rather than a guard.
    """
    assert build_geometry.build() == build_geometry.build()


# --------------------------------------------------------------------------
# the geometry still is the curve
# --------------------------------------------------------------------------


def _lerp(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def sample_subpaths(d: str, per_segment: int = 24) -> list[dict]:
    """Densely sample the ORIGINAL path, one point list per subpath.

    Deliberately written against `svgpath.to_absolute` and `svgpath._bez` only —
    it shares no code with `geometry.flatten_path`, so agreement between the two
    is evidence rather than tautology.
    """
    subs: list[dict] = []
    pts: list[tuple[float, float]] = []
    closed = False
    cur = (0.0, 0.0)
    start = (0.0, 0.0)

    def flush():
        nonlocal pts, closed
        if pts:
            subs.append({"closed": closed, "points": pts})
        pts = []
        closed = False

    for cmd, a in svgpath.to_absolute(d):
        if cmd == "M":
            flush()
            cur = start = (a[0], a[1])
            pts = [cur]
        elif cmd == "L":
            p = (a[0], a[1])
            pts.extend(_lerp(cur, p, i / per_segment) for i in range(1, per_segment + 1))
            cur = p
        elif cmd == "C":
            c1, c2, p3 = (a[0], a[1]), (a[2], a[3]), (a[4], a[5])
            pts.extend(
                svgpath._bez(cur, c1, c2, p3, i / per_segment) for i in range(1, per_segment + 1)
            )
            cur = p3
        elif cmd == "Z":
            pts.extend(_lerp(cur, start, i / per_segment) for i in range(1, per_segment + 1))
            closed = True
            flush()
            cur = start
    flush()
    return subs


def _point_to_segment(p, a, b) -> float:
    vx, vy = b[0] - a[0], b[1] - a[1]
    wx, wy = p[0] - a[0], p[1] - a[1]
    n = vx * vx + vy * vy
    t = 0.0 if n < 1e-18 else max(0.0, min(1.0, (wx * vx + wy * vy) / n))
    return math.hypot(wx - t * vx, wy - t * vy)


def _distance_to_ring(p, ring: dict) -> float:
    pts = ring["points"]
    if len(pts) == 1:
        return math.hypot(p[0] - pts[0][0], p[1] - pts[0][1])
    best = min(_point_to_segment(p, pts[i], pts[i + 1]) for i in range(len(pts) - 1))
    if ring["closed"]:
        best = min(best, _point_to_segment(p, pts[-1], pts[0]))
    return best


def test_every_published_polyline_stays_within_tolerance_of_its_curve():
    """The load-bearing test: sampled original vs published polygon.

    Covers every `<path>` of every template — the ~7 900 that carry 95% of the
    artwork's geometry. Elements built from attributes (ellipse, circle, line,
    polygon, polyline) are checked by the shape tests further down, where the
    exact expected points are known rather than sampled.
    """
    bound = geometry.TOLERANCE + ROUNDING_SLACK
    worst = 0.0
    worst_where = ""
    checked = 0
    for svg in sorted(MEASURED.glob("*.svg")):
        import xml.etree.ElementTree as ET

        root = ET.fromstring(svg.read_text(encoding="utf-8"))
        for el in root.iter(geometry.NS + "path"):
            d = el.attrib["d"]
            tx = el.attrib.get("transform")
            matrix = geometry.parse_transform(tx) if tx else None
            rings = [
                geometry._round_ring(r, geometry.PRECISION)
                for r in geometry.flatten_path(d, geometry.TOLERANCE, matrix)
            ]
            samples = sample_subpaths(d)
            assert len(rings) == len(samples), f"{svg.name}: subpath count differs for {el.attrib.get('id')}"
            for ring, sample in zip(rings, samples):
                assert ring["closed"] == sample["closed"], (
                    f"{svg.name}: closure differs for {el.attrib.get('id')}"
                )
                for p in sample["points"]:
                    if matrix is not None:
                        p = geometry.apply_matrix(matrix, *p)
                    dist = _distance_to_ring(p, ring)
                    if dist > worst:
                        worst, worst_where = dist, f"{svg.name}#{el.attrib.get('id')}"
                    checked += 1
    assert checked > 100_000, f"the sampling barely ran ({checked} points) — the walk is wrong"
    assert worst <= bound, f"worst deviation {worst:.4f} u at {worst_where}, bound {bound:.4f}"


def test_the_deviation_check_can_fail():
    """A flattener that gave up immediately must NOT pass the test above.

    Without this, a bug that made `flatten_cubic` return the chord would look
    like a clean run: the assertion only fires on data, and all the data is
    generated by the thing under test.
    """
    d = "M 0 0 C 0 20 20 20 20 0"  # a broad arch, ~15 u from its chord
    chord = [{"closed": False, "points": [[0.0, 0.0], [20.0, 0.0]]}]
    worst = max(_distance_to_ring(p, chord[0]) for p in sample_subpaths(d)[0]["points"])
    assert worst > geometry.TOLERANCE * 100
    fine = [geometry._round_ring(r, geometry.PRECISION) for r in geometry.flatten_path(d)]
    assert max(_distance_to_ring(p, fine[0]) for p in sample_subpaths(d)[0]["points"]) <= (
        geometry.TOLERANCE + ROUNDING_SLACK
    )


# --------------------------------------------------------------------------
# ring semantics
# --------------------------------------------------------------------------


def test_a_closed_ring_does_not_repeat_its_first_point(published):
    repeats = [
        (name, i)
        for name, doc in published.items()
        for i, s in enumerate(doc["shapes"])
        for r in s["rings"]
        if r["closed"] and len(r["points"]) > 1 and r["points"][0] == r["points"][-1]
    ]
    assert repeats == []


def test_closed_and_open_subpaths_both_occur(published):
    """Otherwise `closed` is a constant and says nothing."""
    flags = {r["closed"] for doc in published.values() for s in doc["shapes"] for r in s["rings"]}
    assert flags == {True, False}


def test_z_decides_closure_not_the_point_positions():
    """A subpath whose ends coincide is still OPEN without `Z`.

    Closing it would add a segment the drawing does not have — invisible on a
    fill, a visible stroke join on a stroked line.
    """
    assert geometry.flatten_path("M 0 0 L 5 0 L 5 5 L 0 0")[0]["closed"] is False
    assert geometry.flatten_path("M 0 0 L 5 0 L 5 5 Z")[0]["closed"] is True


def test_consecutive_duplicate_points_are_dropped():
    ring = geometry._round_ring({"closed": False, "points": [(1.0, 1.0), (1.0001, 1.0), (2.0, 1.0)]}, 3)
    assert ring["points"] == [[1.0, 1.0], [2.0, 1.0]]


# --------------------------------------------------------------------------
# shapes that are not paths
# --------------------------------------------------------------------------


def _el(markup: str):
    import xml.etree.ElementTree as ET

    return ET.fromstring(markup.replace("<", f'<', 1).replace("svg:", "")) if False else ET.fromstring(
        f'<wrap xmlns="{geometry.SVG_NS}">{markup}</wrap>'
    )[0]


def test_a_circle_becomes_a_closed_ring_on_the_circle():
    rings = geometry.shape_rings(_el('<circle cx="10" cy="4" r="3"/>'))
    assert len(rings) == 1 and rings[0]["closed"]
    for x, y in rings[0]["points"]:
        assert abs(math.hypot(x - 10, y - 4) - 3) <= geometry.TOLERANCE


def test_an_ellipse_becomes_a_closed_ring_on_the_ellipse():
    rings = geometry.shape_rings(_el('<ellipse cx="0" cy="0" rx="8" ry="2"/>'))
    assert len(rings) == 1 and rings[0]["closed"]
    for x, y in rings[0]["points"]:
        assert abs((x / 8) ** 2 + (y / 2) ** 2 - 1) <= 0.02


def test_a_line_becomes_two_points_and_stays_open():
    rings = geometry.shape_rings(_el('<line x1="1" y1="2" x2="3" y2="4"/>'))
    assert rings == [{"closed": False, "points": [(1.0, 2.0), (3.0, 4.0)]}]


def test_a_polygon_closes_and_a_polyline_does_not():
    poly = geometry.shape_rings(_el('<polygon points="0,0 4,0 4,4"/>'))
    line = geometry.shape_rings(_el('<polyline points="0,0 4,0 4,4"/>'))
    assert poly[0]["closed"] is True and line[0]["closed"] is False
    assert poly[0]["points"] == line[0]["points"] == [(0.0, 0.0), (4.0, 0.0), (4.0, 4.0)]


def test_a_transform_is_baked_into_the_coordinates():
    """What the artifact promises: no matrix survives into the output."""
    rings = geometry.shape_rings(_el('<line x1="0" y1="0" x2="1" y2="0" transform="translate(5 7) rotate(90)"/>'))
    (x0, y0), (x1, y1) = rings[0]["points"]
    assert (round(x0, 6), round(y0, 6)) == (5.0, 7.0)
    assert (round(x1, 6), round(y1, 6)) == (5.0, 8.0)


def test_rotate_around_a_centre_is_composed_correctly():
    m = geometry.parse_transform("rotate(90 2 0)")
    assert tuple(round(v, 6) for v in geometry.apply_matrix(m, 2.0, 0.0)) == (2.0, 0.0)
    assert tuple(round(v, 6) for v in geometry.apply_matrix(m, 3.0, 0.0)) == (2.0, 1.0)


def test_an_unsupported_transform_raises_rather_than_being_ignored():
    with pytest.raises(geometry.GeometryError, match="skewX"):
        geometry.parse_transform("skewX(10)")


def test_an_unknown_drawable_element_raises():
    with pytest.raises(geometry.GeometryError, match="text"):
        geometry.flatten_template(
            f'<svg xmlns="{geometry.SVG_NS}" viewBox="0 0 1 1"><text>x</text></svg>', "t"
        )


# --------------------------------------------------------------------------
# style
# --------------------------------------------------------------------------


def test_style_is_split_verbatim_including_the_theme_token():
    s = geometry.parse_style("fill: var(--odon-tooth-body, #eee); stroke-width: .2px;")
    assert s == {"fill": "var(--odon-tooth-body, #eee)", "stroke-width": ".2px"}


def test_a_repeated_style_property_raises():
    with pytest.raises(geometry.GeometryError, match="repeats"):
        geometry.parse_style("fill: red; fill: blue")


def test_theme_tokens_survive_into_the_published_files(published):
    """The colour vocabulary is the point, not an incidental string.

    A consumer that reads `var(--odon-caries, #...)` gets the engine's own token
    name AND today's default; one that got a bare hex would silently diverge the
    moment the theme changed.
    """
    tokens = {
        v.split("var(")[1].split(",")[0].strip()
        for doc in published.values()
        for s in doc["shapes"]
        for v in s["style"].values()
        if "var(" in v
    }
    assert len(tokens) > 20, sorted(tokens)
    assert all(t.startswith("--odon-") for t in tokens), sorted(t for t in tokens if not t.startswith("--odon-"))


def test_every_gradient_paint_resolves(published):
    """`flatten_template` raises on a dangling `url(#...)`; prove it had data."""
    refs = sum(
        1
        for doc in published.values()
        for s in doc["shapes"]
        for v in s["style"].values()
        if "url(#" in v
    )
    assert refs > 100
    for name, doc in published.items():
        for s in doc["shapes"]:
            for v in s["style"].values():
                for pid in geometry._URL_PAINT.findall(v):
                    assert pid in doc["paints"], f"{name}: {pid}"
                    assert doc["paints"][pid]["stops"], f"{name}: {pid} has no stops"


# --------------------------------------------------------------------------
# the anatomy itself
# --------------------------------------------------------------------------


def test_the_silhouette_stays_inside_the_viewbox(published):
    """A lateral template's `viewBox` frames its tooth outline.

    Not true of the artifact as a whole — extraction arrows, ortho glyphs and
    mobility marks deliberately overhang, by up to 14 u — so this is asserted
    where it IS true, on the one shape that is the tooth.
    """
    seen = 0
    for name, doc in published.items():
        vb = doc["viewBox"]
        for s in doc["shapes"]:
            if s.get("id") not in ("tooth-base", "milktooth-base"):
                continue
            seen += 1
            xs = [p[0] for r in s["rings"] for p in r["points"]]
            ys = [p[1] for r in s["rings"] for p in r["points"]]
            assert min(xs) >= vb["minX"], f"{name}/{s['id']}"
            assert max(xs) <= vb["minX"] + vb["width"], f"{name}/{s['id']}"
            assert min(ys) >= vb["minY"], f"{name}/{s['id']}"
            assert max(ys) <= vb["minY"] + vb["height"], f"{name}/{s['id']}"
    assert seen == 43, f"expected 43 silhouette shapes across the lateral templates, saw {seen}"


def test_every_registration_attribute_is_published_verbatim(published):
    """The anchors `measured.ts` derives the perio baseline from."""
    import re as _re

    for name, doc in published.items():
        head = (MEASURED / f"{name}.svg").read_text(encoding="utf-8")
        head = head[head.index("<svg"):head.index(">", head.index("<svg")) + 1]
        want = dict(_re.findall(r'(data-[\w-]+)="([^"]*)"', head))
        want.pop("data-active", None)
        assert doc["registration"] == want, name
    anchors = {k for doc in published.values() for k in doc["registration"]}
    assert "data-cej-y" in anchors and "data-implant-platform-y" in anchors


def test_the_layer_vocabulary_matches_the_templates(published):
    """Layer ids, in document order, exactly as the template declares them."""
    import re as _re

    for name, doc in published.items():
        source = (MEASURED / f"{name}.svg").read_text(encoding="utf-8")
        body = source[source.index("</defs>"):]
        declared = [
            _re.search(r'\bid="([^"]*)"', attrs).group(1) if 'id="' in attrs else None
            for attrs in _re.findall(r"<g\b([^>]*)>", body)
        ]
        assert [layer["id"] for layer in doc["layers"]] == declared, name


def test_each_layer_path_agrees_with_its_parent_chain(published):
    for name, doc in published.items():
        for layer in doc["layers"]:
            chain = []
            node = layer
            while node is not None:
                chain.append(node["id"])
                node = doc["layers"][node["parent"]] if node["parent"] is not None else None
            assert layer["path"] == list(reversed(chain)), f"{name}/{layer['id']}"


def test_the_index_describes_every_published_file(published):
    index = json.loads((OUT / "index.json").read_text(encoding="utf-8"))
    assert index["templateCount"] == len(index["templates"]) == build_geometry.EXPECTED_TEMPLATES
    assert {e["template"] for e in index["templates"]} == set(published)
    for entry in index["templates"]:
        doc = published[entry["template"]]
        rings = [r for s in doc["shapes"] for r in s["rings"]]
        assert entry["viewBox"] == doc["viewBox"]
        assert entry["layerCount"] == len(doc["layers"])
        assert entry["shapeCount"] == len(doc["shapes"])
        assert entry["ringCount"] == len(rings)
        assert entry["pointCount"] == sum(len(r["points"]) for r in rings)


def test_the_index_records_the_hash_of_the_template_it_read():
    import hashlib

    index = json.loads((OUT / "index.json").read_text(encoding="utf-8"))
    for entry in index["templates"]:
        raw = (ROOT / entry["source"]).read_bytes()
        assert entry["sourceSha256"] == hashlib.sha256(raw).hexdigest(), entry["template"]
