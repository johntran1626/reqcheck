# ReqCheck brand files

**Main logo = `reqcheck-logo-white.svg`:** white R, yellow check, white
"ReqCheck" wordmark, transparent background. It is made for dark backgrounds;
anything that needs a solid background puts it on ink #1B1C1F.

Mark = Manrope 800 capital R + a bold rounded check. Wordmark "ReqCheck" =
Manrope 800, letter-spacing -0.04em. Colors: ink #1B1C1F, yellow #FFD93D,
white #FFFFFF. The R mark alone never goes on a solid yellow square (reads as
another brand's logo).

| File | Use |
|---|---|
| reqcheck-logo-white.svg | **Main logo** (vector), on dark backgrounds |
| reqcheck-logo-white-1200.png | Same, 1200 px wide PNG, transparent |
| reqcheck-workspace-logo-320x132.png | Google Workspace custom logo: main logo on an ink tile (Gmail's header is light). Google requires exactly 320x132, PNG, <= 30 KB |
| reqcheck-mark-dark-512.png | Square profile pictures (Google account, LinkedIn, X, GitHub): white R + yellow check on ink |

Site icons (in web/app, made by the same script):
- `icon.svg`: browser-tab icon, transparent; white R + yellow check, switching
  to an ink R on light-themed browsers so the R never disappears.
- `favicon.ico`: fallback for browsers without SVG icons; can't switch with
  the theme, so it uses the ink R + yellow check (most tabs are light).
- `apple-icon.png`: phone home-screen icon, white R + yellow check on ink (iOS
  fills transparency with black anyway).

Link-preview card (in web/public, made by `make_og.py`):
- `og-card.png`: 1200x630, the image Slack, iMessage, LinkedIn and X show when
  someone shares a ReqCheck link. One card for every page (a card drawn per
  page would need more CPU than the Workers free plan allows per request); the
  page's own facts go in the preview text (web/lib/share.ts). After rebuilding
  it, bump `OG_CARD_VERSION` in web/lib/share.ts.

The site header is yellow, so it keeps the all-ink lockup (a white R or a
yellow check would vanish on yellow). Source of truth for the shapes:
web/app/logo.tsx (R_PATH, CHECK_PATH). Every file here is outlines (no font
needed) and is rebuilt by `make_logo.py` (see its docstring).
