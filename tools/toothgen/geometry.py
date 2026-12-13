"""Flatten a measured tooth template to polygon rings.

The 40 files in `src/assets/teeth-svgs/measured/` are the engine's reference
anatomy. They are SVG, and SVG is a rendering format: Bezier curves, ellipses,
`transform` matrices, inline CSS. Anything that wants to draw the same teeth has
to implement all of that first, which is why `spec/geometry/` exists — the same
drawings reduced to the one primitive every graphics toolkit already has, a list
of points.

What flattening DOES change, and what it does not:

- Curves become polylines. The error is bounded by `TOLERANCE` in template
  units, checked independently (by sampling the original curve, not by trusting
  the subdivision criterion) in `test_geometry.py`.
- Every coordinate ends up in template space: `transform` matrices are applied
  here and do not survive into the output, so a consumer never has to compose a
  matrix. The `viewBox` is published so the same space can be set up.
- Paint is NOT flattened. `style` is published declaration by declaration,
  verbatim, including the `var(--odon-*, #fallback)` theme tokens that are the
  engine's own colour vocabulary, and gradient paints keep their `url(#id)`
  reference with the gradient published under `paints`. A second implementation
  therefore renders the same colours under the same token names rather than
  guessing them.

The layer vocabulary (`base`, `caries-mesial`, `amalgam`, `calculus`, ...) is
the other half of what makes a template usable: the engine draws a clinical
finding by flipping one group's `data-active`. That tree is published as a flat,
ordered `layers` array with each layer's ancestor path, and every shape names
the layer it sits in.
"""

from __future__ import annotations

import json
import math
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from toothgen import svgpath
else:
    from . import svgpath

SVG_NS = "http://www.w3.org/2000/svg"
NS = f"{{{SVG_NS}}}"

#: The document shape, not the artwork. Bump only when a consumer that reads
#: the current files would break; regenerating after an artwork change does not
#: bump it (`sourceSha256` in the index is what tracks the artwork).
GEOMETRY_VERSION = "1.0.0"

#: Maximum deviation, in template units, between a published polyline and the
#: curve it replaces. The templates are ~86 units tall, so 0.05 u is 0.06% of
#: tooth height: 0.58 of a device pixel on a 1000 px-tall rendering of a SINGLE
#: tooth, which is already far larger than any chart draws one (a printed
#: full-mouth chart gives a tooth ~260 px at 600 dpi, where the same error is
#: 0.15 px). Tightening it to 0.02 would add 2.2 MiB to the artifact to buy
#: precision nothing renders.
TOLERANCE = 0.05

#: Decimals kept per coordinate. 0.001 u is one twentieth of `TOLERANCE`, so
#: rounding cannot be what pushes a point outside the error bound.
PRECISION = 3

#: Drawable SVG elements the measured set uses. An element outside this set is
#: an error rather than something to skip: the generated templates are produced
#: by `build.py` from a fixed vocabulary, so a new tag means the generator
#: changed and this one has not caught up.
SHAPE_TAGS = ("path", "ellipse", "circle", "line", "polygon", "polyline")

#: Elements that carry no geometry and are handled separately (or ignored).
_GRADIENT_TAGS = ("linearGradient", "radialGradient")

_NUM = re.compile(r"[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?")
_TRANSFORM = re.compile(r"([a-zA-Z]+)\s*\(([^)]*)\)")
_URL_PAINT = re.compile(r"url\(#([^)]+)\)")


class GeometryError(Exception):
    """A template said something this flattener will not guess about."""


# --------------------------------------------------------------------------
# style and transform
# --------------------------------------------------------------------------


def parse_style(text: str) -> dict[str, str]:
    """Split an inline `style` into declarations, property and value verbatim.

    A dict is lossless for a declaration list ONLY while no property repeats —
    the cascade would keep the last one and the dict would silently agree. That
    is exactly the kind of quiet disagreement this artifact exists to prevent,
    so a repeat raises instead.
    """
    out: dict[str, str] = {}
    for decl in text.split(";"):
        if not decl.strip():
            continue
        if ":" not in decl:
            raise GeometryError(f"style declaration without a colon: {decl!r}")
        prop, value = decl.split(":", 1)
        prop, value = prop.strip(), value.strip()
        if prop in out:
            raise GeometryError(f"style repeats the property {prop!r}: {text!r}")
        out[prop] = value
    return out


