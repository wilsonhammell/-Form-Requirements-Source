// The submission buttons, and the eSign label and code box after Remote eSign,
// are one row. Dragging any piece drags the row, and adding, removing or
// resizing a piece packs it again, so the row stays aligned with no gaps where
// an unplaced button would have gone.

import { ESIGN_ANCHOR, ESIGN_PARTS } from './specialFields.js';

const GAP = 8;

const ESIGN_NAMES = ESIGN_PARTS.map((p) => p.name);

export function isButtonRowField(name, buttonIndex) {
  const n = name.trim();
  return buttonIndex.has(n) || ESIGN_NAMES.includes(n);
}

// The placed pieces in row order: each button in list order, the eSign parts
// right after their button. One page only, the row cannot span two.
function rowMembers(fields, buttons, page) {
  const on = (name) => fields.find((f) => f.page === page && f.name.trim() === name);
  const out = [];
  for (const b of buttons) {
    const button = on(b.identifier);
    if (!button) continue;
    out.push({ field: button, gap: out.length ? GAP : 0 });
    if (b.identifier !== ESIGN_ANCHOR) continue;
    for (const name of ESIGN_NAMES) {
      const part = on(name);
      if (part) out.push({ field: part, gap: 0 });
    }
  }
  return out;
}

// The page the row is on, the first placed button's. Null when none is placed.
export function buttonRowPage(fields, buttons) {
  for (const b of buttons) {
    const f = fields.find((x) => x.name.trim() === b.identifier);
    if (f) return f.page;
  }
  return null;
}

// Where the row starts: the first piece's left edge and vertical centre.
export function buttonRowOrigin(fields, buttons, page) {
  const [first] = rowMembers(fields, buttons, page);
  if (!first) return null;
  const r = first.field.rect;
  return { x: r.x, cy: r.y + r.height / 2 };
}

// Left to right from the origin, each piece keeping its own size and centred
// on the row's line.
export function packButtonRow(fields, buttons, page, origin) {
  const members = rowMembers(fields, buttons, page);
  if (members.length === 0) return fields;
  const start = origin ?? buttonRowOrigin(fields, buttons, page);
  const rects = new Map();
  let x = start.x;
  for (const { field, gap } of members) {
    x += gap;
    const { width, height } = field.rect;
    rects.set(field.id, { x, y: start.cy - height / 2, width, height });
    x += width;
  }
  return fields.map((f) => {
    const r = rects.get(f.id);
    if (!r) return f;
    const same = r.x === f.rect.x && r.y === f.rect.y;
    return same ? f : { ...f, rect: r };
  });
}

// Every other piece on the row's page by the same delta. The dragged one has
// already moved.
export function moveButtonRow(fields, buttonIndex, page, dx, dy, draggedId) {
  if (dx === 0 && dy === 0) return fields;
  return fields.map((f) =>
    f.id !== draggedId && f.page === page && isButtonRowField(f.name, buttonIndex)
      ? { ...f, rect: { ...f.rect, x: f.rect.x + dx, y: f.rect.y + dy } }
      : f
  );
}
