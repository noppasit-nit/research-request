/**
 * Research request portal (TEST) - bound to the sheet "Research requests (TEST)".
 * Tabs: Requests (data), Departments, Log and Counts (created automatically).
 * Script Properties: WEBHOOK_URL, WEBHOOK_KEY.
 * v2 (4-step form). Run setupSheet() once after pasting this code.
 */


var TZ = 'Asia/Bangkok';
// The original 31 headers stay where they are; v2 columns are added to the right, so old rows never move.
var HEADERS = ['Ticket','Submitted','Status','Name','Work email','Department','Used by','Topic','Research type','Purpose','Questions','Decision','Product','Product category','Target consumer','Countries','Compare side by side','Cover','Recency','Sources languages','Options','Ranking criteria','Competitors','Numbers needed','Useful data','Format','Length','Report language','Preferred date','Hard deadline','Form language'];
var V2_HEADERS = ['Objective','Request ID'];
// payload key for each header (old columns not sent by the v2 form are simply left blank)
var KEY_BY_HEADER = {
  'Name': 'name',
  'Work email': 'work_email',
  'Department': 'department',
  'Used by': 'used_by',
  'Topic': 'topic',
  'Research type': 'research_type',
  'Purpose': 'purpose',
  'Questions': 'questions',
  'Decision': 'decision',
  'Product': 'product',
  'Product category': 'product_category',
  'Target consumer': 'target_consumer',
  'Countries': 'countries',
  'Compare side by side': 'compare_side_by_side',
  'Cover': 'cover',
  'Recency': 'recency',
  'Sources languages': 'sources_languages',
  'Options': 'options',
  'Ranking criteria': 'ranking_criteria',
  'Competitors': 'competitors',
  'Numbers needed': 'numbers_needed',
  'Useful data': 'useful_data',
  'Format': 'format',
  'Length': 'length',
  'Report language': 'report_language',
  'Preferred date': 'preferred_date',
  'Hard deadline': 'hard_deadline',
  'Form language': 'form_language',
  'Objective': 'objective',
  'Request ID': 'request_id'
};
var STATUS_OPTIONS = ['In line', 'In progress', 'Done', 'Cancelled'];
var MAX_CELL = 49990;
var RATE_MAX_PER_MINUTE = 10;


/** Run once from the Apps Script editor: align headers, add the Status dropdown and the Counts tab. */
function setupSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Requests');
  if (!sheet) throw new Error('Requests tab not found');
  ensureHeaders_(sheet);
  ensureStatusDropdown_(sheet);
  ensureCountsTab_(ss);
  Logger.log('setupSheet done');
}


function doPost(e) {
  var data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'Invalid JSON body' });
  }
  return json_(saveRequest_(data));
}


