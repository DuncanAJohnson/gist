/**
 * GRAPH LINES THAT CANNOT BE SEEN ARE DRAWN IN A COLOUR THAT CAN (2026-12-11).
 *
 * The prompt tells the model to match a graph line's colour to its object, and
 * the ball sprite is white, so "drop a ball" sims came back with a white line
 * on the white graph card (8 of 32 generations in the 2026-12-12 VM drive).
 *
 * This is DISPLAY ONLY. `LineGraph` asks here for the colours to draw; the
 * config is never rewritten, so Tweak JSON and a saved sim still show what the
 * model wrote.
 *
 * The rule: a colour whose contrast against the white card is under
 * MIN_CONTRAST is swapped for the entry of a fixed dark palette that is
 * furthest from the other lines in the same graph. A colour this module cannot
 * read is left alone.
 *
 * Threshold 2.0 (Bill, 2026-12-11). Over every line colour in that drive it
 * changes `#ffffff` (1.00), `#cccccc` (1.61) and the tan `#d2b48c` (1.97), and
 * leaves the orange `#f5a623` (2.03) and the house pink `#ff6bff` (2.39).
 */

export const MIN_CONTRAST = 2.0;

type RGB = [number, number, number];

/** Dark enough on white (contrast 3.8 to 10), and far apart from each other. */
const PALETTE: readonly string[] = [
  '#2563eb', // blue
  '#dc2626', // red
  '#059669', // green
  '#7c3aed', // purple
  '#b45309', // brown
  '#374151', // slate
];

// Only the names that are faint on white, plus a few common dark ones so they
// count as "other lines" when choosing a replacement. Any other name is left
// alone.
const NAMED: Readonly<Record<string, string>> = {
  white: '#ffffff', snow: '#fffafa', ivory: '#fffff0', ghostwhite: '#f8f8ff',
  whitesmoke: '#f5f5f5', floralwhite: '#fffaf0', mintcream: '#f5fffa',
  azure: '#f0ffff', aliceblue: '#f0f8ff', honeydew: '#f0fff0',
  seashell: '#fff5ee', linen: '#faf0e6', oldlace: '#fdf5e6', beige: '#f5f5dc',
  cornsilk: '#fff8dc', lemonchiffon: '#fffacd', lightyellow: '#ffffe0',
  lightcyan: '#e0ffff', lavender: '#e6e6fa', lavenderblush: '#fff0f5',
  gainsboro: '#dcdcdc', lightgray: '#d3d3d3', lightgrey: '#d3d3d3',
  silver: '#c0c0c0', yellow: '#ffff00', lime: '#00ff00', aqua: '#00ffff',
  cyan: '#00ffff', pink: '#ffc0cb', lightpink: '#ffb6c1', khaki: '#f0e68c',
  wheat: '#f5deb3', tan: '#d2b48c', lightblue: '#add8e6', lightgreen: '#90ee90',
  black: '#000000', red: '#ff0000', green: '#008000', blue: '#0000ff',
  orange: '#ffa500', purple: '#800080', gray: '#808080', grey: '#808080',
  brown: '#a52a2a',
};

/** The colour as drawn on a white card, or undefined if it cannot be read. */
export function parseColorOnWhite(input: string | undefined | null): RGB | undefined {
  if (typeof input !== 'string') return undefined;
  let s = input.trim().toLowerCase();
  if (s === 'transparent') return [255, 255, 255];
  if (NAMED[s]) s = NAMED[s];
  let rgb: RGB | undefined;
  let alpha = 1;
  const hex = /^#([0-9a-f]{3,8})$/.exec(s);
  if (hex) {
    let h = hex[1];
    if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return undefined;
    rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
    if (h.length === 8) alpha = parseInt(h.slice(6, 8), 16) / 255;
  } else {
    const fn = /^rgba?\(([^)]+)\)$/.exec(s);
    if (!fn) return undefined;
    const parts = fn[1].split(/[\s,/]+/).filter(Boolean);
    if (parts.length < 3) return undefined;
    const channel = (p: string) => (p.endsWith('%') ? (parseFloat(p) / 100) * 255 : parseFloat(p));
    rgb = [channel(parts[0]), channel(parts[1]), channel(parts[2])];
    if (parts[3] !== undefined) {
      alpha = parts[3].endsWith('%') ? parseFloat(parts[3]) / 100 : parseFloat(parts[3]);
    }
  }
  if (rgb.some((c) => !Number.isFinite(c)) || !Number.isFinite(alpha)) return undefined;
  const a = Math.min(1, Math.max(0, alpha));
  return rgb.map((c) => Math.min(255, Math.max(0, c)) * a + 255 * (1 - a)) as RGB;
}

/** WCAG contrast ratio against white: 1 (white) to 21 (black). */
export function contrastOnWhite(rgb: RGB): number {
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
  return 1.05 / (luminance + 0.05);
}

function distance(a: RGB, b: RGB): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/**
 * The colours to DRAW for one graph's lines, in order. A readable colour comes
 * back unchanged (the same string). A faint one comes back as the palette
 * entry furthest from every other line in the graph, so two white lines get
 * two different colours.
 */
export function visibleLineColors(colors: readonly (string | undefined)[]): (string | undefined)[] {
  const parsed = colors.map((c) => parseColorOnWhite(c));
  const faint = parsed.map((rgb) => rgb !== undefined && contrastOnWhite(rgb) < MIN_CONTRAST);
  const out = colors.slice();
  // Colours the replacements must stay away from: the lines that are kept.
  const taken: RGB[] = parsed.filter((rgb, i): rgb is RGB => rgb !== undefined && !faint[i]);
  const palette = PALETTE.map((hex) => ({ hex, rgb: parseColorOnWhite(hex) as RGB }));
  faint.forEach((isFaint, i) => {
    if (!isFaint) return;
    let best = palette[0];
    let bestScore = -1;
    for (const p of palette) {
      const score = taken.length === 0 ? 0 : Math.min(...taken.map((t) => distance(p.rgb, t)));
      if (score > bestScore) { best = p; bestScore = score; }
    }
    out[i] = best.hex;
    taken.push(best.rgb);
  });
  return out;
}
