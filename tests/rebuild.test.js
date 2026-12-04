// The bulk rebuild Form Menu runs. It has to give exactly what Open then Export
// gives by hand, and refuse, with a reason, any form where that would lose
// something a person would otherwise have been warned about.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { PDFDocument, PDFName, PDFHexString, StandardFonts } from 'pdf-lib';
import { exportPdf } from '../src/core/pdfExport.js';
import { importPdf, SOURCE } from '../src/core/pdfImport.js';
import { createField } from '../src/core/schema.js';
import { normalizeDbFields, buildDbIndex } from '../src/core/dbFields.js';
import { normalizeSystemFields } from '../src/core/systemFields.js';
import { signingButtons } from '../src/core/signingButtons.js';
import { reconcileSpecialTypes } from '../src/core/specialFields.js';
import { readDocumentScripts, installDocumentScripts } from '../src/core/pdfScripts.js';
import { rebuildForm } from '../src/rebuild/rebuild.js';

const dbFields = normalizeDbFields([
  { identifier: 'CUSTNAME', label: 'Customer Name' },
  { identifier: 'POLICYNUM', label: 'Policy Number' },
]);

async function flatForm() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.addPage([612, 792]).drawText('Application', { x: 72, y: 720, size: 14, font });
  return doc.save();
}

function fields() {
  return [
    createField({ name: 'CUSTNAME', type: 'text', rect: { x: 100, y: 650, width: 220, height: 18 } }),
    createField({ name: 'POLICYNUM', type: 'text', rect: { x: 380, y: 650, width: 140, height: 18 } }),
  ];
}

// A form as it sits in Form Menu: exported once by the tool.
async function storedForm() {
  const { pdfBytes } = await exportPdf({
    originalBytes: await flatForm(),
    fields: fields(),
    buttons: signingButtons(),
    meta: { sourceFileName: 'application.pdf' },
  });
  return pdfBytes;
}

// Open then Export, the way App.jsx does it.
async function byHand(bytes, systemFields = []) {
  const buttons = signingButtons();
  const opened = await importPdf(bytes, buildDbIndex(dbFields), systemFields, buttons);
  const { pdfBytes } = await exportPdf({
    originalBytes: bytes,
    fields: reconcileSpecialTypes(opened.fields),
    buttons,
    systemFields,
    meta: { sourceFileName: 'application.pdf', config: opened.config, markers: opened.markers },
  });
  return pdfBytes;
}

async function edit(bytes, change) {
  const doc = await PDFDocument.load(bytes);
  change(doc);
  return doc.save({ updateFieldAppearances: false });
}

describe('rebuildForm', () => {
  afterEach(() => vi.useRealTimers());

  it('gives the same file as Open then Export by hand', async () => {
    // Export stamps the time into the file, so the clock stands still here.
    vi.useFakeTimers({ now: new Date('2026-12-01T09:00:00Z'), toFake: ['Date'] });
    const stored = await storedForm();
    const result = await rebuildForm(stored, { name: 'application.pdf', dbFields });
    expect(result.skipped).toBeUndefined();
    expect(Buffer.from(result.pdfBytes).equals(Buffer.from(await byHand(stored)))).toBe(true);
  });

  it('places a system field added since the form was last exported', async () => {
    const systemFields = normalizeSystemFields([{ identifier: 'NEW_SYSTEM_FIELD' }]);
    const result = await rebuildForm(await storedForm(), { dbFields, systemFields });
    const names = (await PDFDocument.load(result.pdfBytes)).getForm().getFields().map((f) => f.getName());
    expect(names).toContain('NEW_SYSTEM_FIELD');
  });

  it('can be run again on its own output', async () => {
    const once = await rebuildForm(await storedForm(), { dbFields });
    const twice = await rebuildForm(once.pdfBytes, { dbFields });
    expect(twice.skipped).toBeUndefined();
    expect((await importPdf(twice.pdfBytes, buildDbIndex(dbFields))).source).toBe(SOURCE.EMBEDDED);
  });

  it('skips a form with no embedded requirements', async () => {
    const result = await rebuildForm(await flatForm(), { dbFields });
    expect(result.pdfBytes).toBeUndefined();
    expect(result.skipped).toMatch(/No embedded requirements/);
  });

  it('skips a form with a field script of its own', async () => {
    const stored = await edit(await storedForm(), (doc) => {
      const field = doc.getForm().getField('CUSTNAME');
      const action = doc.context.obj({ S: 'JavaScript', JS: PDFHexString.fromText('app.alert("mine");') });
      field.acroField.dict.set(PDFName.of('AA'), doc.context.obj({ Bl: doc.context.register(action) }));
    });
    const result = await rebuildForm(stored, { dbFields });
    expect(result.pdfBytes).toBeUndefined();
    expect(result.skipped).toMatch(/Field scripts of its own: CUSTNAME/);
  });

  it('skips a form that defines functions the starter code does not', async () => {
    const stored = await edit(await storedForm(), (doc) => {
      const main = readDocumentScripts(doc).get('Main');
      installDocumentScripts(doc, [{ name: 'Main', source: `${main}\nfunction Bespoke() {}\n` }]);
    });
    const result = await rebuildForm(stored, { dbFields });
    expect(result.pdfBytes).toBeUndefined();
    expect(result.skipped).toMatch(/Functions the starter code does not define: Bespoke/);
  });
});