def parse_transform(text: str) -> tuple[float, float, float, float, float, float]:
    """Compose a `transform` list into one affine matrix `(a, b, c, d, e, f)`.

    Only the functions the measured set actually uses are implemented, and an
    unknown one raises. Quietly treating `skewX` as the identity would move
    geometry without telling anyone.
    """
    m = (1.0, 0.0, 0.0, 1.0, 0.0, 0.0)
    seen = False
    for name, raw in _TRANSFORM.findall(text):
        seen = True
        args = [float(x) for x in _NUM.findall(raw)]
        if name == "translate":
            tx = args[0]
            ty = args[1] if len(args) > 1 else 0.0
            n = (1.0, 0.0, 0.0, 1.0, tx, ty)
        elif name == "scale":
            sx = args[0]
            sy = args[1] if len(args) > 1 else sx
            n = (sx, 0.0, 0.0, sy, 0.0, 0.0)
        elif name == "rotate":
            th = math.radians(args[0])
            cos, sin = math.cos(th), math.sin(th)
            n = (cos, sin, -sin, cos, 0.0, 0.0)
            if len(args) == 3:
                cx, cy = args[1], args[2]
                n = _mul(_mul((1.0, 0.0, 0.0, 1.0, cx, cy), n), (1.0, 0.0, 0.0, 1.0, -cx, -cy))
        elif name == "matrix":
            n = (args[0], args[1], args[2], args[3], args[4], args[5])
        else:
            raise GeometryError(f"unsupported transform function {name!r} in {text!r}")
        m = _mul(m, n)
    if not seen:
        raise GeometryError(f"transform attribute parsed to nothing: {text!r}")
    return m


def _mul(p, q):
    a1, b1, c1, d1, e1, f1 = p
    a2, b2, c2, d2, e2, f2 = q
    return (
        a1 * a2 + c1 * b2,
        b1 * a2 + d1 * b2,
        a1 * c2 + c1 * d2,
        b1 * c2 + d1 * d2,
        a1 * e2 + c1 * f2 + e1,
        b1 * e2 + d1 * f2 + f1,
    )


def apply_matrix(m, x: float, y: float) -> tuple[float, float]:
    a, b, c, d, e, f = m
    return (a * x + c * y + e, b * x + d * y + f)


# --------------------------------------------------------------------------
# flattening
# --------------------------------------------------------------------------


def _point_to_segment(p, a, b) -> float:
    """Distance from a point to the SEGMENT a-b, not to the line through it."""
    vx, vy = b[0] - a[0], b[1] - a[1]
    wx, wy = p[0] - a[0], p[1] - a[1]
    n = vx * vx + vy * vy
    t = 0.0 if n < 1e-18 else max(0.0, min(1.0, (wx * vx + wy * vy) / n))
    return math.hypot(wx - t * vx, wy - t * vy)


def _chord_flatness(p0, c1, c2, p3) -> float:
    """How far the control points stray from the chord SEGMENT, in template units.

    Not the curve's own deviation — it bounds it from above (a cubic stays
    inside the convex hull of its control points), which is the direction a
    subdivision test needs.

    It has to be the distance to the segment, not to the infinite line through
    it: a cubic whose handles are collinear with the chord but overshoot its
    ends travels along the line, past `p3`, and back. Measured against the line
    that curve is perfectly flat, and template 34 contains one — a crown-margin
    outline with `c8.63,0,1.4,0,1.9,0`, which ran 1.26 u past the chord that
    would have replaced it.
    """
    return max(_point_to_segment(c1, p0, p3), _point_to_segment(c2, p0, p3))


def flatten_cubic(p0, c1, c2, p3, tol: float, depth: int = 24) -> list[tuple[float, float]]:
    """Subdivide one cubic until it is straight to within `tol`. Endpoint only.

    Returns the points AFTER `p0` — the caller already has the start point, and
    emitting it again would duplicate every joint in the chain.
    """
    if _chord_flatness(p0, c1, c2, p3) <= tol:
        return [p3]
    if depth <= 0:
        # Returning the chord here would publish a straight line in place of a
        # curve and nothing downstream could tell. 24 halvings is 16 million
        # pieces; a curve that still is not flat is a broken input, not a tight
        # one.
        raise GeometryError(
            f"cubic {p0}->{c1}->{c2}->{p3} is still {_chord_flatness(p0, c1, c2, p3):.4f} u "
            f"from flat after {24} subdivisions"
        )
    left, right = svgpath._split_cubic(p0, c1, c2, p3)
    return flatten_cubic(*left, tol, depth - 1) + flatten_cubic(*right, tol, depth - 1)


