"""Build the ReqCheck logo files in brand/ as pure SVG paths, matching the site
header lockup (web/app/logo.tsx Logo size=30 + .wordmark 24px, -0.04em).
Not a project dependency: pip install fonttools uharfbuzz resvg-py pillow, then
python brand/make_logo.py /path/to/Manrope[wght].ttf brand [web/app]
(the optional third argument also rewrites the site's icon.svg, favicon.ico and
apple-icon.png)."""
import io, re, sys, pathlib
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
import uharfbuzz as hb
import resvg_py

FONT, OUT = sys.argv[1], pathlib.Path(sys.argv[2])
INK, YEL, WHITE = "#1B1C1F", "#FFD93D", "#FFFFFF"

# The mark's two paths come from logo.tsx (the site's source of truth): every
# string literal between `export const NAME =` and the next `;`, joined.
logo_tsx = (pathlib.Path(__file__).resolve().parent.parent / "web/app/logo.tsx").read_text()
def ts_const(name):
    body = re.search(rf"export const {name} =(.*?);", logo_tsx, re.S).group(1)
    return "".join(re.findall(r'"([^"]*)"', body))
R_PATH, CHECK_PATH = ts_const("R_PATH"), ts_const("CHECK_PATH")

def render(svg_text, width):
    return bytes(resvg_py.svg_to_bytes(svg_string=svg_text, width=width))

def png(svg_text, path, width):
    path.write_bytes(render(svg_text, width))

# --- wordmark outline (Manrope wght 800, 24px, letter-spacing -0.04em) ---
blob = pathlib.Path(FONT).read_bytes()
font = hb.Font(hb.Face(blob)); font.set_variations({"wght": 800})
buf = hb.Buffer(); buf.add_str("ReqCheck"); buf.guess_segment_properties(); hb.shape(font, buf)
tt = instantiateVariableFont(TTFont(io.BytesIO(blob)), {"wght": 800})
gs, order = tt.getGlyphSet(), tt.getGlyphOrder()
SIZE, TRACK = 24.0, -0.04 * 24.0
s = SIZE / tt["head"].unitsPerEm
TEXT_X, BASE = 39.0, 21.19          # 30px mark + 9px gap; baseline in the 24px line box
pen = SVGPathPen(gs, ntos=lambda v: ("%.2f" % v).rstrip("0").rstrip("."))
x = 0.0
for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
    gs[order[info.codepoint]].draw(TransformPen(pen, (s, 0, 0, -s, TEXT_X + x + pos.x_offset * s, BASE)))
    x += pos.x_advance * s + TRACK
W, H = TEXT_X + x - TRACK, SIZE     # no tracking after the last letter
# mark: viewBox 3.6 6.6 37.8 27.2 drawn at 30 x 21.6, vertically centered in 24
mark_tf = f"translate(0 1.2) scale({30 / 37.8:.6f}) translate(-3.6 -6.6)"
CHECK_SVG = f'd="{CHECK_PATH}" stroke="none"'

# Main logo: white R, yellow check, white wordmark (for dark backgrounds)
LOCKUP = (f'<g transform="{mark_tf}"><path fill="{WHITE}" d="{R_PATH}"/><path {CHECK_SVG} fill="{YEL}"/></g>'
          f'<path fill="{WHITE}" d="{pen.getCommands()}"/>')

def svg(content, w, h, bg=None, ox=0, oy=0, scale=1):
    rect = f'<rect width="{w:g}" height="{h:g}" fill="{bg}"/>' if bg else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:g} {h:g}" width="{w:g}" height="{h:g}">{rect}'
            f'<g transform="translate({ox:.3f} {oy:.3f}) scale({scale:g})">{content}</g></svg>\n')

print("lockup size", round(W, 2), H)
main_svg = svg(LOCKUP, round(W, 2), H)
(OUT / "reqcheck-logo-white.svg").write_text(main_svg)
png(main_svg, OUT / "reqcheck-logo-white-1200.png", 1200)
# Google Workspace logo: exactly 320x132; Gmail's header is light, so the white logo sits on an ink tile
sc = 272 / W
png(svg(LOCKUP, 320, 132, INK, (320 - W * sc) / 2, (132 - H * sc) / 2, sc), OUT / "reqcheck-workspace-logo-320x132.png", 320)

# --- square mark (R + check) ---
def mark(r, view, bg=None, css="", c=YEL, rx=0, vx=0, vy=0, vw=0):
    if bg and rx:
        rect = f'<rect class="bg" x="{vx:.2f}" y="{vy:.2f}" width="{vw:.2f}" height="{vw:.2f}" rx="{rx:.2f}" fill="{bg}"/>'
    elif bg:
        rect = f'<rect x="-100" y="-100" width="300" height="300" fill="{bg}"/>'
    else:
        rect = ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view}">{css}{rect}'
            f'<path class="r" fill="{r}" d="{R_PATH}"/><path class="c" {CHECK_SVG} fill="{c}"/></svg>\n')

side = 35.4 / 0.62                          # profile pictures / app icon: mark = 62% of the width
PADDED = f"{22.5 - side / 2:.2f} {20.15 - side / 2:.2f} {side:.2f} {side:.2f}"
tile = mark(WHITE, PADDED, INK)             # white R + yellow check on ink
png(tile, OUT / "reqcheck-mark-dark-512.png", 512)
if len(sys.argv) > 3:                        # optional: path to web/app
    app = pathlib.Path(sys.argv[3])
    # Favicon & Google Search icon: dark ink rounded square with white R + yellow check (68% mark width
    # so it stays crisp at 18px in SERPs and browser tabs, and safely inside Google's circular crop).
    gside = 35.4 / 0.68
    gx, gy = 22.5 - gside / 2, 20.15 - gside / 2
    gview = f"{gx:.2f} {gy:.2f} {gside:.2f} {gside:.2f}"
    grx = gside * 0.22
    dark_css = "<style>@media (prefers-color-scheme:dark){.bg{stroke:#3F424A;stroke-width:1.6}}</style>"
    (app / "icon.svg").write_text(mark(WHITE, gview, INK, css=dark_css, rx=grx, vx=gx, vy=gy, vw=gside))
    rounded_png_svg = mark(WHITE, gview, INK, rx=grx, vx=gx, vy=gy, vw=gside)
    png(rounded_png_svg, app / "icon.png", 96)
    from PIL import Image
    imgs = [Image.open(io.BytesIO(render(rounded_png_svg, n))) for n in (16, 32, 48)]
    imgs[-1].save(app / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)], append_images=imgs[:-1])
    # Home-screen icon: iOS fills transparency with black anyway, so use the full ink tile
    png(tile, app / "apple-icon.png", 180)