function doGet(e) {
  try {
    if (e && e.parameter && e.parameter.mode === 'options') {
      var cache = CacheService.getScriptCache();
      var cached = cache.get('options_v1');
      if (cached) {
        return ContentService.createTextOutput(cached).setMimeType(ContentService.MimeType.JSON);
      }
      var ssOpt = SpreadsheetApp.getActiveSpreadsheet();
      var payload = {
        ok: true,
        departments: readOptionsTab_(ssOpt, 'Departments'),
        used_by: readOptionsTab_(ssOpt, 'Used by')
      };
      var raw = JSON.stringify(payload);
      cache.put('options_v1', raw, 60);
      return ContentService.createTextOutput(raw).setMimeType(ContentService.MimeType.JSON);
    }
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Requests');
    var last = sheet.getLastRow();
    var rows = [];
    var counts = { in_line: 0, in_progress: 0, done: 0 };
    if (last > 1) {
      var cols = headerMap_(sheet);
      var cTicket = cols['Ticket'] || 1;
      var cSub = cols['Submitted'] || 2;
      var cStatus = cols['Status'] || 3;
      var width = sheet.getLastColumn();
      var vals = sheet.getRange(2, 1, last - 1, width).getValues();
      for (var i = 0; i < vals.length; i++) {
        var ticket = String(vals[i][cTicket - 1] || '');
        if (!ticket) continue;
        var status = String(vals[i][cStatus - 1] || '');
        var s = status.trim().toLowerCase();
        if (s === 'cancelled' || s === 'canceled') continue;
        rows.push({ ticket: ticket, submitted: fmtSubmitted_(vals[i][cSub - 1]), status: status });
        if (s === 'in line') counts.in_line++;
        else if (s === 'in progress') counts.in_progress++;
        else if (s === 'done') counts.done++;
      }
    }
    return json_({ ok: true, counts: counts, rows: rows });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}


/** Read bilingual option rows from A2:B. Missing tabs return []. */
function readOptionsTab_(ss, tabName) {
  var tab = ss.getSheetByName(tabName);
  if (!tab) return [];
  var last = tab.getLastRow();
  if (last < 2) return [];
  var vals = tab.getRange('A2:B').getValues();
  var out = [];
  var seen = {};
  for (var i = 0; i < vals.length; i++) {
    var en = String(vals[i][0] || '').trim();
    var th = String(vals[i][1] || '').trim();
    if (!en) continue;
    if (en.toLowerCase() === 'other') continue;
    var key = en.toLowerCase();
    if (seen[key]) continue;
    seen[key] = true;
    out.push({ en: en, th: th });
  }
  return out;
}


/** Back-compat: same as testSubmitComplete(). */
function testSubmit() {
  return testSubmitComplete();
}


/** Run from the Apps Script editor: a complete v2 request, form in Thai. */
function testSubmitComplete() {
  var sample = {
    name: 'Noppasit (script test)',
    work_email: 'noppasit_nit@malee.co.th',
    department: 'Marketing',
    used_by: ['Marketing'],
    topic: 'Mango juice for the Vietnam market (TEST via script)',
    research_type: ['Market entry overview'],
    purpose: ['Entering a market'],
    objective: 'Learn if Malee mango juice can enter Vietnam and decide on a 2027 launch',
    questions: ['Which mango juice brands lead in Vietnam?'],
    countries: ['Vietnam'],
    cover: ['Market size', 'Competitors', 'Pricing'],
    format: 'PowerPoint',
    length: '~10 slides (research content)',
    report_language: 'Both',
    hard_deadline: '2027-01-15',
    form_language: 'th',
    website: '',
    request_id: 'script-test-complete-' + new Date().getTime()
  };
  var result = saveRequest_(sample);
  Logger.log(JSON.stringify(result));
  return result;
}


/** Run from the Apps Script editor: a v2 request with gaps, form in English. */
function testSubmitGaps() {
  var sample = {
    name: 'Noppasit (script test)',
    work_email: 'noppasit_nit@malee.co.th',
    department: 'Marketing',
    topic: 'juice',
    objective: 'Quick look at juice in Vietnam',
    questions: [],
    countries: ['Vietnam'],
    cover: [],
    format: 'PowerPoint',
    length: '~10 slides (research content)',
    report_language: 'Both',
    hard_deadline: '2027-01-15',
    form_language: 'en',
    website: '',
    request_id: 'script-test-gaps-' + new Date().getTime()
  };
  var result = saveRequest_(sample);
  Logger.log(JSON.stringify(result));
  return result;
}


/** Shared save logic for doPost and the test functions. */
function saveRequest_(data) {
  if (!data || typeof data !== 'object') return { ok: false, error: 'Invalid JSON body' };


  // Honeypot: bots fill the hidden "website" field. Drop silently.
  if (String(data.website || '').trim() !== '') {
    logEvent_('', 'honeypot', 'dropped: hidden field filled');
    return { ok: true, ticket: '' };
  }


  if (overRateLimit_()) {
    return { ok: false, error: 'Too many requests, please try again in a minute.' };
  }


  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
  } catch (err) {
    return { ok: false, error: 'Busy, please try again' };
  }
  var ticket, submitted, duplicate = false;
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName('Requests');
    if (!sheet) return { ok: false, error: 'Requests tab not found' };
    ensureHeaders_(sheet);
    var cols = headerMap_(sheet);


    // Dedupe: a retry with the same request_id gets the ticket already saved.
    var reqId = String(data.request_id || '').trim();
    if (reqId && cols['Request ID']) {
      var existing = findByRequestId_(sheet, cols, reqId);
      if (existing) {
        duplicate = true;
        ticket = existing;
      }
    }


    if (!duplicate) {
      var n = maxTicketNumber_(sheet, cols['Ticket'] || 1) + 1;
      ticket = 'REQ-' + ('0000' + n).slice(-4);
      submitted = Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ssXXX");


      var width = sheet.getLastColumn();
      var headers = sheet.getRange(1, 1, 1, width).getValues()[0];
      var writeWidth = 0;
      for (var c = 0; c < width; c++) {
        var h = String(headers[c] || '').trim();
        if (h === 'Ticket' || h === 'Submitted' || h === 'Status' || KEY_BY_HEADER[h]) writeWidth = c + 1;
      }
      var row = [];
      for (var c2 = 0; c2 < writeWidth; c2++) {
        var h2 = String(headers[c2] || '').trim();
        if (h2 === 'Ticket') row.push(ticket);
        else if (h2 === 'Submitted') row.push(submitted);
        else if (h2 === 'Status') row.push('In line');
        else if (KEY_BY_HEADER[h2]) row.push(cell_(data[KEY_BY_HEADER[h2]]));
        else row.push('');
      }
      var tCol = cols['Ticket'] || 1;
      var lastTicketRow = 1;
      var lastRow = sheet.getLastRow();
      if (lastRow >= 2) {
        var tickets = sheet.getRange(2, tCol, lastRow - 1, 1).getValues();
        for (var r = 0; r < tickets.length; r++) {
          if (String(tickets[r][0] || '').trim()) lastTicketRow = r + 2;
        }
      }
      var target = lastTicketRow + 1;
      sheet.getRange(target, 1, 1, writeWidth).setValues([row]);
      SpreadsheetApp.flush();
    }
    try { ensureCountsTab_(ss); } catch (e2) { Logger.log('Counts tab: ' + e2); }
  } catch (err) {
    return { ok: false, error: String(err && err.message || err) };
  } finally {
    lock.releaseLock();
  }


  if (duplicate) return { ok: true, ticket: ticket, duplicate: true };


  pingWebhook_(data, ticket, submitted);
  return { ok: true, ticket: ticket };
}