def flatten_path(d: str, tol: float = TOLERANCE, matrix=None) -> list[dict]:
    """Flatten path data to rings.

    One ring per subpath, `closed` telling the two apart: a subpath ending in
    `Z` is a region (fill it, and with several rings per shape fill them as ONE
    path under the nonzero rule so holes stay holes), one without is a stroke
    (draw it as a line, closing it would add an edge the drawing does not have).
    A closed ring does NOT repeat its first point at the end.
    """
    rings: list[dict] = []
    pts: list[tuple[float, float]] = []
    closed = False
    cur = (0.0, 0.0)

    def flush():
        nonlocal pts, closed
        if pts:
            rings.append({"closed": closed, "points": pts})
        pts = []
        closed = False

    for cmd, a in svgpath.to_absolute(d):
        if cmd == "M":
            flush()
            cur = (a[0], a[1])
            pts = [cur]
        elif cmd == "L":
            cur = (a[0], a[1])
            pts.append(cur)
        elif cmd == "C":
            c1, c2, p3 = (a[0], a[1]), (a[2], a[3]), (a[4], a[5])
            pts.extend(flatten_cubic(cur, c1, c2, p3, tol))
            cur = p3
        elif cmd == "Z":
            closed = True
            start = pts[0] if pts else cur
            flush()
            cur = start
        else:  # pragma: no cover - to_absolute emits no other command
            raise GeometryError(f"unexpected absolute command {cmd!r}")
    flush()
    if matrix is not None:
        for r in rings:
            r["points"] = [apply_matrix(matrix, x, y) for x, y in r["points"]]
    return rings


def _ellipse_rings(cx, cy, rx, ry, tol, matrix=None) -> list[dict]:
    """An ellipse as one closed ring, via SVG's own two-arc construction."""
    d = (
        f"M {cx - rx} {cy} "
        f"A {rx} {ry} 0 1 0 {cx + rx} {cy} "
        f"A {rx} {ry} 0 1 0 {cx - rx} {cy} Z"
    )
    return flatten_path(d, tol, matrix)


def _points_rings(text: str, closed: bool, matrix=None) -> list[dict]:
    nums = [float(x) for x in _NUM.findall(text)]
    if len(nums) % 2:
        raise GeometryError(f"points attribute has an odd coordinate count: {text!r}")
    pts = [(nums[i], nums[i + 1]) for i in range(0, len(nums), 2)]
    if matrix is not None:
        pts = [apply_matrix(matrix, x, y) for x, y in pts]
    return [{"closed": closed, "points": pts}] if pts else []


def shape_rings(el: ET.Element, tol: float = TOLERANCE) -> list[dict]:
    """Rings for one drawable element, in template coordinates."""
    tag = el.tag.replace(NS, "")
    tx = el.attrib.get("transform")
    matrix = parse_transform(tx) if tx else None
    if tag == "path":
        return flatten_path(el.attrib["d"], tol, matrix)
    if tag == "ellipse":
        return _ellipse_rings(
            float(el.attrib.get("cx", 0)), float(el.attrib.get("cy", 0)),
            float(el.attrib["rx"]), float(el.attrib["ry"]), tol, matrix,
        )
    if tag == "circle":
        r = float(el.attrib["r"])
        return _ellipse_rings(
            float(el.attrib.get("cx", 0)), float(el.attrib.get("cy", 0)), r, r, tol, matrix,
        )
    if tag == "line":
        p = [(float(el.attrib.get("x1", 0)), float(el.attrib.get("y1", 0))),
             (float(el.attrib.get("x2", 0)), float(el.attrib.get("y2", 0)))]
        if matrix is not None:
            p = [apply_matrix(matrix, x, y) for x, y in p]
        return [{"closed": False, "points": p}]
    if tag in ("polygon", "polyline"):
        return _points_rings(el.attrib["points"], tag == "polygon", matrix)
    raise GeometryError(f"not a drawable element: {tag!r}")


# --------------------------------------------------------------------------
# rounding
# --------------------------------------------------------------------------


def _round_ring(ring: dict, precision: int) -> dict:
    """Round to `precision` and drop points rounding made redundant.

    A closed ring whose last point rounds onto its first loses it: the ring is
    closed by definition, and a renderer that also closes it would otherwise
    draw a zero-length segment — which `stroke-linecap: round` turns into a
    visible dot.
    """
    pts: list[list[float]] = []
    for x, y in ring["points"]:
        rx, ry = round(x, precision) + 0.0, round(y, precision) + 0.0
        if pts and pts[-1][0] == rx and pts[-1][1] == ry:
            continue
        pts.append([rx, ry])
    if ring["closed"] and len(pts) > 1 and pts[0] == pts[-1]:
        pts.pop()
    return {"closed": ring["closed"], "points": pts}


# --------------------------------------------------------------------------
# the template as a whole
# --------------------------------------------------------------------------


def _data_attrs(el: ET.Element) -> dict[str, str]:
    """A group's `data-*` attributes, minus `data-active`.

    `data-active` is the engine's own render switch and every element in a
    freshly generated template ships it as `"1"` — publishing 16 000 copies of a
    constant would say nothing. The document's `notice` states the convention
    instead, and `spec-geometry.test.ts` asserts the templates really do carry
    only `"1"`, so the omission stays sound rather than assumed.
    """
    return {k: v for k, v in el.attrib.items() if k.startswith("data-") and k != "data-active"}


