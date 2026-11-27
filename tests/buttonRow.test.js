import { describe, it, expect } from 'vitest';
import { createField } from '../src/core/schema.js';
import { signingButtons, buildButtonIndex } from '../src/core/signingButtons.js';
import {
  isButtonRowField,
  buttonRowPage,
  buttonRowOrigin,
  packButtonRow,
  moveButtonRow,
} from '../src/core/buttonRow.js';

const BUTTONS = signingButtons();
const INDEX = buildButtonIndex(BUTTONS);

const at = (name, x, y, width = 80, height = 18, page = 0) =>
  createField({ name, type: name.endsWith('Button') ? 'button' : 'text', page, rect: { x, y, width, height } });

const rect = (fields, name) => fields.find((f) => f.name === name).rect;

describe('button row', () => {
  it('counts buttons and the eSign label and code box as the row, nothing else', () => {
    expect(isButtonRowField('SaveButton', INDEX)).toBe(true);
    expect(isButtonRowField('eSignLBL', INDEX)).toBe(true);
    expect(isButtonRowField('eSign_Code', INDEX)).toBe(true);
    expect(isButtonRowField('CUSTNAME', INDEX)).toBe(false);
  });

  it('packs placed buttons with no gap where an unplaced one would go', () => {
    const fields = [at('SaveButton', 400, 100), at('PhoneAuthButton', 10, 100)];
    const packed = packButtonRow(fields, BUTTONS, 0);
    expect(rect(packed, 'PhoneAuthButton').x).toBe(10);
    expect(rect(packed, 'SaveButton').x).toBe(10 + 80 + 8);
  });

  it('puts the eSign label and code box flush after Remote eSign, then the next button', () => {
    const fields = [
      at('PrintButton', 0, 0),
      at('eSignLBL', 0, 0, 93, 14),
      at('eSign_Code', 0, 0, 86, 14),
      at('RemoteESignButton', 20, 100),
    ];
    const packed = packButtonRow(fields, BUTTONS, 0);
    expect(rect(packed, 'eSignLBL')).toEqual({ x: 100, y: 102, width: 93, height: 14 });
    expect(rect(packed, 'eSign_Code').x).toBe(193);
    expect(rect(packed, 'PrintButton')).toEqual({ x: 279 + 8, y: 100, width: 80, height: 18 });
  });

  it('packs from a given origin, so removing the first button keeps the row where it was', () => {
    const before = [at('PhoneAuthButton', 30, 200), at('PrintButton', 118, 200)];
    const origin = buttonRowOrigin(before, BUTTONS, 0);
    const after = packButtonRow(before.slice(1), BUTTONS, 0, origin);
    expect(rect(after, 'PrintButton').x).toBe(30);
  });

  it('keeps each piece its own size', () => {
    const fields = [at('PhoneAuthButton', 0, 100, 120, 24), at('SaveButton', 0, 0)];
    const packed = packButtonRow(fields, BUTTONS, 0);
    expect(rect(packed, 'SaveButton')).toEqual({ x: 128, y: 103, width: 80, height: 18 });
  });

  it('leaves another page alone', () => {
    const fields = [at('PhoneAuthButton', 0, 100), at('SaveButton', 500, 500, 80, 18, 1)];
    expect(rect(packButtonRow(fields, BUTTONS, 0), 'SaveButton').x).toBe(500);
    expect(buttonRowPage(fields, BUTTONS)).toBe(0);
  });

  it('drags every other piece on the page by the same delta', () => {
    const fields = [
      at('PhoneAuthButton', 0, 100),
      at('eSignLBL', 80, 102, 93, 14),
      at('CUSTNAME', 5, 5),
      at('SaveButton', 0, 0, 80, 18, 1),
    ];
    const dragged = fields[0].id;
    const moved = moveButtonRow(fields, INDEX, 0, 10, -5, dragged);
    expect(rect(moved, 'PhoneAuthButton').x).toBe(0);
    expect(rect(moved, 'eSignLBL')).toMatchObject({ x: 90, y: 97 });
    expect(rect(moved, 'CUSTNAME').x).toBe(5);
    expect(rect(moved, 'SaveButton').x).toBe(0);
  });
});
