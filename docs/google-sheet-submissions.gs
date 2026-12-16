// Utah Athletic: form submissions in a Google Sheet, one tab per program (Academy, Club, Recreation,
// Futures, Adult leagues, General contact) plus Affiliate inquiry, New first, then In progress, then Done.
// New tabs the website adds appear on the next refresh.
//
// Status and Assigned to are dropdowns. Changing one saves it to the website (Sanity) straight away,
// adds a line to the submission's Internal notes, and a new assignee is emailed like from the Studio.
// Everything else is a copy: it's rewritten every 5 minutes, so edits typed there are lost.
//
// Setup: in the sheet, Extensions > Apps Script, paste this, put the key in KEY, save, run setup()
// once and allow access. Anyone who can edit the sheet can change statuses and assignments, so share
// it for editing with staff only. The key comes from FORM_LINKS_SECRET on Vercel (sheetKey() in
// src/lib/server/followup.ts).

const SITE = 'https://utah-athletic-site.vercel.app';
const KEY = 'PASTE_KEY_HERE';
const FEED = SITE + '/api/submissions/sheet/?key=' + KEY;
const COLORS = { 'New': '#fde2c4', 'In progress': '#cfe2f3', 'Done': '#d9ead3' };
const STATUS_COL = 1, ASSIGNED_COL = 2;

function refresh() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    const res = UrlFetchApp.fetch(FEED, { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) throw new Error('The website said ' + res.getResponseCode() + '. Check KEY.');
    const d = JSON.parse(res.getContentText());
    const ss = SpreadsheetApp.getActive();
    const cols = d.headers.length;
    PropertiesService.getDocumentProperties().setProperty('tabs', JSON.stringify(d.tabs));
    d.tabs.forEach(function (name, i) {
      const sh = ss.getSheetByName(name) || ss.insertSheet(name, i);
      const rows = d.rows.filter(function (r) { return r.tab === name; }).map(function (r) { return r.cells; });
      const data = [d.headers].concat(rows);
      if (sh.getMaxColumns() < cols + 2) sh.insertColumnsAfter(sh.getMaxColumns(), cols + 2 - sh.getMaxColumns());
      if (sh.getMaxRows() < data.length + 1) sh.insertRowsAfter(sh.getMaxRows(), data.length + 1 - sh.getMaxRows());
      sh.getRange(1, 1, sh.getMaxRows(), cols + 2).clearContent();
      sh.getRange(1, 1, data.length, cols).setNumberFormat('@').setValues(data).setVerticalAlignment('top');
      sh.getRange(1, 1, 1, cols).setFontWeight('bold').setBackground('#111318').setFontColor('#ffffff');
      sh.getRange(1, cols + 2).setValue('Updated ' + d.updated).setFontColor('#888888');
      sh.setFrozenRows(1);
      sh.hideColumns(cols);
      const n = sh.getMaxRows() - 1;
      sh.getRange(2, STATUS_COL, n, 1).setDataValidation(SpreadsheetApp.newDataValidation()
        .requireValueInList(d.statuses, true).setAllowInvalid(false).setHelpText('Pick New, In progress or Done.').build());
      sh.getRange(2, ASSIGNED_COL, n, 1).setDataValidation(SpreadsheetApp.newDataValidation()
        .requireValueInList(d.staff, true).setAllowInvalid(false).setHelpText('Pick a staff member. They get an email.').build());
      const status = sh.getRange(2, STATUS_COL, n, 1);
      sh.setConditionalFormatRules(Object.keys(COLORS).map(function (k) {
        return SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(k).setBackground(COLORS[k]).setRanges([status]).build();
      }));
    });
  } finally {
    lock.releaseLock();
  }
}

// Runs on every edit (installed by setup()). Sends Status and Assigned to changes to the website.
function handleEdit(e) {
  const sh = e.range.getSheet();
  const tabs = JSON.parse(PropertiesService.getDocumentProperties().getProperty('tabs') || '[]');
  if (tabs.indexOf(sh.getName()) < 0) return;
  const r0 = e.range.getRow(), c0 = e.range.getColumn(), rows = e.range.getNumRows(), cols = e.range.getNumColumns();
  const fields = [];
  if (c0 <= STATUS_COL && c0 + cols - 1 >= STATUS_COL) fields.push(['status', STATUS_COL]);
  if (c0 <= ASSIGNED_COL && c0 + cols - 1 >= ASSIGNED_COL) fields.push(['assignee', ASSIGNED_COL]);
  if (!fields.length || r0 + rows - 1 < 2) return;
  const idCol = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].indexOf('ID') + 1;
  if (!idCol) return;
  const by = (e.user && e.user.getEmail && e.user.getEmail()) || Session.getActiveUser().getEmail() || '';
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const msgs = [];
    for (let row = Math.max(r0, 2); row <= r0 + rows - 1; row++) {
      const id = String(sh.getRange(row, idCol).getValue());
      if (!id) continue;
      fields.forEach(function (f) {
        const cell = sh.getRange(row, f[1]);
        const res = UrlFetchApp.fetch(FEED, {
          method: 'post', contentType: 'application/json', muteHttpExceptions: true,
          payload: JSON.stringify({ id: id, field: f[0], value: String(cell.getValue()), by: by }),
        });
        let out = {};
        try { out = JSON.parse(res.getContentText()); } catch (err) { out = { error: 'The website said ' + res.getResponseCode() + '.' }; }
        if (out.ok) msgs.push(out.message);
        else {
          if (rows === 1 && cols === 1) cell.setValue(e.oldValue === undefined ? '' : e.oldValue);
          msgs.push('Not saved: ' + (out.error || 'unknown error'));
        }
      });
    }
    if (msgs.length) SpreadsheetApp.getActive().toast(msgs.join('\n'), 'Utah Athletic', 8);
  } finally {
    lock.releaseLock();
  }
}

function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('refresh').timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger('handleEdit').forSpreadsheet(SpreadsheetApp.getActive()).onEdit().create();
  refresh();
  const ss = SpreadsheetApp.getActive();
  const old = ss.getSheetByName('Submissions');
  if (old && ss.getSheets().length > 1) ss.deleteSheet(old);
  JSON.parse(PropertiesService.getDocumentProperties().getProperty('tabs') || '[]').forEach(function (name) {
    const sh = ss.getSheetByName(name);
    sh.setColumnWidths(1, sh.getLastColumn(), 150);
    const msg = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].indexOf('Message') + 1;
    if (msg) sh.setColumnWidth(msg, 320);
    if (!sh.getFilter()) sh.getRange(1, 1, sh.getMaxRows(), sh.getLastColumn() - 3).createFilter();
  });
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Utah Athletic').addItem('Refresh submissions now', 'refresh').addToUi();
}