def _paint_record(el: ET.Element) -> dict:
    """A gradient definition, verbatim, with its stops in document order."""
    return {
        "type": el.tag.replace(NS, ""),
        "attributes": {k: v for k, v in el.attrib.items() if k not in ("id", "data-active")},
        "stops": [
            {k: v for k, v in s.attrib.items() if k != "data-active"}
            for s in el.findall(NS + "stop")
        ],
    }


def flatten_template(svg_text: str, name: str, tol: float = TOLERANCE,
                     precision: int = PRECISION) -> dict:
    """Flatten one measured template into the published document."""
    root = ET.fromstring(svg_text)
    if root.tag != NS + "svg":
        raise GeometryError(f"{name}: root element is {root.tag!r}, not an svg")

    vb = [float(x) for x in _NUM.findall(root.attrib["viewBox"])]
    if len(vb) != 4:
        raise GeometryError(f"{name}: viewBox is not four numbers: {root.attrib['viewBox']!r}")

    defs = root.find(NS + "defs")
    paints: dict[str, dict] = {}
    if defs is not None:
        for el in defs:
            tag = el.tag.replace(NS, "")
            if tag in _GRADIENT_TAGS:
                paints[el.attrib["id"]] = _paint_record(el)
            else:
                raise GeometryError(f"{name}: unexpected <defs> child {tag!r}")

    layers: list[dict] = []
    shapes: list[dict] = []

    def walk(parent: ET.Element, path: list[str], layer_index: int | None) -> None:
        for el in parent:
            tag = el.tag.replace(NS, "")
            if tag in ("style", "defs"):
                continue
            if tag == "g":
                # Most groups are clinical LAYERS, addressed by id — that is how
                # the engine turns a finding on. A few carry no id and exist only
                # to annotate anatomy (`data-toothgen-anatomy="primary-cusps"`
                # with its cusp count); they are published with `id: null`, and
                # `path` records them as an unnamed step so a consumer can still
                # see the nesting it cannot address.
                lid = el.attrib.get("id")
                record = {
                    "id": lid,
                    "path": path + [lid],
                    "parent": layer_index,
                    "style": parse_style(el.attrib["style"]) if "style" in el.attrib else {},
                    "data": _data_attrs(el),
                }
                layers.append(record)
                walk(el, record["path"], len(layers) - 1)
            elif tag in SHAPE_TAGS:
                rings = [_round_ring(r, precision) for r in shape_rings(el, tol)]
                shape = {
                    "element": tag,
                    "layer": layer_index,
                    "style": parse_style(el.attrib["style"]) if "style" in el.attrib else {},
                    "rings": rings,
                }
                if "id" in el.attrib:
                    shape["id"] = el.attrib["id"]
                shapes.append(shape)
            else:
                raise GeometryError(f"{name}: unexpected element {tag!r} outside <defs>")

    walk(root, [], None)

    used = {m for s in shapes for v in s["style"].values() for m in _URL_PAINT.findall(v)}
    missing = sorted(used - set(paints))
    if missing:
        raise GeometryError(f"{name}: style references undefined paint(s) {missing}")

    return {
        "geometryVersion": GEOMETRY_VERSION,
        "notice": (
            "GENERATED from src/assets/teeth-svgs/measured/" + name + ".svg by "
            "tools/toothgen/build_geometry.py. Do not hand-edit. Curves are "
            "flattened to polylines within flattenTolerance template units; "
            "transforms are baked into the coordinates; paint is published "
            "verbatim, not flattened."
        ),
        "template": name,
        "viewBox": {"minX": vb[0], "minY": vb[1], "width": vb[2], "height": vb[3]},
        "flattenTolerance": tol,
        "coordinatePrecision": precision,
        "registration": {k: v for k, v in root.attrib.items() if k.startswith("data-")},
        "paints": paints,
        "layers": layers,
        "shapes": shapes,
    }


def dump_json(doc: dict) -> str:
    """Serialize a template document: indented structure, one line per ring.

    Fully indented, a template runs past a megabyte — the coordinates are 95% of
    the file and nobody reads them a number per line. Fully compact, the layer
    and shape structure (which IS reviewable, and is what a diff should show
    when the artwork changes) collapses onto one line. So: `indent=2` down to a
    ring, and the ring's points compact on a single line.
    """
    stash: list[str] = []

    def hide(o):
        if isinstance(o, dict):
            if "closed" in o and "points" in o:
                stash.append(json.dumps(o["points"], separators=(",", ":")))
                return {"closed": o["closed"], "points": f"@@{len(stash) - 1}@@"}
            return {k: hide(v) for k, v in o.items()}
        if isinstance(o, list):
            return [hide(v) for v in o]
        return o

    text = json.dumps(hide(doc), indent=2)
    return re.sub(r'"@@(\d+)@@"', lambda m: stash[int(m.group(1))], text)
