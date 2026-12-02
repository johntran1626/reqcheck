"""Build the site's link-preview card (Open Graph / X image), 1200x630 PNG.

Same tools as make_logo.py (not project dependencies):
  pip install fonttools uharfbuzz resvg-py pillow
  python brand/make_og.py /path/to/Manrope[wght].ttf web/public
writes web/public/og-card.png. web/lib/share.ts puts it on every page as
og:image / twitter:image; bump OG_CARD_VERSION there after rebuilding it, so
apps that cached the old card fetch the new one. (Not Next's opengraph-image
file convention: a page that sets its own openGraph text drops that image.)

One static card for the whole site on purpose: drawing a card per page needs
~50-200 ms CPU per image, and the Workers free plan allows 10 ms per request.
The page-specific facts go in og:description (lib/share.ts) instead.
Text is drawn as outlines (Manrope 800/600), so no font is needed to view it."""
import io, re, sys, pathlib
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
import uharfbuzz as hb
import resvg_py

FONT, APP = sys.argv[1], pathlib.Path(sys.argv[2])
INK, YEL, WHITE, MUTED, LINE = "#1B1C1F", "#FFD93D", "#FFFFFF", "#A9ABB3", "#34363C"
W, H = 1200, 630
blob = pathlib.Path(FONT).read_bytes()
_fonts = {}

def text_path(s, size, x, base, wght=800, track=-0.03):
    """Outline of `s` (left edge x, baseline `base`); returns (svg d, width)."""
    if wght not in _fonts:
        f = hb.Font(hb.Face(blob)); f.set_variations({"wght": wght})
        tt = instantiateVariableFont(TTFont(io.BytesIO(blob)), {"wght": wght})
        _fonts[wght] = (f, tt)
    f, tt = _fonts[wght]
    buf = hb.Buffer(); buf.add_str(s); buf.guess_segment_properties(); hb.shape(f, buf)
    gs, order = tt.getGlyphSet(), tt.getGlyphOrder()
    k = size / tt["head"].unitsPerEm
    pen = SVGPathPen(gs, ntos=lambda v: ("%.1f" % v).rstrip("0").rstrip("."))
    cx = 0.0
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        gs[order[info.codepoint]].draw(TransformPen(pen, (k, 0, 0, -k, x + cx + pos.x_offset * k, base)))
        cx += pos.x_advance * k + track * size
    return pen.getCommands(), cx - track * size

def text(s, size, x, base, fill, wght=800, track=-0.03):
    d, w = text_path(s, size, x, base, wght, track)
    return f'<path fill="{fill}" d="{d}"/>', w

# Main logo (outlines, made by make_logo.py): inner content + its width at 24px tall.
logo = (pathlib.Path(__file__).resolve().parent / "reqcheck-logo-white.svg").read_text()
logo_w = float(re.search(r'viewBox="0 0 ([\d.]+) 24"', logo).group(1))
logo_inner = re.search(r"<svg[^>]*>(.*)</svg>", logo, re.S).group(1)

X = 88
parts = [f'<rect width="{W}" height="{H}" fill="{INK}"/>',
         f'<rect x="0" y="{H - 14}" width="{W}" height="14" fill="{YEL}"/>']
LOGO_H = 56
parts.append(f'<g transform="translate({X} 92) scale({LOGO_H / 24:.4f})">{logo_inner}</g>')

p, _ = text("See any job posting’s", 76, X, 300, WHITE); parts.append(p)
p, w = text("history.", 76, X, 390, YEL); parts.append(p)
p, _ = text("How long it’s been open, reposts, pay and every change,", 30, X, 466, MUTED, 600, -0.01); parts.append(p)
p, _ = text("checked daily from company career boards.", 30, X, 508, MUTED, 600, -0.01); parts.append(p)

# Chips on the right edge of the domain line
p, dw = text("getreqcheck.com", 28, X, 578, WHITE, 800, -0.02); parts.append(p)
cx = W - X
for label in reversed(["Days open", "Reposts", "Pay changes"]):
    d, tw = text_path(label, 22, 0, 0, 700, -0.01)
    pw = tw + 36
    cx -= pw
    parts.append(f'<rect x="{cx:.1f}" y="548" width="{pw:.1f}" height="42" rx="21" fill="none" stroke="{LINE}" stroke-width="2"/>')
    parts.append(f'<path fill="{WHITE}" transform="translate({cx + 18:.1f} 577)" d="{d}"/>')
    cx -= 12

svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">{"".join(parts)}</svg>'
png = bytes(resvg_py.svg_to_bytes(svg_string=svg, width=W))
from PIL import Image
img = Image.open(io.BytesIO(png)).convert("RGB")       # no alpha: some apps show it on white
out = io.BytesIO(); img.save(out, "PNG", optimize=True)
(APP / "og-card.png").write_bytes(out.getvalue())
print("wrote", APP / "og-card.png", len(out.getvalue()), "bytes")