/** Add any missing header to the right of the existing ones. Never moves or deletes existing columns or rows. */
function ensureHeaders_(sheet) {
  if (sheet.getLastRow() === 0) {
    var all = HEADERS.concat(V2_HEADERS);
    if (sheet.getMaxColumns() < all.length) sheet.insertColumnsAfter(sheet.getMaxColumns(), all.length - sheet.getMaxColumns());
    sheet.getRange(1, 1, 1, all.length).setValues([all]);
    return;
  }
  var width = sheet.getLastColumn();
  var headers = width > 0 ? sheet.getRange(1, 1, 1, width).getValues()[0].map(function (h) { return String(h || '').trim(); }) : [];
  var missing = [];
  for (var i = 0; i < V2_HEADERS.length; i++) {
    if (headers.indexOf(V2_HEADERS[i]) === -1) missing.push(V2_HEADERS[i]);
  }
  if (!missing.length) return;
  var start = width + 1;
  var need = start + missing.length - 1;
  if (sheet.getMaxColumns() < need) sheet.insertColumnsAfter(sheet.getMaxColumns(), need - sheet.getMaxColumns());
  sheet.getRange(1, start, 1, missing.length).setValues([missing]);
}


/** Header name -> 1-based column number. */
function headerMap_(sheet) {
  var width = sheet.getLastColumn();
  var map = {};
  if (width < 1) return map;
  var headers = sheet.getRange(1, 1, 1, width).getValues()[0];
  for (var i = 0; i < headers.length; i++) {
    var h = String(headers[i] || '').trim();
    if (h && !map[h]) map[h] = i + 1;
  }
  return map;
}


function findByRequestId_(sheet, cols, reqId) {
  var last = sheet.getLastRow();
  if (last < 2) return null;
  var ids = sheet.getRange(2, cols['Request ID'], last - 1, 1).getValues();
  var tCol = cols['Ticket'] || 1;
  var tickets = sheet.getRange(2, tCol, last - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]).trim() === reqId) return String(tickets[i][0] || '');
  }
  return null;
}


/** Max 10 submissions per minute across the whole web app. */
function overRateLimit_() {
  try {
    var cache = CacheService.getScriptCache();
    var key = 'rate_' + Math.floor(new Date().getTime() / 60000);
    var n = parseInt(cache.get(key) || '0', 10) || 0;
    if (n >= RATE_MAX_PER_MINUTE) return true;
    cache.put(key, String(n + 1), 120);
    return false;
  } catch (err) {
    return false;
  }
}


