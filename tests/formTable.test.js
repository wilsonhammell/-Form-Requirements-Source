import { describe, it, expect } from 'vitest';
import ExcelJS from 'exceljs';
import { readFormTable, defaultSheet, prefillFromRow } from '../src/core/formTable.js';
import { createConfig } from '../src/core/schema.js';

async function workbookBytes(sheets) {
  const workbook = new ExcelJS.Workbook();
  for (const [name, rows] of Object.entries(sheets)) {
    const sheet = workbook.addWorksheet(name);
    rows.forEach((row) => sheet.addRow(row));
  }
  return workbook.xlsx.writeBuffer();
}

const HEADERS = [
  'Remote eSign',
  'Membership "Type"',
  'NEW FORM NAME',
  'doc_sys',
  'Form Description\n(FileOptics)',
  'TAG ELEMENT\n(Form ID in FileOptics)',
  'FORMID',
  'Cabinet',
  'Forms Menu Group Name',
  'Print Only',
  'Phone Auth',
  'In-Branch eSign',
  'Post \nProcessing \nQueue',
  'ADMIN\nQUEUE',
  'Support Services',
];

describe('the forms workbook', () => {
  it('finds columns by header, whatever their order', async () => {
    const bytes = await workbookBytes({
      Notes: [['nothing here']],
      'Confirmed Forms(76)': [
        HEADERS,
        [
          { formula: 'IF(1=1,"YES","NO")', result: 'YES' },
          'Organization (Business)',
          'Bill Payment Trace',
          'M, T',
          'Bill Payment Trace',
          'L_BPT',
          'YES',
          'Member Records',
          'Member Servicing',
          'NO',
          'NO',
          'YES',
          'N/A',
          'YES',
          '',
        ],
        [],
      ],
    });
    const sheets = await readFormTable(bytes);
    expect(sheets.map((s) => s.name)).toEqual(['Confirmed Forms(76)']);
    const sheet = defaultSheet(sheets);
    expect(sheet.rows).toHaveLength(1);

    const { config, buttons, notes } = prefillFromRow(sheet.rows[0], sheet.titles);
    expect(createConfig(config)).toMatchObject({
      formName: 'Bill Payment Trace',
      formId: 'L_BPT',
      formDescription: 'Bill Payment Trace',
      foCabinet: 'Member Records',
      formMenuGroups: 'Member Servicing',
      formType: 'org',
      productCodes: ['M', 'T'],
      postProcessing: false,
      adminQueue: true,
      supportServices: false,
    });
    expect(buttons).toEqual({
      RemoteESignButton: true,
      PhoneAuthButton: false,
      DigitalSignatureButton: true,
      PrintButton: false,
    });
    expect(notes).toEqual([]);
  });

  it('leaves blanks, N/A text and unreadable values alone', () => {
    const { config, buttons, notes } = prefillFromRow(
      {
        row: 9,
        values: {
          formName: 'Wire Instructions USD',
          formId: 'N/A',
          foCabinet: '',
          formType: 'YES',
          PrintButton: 'YES',
          PhoneAuthButton: '',
          supportServices: '45000',
        },
      },
      { formType: 'Membership "Type"', supportServices: 'Support Services' }
    );
    expect(config).toEqual({ formName: 'Wire Instructions USD' });
    expect(buttons).toEqual({ PrintButton: true });
    expect(notes).toEqual([
      'Membership "Type" "YES" not recognised.',
      'Support Services "45000" not recognised.',
    ]);
  });

  it('takes the print button away for Print Only NO', () => {
    const { buttons } = prefillFromRow({ row: 2, values: { formName: 'x', PrintButton: 'No' } });
    expect(buttons).toEqual({ PrintButton: false });
  });

  it('reads Save Only as the save button, on or off', async () => {
    const bytes = await workbookBytes({
      Forms: [
        ['NEW FORM NAME', 'Print Only', 'Save Only'],
        ['Saved', 'NO', 'YES'],
        ['Not saved', 'NO', 'NO'],
      ],
    });
    const [sheet] = await readFormTable(bytes);
    expect(sheet.titles.SaveButton).toBe('Save Only');
    expect(prefillFromRow(sheet.rows[0]).buttons).toEqual({ PrintButton: false, SaveButton: true });
    expect(prefillFromRow(sheet.rows[1]).buttons).toEqual({ PrintButton: false, SaveButton: false });
  });

  it('skips a sheet that lists forms by name and nothing else it reads', async () => {
    const bytes = await workbookBytes({
      'Roadblocks&Enhancements': [
        ['New Form Name', 'Issue/Concern', 'Description'],
        ['Bill Payment Trace', 'Needs a second signer', ''],
      ],
      Forms: [['NEW FORM NAME', 'Phone Auth'], ['Bill Payment Trace', 'YES']],
    });
    expect((await readFormTable(bytes)).map((s) => s.name)).toEqual(['Forms']);
  });
});
