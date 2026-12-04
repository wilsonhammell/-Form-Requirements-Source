// A field's /DA is a fragment of content stream, "0 g /Arial 10 Tf". Only the
// Tf operator names the font. The rest sets the colour, and on a form drawn in
// Acrobat the colour does real work, the error fields being red.
//
// Rebuilding /DA from the font alone throws that away, so everything here
// touches the Tf operator and nothing else.

import { DEFAULT_FONT } from './schema.js';

// The resource name, then the size, then Tf.
const DA_FONT_RE = /\/([A-Za-z0-9+#_-]+)\s+([0-9.]+)\s+Tf/;

// The resource name is whatever the PDF's own /DR calls it, commonly Acrobat's
// Helv, TiRo and Cour or the bare PostScript name. Anything unrecognised is a
// font this tool cannot embed, so it returns null rather than being guessed at.
export function familyFromResourceName(name) {
  const lower = String(name ?? '').toLowerCase();
  if (lower.startsWith('helv')) return 'Helvetica';
  if (lower.startsWith('tiro') || lower.startsWith('times')) return 'Times-Roman';
  if (lower.startsWith('cour')) return 'Courier';
  return null;
}

export function fontFromDa(da) {
  const match = DA_FONT_RE.exec(String(da ?? ''));
  if (!match) return { ...DEFAULT_FONT };

  const [, resourceName, sizeText] = match;
  const size = Number(sizeText);
  return {
    family: familyFromResourceName(resourceName) ?? DEFAULT_FONT.family,
    size: Number.isFinite(size) && size > 0 ? size : DEFAULT_FONT.size,
  };
}

// True when the designer left the font alone, so the string is not touched.
//
// An unrecognised font reads back as the default, so "/Calibri 10 Tf" matches
// Helvetica 10. Deliberate, since the alternative is rewriting a font the tool
// never offered and cannot embed, on a field nobody edited.
export function daMatchesFont(da, font) {
  if (!DA_FONT_RE.test(String(da ?? ''))) return false;
  const current = fontFromDa(da);
  return current.family === font.family && current.size === font.size;
}

// Null when there is no Tf operator to replace, so the caller can write a fresh
// string instead.
export function replaceDaFont(da, resourceName, size) {
  const text = String(da ?? '');
  if (!DA_FONT_RE.test(text)) return null;
  return text.replace(DA_FONT_RE, `/${resourceName} ${size} Tf`);
}

// Fill colour operators: grey, rgb and cmyk.
const NUM = String.raw`-?(?:\d+\.?\d*|\.\d+)`;
const DA_COLOUR_RE = new RegExp(
  String.raw`(?:${NUM}\s+){3}${NUM}\s+k\b|(?:${NUM}\s+){2}${NUM}\s+rg\b|${NUM}\s+g\b`,
  'g'
);
const DA_RGB_RE = new RegExp(String.raw`(${NUM})\s+(${NUM})\s+(${NUM})\s+rg\b`);
const DA_GREY_RE = new RegExp(String.raw`(?:^|\s)(${NUM})\s+g\b`);

// For a field whose colour the tool owns. The font is left as it is, so a form
// keeps its /Arial resource.
export function replaceDaColour(da, [r, g, b]) {
  const rest = String(da ?? '').replace(DA_COLOUR_RE, ' ').replace(/\s+/g, ' ').trim();
  return `${r} ${g} ${b} rg${rest ? ` ${rest}` : ''}`;
}

// The fill colour as rgb, or null when there is none. Grey reads as three equal
// parts; cmyk is not converted and reads as null.
export function daColour(da) {
  const text = String(da ?? '');
  const rgb = DA_RGB_RE.exec(text);
  if (rgb) return rgb.slice(1, 4).map(Number);
  const grey = DA_GREY_RE.exec(text);
  return grey ? [Number(grey[1]), Number(grey[1]), Number(grey[1])] : null;
}

// Colours written by hand and by Acrobat differ in the fourth decimal place.
export const sameColour = (a, b) =>
  Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 0.005);
