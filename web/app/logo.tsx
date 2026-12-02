// ReqCheck mark: Manrope 800 capital R + a sharp filled check ("Chevron cut").
// The R is the real Manrope ExtraBold outline (33px at x=2.5, baseline y=32 in a
// 40x40 box), so it needs no font. Colors: on light backgrounds ink R + deep
// yellow check (#E0B400); on dark, R white + check yellow. Never put it on a
// solid yellow tile. app/icon.svg, favicon.ico, apple-icon.png and the brand/
// files are built from these two paths by brand/make_logo.py.
export const R_PATH =
  "M4.81 32V8.24H14.84Q15.19 8.24 15.77 8.26Q16.36 8.29 16.82 8.37Q18.95 8.7 20.31 9.77Q21.67 10.85 22.32 12.47" +
  "Q22.96 14.1 22.96 16.09Q22.96 19.08 21.48 21.2Q19.99 23.32 16.82 23.82L14.84 23.95H9.3V32Z" +
  "M18.21 32 13.52 22.33 18.14 21.44 23.29 32Z" +
  "M9.3 19.76H14.64Q14.99 19.76 15.4 19.72Q15.82 19.69 16.16 19.59Q17.07 19.34 17.56 18.76Q18.06 18.17 18.25 17.46" +
  "Q18.44 16.74 18.44 16.09Q18.44 15.45 18.25 14.73Q18.06 14.02 17.56 13.43Q17.07 12.84 16.16 12.6" +
  "Q15.82 12.5 15.4 12.46Q14.99 12.43 14.64 12.43H9.3Z";
export const CHECK_PATH = "M24.2 25.8 L27.2 22.9 L30 25.8 L36.8 16.4 L40.4 19 L30.4 32.2 Z";

export function Mark({ size = 32, tone = "ink" }: { size?: number; tone?: "ink" | "dark" }) {
  const r = tone === "dark" ? "#FFFFFF" : "#1B1C1F";
  // Light backgrounds: deeper yellow check, so it reads on cream (approved header).
  const c = tone === "dark" ? "#FFD93D" : "#E0B400";
  // Cropped to the drawn shapes (x 4.8-40.2, y 8.2-32.1) so it lines up with text.
  return (
    <svg width={size} height={size * 0.72} viewBox="3.6 6.6 37.8 27.2" aria-hidden="true" focusable="false">
      <path className="mk-r" d={R_PATH} fill={r} />
      <path className="mk-check" d={CHECK_PATH} fill={c} stroke="none" />
    </svg>
  );
}

// Header lockup: mark + "ReqCheck" wordmark (Manrope 800, -0.04em).
export function Logo({ size = 30, mark = true }: { size?: number; mark?: boolean }) {
  return (
    <span className="logo">
      {mark && <Mark size={size} />}
      <span className="wordmark">ReqCheck</span>
    </span>
  );
}
