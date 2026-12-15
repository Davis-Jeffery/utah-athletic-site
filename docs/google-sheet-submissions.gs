// Utah Athletic: form submissions mirrored into a Google Sheet.
// Paste into the sheet's Extensions > Apps Script, put the key in FEED, save, and run setup() once.
// It refreshes every 5 minutes (and from the "Utah Athletic" menu). The sheet is a read-only copy:
// change statuses in the Studio or from the assignment email; edits typed here are overwritten.
// The key comes from FORM_LINKS_SECRET on Vercel (sheetKey() in src/lib/server/followup.ts).

const FEED = 'https://utah-athletic-site.vercel.app/api/submissions/sheet/?key=PASTE_KEY_HERE';
const TAB = 'Submissions';
const COLORS = { 'New': '#fde2c4', 'In progress': '#cfe2f3', 'Done': '#d9ead3' };

function refresh() {
  const res = UrlFetchApp.fetch(FEED, { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('The website said ' + res.getResponseCode() + '. Check the key in FEED.');
  const d = JSON.parse(res.getContentText());
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(TAB) || ss.insertSheet(TAB, 0);
  const cols = d.headers.length;
  const data = [d.headers].concat(d.rows);
  sh.getRange(1, 1, Math.max(sh.getMaxRows(), 1), Math.max(sh.getMaxColumns(), cols + 2)).clearContent();
  if (sh.getMaxRows() < data.length + 1) sh.insertRowsAfter(sh.getMaxRows(), data.length + 1 - sh.getMaxRows());
  sh.getRange(1, 1, data.length, cols).setNumberFormat('@').setValues(data).setVerticalAlignment('top');
  sh.getRange(1, 1, 1, cols).setFontWeight('bold').setBackground('#111318').setFontColor('#ffffff');
  sh.getRange(1, cols + 2).setValue('Updated ' + d.updated).setFontColor('#888888');
  sh.setFrozenRows(1);
}

function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('refresh').timeBased().everyMinutes(5).create();
  refresh();
  const sh = SpreadsheetApp.getActive().getSheetByName(TAB);
  const cols = sh.getLastColumn();
  const status = sh.getRange('B2:B');
  sh.setConditionalFormatRules(Object.keys(COLORS).map(function (k) {
    return SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(k).setBackground(COLORS[k]).setRanges([status]).build();
  }));
  if (!sh.getFilter()) sh.getRange(1, 1, sh.getMaxRows(), cols - 2).createFilter();
  sh.setColumnWidths(1, cols, 160);
  sh.setColumnWidth(16, 320);
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Utah Athletic').addItem('Refresh submissions now', 'refresh').addToUi();
}
