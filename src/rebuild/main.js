// rebuild.html's script. Loaded by Form Menu in a sandboxed iframe, so the only
// way in or out is a message: a PDF in, a rebuilt PDF or a reason back.
//
// The sandbox leaves this page with no origin of its own, so replies go to '*'.
// What goes back is the form template Form Menu just sent, and Form Menu checks
// each reply came from its own frame.

import { loadDbFields } from '../core/dbFields.js';
import { loadSystemFields } from '../core/systemFields.js';
import { rebuildForm } from './rebuild.js';

{
  const lists = Promise.all([loadDbFields(), loadSystemFields()]);
  const reply = (message, transfer = []) => parent.postMessage(message, '*', transfer);

  addEventListener('message', async (event) => {
    if (event.source !== parent) return;
    const { id, name, bytes } = event.data ?? {};
    try {
      const [dbFields, systemFields] = await lists;
      const result = await rebuildForm(new Uint8Array(bytes), { name, dbFields, systemFields });
      reply({ id, ...result }, result.pdfBytes ? [result.pdfBytes.buffer] : []);
    } catch (err) {
      reply({ id, error: err?.message ?? String(err) });
    }
  });

  lists.then(
    () => reply({ ready: true, version: __APP_VERSION__ }),
    (err) => reply({ ready: false, error: err?.message ?? String(err) })
  );
}
