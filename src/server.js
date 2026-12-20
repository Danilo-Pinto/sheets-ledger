'use strict';
const { createApp } = require('./app');
const { createStore } = require('./sheetsStore');

const port = Number(process.env.PORT) || 3000;
const store = createStore();
createApp(store).listen(port, () => {
  console.log(`sheets-ledger listening on :${port} (storage: ${store.mode})`);
  if (store.mode === 'demo') {
    console.log('Demo mode: local JSON file. Set GOOGLE_SHEET_ID + GOOGLE_SERVICE_ACCOUNT_JSON for real Sheets.');
  }
});
