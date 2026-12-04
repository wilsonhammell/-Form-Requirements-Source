// The bulk rebuild, one form at a time. Open then Export, the same calls the
// app makes, with nobody there to read the notes. A form whose export would
// lose something is skipped with the reason instead.

import { importPdf, SOURCE } from '../core/pdfImport.js';
import { exportPdf } from '../core/pdfExport.js';
import { buildDbIndex } from '../core/dbFields.js';
import { signingButtons } from '../core/signingButtons.js';
import { reconcileSpecialTypes } from '../core/specialFields.js';

export async function rebuildForm(bytes, { name = '', dbFields = [], systemFields = [] } = {}) {
  const buttons = signingButtons();
  const opened = await importPdf(bytes, buildDbIndex(dbFields), systemFields, buttons);

  if (opened.source !== SOURCE.EMBEDDED) {
    return { skipped: 'No embedded requirements, built outside this tool' };
  }
  if (opened.blockers.length > 0) {
    return { skipped: opened.blockers.join('; ') };
  }

  const { pdfBytes, warnings } = await exportPdf({
    originalBytes: bytes,
    fields: reconcileSpecialTypes(opened.fields),
    buttons,
    systemFields,
    meta: { sourceFileName: name, config: opened.config, markers: opened.markers },
  });
  return { pdfBytes, notes: [...opened.notes, ...warnings] };
}
