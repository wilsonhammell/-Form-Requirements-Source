# Changes needed in Form Menu

## Rebuild frame: drop the cross-site header

Do these in order. Removing the header first breaks Rebuild All Forms.

1. Form Menu: give the rebuild frame `sandbox="allow-scripts allow-same-origin"`.
2. Form Menu: in the frame's message handler, check `event.origin` is the Requirements host, as well as the frame.
3. Here: remove `Access-Control-Allow-Origin` from `release/web.config`, `serve.mjs`, `serve.ps1` and `serve.py` (also in the release repo), and item 6 from `release/HOSTING.txt`.
4. Here: replies in `src/rebuild/main.js` go to Form Menu's origin instead of `'*'`.

Safe only while Form Menu and Requirements are on different hosts. On the same host the frame could lift its own sandbox and reach Form Menu.