function ensureStatusDropdown_(sheet) {
  var cols = headerMap_(sheet);
  var c = cols['Status'] || 3;
  var rows = Math.max(sheet.getMaxRows() - 1, 1);
  var rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(STATUS_OPTIONS, true)
    .setAllowInvalid(false)
    .build();
  sheet.getRange(2, c, rows, 1).setDataValidation(rule);
}


/** Owner-only Counts tab. Never read by doGet. */
function ensureCountsTab_(ss) {
  var req = ss.getSheetByName('Requests');
  if (!req) return;
  var cols = headerMap_(req);
  var sCol = columnLetter_(cols['Status'] || 3);
  var tCol = columnLetter_(cols['Ticket'] || 1);
  var tab = ss.getSheetByName('Counts');
  if (!tab) tab = ss.insertSheet('Counts');
  var range = "'Requests'!" + sCol + "2:" + sCol;
  var values = [
    ['Status', 'Count'],
    ['In line', '=COUNTIF(' + range + ',"In line")'],
    ['In progress', '=COUNTIF(' + range + ',"In progress")'],
    ['Done', '=COUNTIF(' + range + ',"Done")'],
    ['Cancelled', '=COUNTIF(' + range + ',"Cancelled")'],
    ['Total', "=COUNTA('Requests'!" + tCol + '2:' + tCol + ')']
  ];
  var current = tab.getRange(1, 1, values.length, 2).getFormulas();
  var same = true;
  for (var i = 1; i < values.length; i++) if (current[i][1] !== values[i][1]) same = false;
  if (!same || tab.getRange(1, 1).getValue() !== 'Status') tab.getRange(1, 1, values.length, 2).setValues(values);
}


function columnLetter_(n) {
  var s = '';
  while (n > 0) {
    var m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}


/** Highest existing REQ-NNNN number in the Ticket column, or 0 if there are none. */
function maxTicketNumber_(sheet, tCol) {
  var last = sheet.getLastRow();
  if (last < 2) return 0;
  var ids = sheet.getRange(2, tCol || 1, last - 1, 1).getValues();
  var max = 0;
  for (var i = 0; i < ids.length; i++) {
    var m = /^REQ-(\d+)$/.exec(String(ids[i][0]).trim());
    if (!m) continue;
    var v = parseInt(m[1], 10);
    if (v > max) max = v;
  }
  return max;
}


function pingWebhook_(data, ticket, submitted) {
  var props = PropertiesService.getScriptProperties();
  var url = props.getProperty('WEBHOOK_URL');
  var key = props.getProperty('WEBHOOK_KEY');
  if (!url || !key) {
    logEvent_(ticket, 'skipped', 'WEBHOOK_URL or WEBHOOK_KEY not set');
    return;
  }
  var payload = {};
  for (var k in data) if (Object.prototype.hasOwnProperty.call(data, k) && k !== 'website') payload[k] = data[k];
  payload.ticket = ticket;
  payload.submitted = submitted;
  try {
    var res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + key },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
    logEvent_(ticket, res.getResponseCode(), '');
  } catch (err) {
    // message only; never includes the key
    logEvent_(ticket, 'error', String(err && err.message || err));
  }
}


function logEvent_(ticket, code, note) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var log = ss.getSheetByName('Log');
    if (!log) {
      log = ss.insertSheet('Log');
      log.appendRow(['Time', 'Ticket', 'Webhook response', 'Note']);
    }
    log.appendRow([Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ssXXX"), ticket, code, note || '']);
  } catch (err) {
    Logger.log('Log write failed: ' + err);
  }
}


function cell_(v) {
  var s;
  if (v === null || v === undefined) s = '';
  else if (Array.isArray(v)) {
    s = v.map(function (x) {
      if (x === null || x === undefined) return '';
      if (typeof x === 'object') {
        if (x.criterion !== undefined) return x.criterion + (x.weight !== undefined ? ' ' + x.weight + '%' : '');
        return JSON.stringify(x);
      }
      return String(x);
    }).join('; ');
  } else if (typeof v === 'object') s = JSON.stringify(v);
  else s = String(v);
  if (s.length > MAX_CELL) s = s.slice(0, MAX_CELL) + ' [cut]';
  return s;
}


function fmtSubmitted_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, "yyyy-MM-dd'T'HH:mm:ssXXX");
  return String(v || '');
}


function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
