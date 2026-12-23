/* Research request form. Payload keys match the Apps Script KEYS list. */
(function () {
  'use strict';

  var ENDPOINT = 'https://script.google.com/macros/s/AKfycbwnpILCDo8-P3nRT8WPioyXnZK76BrFCCQH3gaWwCpAvIFs0drzrjP1tbn32sV9l1gDZg/exec';
  var API_URL = ENDPOINT;
  var ALLOWED_EMAIL_DOMAINS = ['malee.co.th'];
  var OPTIONS_KEY = 'malee_rr_options_v1';
  /* v3 is the 4-step form. v2 drafts (8 steps, different fields) are left unread. */
  var DRAFT_KEY = 'maleeResearchDraftV3';
  var DRAFT_LEGACY = 'maleeResearchDraft';
  var RECEIPT_KEY = 'maleeResearchReceipt';
  var SCREENS = ['step1', 'step2', 'step3', 'step4', 'done', 'status'];

  var MSG = {
    fill: { en: 'Please fill this in', th: 'กรุณากรอกข้อมูลนี้' },
    choose: { en: 'Please choose one', th: 'กรุณาเลือก 1 ข้อ' },
    chooseAny: { en: 'Please choose at least one', th: 'กรุณาเลือกอย่างน้อย 1 ข้อ' },
    country: { en: 'Add at least one country', th: 'กรุณาเลือกอย่างน้อย 1 ประเทศ' },
    email: { en: 'Enter a valid email address', th: 'กรุณากรอกอีเมลให้ถูกต้อง' },
    emailDomain: { en: 'Please use your @malee.co.th work email.', th: 'กรุณาใช้อีเมลบริษัท @malee.co.th' },
    date: { en: 'Please choose a date', th: 'กรุณาเลือกวันที่' },
    future: { en: 'The hard deadline must be in the future', th: 'กำหนดส่งต้องเป็นวันในอนาคต' },
    question: { en: 'Add at least one question', th: 'กรุณาเพิ่มคำถามอย่างน้อย 1 ข้อ' },
    deptOther: { en: 'Please type your department', th: 'กรุณาระบุแผนก' },
    emailReview: { en: 'Not a valid email', th: 'อีเมลไม่ถูกต้อง' },
    rankName: { en: 'Add a name for each weighted criteria', th: 'กรุณาระบุชื่อเกณฑ์สำหรับช่องที่ใส่น้ำหนัก' },
    rankSum: { en: 'Weights must add up to 100%', th: 'น้ำหนักรวมต้องเท่ากับ 100%' },
    rankMix: { en: 'Add a weight for every criteria, or leave all weights blank.', th: 'กรุณาระบุน้ำหนักให้ครบทุกเกณฑ์ หรือเว้นว่างน้ำหนักทั้งหมด' }
  };

  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var monthsTh = { Jan: 'ม.ค.', Feb: 'ก.พ.', Mar: 'มี.ค.', Apr: 'เม.ย.', May: 'พ.ค.', Jun: 'มิ.ย.', Jul: 'ก.ค.', Aug: 'ส.ค.', Sep: 'ก.ย.', Oct: 'ต.ค.', Nov: 'พ.ย.', Dec: 'ธ.ค.' };
  var TXT = {
    change: { en: 'Change', th: 'แก้ไข' },
    na: { en: 'Not answered', th: 'ไม่ได้ตอบ' },
    miss: { en: 'Missing', th: 'ยังไม่ได้ตอบ' }
  };
  var STATUS_NAMES = {
    en: { line: 'In line', prog: 'In progress', done: 'Done' },
    th: { line: 'รอคิว', prog: 'กำลังดำเนินการ', done: 'เสร็จแล้ว' }
  };

  var curLang = 'en';
  var fromReview = false;
  var firstRoute = true;
  var suppress = false;
  var dirty = false;
  var submittedLock = false;
  var sending = false;
  var submitLabelTimer = 0;
  var lastFormStep = 'step1';
  var attempted = {};
  var focusOnRoute = null;
  var receipt = null;
  var statusRows = [];
  var statusLoaded = false;
  var statusToken = 0;
  var requestId = '';
  var draftNoteOn = false;
  var routedStep = '';
  var DRAFT_MS = 7 * 24 * 60 * 60 * 1000;
  var liveOptions = null;

  function q(key) {
    return document.querySelector('.q[data-key="' + key + '"]');
  }
  function qe(key) {
    return document.querySelector('[data-key="' + key + '"]');
  }
  function val(id) {
    var el = document.getElementById(id);
    return el ? el.value.trim() : '';
  }
  function radioValue(name) {
    var v = '';
    document.querySelectorAll('input[name="' + name + '"]').forEach(function (i) {
      if (i.checked) v = i.value;
    });
    return v;
  }
  function checks(name) {
    var out = [];
    document.querySelectorAll('input[name="' + name + '"]').forEach(function (i) {
      if (i.checked) out.push(i.value);
    });
    return out;
  }
  function stepNum(el) {
    var s = el && el.closest ? el.closest('.screen') : null;
    if (!s) return 0;
    var m = /^step(\d+)$/.exec(s.id);
    return m ? +m[1] : 0;
  }
  function todayBangkok() {
    var parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(new Date());
    var y = '', m = '', d = '';
    parts.forEach(function (p) {
      if (p.type === 'year') y = p.value;
      if (p.type === 'month') m = p.value;
      if (p.type === 'day') d = p.value;
    });
    return y + '-' + m + '-' + d;
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function tomorrowBangkok() {
    var p = todayBangkok().split('-');
    var dt = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + 1));
    return dt.getUTCFullYear() + '-' + pad2(dt.getUTCMonth() + 1) + '-' + pad2(dt.getUTCDate());
  }
  function setHardMin() {
    var el = document.getElementById('hard');
    if (el) el.min = tomorrowBangkok();
  }
  function deadlinePast() {
    var hard = document.getElementById('hard').value;
    return !!hard && hard <= todayBangkok();
  }
  function validEmail(v) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  }
  function emailDomain(v) {
    var s = String(v || '');
    var at = s.lastIndexOf('@');
    if (at < 0) return '';
    return s.slice(at + 1).toLowerCase();
  }
  function allowedEmailDomain(v) {
    var domain = emailDomain(v);
    if (!domain) return false;
    var i;
    for (i = 0; i < ALLOWED_EMAIL_DOMAINS.length; i++) {
      if (String(ALLOWED_EMAIL_DOMAINS[i] || '').toLowerCase() === domain) return true;
    }
    return false;
  }
  function addDaysIso(iso, days) {
    var p = String(iso || '').split('-');
    var dt = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + days));
    return dt.getUTCFullYear() + '-' + pad2(dt.getUTCMonth() + 1) + '-' + pad2(dt.getUTCDate());
  }
  function workingDaysUntil(isoDate) {
    var hard = String(isoDate || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(hard)) return null;
    var today = todayBangkok();
    if (hard <= today) return 0;
    var cursor = addDaysIso(today, 1);
    var count = 0;
    while (cursor <= hard) {
      var p = cursor.split('-');
      var dow = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay();
      if (dow !== 0 && dow !== 6) count++;
      cursor = addDaysIso(cursor, 1);
    }
    return count;
  }
  function tightHardDeadline(isoDate) {
    var n = workingDaysUntil(isoDate);
    return n !== null && n < 3;
  }
  function setWarnVisible(el, on) {
    if (!el) return;
    el.hidden = !on;
    if (on) el.textContent = curLang === 'th' ? el.dataset.th : el.dataset.en;
  }
  function updateHardWarn() {
    var warn = document.getElementById('hardWarn');
    var step4Warn = document.getElementById('step4HardWarn');
    var hard = document.getElementById('hard');
    var show = !!(hard && tightHardDeadline(hard.value) && !deadlinePast());
    setWarnVisible(warn, show);
    setWarnVisible(step4Warn, show);
    if (hard) {
      var parts = (hard.getAttribute('aria-describedby') || '').split(/\s+/).filter(function (id) {
        return id && id !== 'hardWarn';
      });
      if (show) parts.push('hardWarn');
      if (parts.length) hard.setAttribute('aria-describedby', parts.join(' '));
      else hard.removeAttribute('aria-describedby');
    }
  }
  function updateDoneHardWarn() {
    var warn = document.getElementById('doneHardWarn');
    var show = !!(receipt && tightHardDeadline(receipt.hard));
    setWarnVisible(warn, show);
  }

  function syncChoice(input) {
    if (input.type === 'radio') {
      document.querySelectorAll('input[name="' + input.name + '"]').forEach(function (o) {
        var lab = o.closest('.chip, .card, .seg label');
        if (lab) lab.classList.toggle('sel', o.checked);
      });
    } else {
      var lab2 = input.closest('.chip, .card');
      if (lab2) lab2.classList.toggle('sel', input.checked);
    }
  }
  function syncOther(input) {
    var lab = input.closest('.chip[data-other]');
    if (!lab) return;
    var chips = lab.parentElement;
    var any = false;
    chips.querySelectorAll('[data-other] input').forEach(function (i) { if (i.checked) any = true; });
    var f = chips.nextElementSibling;
    if (f && f.classList.contains('chip-other-field')) f.classList.toggle('show', any);
  }
  function syncDept() {
    var other = document.getElementById('dept').value === 'Other';
    document.getElementById('deptOtherField').classList.toggle('show', other);
  }
  function optionLabel(en, th) {
    return curLang === 'th' ? (th || en) : en;
  }
  function normalizeOptionList(list) {
    var out = [];
    var seen = {};
    if (!Array.isArray(list)) return out;
    list.forEach(function (item) {
      if (!item || typeof item !== 'object') return;
      var en = String(item.en || '').trim();
      var th = String(item.th || '').trim();
      if (!en || en.toLowerCase() === 'other') return;
      var key = en.toLowerCase();
      if (seen[key]) return;
      seen[key] = true;
      out.push({ en: en, th: th });
    });
    return out;
  }
  function validOptionsPayload(data) {
    if (!data || data.ok !== true) return null;
    var departments = normalizeOptionList(data.departments);
    var usedBy = normalizeOptionList(data.used_by);
    if (!departments.length || !usedBy.length) return null;
    return { departments: departments, used_by: usedBy };
  }
  function serializeOptions(opts) {
    return JSON.stringify({ departments: opts.departments, used_by: opts.used_by });
  }
  function renderDeptOptions(list) {
    var sel = document.getElementById('dept');
    if (!sel) return;
    var prev = sel.value;
    var otherEl = document.getElementById('deptOther');
    var otherVal = otherEl ? otherEl.value : '';
    sel.textContent = '';
    var placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.selected = true;
    placeholder.disabled = true;
    placeholder.hidden = true;
    sel.appendChild(placeholder);
    var found = false;
    (list || []).forEach(function (item) {
      var opt = document.createElement('option');
      opt.value = item.en;
      opt.dataset.en = item.en;
      opt.dataset.th = item.th || item.en;
      opt.textContent = optionLabel(item.en, item.th);
      if (item.en === prev) found = true;
      sel.appendChild(opt);
    });
    if (prev && prev !== 'Other' && !found) {
      var keep = document.createElement('option');
      keep.value = prev;
      keep.dataset.en = prev;
      keep.dataset.th = prev;
      keep.textContent = prev;
      sel.appendChild(keep);
    }
    var other = document.createElement('option');
    other.value = 'Other';
    other.dataset.en = 'Other';
    other.dataset.th = 'อื่น ๆ';
    other.textContent = optionLabel('Other', 'อื่น ๆ');
    sel.appendChild(other);
    if (prev) sel.value = prev;
    if (otherEl) otherEl.value = otherVal;
    syncDept();
  }
  function renderUsedByChips(list) {
    var box = document.getElementById('usedChips');
    if (!box) return;
    var checked = {};
    box.querySelectorAll('input[name="used_by"]').forEach(function (i) {
      if (i.checked) checked[i.value] = true;
    });
    var otherText = chipOtherValue('usedChips');
    box.textContent = '';
    function addChip(en, th, isOther) {
      var lab = document.createElement('label');
      lab.className = 'chip';
      if (isOther) lab.setAttribute('data-other', '');
      var inp = document.createElement('input');
      inp.className = 'sr';
      inp.type = 'checkbox';
      inp.name = 'used_by';
      inp.value = isOther ? 'Other' : en;
      if (checked[inp.value]) inp.checked = true;
      var span = document.createElement('span');
      var labelEn = isOther ? 'Other' : en;
      var labelTh = isOther ? 'อื่น ๆ' : (th || en);
      span.dataset.en = labelEn;
      span.dataset.th = labelTh;
      span.textContent = optionLabel(labelEn, labelTh);
      lab.appendChild(inp);
      lab.appendChild(span);
      box.appendChild(lab);
      if (inp.checked) lab.classList.add('sel');
    }
    var seen = {};
    (list || []).forEach(function (item) {
      addChip(item.en, item.th, false);
      seen[item.en] = true;
    });
    Object.keys(checked).forEach(function (v) {
      if (v && v !== 'Other' && !seen[v]) addChip(v, v, false);
    });
    addChip('Other', 'อื่น ๆ', true);
    setChipOther('usedChips', otherText);
  }
  function applySheetOptions(opts, persistCache) {
    if (!opts) return;
    var next = serializeOptions(opts);
    var prev = liveOptions ? serializeOptions(liveOptions) : '';
    liveOptions = opts;
    if (persistCache) {
      try { localStorage.setItem(OPTIONS_KEY, next); } catch (e) {}
    }
    if (prev === next) return;
    renderDeptOptions(opts.departments);
    renderUsedByChips(opts.used_by);
  }
  function loadCachedSheetOptions() {
    try {
      var raw = localStorage.getItem(OPTIONS_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      var opts = validOptionsPayload({ ok: true, departments: parsed.departments, used_by: parsed.used_by });
      if (opts) applySheetOptions(opts, false);
    } catch (e) {}
  }
  function fetchSheetOptions() {
    fetch(API_URL + '?mode=options', {
      method: 'GET',
      redirect: 'follow',
      cache: 'no-store'
    }).then(function (res) {
      return res.text();
    }).then(function (text) {
      var data = JSON.parse(String(text || '').replace(/^\uFEFF/, '').trim());
      var opts = validOptionsPayload(data);
      if (!opts) return;
      applySheetOptions(opts, true);
    }).catch(function () {});
  }

  /* two or more countries reveal the side-by-side question */
  function countryCount() {
    var n = extras.length;
    document.querySelectorAll('#countries input[name="countries"]').forEach(function (i) {
      if (i.checked && i.value !== 'Other') n++;
    });
    return n;
  }
  function compareBox() { return document.querySelector('.reveal[data-key="compare_side_by_side"]'); }
  function syncCompare(clearIfHidden) {
    var box = compareBox();
    var show = countryCount() >= 2;
    box.style.display = show ? '' : 'none';
    if (!show && clearIfHidden) {
      box.querySelectorAll('input[type="radio"]').forEach(function (c) {
        c.checked = false;
        syncChoice(c);
      });
    }
  }
  /* ---- searchable country picker (data: js/countries.js, from Unicode CLDR) ---- */
  var CC = window.CLDR_COUNTRIES || { countries: [], langTh: {} };
  var BYCODE = {};
  var BYEN = {};
  var QUICK = { TH: 'Thailand', VN: 'Vietnam', PH: 'Philippines', ID: 'Indonesia', MY: 'Malaysia', SG: 'Singapore', MM: 'Myanmar', KH: 'Cambodia', LA: 'Laos', CN: 'China', JP: 'Japan', KR: 'South Korea', US: 'USA' };
  var ENTRIES = [];
  function normStr(v) { return String(v || '').normalize('NFC').toLowerCase().trim(); }
  CC.countries.forEach(function (c) {
    BYCODE[c[0]] = c;
    BYEN[c[1]] = c;
    ENTRIES.push({ c: c[0], en: c[1], th: c[2], al: c[3], quick: QUICK[c[0]] || '' });
  });
  ENTRIES.push({ c: '', en: 'Europe', th: 'ยุโรป', al: [], quick: 'Europe' });
  ENTRIES.push({ c: '', en: 'Middle East', th: 'ตะวันออกกลาง', al: [], quick: 'Middle East' });
  ENTRIES.forEach(function (e) {
    e.k = [normStr(e.en), normStr(e.th)];
    e.ka = e.al.map(normStr);
  });
  var extras = [];
  var cpItems = [];
  var cpActive = -1;
  var cpBlurTimer = null;

  function extraName(x, lang) {
    if (x.t) return x.t;
    var e = BYCODE[x.c];
    if (!e) return x.c;
    return (lang || curLang) === 'th' ? e[2] : e[1];
  }
  function cpSearchInput() { return document.getElementById('ctySearch'); }
  function cpList() { return document.getElementById('ctyList'); }
  var cpLivePair = null;
  function setCpLive(en, th) {
    cpLivePair = (en || th) ? { en: en || '', th: th || '' } : null;
    var l = document.getElementById('ctyLive');
    if (l) l.textContent = cpLivePair ? (curLang === 'th' ? cpLivePair.th : cpLivePair.en) : '';
  }
  function cpTier(e, q) {
    var t = 9;
    function up(n) { if (n < t) t = n; }
    e.k.forEach(function (n) { if (n === q) up(0); else if (n.indexOf(q) === 0) up(1); else if (n.indexOf(q) > 0) up(3); });
    e.ka.forEach(function (n) { if (n === q) up(0); else if (n.indexOf(q) === 0) up(2); else if (n.indexOf(q) > 0) up(4); });
    return t;
  }
  function cpSearch(raw) {
    var q = normStr(raw);
    if (!q) return [];
    var hits = [];
    ENTRIES.forEach(function (e) {
      var t = cpTier(e, q);
      if (t < 9) hits.push({ e: e, t: t });
    });
    hits.sort(function (a, b) { return (a.t - b.t) || a.e.en.localeCompare(b.e.en); });
    return hits.slice(0, 8).map(function (h) { return { e: h.e }; });
  }
  function entryChecked(e) {
    if (e.quick) {
      var on = false;
      document.querySelectorAll('#countries input[name="countries"]').forEach(function (i) { if (i.value === e.quick && i.checked) on = true; });
      return on;
    }
    return extras.some(function (x) { return x.c === e.c; });
  }
  function textAdded(t) {
    var k = normStr(t);
    return extras.some(function (x) { return x.t && normStr(x.t) === k; });
  }
  function cpClose() {
    var inp = cpSearchInput();
    var list = cpList();
    if (!list) return;
    list.hidden = true;
    list.textContent = '';
    cpItems = [];
    cpActive = -1;
    inp.setAttribute('aria-expanded', 'false');
    inp.removeAttribute('aria-activedescendant');
  }
  function cpSetActive(i) {
    var inp = cpSearchInput();
    var opts = cpList().children;
    cpActive = i;
    for (var n = 0; n < opts.length; n++) {
      var on = n === i;
      opts[n].classList.toggle('active', on);
      opts[n].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    if (i >= 0 && opts[i]) inp.setAttribute('aria-activedescendant', opts[i].id);
    else inp.removeAttribute('aria-activedescendant');
  }
  function cpTag() {
    var t = document.createElement('span');
    t.className = 'tag';
    t.textContent = curLang === 'th' ? 'เพิ่มแล้ว' : 'Added';
    return t;
  }
  function cpRender() {
    var inp = cpSearchInput();
    var list = cpList();
    var raw = inp.value.trim();
    if (!raw) { cpClose(); return; }
    cpItems = cpSearch(raw);
    var typed = false;
    if (!cpItems.length) { cpItems = [{ t: raw }]; typed = true; }
    list.textContent = '';
    cpItems.forEach(function (it, i) {
      var li = document.createElement('li');
      li.id = 'ctyOpt' + i;
      li.className = 'cp-opt';
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', 'false');
      var main = document.createElement('span');
      if (it.t) {
        main.textContent = (curLang === 'th' ? 'เพิ่ม "' : 'Add "') + it.t + '"';
        li.appendChild(main);
        if (textAdded(it.t)) li.appendChild(cpTag());
      } else {
        var first = curLang === 'th' ? it.e.th : it.e.en;
        var second = curLang === 'th' ? it.e.en : it.e.th;
        main.appendChild(document.createTextNode(first));
        var alt = document.createElement('span');
        alt.className = 'alt';
        alt.textContent = ' / ' + second;
        main.appendChild(alt);
        li.appendChild(main);
        if (entryChecked(it.e)) li.appendChild(cpTag());
      }
      li.addEventListener('click', function () { cpPick(i); });
      list.appendChild(li);
    });
    list.hidden = false;
    inp.setAttribute('aria-expanded', 'true');
    cpSetActive(0);
    if (typed) setCpLive('', '');
    else setCpLive(
      cpItems.length + (cpItems.length === 1 ? ' country found' : ' countries found'),
      'พบ ' + cpItems.length + ' ประเทศ'
    );
  }
  function renderExtras() {
    var box = document.getElementById('countries');
    box.querySelectorAll('.chip.added').forEach(function (c) { c.parentNode.removeChild(c); });
    extras.forEach(function (x, idx) {
      var chip = document.createElement('span');
      chip.className = 'chip sel added';
      var nm = document.createElement('span');
      if (x.c && BYCODE[x.c]) {
        nm.dataset.en = BYCODE[x.c][1];
        nm.dataset.th = BYCODE[x.c][2];
      }
      nm.textContent = extraName(x);
      chip.appendChild(nm);
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chipx';
      b.dataset.i = String(idx);
      var en = 'Remove ' + extraName(x, 'en');
      var th = 'ลบ ' + extraName(x, 'th');
      b.dataset.enAria = en;
      b.dataset.thAria = th;
      b.setAttribute('aria-label', curLang === 'th' ? th : en);
      b.textContent = '\u00d7';
      chip.appendChild(b);
      box.appendChild(chip);
    });
  }
  function afterCountryEdit() {
    syncCompare(true);
    dirty = true;
    if (attempted[2]) validateStep(2, false);
    persist();
  }
  function exactCountry(raw) {
    var q = normStr(raw);
    if (!q) return null;
    var hits = cpSearch(raw);
    if (!hits.length) return null;
    var e = hits[0].e;
    var exact = false;
    e.k.forEach(function (n) { if (n === q) exact = true; });
    e.ka.forEach(function (n) { if (n === q) exact = true; });
    return exact ? e : null;
  }
  function addCountryItem(it) {
    var msgEn, msgTh;
    if (it.t) {
      if (!textAdded(it.t)) extras.push({ t: it.t });
      msgEn = it.t + ' added';
      msgTh = 'เพิ่ม ' + it.t + ' แล้ว';
      renderExtras();
    } else if (it.e.quick) {
      document.querySelectorAll('#countries input[name="countries"]').forEach(function (inp) {
        if (inp.value === it.e.quick && !inp.checked) { inp.checked = true; syncChoice(inp); }
      });
      if (extras.length === 0) {
        var other = document.querySelector('#countries input[value="Other"]');
        if (other && other.checked) {
          other.checked = false;
          syncChoice(other);
          syncOther(other);
        }
      }
      msgEn = it.e.en + ' added';
      msgTh = 'เพิ่ม ' + it.e.th + ' แล้ว';
    } else {
      if (it.e.c && !extras.some(function (x) { return x.c === it.e.c; })) extras.push({ c: it.e.c });
      msgEn = it.e.en + ' added';
      msgTh = 'เพิ่ม ' + it.e.th + ' แล้ว';
      renderExtras();
    }
    var inp2 = cpSearchInput();
    if (inp2) inp2.value = '';
    cpClose();
    afterCountryEdit();
    setCpLive(msgEn, msgTh);
  }
  function cpPick(i) {
    var it = cpItems[i];
    if (!it) return;
    addCountryItem(it);
    var inp2 = cpSearchInput();
    if (inp2) inp2.focus();
  }
  function commitPendingCountry() {
    var inp = cpSearchInput();
    if (!inp) return;
    var raw = inp.value.trim();
    if (!raw) return;
    var exact = exactCountry(raw);
    if (exact) addCountryItem({ e: exact });
    else addCountryItem({ t: raw });
  }
  function removeExtra(idx) {
    extras.splice(idx, 1);
    renderExtras();
    afterCountryEdit();
    var btns = document.querySelectorAll('#countries .chipx');
    var target = btns[idx] || btns[idx - 1];
    if (target) target.focus();
    else {
      var other = document.querySelector('#countries input[value="Other"]');
      if (other) other.focus();
    }
  }
  function bindPicker() {
    var inp = cpSearchInput();
    inp.addEventListener('input', cpRender);
    inp.addEventListener('focus', function () { if (inp.value.trim()) cpRender(); });
    inp.addEventListener('blur', function () {
      clearTimeout(cpBlurTimer);
      cpBlurTimer = setTimeout(function () { if (document.activeElement !== inp) cpClose(); }, 120);
    });
    inp.addEventListener('keydown', function (e) {
      var open = !cpList().hidden;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!open) { cpRender(); return; }
        var n = cpItems.length;
        cpSetActive(e.key === 'ArrowDown' ? (cpActive + 1) % n : (cpActive - 1 + n) % n);
      } else if (e.key === 'Enter') {
        if (open && cpActive >= 0) { e.preventDefault(); cpPick(cpActive); }
      } else if (e.key === 'Escape') {
        if (open) { e.preventDefault(); e.stopPropagation(); cpClose(); }
      } else if (e.key === 'Tab') {
        cpClose();
      }
    });
    cpList().addEventListener('mousedown', function (e) { e.preventDefault(); });
    document.getElementById('countries').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.chipx') : null;
      if (b) removeExtra(+b.dataset.i);
    });
  }

  function otherTextBox(picked) {
    if (!picked) return null;
    var card = picked.closest && picked.closest('.card');
    if (card) {
      var inline = card.querySelector('input.inline');
      if (inline) return inline;
    }
    if (picked.tagName === 'SELECT') return document.getElementById('deptOther');
    var chips = picked.closest && picked.closest('.chips');
    var field = chips && chips.nextElementSibling;
    if (field && field.classList.contains('chip-other-field')) return field.querySelector('input');
    return null;
  }
  function pickedOther(name) {
    var picked = null;
    document.querySelectorAll('input[name="' + name + '"]').forEach(function (i) {
      if (i.checked && (i.value === 'Other' || i.value === 'Something else')) picked = i;
    });
    if (!picked) {
      var sel = document.querySelector('select[name="' + name + '"]');
      if (sel && (sel.value === 'Other' || sel.value === 'Something else')) picked = sel;
    }
    return picked;
  }
  function countriesMissing() {
    if (countryCount() >= 1) return false;
    var other = document.querySelector('#countries input[value="Other"]');
    var search = document.getElementById('ctySearch');
    if (other && other.checked && search && search.value.trim()) return false;
    return true;
  }
  function incompleteOther(name) {
    if (name === 'countries') {
      if (extras.length > 0) return null;
      var search = document.getElementById('ctySearch');
      var other = document.querySelector('#countries input[value="Other"]');
      if (other && other.checked && search && !search.value.trim()) return search;
      return null;
    }
    var picked = pickedOther(name);
    if (!picked) return null;
    var text = otherTextBox(picked);
    if (!text || text.value.trim()) return null;
    return text;
  }
  function isFormStep(s) {
    return /^step[1-4]$/.test(s || '');
  }
  function ensureRequestId() {
    if (!requestId) {
      requestId = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : ('r' + Date.now().toString(36) + Math.random().toString(36).slice(2));
    }
    return requestId;
  }
  function asList(v) {
    if (Array.isArray(v)) return v;
    if (v) return [v];
    return [];
  }
  function draftHasAnswers(d) {
    if (!d) return false;
    if (d.name || d.email || d.dept || d.dept_other || d.topic || d.objective || d.consumer || d.comp || d.links || d.hard) return true;
    if (rankFilled(d.ranking_criteria) || (typeof d.nums === 'string' && String(d.nums).trim())) return true;
    if (d.report_language || d.compare) return true;
    if (String(d.dept_other || '').trim()) return true;
    function filled(list) {
      return asList(list).some(function (x) {
        if (x && typeof x === 'object') return !!(x.c || String(x.t || '').trim());
        return !!String(x || '').trim();
      });
    }
    if (filled(d.questions) || filled(d.used_by) || filled(d.countries) || filled(d.countries_extra)) return true;
    return false;
  }

  function showErr(el, pair) {
    el.dataset.en = pair.en;
    el.dataset.th = pair.th;
    el.textContent = pair[curLang] || pair.en;
    el.classList.add('show');
  }
  function describe(el, errId, on) {
    var parts = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter(function (id) {
      return id && id !== errId;
    });
    if (on) parts.push(errId);
    if (parts.length) el.setAttribute('aria-describedby', parts.join(' '));
    else el.removeAttribute('aria-describedby');
    if (on) el.setAttribute('aria-invalid', 'true');
    else el.removeAttribute('aria-invalid');
  }
  function markRoot(root, errId, on, pair) {
    var err = document.getElementById(errId);
    if (!err || !root) return;
    if (on) showErr(err, pair);
    else err.classList.remove('show');
    var isGroup = root.getAttribute('role') === 'group' || root.getAttribute('role') === 'radiogroup';
    if (isGroup) describe(root, errId, on);
    root.querySelectorAll('input, select, textarea').forEach(function (el) {
      if (el.classList.contains('inline')) return;
      if (el.closest('.chip-other-field')) return;
      describe(el, errId, on);
      if (!isGroup && !el.classList.contains('sr')) el.classList.toggle('invalid', !!on);
    });
  }
  function clearErrors(scope) {
    if (!scope) return;
    scope.querySelectorAll('.err').forEach(function (el) {
      if (el.id === 'submitErr') return;
      el.classList.remove('show');
    });
    scope.querySelectorAll('.invalid').forEach(function (el) { el.classList.remove('invalid'); });
    scope.querySelectorAll('[aria-invalid]').forEach(function (el) { el.removeAttribute('aria-invalid'); });
    scope.querySelectorAll('[aria-describedby]').forEach(function (el) {
      var parts = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter(function (id) {
        return id && !/Err$/.test(id);
      });
      if (parts.length) el.setAttribute('aria-describedby', parts.join(' '));
      else el.removeAttribute('aria-describedby');
    });
  }
  function firstFocus(root) {
    return root ? root.querySelector('input, select, textarea') : null;
  }

  function validateStep(n, doFocus) {
    var step = document.getElementById('step' + n);
    clearErrors(step);
    var problem = null;
    function bad(root, errId, pair, focus) {
      markRoot(root, errId, true, pair);
      if (!problem) problem = { focus: focus || firstFocus(root) };
    }
    function flagOther(name, errId) {
      var text = incompleteOther(name);
      if (!text) return;
      var err = document.getElementById(errId);
      if (err) showErr(err, MSG.fill);
      text.classList.add('invalid');
      text.setAttribute('aria-invalid', 'true');
      text.setAttribute('aria-describedby', errId);
      if (!problem) problem = { focus: text };
    }
    if (n === 1) {
      if (!val('name')) bad(q('name'), 'nameErr', MSG.fill);
      var email = val('email');
      if (!email) bad(q('work_email'), 'emailErr', MSG.fill);
      else if (!validEmail(email)) bad(q('work_email'), 'emailErr', MSG.email);
      else if (!allowedEmailDomain(email)) bad(q('work_email'), 'emailErr', MSG.emailDomain);
      if (!document.getElementById('dept').value) bad(q('department'), 'deptErr', MSG.choose);
      else if (document.getElementById('dept').value === 'Other' && !val('deptOther')) {
        bad(q('department'), 'deptErr', MSG.deptOther, document.getElementById('deptOther'));
        var dO = document.getElementById('deptOther');
        dO.classList.add('invalid'); dO.setAttribute('aria-invalid', 'true'); dO.setAttribute('aria-describedby', 'deptErr');
        document.getElementById('dept').classList.remove('invalid');
      }
      if (!document.querySelector('#usedChips input:checked')) bad(document.getElementById('usedChips'), 'usedErr', MSG.chooseAny);
      else flagOther('used_by', 'usedErr');
    } else if (n === 2) {
      if (!val('topic')) bad(q('topic'), 'topicErr', MSG.fill);
      if (!val('objective')) bad(q('objective'), 'objectiveErr', MSG.fill);
      var anyQ = false;
      document.querySelectorAll('#qrows input').forEach(function (i) { if (i.value.trim()) anyQ = true; });
      if (!anyQ) bad(document.getElementById('qrows'), 'questionsErr', MSG.question);
      if (countriesMissing()) bad(document.getElementById('countries'), 'ctyErr', MSG.country);
      var rankFocus = rankProblem();
      if (rankFocus && !problem) problem = { focus: rankFocus };
    } else if (n === 3) {
      if (!radioValue('report_language')) bad(document.getElementById('reportCards'), 'reportErr', MSG.choose);
      var hard = document.getElementById('hard').value;
      if (!hard) bad(q('hard_deadline'), 'hardErr', MSG.date);
      else if (deadlinePast()) bad(q('hard_deadline'), 'hardErr', MSG.future);
    }
    if (doFocus && problem && problem.focus) {
      try { problem.focus.focus(); } catch (e) {}
    }
    return problem;
  }
  function validateAll() {
    var first = null;
    var stepN = 0;
    var n;
    for (n = 1; n <= 3; n++) {
      attempted[n] = true;
      var problem = validateStep(n, false);
      if (problem && !first) { first = problem; stepN = n; }
    }
    if (!first) return true;
    fromReview = true;
    focusOnRoute = first.focus;
    var id = 'step' + stepN;
    if ((location.hash || '#step1').replace('#', '') === id) {
      if (focusOnRoute) {
        try { focusOnRoute.focus(); } catch (e2) {}
        focusOnRoute = null;
      }
    } else {
      location.hash = '#' + id;
    }
    return false;
  }

  var RANK_MAX = 6;
  var RANK_PH = [
    ['e.g. Market growth', 'เช่น การเติบโตของตลาด'],
    ['e.g. Consumer demand', 'เช่น ความต้องการผู้บริโภค']
  ];
  function rankPlaceholder(i) {
    return RANK_PH[i] || ['Criteria', 'เกณฑ์'];
  }
  function rankWeightPh(i) {
    if (i === 0) return '40';
    if (i === 1) return '30';
    return '0';
  }
  function cleanWeightStr(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s || s.charAt(0) === '-') return '';
    var m = s.match(/\d+(?:\.\d+)?|\.\d+/);
    if (!m) return '';
    var n = Math.trunc(parseFloat(m[0]));
    if (isNaN(n) || n < 0) return '';
    if (n > 100) n = 100;
    return String(n);
  }
  function rankRows() {
    return document.querySelectorAll('#rankRows .rankrow');
  }
  function rankState() {
    var rows = [];
    var anyWeight = false;
    var sum = 0;
    var badRange = false;
    var missingName = null;
    var mixedBlank = null;
    rankRows().forEach(function (row) {
      var nameEl = row.querySelector('.crit-name');
      var wEl = row.querySelector('.crit-weight');
      var name = nameEl ? nameEl.value.trim() : '';
      var raw = wEl ? String(wEl.value).trim() : '';
      var hasW = raw !== '';
      var n = hasW ? parseInt(raw, 10) : NaN;
      if (hasW) {
        anyWeight = true;
        if (isNaN(n) || n < 0 || n > 100) badRange = true;
        else sum += n;
      }
      if (hasW && !name && !missingName) missingName = nameEl;
      if (name && !hasW && !mixedBlank) mixedBlank = wEl || nameEl;
      rows.push({ name: nameEl ? nameEl.value : '', weight: raw });
    });
    return { rows: rows, anyWeight: anyWeight, sum: sum, badRange: badRange, missingName: missingName, mixedBlank: mixedBlank };
  }
  function updateRankTotal() {
    var el = document.getElementById('rankTotal');
    if (!el) return;
    var s = rankState();
    var th = curLang === 'th';
    if (!s.anyWeight) {
      el.className = 'ranktotal';
      el.textContent = th ? 'รวม: —' : 'Total: —';
    } else if (s.mixedBlank) {
      el.className = 'ranktotal bad';
      el.textContent = th ? ('รวม: ' + s.sum + '%') : ('Total: ' + s.sum + '%');
    } else if (s.sum === 100 && !s.badRange) {
      el.className = 'ranktotal ok';
      el.textContent = th ? 'รวม: 100%' : 'Total: 100%';
    } else {
      el.className = 'ranktotal bad';
      el.textContent = th ? ('รวม: ' + s.sum + '% (ต้องรวมเป็น 100%)') : ('Total: ' + s.sum + '% (must be 100%)');
    }
  }
  function rankProblem() {
    var s = rankState();
    var err = document.getElementById('rankErr');
    document.querySelectorAll('#rankRows .crit-name, #rankRows .crit-weight').forEach(function (el) {
      el.classList.remove('invalid');
      el.removeAttribute('aria-invalid');
      if ((el.getAttribute('aria-describedby') || '') === 'rankErr') el.removeAttribute('aria-describedby');
    });
    var mix = s.anyWeight && s.mixedBlank;
    if (!s.missingName && !mix && !(s.anyWeight && (s.sum !== 100 || s.badRange))) {
      if (err) err.classList.remove('show');
      updateRankTotal();
      return null;
    }
    var focus = s.missingName;
    var msg = MSG.rankName;
    if (!focus && mix) {
      msg = MSG.rankMix;
      focus = s.mixedBlank;
    }
    if (!focus) {
      msg = MSG.rankSum;
      focus = document.querySelector('#rankRows .crit-weight');
    }
    if (err) showErr(err, msg);
    if (focus) {
      focus.classList.add('invalid');
      focus.setAttribute('aria-invalid', 'true');
      focus.setAttribute('aria-describedby', 'rankErr');
    }
    updateRankTotal();
    return focus;
  }
  function formatRank(list) {
    var parts = [];
    (Array.isArray(list) ? list : []).forEach(function (r) {
      if (!r) return;
      var name = String(r.name || '').trim();
      var w = String(r.weight == null ? '' : r.weight).trim();
      if (!name) return;
      parts.push(w !== '' ? name + ' (' + w + '%)' : name);
    });
    return parts.join(', ');
  }
  function rankFilled(v) {
    if (Array.isArray(v)) {
      return v.some(function (r) {
        return r && (String(r.name || '').trim() || String(r.weight == null ? '' : r.weight).trim());
      });
    }
    return typeof v === 'string' && !!v.trim();
  }
  function parseRankString(s) {
    var parts = String(s).split(/,\s+/);
    var rows = [];
    var i;
    for (i = 0; i < parts.length; i++) {
      var bit = parts[i].trim();
      if (!bit) continue;
      var m = /^(.*?)(?:\s*\((\d{1,3})%\))?$/.exec(bit);
      if (!m || !m[1].trim()) return [{ name: String(s).trim().slice(0, 120), weight: '' }];
      rows.push({ name: m[1].trim().slice(0, 120), weight: m[2] ? cleanWeightStr(m[2]) : '' });
    }
    return rows.length ? rows : [{ name: String(s).trim().slice(0, 120), weight: '' }];
  }
  function rankRowsFromDraft(d) {
    var raw = d && d.ranking_criteria;
    var rows = [];
    if (Array.isArray(raw)) {
      raw.forEach(function (r) {
        if (!r || typeof r !== 'object') return;
        rows.push({ name: String(r.name || '').slice(0, 120), weight: cleanWeightStr(r.weight) });
      });
    } else if (typeof raw === 'string' && raw.trim()) {
      rows = parseRankString(raw.trim());
    } else if (d && typeof d.nums === 'string' && d.nums.trim()) {
      rows = [{ name: d.nums.trim().slice(0, 120), weight: '' }];
    }
    if (rows.length > RANK_MAX) rows = rows.slice(0, RANK_MAX);
    if (!rows.length) rows = [{ name: '', weight: '' }, { name: '', weight: '' }];
    return rows;
  }
  function rankRowHtml(i) {
    var ph = rankPlaceholder(i);
    var now = curLang === 'th' ? ph[1] : ph[0];
    return '<input class="crit-name" type="text" maxlength="120" data-en-ph="' + ph[0] + '" data-th-ph="' + ph[1] + '" placeholder="' + now + '">' +
      '<span class="pctunit"><input class="crit-weight" type="number" min="0" max="100" step="1" inputmode="numeric" placeholder="' + rankWeightPh(i) + '"><span class="pctmark" aria-hidden="true">%</span></span>' +
      '<button type="button" class="rankx" data-en-aria="Remove criteria" data-th-aria="ลบเกณฑ์">×</button>';
  }
  function refreshRankRows() {
    var box = document.getElementById('rankRows');
    if (!box) return;
    var rows = rankRows();
    var showX = rows.length >= 2;
    for (var i = 0; i < rows.length; i++) {
      var name = rows[i].querySelector('.crit-name');
      var ph = rankPlaceholder(i);
      if (name) {
        name.dataset.enPh = ph[0];
        name.dataset.thPh = ph[1];
        name.placeholder = curLang === 'th' ? ph[1] : ph[0];
      }
      var weight = rows[i].querySelector('.crit-weight');
      if (weight) weight.placeholder = rankWeightPh(i);
      var x = rows[i].querySelector('.rankx');
      if (x) x.hidden = !showX;
    }
    var add = document.getElementById('addRank');
    if (add) add.style.display = rows.length >= RANK_MAX ? 'none' : '';
    nameBareInputs();
    updateRankTotal();
  }
  function setRankRows(list) {
    var box = document.getElementById('rankRows');
    if (!box) return;
    var rows = list && list.length ? list.slice(0, RANK_MAX) : [{ name: '', weight: '' }, { name: '', weight: '' }];
    box.textContent = '';
    rows.forEach(function (item, i) {
      var r = document.createElement('div');
      r.className = 'rankrow';
      r.innerHTML = rankRowHtml(i);
      r.querySelector('.crit-name').value = item.name || '';
      r.querySelector('.crit-weight').value = item.weight == null ? '' : item.weight;
      box.appendChild(r);
    });
    refreshRankRows();
  }
  function addRankRow() {
    var box = document.getElementById('rankRows');
    if (!box || rankRows().length >= RANK_MAX) return;
    var r = document.createElement('div');
    r.className = 'rankrow';
    r.innerHTML = rankRowHtml(rankRows().length);
    box.appendChild(r);
    refreshRankRows();
    var input = r.querySelector('.crit-name');
    if (input) { try { input.focus(); } catch (e) {} }
    if (attempted[2]) validateStep(2, false);
    persist();
  }
  function removeRankRow(row) {
    if (rankRows().length <= 1) return;
    var prev = row.previousElementSibling;
    while (prev && !prev.classList.contains('rankrow')) prev = prev.previousElementSibling;
    var next = row.nextElementSibling;
    while (next && !next.classList.contains('rankrow')) next = next.nextElementSibling;
    row.parentNode.removeChild(row);
    refreshRankRows();
    var focusRow = prev || next;
    var input = focusRow && focusRow.querySelector('.crit-name');
    if (input) { try { input.focus(); } catch (e) {} }
    if (attempted[2]) validateStep(2, false);
    persist();
  }

  function rowItems(box) {
    return box.querySelectorAll('.row');
  }
  function makeRowX() {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'rowx';
    b.dataset.enAria = 'Remove row';
    b.dataset.thAria = 'ลบแถว';
    var label = curLang === 'th' ? 'ลบแถว' : 'Remove row';
    b.setAttribute('aria-label', label);
    b.title = label;
    b.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v6M14 11v6" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    return b;
  }
  function ensureInbox(input) {
    if (!input) return null;
    var parent = input.parentElement;
    if (parent && parent.classList.contains('inbox')) return parent;
    var wrap = document.createElement('span');
    wrap.className = 'inbox';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    return wrap;
  }
  function refreshRows(boxId) {
    var box = document.getElementById(boxId);
    if (!box) return;
    var rows = rowItems(box);
    var showBin = rows.length >= 2;
    for (var i = 0; i < rows.length; i++) {
      var n = rows[i].querySelector(':scope > .n');
      if (n) n.textContent = String(i + 1);
      var input = rows[i].querySelector('input[type="text"]:not(.weight)');
      var wrap = ensureInbox(input);
      var x = rows[i].querySelector('.rowx');
      if (!showBin) {
        if (x) x.parentNode.removeChild(x);
      } else if (!x && wrap) wrap.appendChild(makeRowX());
      else if (x && wrap && x.parentNode !== wrap) wrap.appendChild(x);
    }
    nameBareInputs();
    if (boxId === 'qrows') {
      var addQ = document.querySelector('[data-add="qrows"]');
      if (addQ) addQ.style.display = rows.length >= 5 ? 'none' : '';
    }
    persist();
  }
  function neighborRow(row, dir) {
    var sib = dir < 0 ? row.previousElementSibling : row.nextElementSibling;
    while (sib && !sib.classList.contains('row')) {
      sib = dir < 0 ? sib.previousElementSibling : sib.nextElementSibling;
    }
    return sib;
  }
  function removeRow(row) {
    var box = row.parentNode;
    if (rowItems(box).length <= 1) return;
    var focusRow = neighborRow(row, -1) || neighborRow(row, 1);
    var id = box.id;
    box.removeChild(row);
    refreshRows(id);
    var input = focusRow && (focusRow.querySelector('input[type="text"]:not(.weight)') || focusRow.querySelector('input'));
    if (input) {
      try { input.focus(); } catch (e) {}
    }
  }
  function addTextRow(boxId, max, btn) {
    var box = document.getElementById(boxId);
    var count = rowItems(box).length;
    if (max && count >= max) return null;
    var r = document.createElement('div');
    r.className = 'row';
    r.innerHTML = '<span class="n">' + (count + 1) + '</span><span class="inbox"><input type="text" maxlength="300"></span>';
    box.appendChild(r);
    wireLimits(r);
    refreshRows(boxId);
    if (btn && max && rowItems(box).length >= max) btn.style.display = 'none';
    return r;
  }
  function setSimpleRows(id, values, min, max, btn, addFn) {
    values = Array.isArray(values) ? values.slice() : [];
    var target = Math.max(min, values.length);
    if (max) target = Math.min(target, max);
    var box = document.getElementById(id);
    while (rowItems(box).length < target) addFn();
    while (rowItems(box).length > target) box.removeChild(rowItems(box)[rowItems(box).length - 1]);
    var rows = rowItems(box);
    for (var i = 0; i < rows.length; i++) {
      var input = rows[i].querySelector('input');
      if (input) input.value = values[i] != null ? values[i] : '';
    }
    refreshRows(id);
    if (btn) btn.style.display = (max && rowItems(box).length >= max) ? 'none' : '';
  }
  function setChecks(name, values) {
    var set = {};
    asList(values).forEach(function (v) { set[v] = true; });
    document.querySelectorAll('input[name="' + name + '"]').forEach(function (i) {
      i.checked = !!set[i.value];
      syncChoice(i);
      syncOther(i);
    });
  }
  function setRadio(name, value) {
    document.querySelectorAll('input[name="' + name + '"]').forEach(function (i) {
      i.checked = !!value && i.value === value;
      syncChoice(i);
    });
  }
  function chipOtherValue(chipsId) {
    var chips = document.getElementById(chipsId);
    if (!chips) return '';
    var f = chips.nextElementSibling;
    if (!f || !f.classList.contains('chip-other-field')) return '';
    var i = f.querySelector('input');
    return i ? i.value : '';
  }
  function setChipOther(chipsId, text) {
    var chips = document.getElementById(chipsId);
    if (!chips) return;
    var f = chips.nextElementSibling;
    if (!f || !f.classList.contains('chip-other-field')) return;
    var i = f.querySelector('input');
    if (i) i.value = text || '';
    f.classList.toggle('show', !!chips.querySelector('[data-other] input:checked'));
  }

  function collect() {
    return {
      name: document.getElementById('name').value,
      email: document.getElementById('email').value,
      dept: document.getElementById('dept').value,
      dept_other: document.getElementById('deptOther').value,
      used_by: checks('used_by'),
      used_by_other: chipOtherValue('usedChips'),
      topic: document.getElementById('topic').value,
      objective: document.getElementById('objective').value,
      questions: (function () {
        var out = [];
        document.querySelectorAll('#qrows input').forEach(function (i) { out.push(i.value); });
        return out;
      })(),
      consumer: document.getElementById('consumer').value,
      countries: checks('countries'),
      countries_extra: extras.map(function (x) { return x.c ? { c: x.c } : { t: x.t }; }),
      compare: radioValue('compare_side_by_side'),
      comp: document.getElementById('comp').value,
      ranking_criteria: rankState().rows,
      links: document.getElementById('links').value,
      report_language: radioValue('report_language'),
      hard: document.getElementById('hard').value,
      request_id: requestId,
      website: (document.querySelector('input[name="website"]') || { value: '' }).value
    };
  }
  function applyData(d) {
    if (!d) return;
    document.getElementById('name').value = d.name || '';
    document.getElementById('email').value = d.email || '';
    document.getElementById('dept').value = d.dept || '';
    document.getElementById('deptOther').value = d.dept_other || '';
    syncDept();
    setChecks('used_by', d.used_by);
    setChipOther('usedChips', d.used_by_other);
    document.getElementById('topic').value = d.topic || '';
    document.getElementById('objective').value = d.objective || '';
    setSimpleRows('qrows', d.questions, 2, 5, document.querySelector('[data-add="qrows"]'), function () {
      addTextRow('qrows', 5, document.querySelector('[data-add="qrows"]'));
    });
    document.getElementById('consumer').value = d.consumer || '';
    setChecks('countries', d.countries);
    extras = [];
    (d.countries_extra || []).forEach(function (x) {
      if (x && x.c && BYCODE[x.c]) extras.push({ c: x.c });
      else if (x && x.t) extras.push({ t: String(x.t) });
    });
    if (!d.countries_extra && d.countries_other && String(d.countries_other).trim()) extras.push({ t: String(d.countries_other).trim() });
    renderExtras();
    setRadio('compare_side_by_side', d.compare || '');
    syncCompare(true);
    requestId = d.request_id || '';
    document.getElementById('comp').value = d.comp || '';
    setRankRows(rankRowsFromDraft(d));
    document.getElementById('links').value = d.links || '';
    setRadio('report_language', d.report_language || '');
    document.getElementById('hard').value = d.hard || '';
  }

  function persist() {
    if (suppress || submittedLock) return;
    var has = false;
    try {
      var existing = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
      has = !!(existing && existing.v === 3);
    } catch (e) { return; }
    if (!dirty && !has) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({
        v: 3, savedAt: Date.now(), step: lastFormStep, lang: curLang, data: collect()
      }));
    } catch (e2) {}
  }
  function loadDraft() {
    try {
      var raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || o.v !== 3 || !o.data) return null;
      if (!o.savedAt || Date.now() - o.savedAt > DRAFT_MS) {
        localStorage.removeItem(DRAFT_KEY);
        return null;
      }
      return o;
    } catch (e) { return null; }
  }
  function loadReceipt() {
    try {
      var raw = sessionStorage.getItem(RECEIPT_KEY);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || !o.ticket) return null;
      return o;
    } catch (e) { return null; }
  }

  function trimRows(id, keep) {
    var box = document.getElementById(id);
    while (box.children.length > keep) box.removeChild(box.lastChild);
  }
  function clearSubmitLabelTimer() {
    if (submitLabelTimer) {
      clearTimeout(submitLabelTimer);
      submitLabelTimer = 0;
    }
  }
  function setSubmitLabel(en, th) {
    var btn = document.getElementById('submitBtn');
    btn.dataset.en = en;
    btn.dataset.th = th;
    btn.textContent = curLang === 'th' ? th : en;
  }
  function resetSubmitBtn() {
    clearSubmitLabelTimer();
    sending = false;
    var btn = document.getElementById('submitBtn');
    btn.disabled = false;
    btn.dataset.en = 'Submit request';
    btn.dataset.th = 'ส่งคำขอ';
    btn.textContent = curLang === 'th' ? 'ส่งคำขอ' : 'Submit request';
    document.getElementById('submitErr').classList.remove('show');
  }
  function resetForm() {
    requestId = '';
    suppress = true;
    document.querySelectorAll('input[type="checkbox"], input[type="radio"]').forEach(function (i) {
      i.checked = false;
      syncChoice(i);
    });
    document.querySelectorAll('input[type="text"], input[type="email"], input[type="date"], textarea').forEach(function (i) {
      i.value = '';
    });
    document.getElementById('dept').value = '';
    document.getElementById('deptOther').value = '';
    syncDept();
    extras = [];
    renderExtras();
    cpClose();
    syncCompare(true);
    document.querySelectorAll('.chip-other-field').forEach(function (f) { f.classList.remove('show'); });
    trimRows('qrows', 2);
    document.querySelector('[data-add="qrows"]').style.display = '';
    var qi = document.querySelectorAll('#qrows .row');
    for (var a = 0; a < qi.length; a++) {
      var nspan = qi[a].querySelector('.n');
      if (nspan) nspan.textContent = String(a + 1);
    }
    setRankRows([{ name: '', weight: '' }, { name: '', weight: '' }]);
    refreshRows('qrows');
    var n;
    for (n = 1; n <= 4; n++) {
      clearErrors(document.getElementById('step' + n));
      attempted[n] = false;
    }
    resetSubmitBtn();
    updateHardWarn();
    updateDoneHardWarn();
    suppress = false;
  }

  function foldOther(values, otherText) {
    var out = [];
    asList(values).forEach(function (v) {
      if (v === 'Other' || v === 'Something else') {
        var t = (otherText || '').trim();
        out.push(t || v);
      } else out.push(v);
    });
    return out;
  }
  function nonEmpty(list) {
    var out = [];
    (list || []).forEach(function (v) {
      var t = String(v || '').trim();
      if (t) out.push(t);
    });
    return out;
  }
  function buildPayload(d) {
    return {
      name: (d.name || '').trim(),
      work_email: (d.email || '').trim(),
      department: d.dept === 'Other' ? (d.dept_other || '').trim() : (d.dept || ''),
      used_by: foldOther(d.used_by, d.used_by_other),
      topic: (d.topic || '').trim(),
      objective: (d.objective || '').trim(),
      questions: nonEmpty(d.questions),
      target_consumer: (d.consumer || '').trim(),
      countries: (function () {
        var out = [];
        (d.countries || []).forEach(function (v) { if (v !== 'Other') out.push(v); });
        (d.countries_extra || []).forEach(function (x) {
          if (x.c) out.push(BYCODE[x.c] ? BYCODE[x.c][1] : x.c);
          else if (String(x.t || '').trim()) out.push(String(x.t).trim());
        });
        return out;
      })(),
      compare_side_by_side: compareBox().style.display === 'none' ? '' : d.compare === 'yes' ? 'Yes' : d.compare === 'no' ? 'No' : '',
      competitors: (d.comp || '').trim(),
      ranking_criteria: formatRank(d.ranking_criteria),
      useful_data: (d.links || '').trim(),
      format: 'PowerPoint',
      length: '~10 slides (research content)',
      report_language: d.report_language || '',
      hard_deadline: d.hard || '',
      form_language: curLang === 'th' ? 'th' : 'en',
      website: d.website || '',
      request_id: d.request_id || ensureRequestId()
    };
  }

  function onSuccess(ticket, payload) {
    receipt = {
      ticket: ticket,
      topic: payload.topic,
      countries: payload.countries,
      hard: payload.hard_deadline,
      lang: curLang
    };
    try { sessionStorage.setItem(RECEIPT_KEY, JSON.stringify(receipt)); } catch (e) {}
    submittedLock = true;
    try { localStorage.removeItem(DRAFT_KEY); } catch (e2) {}
    resetForm();
    if (location.hash !== '#done') location.hash = '#done';
    else route();
  }
  function onFail() {
    clearSubmitLabelTimer();
    sending = false;
    var btn = document.getElementById('submitBtn');
    btn.disabled = false;
    btn.dataset.en = 'Submit request';
    btn.dataset.th = 'ส่งคำขอ';
    btn.textContent = curLang === 'th' ? 'ส่งคำขอ' : 'Submit request';
    var box = document.getElementById('submitErr');
    var text = document.getElementById('submitErrText');
    text.textContent = '';
    box.classList.add('show');
    text.textContent = curLang === 'th' ? text.dataset.th : text.dataset.en;
    try { document.getElementById('retryBtn').focus(); } catch (e) {}
  }
  function submitForm() {
    if (sending) return;
    document.getElementById('submitErr').classList.remove('show');
    if (!validateAll()) return;
    sending = true;
    var btn = document.getElementById('submitBtn');
    btn.disabled = true;
    setSubmitLabel('Sending…', 'กำลังส่ง…');
    clearSubmitLabelTimer();
    submitLabelTimer = setTimeout(function () {
      submitLabelTimer = 0;
      if (!sending) return;
      setSubmitLabel('Saving ticket…', 'กำลังบันทึกหมายเลขคำขอ…');
    }, 1000);
    var payload = buildPayload(collect());
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 20000);
    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      redirect: 'follow',
      signal: ctrl.signal
    }).then(function (res) {
      return res.text();
    }).then(function (text) {
      var data = JSON.parse(String(text || '').replace(/^\uFEFF/, '').trim());
      if (!data || data.ok !== true || !data.ticket) throw new Error('bad');
      onSuccess(data.ticket, payload);
    }).catch(function () {
      onFail();
    }).then(function () {
      clearTimeout(timer);
      clearSubmitLabelTimer();
    });
  }

  function fmtDate(dl) {
    if (curLang !== 'th') return dl;
    var p = String(dl).split(' ');
    return p[0] + ' ' + (monthsTh[p[1]] || p[1]) + ' ' + (p[2] || '');
  }
  function fmtIso(v) {
    if (!v) return '';
    var p = String(v).split('-');
    if (p.length < 3) return v;
    return fmtDate((+p[2]) + ' ' + MON[(+p[1]) - 1] + ' ' + p[0]);
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function labelOf(k) {
    var node = qe(k);
    if (!node) return k;
    var l = node.querySelector('.label') || node;
    var p = l.querySelector('[data-en]:not(.opt)');
    return (p || l).textContent.trim();
  }
  function chipVals(k) {
    var root = qe(k);
    var out = [];
    if (!root) return '';
    root.querySelectorAll('.chips .chip.sel').forEach(function (c) {
      var span = c.querySelector('[data-en]');
      var t = span ? span.textContent.trim() : c.textContent.trim();
      if (c.hasAttribute('data-other')) {
        var f = c.parentElement.nextElementSibling;
        var i = f && f.querySelector('input');
        if (i && i.value.trim()) t = i.value.trim();
      }
      out.push(t);
    });
    return out.join(', ');
  }
  function cardVal(k) {
    var root = qe(k);
    var c = root && root.querySelector('[data-single] .card.sel, [role="radiogroup"] .card.sel');
    if (!c) return '';
    var t = c.querySelector('.t').textContent.trim();
    if (c.hasAttribute('data-other')) {
      var i = c.querySelector('input.inline');
      if (i && i.value.trim()) t += ': ' + i.value.trim();
    }
    return t;
  }
  function segVal(k) {
    var i = qe(k).querySelector('.seg input:checked');
    if (!i) return '';
    var span = i.parentElement.querySelector('[data-en]');
    return span ? span.textContent.trim() : i.parentElement.textContent.trim();
  }
  function listVals(sel) {
    var out = [];
    document.querySelectorAll(sel).forEach(function (i) {
      var v = i.value.trim();
      if (v) out.push((out.length + 1) + '. ' + v);
    });
    return out;
  }
  function deptVal() {
    var d = document.getElementById('dept');
    if (!d.value) return '';
    if (d.value === 'Other') {
      return val('deptOther');
    }
    return d.options[d.selectedIndex].textContent.trim();
  }

  var REVIEW = [
    { step: 1, rows: [
      ['name', 1, function () { return val('name'); }],
      ['work_email', 1, function () { return val('email'); }],
      ['department', 1, deptVal],
      ['used_by', 1, function () { return chipVals('used_by'); }]
    ] },
    { step: 2, rows: [
      ['topic', 1, function () { return val('topic'); }],
      ['objective', 1, function () { return val('objective'); }],
      ['questions', 1, function () { return listVals('#qrows input'); }],
      ['countries', 1, countriesVal],
      ['compare_side_by_side', 0, function () { return compareBox().style.display === 'none' ? null : segVal('compare_side_by_side'); }],
      ['target_consumer', 0, function () { return val('consumer'); }],
      ['competitors', 0, function () { return val('comp'); }],
      ['ranking_criteria', 0, function () { return formatRank(rankState().rows); }],
      ['useful_data', 0, function () { return val('links'); }]
    ] },
    { step: 3, rows: [
      ['report_language', 1, function () { return cardVal('report_language'); }],
      ['hard_deadline', 1, function () { return fmtIso(val('hard')); }]
    ] }
  ];

  function reviewCounts() {
    var miss = 0;
    var fix = 0;
    REVIEW.forEach(function (g) {
      g.rows.forEach(function (r) {
        var v = r[2]();
        if (v === null) return;
        var empty = Array.isArray(v) ? v.length === 0 : !v;
        if (r[1] && empty) miss++;
        else if (r[0] === 'department' && document.getElementById('dept').value === 'Other' && !val('deptOther')) miss++;
        else if (incompleteOther(r[0])) miss++;
        else if (r[0] === 'work_email' && (!validEmail(val('email')) || !allowedEmailDomain(val('email')))) fix++;
        else if (r[0] === 'hard_deadline' && !empty && deadlinePast()) miss++;
        else if (r[0] === 'ranking_criteria' && rankProblem()) fix++;
      });
    });
    return { miss: miss, fix: fix };
  }
  function updateRevStatus() {
    var line = document.getElementById('revStatus');
    if (!line) return;
    var counts = reviewCounts();
    var miss = counts.miss;
    var fix = counts.fix;
    if (miss === 0 && fix === 0) {
      line.className = 'revstatus ok';
      line.dataset.en = 'All required answers are done. Ready to submit.';
      line.dataset.th = 'ตอบคำถามที่จำเป็นครบแล้ว พร้อมส่งคำขอ';
    } else {
      line.className = 'revstatus bad';
      var en = [];
      var th = [];
      if (miss) {
        en.push(miss + ' required ' + (miss === 1 ? 'answer' : 'answers') + ' missing');
        th.push('ยังขาดคำตอบที่จำเป็น ' + miss + ' ข้อ');
      }
      if (fix) {
        en.push(fix + (fix === 1 ? ' answer needs fixing' : ' answers need fixing'));
        th.push('มีคำตอบที่ต้องแก้ไข ' + fix + ' ข้อ');
      }
      line.dataset.en = en.join('. ') + '. Use Change to fill them in.';
      line.dataset.th = th.join(' ') + ' กด "แก้ไข" เพื่อกรอก';
    }
    line.textContent = line.dataset[curLang];
  }

  function buildReview() {
    var host = document.getElementById('review');
    if (!host) return;
    host.textContent = '';
    updateRevStatus();
    REVIEW.forEach(function (g) {
      var sec = el('section', 'rev-group');
      var head = el('div', 'rev-head');
      head.appendChild(el('h2', '', document.querySelector('#step' + g.step + ' .steptitle').textContent.trim()));
      var a = el('a', '', TXT.change[curLang]);
      a.setAttribute('href', '#step' + g.step);
      a.dataset.en = 'Change';
      a.dataset.th = 'แก้ไข';
      head.appendChild(a);
      sec.appendChild(head);
      g.rows.forEach(function (r) {
        var v = r[2]();
        if (v === null) return;
        var row = el('div', 'rev-row');
        row.appendChild(el('div', 'k', labelOf(r[0])));
        var value = el('div', 'v');
        var empty = Array.isArray(v) ? v.length === 0 : !v;
        if (empty) {
          var kind = r[1] ? 'miss' : 'na';
          value.className = 'v ' + kind;
          value.textContent = TXT[kind][curLang];
        } else if (Array.isArray(v)) {
          v.forEach(function (line) { value.appendChild(el('div', '', line)); });
        } else value.textContent = v;
        if (incompleteOther(r[0])) value.appendChild(el('div', 'miss', MSG.fill[curLang]));
        if (r[0] === 'work_email' && v && !validEmail(String(v).trim())) {
          value.appendChild(el('div', 'miss', MSG.emailReview[curLang]));
        } else if (r[0] === 'work_email' && v && validEmail(String(v).trim()) && !allowedEmailDomain(String(v).trim())) {
          value.appendChild(el('div', 'miss', MSG.emailDomain[curLang]));
        }
        if (r[0] === 'hard_deadline' && !empty && deadlinePast()) {
          value.appendChild(el('div', 'miss', MSG.future[curLang]));
        }
        if (r[0] === 'ranking_criteria' && rankProblem()) {
          var rankErr = document.getElementById('rankErr');
          value.appendChild(el('div', 'miss', (rankErr && rankErr.textContent) || MSG.rankSum[curLang]));
        }
        row.appendChild(value);
        sec.appendChild(row);
      });
      host.appendChild(sec);
    });
    requestAnimationFrame(function () { fitReviewClamps(); });
  }
  function fitReviewClamps() {
    document.querySelectorAll('#review .rev-row .v').forEach(function (v) {
      if (v.classList.contains('na') || v.classList.contains('miss')) return;
      if (!String(v.textContent || '').trim()) return;
      var full = v.scrollHeight;
      v.classList.add('clamp');
      var clamped = v.clientHeight;
      if (full <= clamped + 1) {
        v.classList.remove('clamp');
        return;
      }
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'more';
      btn.setAttribute('aria-expanded', 'false');
      btn.dataset.en = 'Show more';
      btn.dataset.th = 'ดูเพิ่มเติม';
      btn.textContent = curLang === 'th' ? 'ดูเพิ่มเติม' : 'Show more';
      btn.addEventListener('click', function () {
        var open = v.classList.toggle('open');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        btn.dataset.en = open ? 'Show less' : 'Show more';
        btn.dataset.th = open ? 'ย่อลง' : 'ดูเพิ่มเติม';
        btn.textContent = btn.dataset[curLang];
      });
      v.insertAdjacentElement('afterend', btn);
    });
  }

  function choiceLabel(name, value) {
    var found = '';
    document.querySelectorAll('input[name="' + name + '"]').forEach(function (i) {
      if (i.value === value) {
        var span = i.parentElement.querySelector('[data-en]') || i.parentElement.querySelector('.nm, .t');
        if (span) found = span.textContent.trim();
      }
    });
    return found;
  }
  function countriesVal() {
    var out = [];
    document.querySelectorAll('#countries .chip.cty.sel').forEach(function (c) {
      if (c.hasAttribute('data-other')) return;
      var span = c.querySelector('[data-en]');
      out.push(span ? span.textContent.trim() : c.textContent.trim());
    });
    extras.forEach(function (x) { out.push(extraName(x)); });
    if (!out.length) {
      var other = document.querySelector('#countries input[value="Other"]');
      var search = document.getElementById('ctySearch');
      if (other && other.checked && search && search.value.trim()) return search.value.trim();
    }
    return out.join(', ');
  }
  function displayCountries(list) {
    return (list || []).map(function (item) {
      if (String(item).indexOf('Other: ') === 0) {
        var label = choiceLabel('countries', 'Other') || 'Other';
        return label + ': ' + String(item).slice(7);
      }
      var q = choiceLabel('countries', item);
      if (q) return q;
      return BYEN[item] ? (curLang === 'th' ? BYEN[item][2] : BYEN[item][1]) : item;
    }).join(', ');
  }
  function put(id, v) {
    var e = document.getElementById(id);
    if (!e) return;
    e.classList.toggle('na', !v);
    e.textContent = v || TXT.na[curLang];
  }
  function buildDone() {
    if (!receipt) return;
    document.getElementById('ticketNo').textContent = receipt.ticket || '';
    put('sumTopic', receipt.topic || '');
    put('sumCountries', displayCountries(receipt.countries));
    put('sumDeadline', fmtIso(receipt.hard || ''));
    updateDoneHardWarn();
  }

  function mapRow(row) {
    var iso = String(row && row.submitted || '');
    var d = /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : '';
    var raw = String(row && row.status || '');
    var s = raw.trim().toLowerCase();
    var key = s === 'in line' ? 'line' : s === 'in progress' ? 'prog' : s === 'done' ? 'done' : 'other';
    return { t: String(row && row.ticket || ''), d: d, s: key, raw: raw };
  }
  function setStatusMsg(mode) {
    var box = document.getElementById('statusMsg');
    var text = document.getElementById('statusMsgText');
    var retry = document.getElementById('statusRetry');
    if (mode === 'hide') { box.style.display = 'none'; return; }
    box.style.display = 'block';
    if (mode === 'loading') {
      text.dataset.en = 'Loading…';
      text.dataset.th = 'กำลังโหลด…';
      retry.hidden = true;
    } else {
      text.dataset.en = "Couldn't load status.";
      text.dataset.th = 'โหลดสถานะไม่สำเร็จ';
      retry.hidden = false;
    }
    text.textContent = curLang === 'th' ? text.dataset.th : text.dataset.en;
  }
  function renderStatus() {
    var qv = document.getElementById('ticketSearch').value.trim().toLowerCase();
    var srt = document.getElementById('sortSel').value;
    var list = statusRows.filter(function (r) { return r.t.toLowerCase().indexOf(qv) >= 0; });
    var order = { line: 0, prog: 1, done: 2, other: 3 };
    list.sort(function (a, b) {
      if (srt === 'newest') return b.d.localeCompare(a.d) || b.t.localeCompare(a.t);
      if (srt === 'oldest') return a.d.localeCompare(b.d) || a.t.localeCompare(b.t);
      if (srt === 'ticket') return a.t.localeCompare(b.t);
      return (order[a.s] - order[b.s]) || b.d.localeCompare(a.d);
    });
    var tbody = document.getElementById('tbody');
    tbody.textContent = '';
    list.forEach(function (r) {
      var tr = document.createElement('tr');
      var td1 = document.createElement('td');
      td1.className = 'tk';
      td1.textContent = r.t;
      var td2 = document.createElement('td');
      td2.textContent = fmtIso(r.d);
      var td3 = document.createElement('td');
      var st = document.createElement('span');
      st.className = 'st ' + (r.s === 'other' ? 'line' : r.s);
      st.textContent = r.s === 'other' ? r.raw : (STATUS_NAMES[curLang][r.s] || r.raw);
      td3.appendChild(st);
      tr.appendChild(td1);
      tr.appendChild(td2);
      tr.appendChild(td3);
      tbody.appendChild(tr);
    });
    document.getElementById('noRows').style.display = statusLoaded && !list.length ? 'block' : 'none';
  }
  function loadStatus() {
    var token = ++statusToken;
    statusLoaded = false;
    document.getElementById('countLine').textContent = '…';
    document.getElementById('countProg').textContent = '…';
    document.getElementById('countDone').textContent = '…';
    document.getElementById('tbody').textContent = '';
    document.getElementById('noRows').style.display = 'none';
    setStatusMsg('loading');
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 20000);
    fetch(ENDPOINT, {
      method: 'GET',
      redirect: 'follow',
      cache: 'no-store',
      signal: ctrl.signal
    }).then(function (res) {
      return res.text();
    }).then(function (text) {
      if (token !== statusToken) return;
      var data = JSON.parse(String(text || '').replace(/^\uFEFF/, '').trim());
      if (!data || data.ok !== true) throw new Error('bad');
      var c = data.counts || {};
      document.getElementById('countLine').textContent = String(c.in_line || 0);
      document.getElementById('countProg').textContent = String(c.in_progress || 0);
      document.getElementById('countDone').textContent = String(c.done || 0);
      statusRows = (data.rows || []).map(mapRow);
      statusLoaded = true;
      setStatusMsg('hide');
      renderStatus();
    }).catch(function () {
      if (token !== statusToken) return;
      statusLoaded = false;
      statusRows = [];
      document.getElementById('countLine').textContent = '–';
      document.getElementById('countProg').textContent = '–';
      document.getElementById('countDone').textContent = '–';
      setStatusMsg('error');
      renderStatus();
    }).then(function () { clearTimeout(timer); });
  }

  function setLang(l) {
    curLang = l === 'th' ? 'th' : 'en';
    document.documentElement.lang = curLang;
    nameBareInputs();
    document.querySelectorAll('.lang button').forEach(function (x) {
      var on = x.dataset.lang === curLang;
      x.classList.toggle('on', on);
      x.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    document.querySelectorAll('[data-en]').forEach(function (node) {
      if (node.dataset[curLang] != null) node.textContent = node.dataset[curLang];
    });
    document.querySelectorAll('[data-en-ph]').forEach(function (node) {
      node.placeholder = curLang === 'th' ? node.dataset.thPh : node.dataset.enPh;
    });
    document.querySelectorAll('[data-en-aria]').forEach(function (node) {
      var text = curLang === 'th' ? node.dataset.thAria : node.dataset.enAria;
      node.setAttribute('aria-label', text);
      if (node.classList.contains('rowx') || node.classList.contains('rankx')) node.title = text;
    });
    if (cpList() && !cpList().hidden) cpRender();
    else if (cpLivePair) setCpLive(cpLivePair.en, cpLivePair.th);
    if (liveOptions) {
      document.querySelectorAll('#dept option[data-en]').forEach(function (opt) {
        opt.textContent = optionLabel(opt.dataset.en, opt.dataset.th);
      });
      document.querySelectorAll('#usedChips .chip span[data-en]').forEach(function (span) {
        span.textContent = optionLabel(span.dataset.en, span.dataset.th);
      });
    }
    renderStatus();
    updateRankTotal();
    updateHardWarn();
    buildReview();
    buildDone();
    dirty = true;
    if (!suppress && !submittedLock) persist();
  }

  function route() {
    var raw = (location.hash || '#step1').replace('#', '');
    if (/^step[5-8]$/.test(raw)) {
      location.hash = '#step1';
      return;
    }
    if (raw === 'done' && !receipt) {
      if (location.hash !== '#step1') {
        location.hash = '#step1';
        return;
      }
      raw = 'step1';
    }
    if (SCREENS.indexOf(raw) < 0) raw = 'step1';
    var h = raw;
    SCREENS.forEach(function (s) {
      document.getElementById(s).classList.toggle('on', s === h);
    });
    var st = document.getElementById(h).getAttribute('data-screen');
    document.body.classList.toggle('on-status', st === 'status');
    document.body.classList.toggle('no-intro', h !== 'step1');
    setHardMin();
    updateHardWarn();
    if (h === 'done') updateDoneHardWarn();
    var link = document.getElementById('statusLink');
    if (st === 'status') {
      link.setAttribute('href', '#step1');
      link.dataset.en = 'New request';
      link.dataset.th = 'ส่งคำขอใหม่';
    } else {
      link.setAttribute('href', '#status');
      link.dataset.en = 'Check status';
      link.dataset.th = 'เช็กสถานะ';
    }
    link.textContent = link.dataset[curLang] || link.dataset.en;
    if (!firstRoute) {
      if (st === 'status') window.scrollTo(0, 0);
      else {
        var card = document.querySelector('.screen.on');
        var y = card.getBoundingClientRect().top + window.scrollY - 20;
        window.scrollTo(0, Math.max(0, y));
      }
    }
    if (h === 'step4' || h === 'done' || st === 'status') fromReview = false;
    document.body.classList.toggle('from-review', fromReview && /^step[1-3]$/.test(h));
    if (/^step/.test(h)) {
      lastFormStep = h;
      if (submittedLock) submittedLock = false;
      else if (!suppress) persist();
    }
    var stepChange = isFormStep(h) && routedStep && routedStep !== h;
    if (draftNoteOn && isFormStep(h)) {
      if (stepChange) hideDraftNote();
      else placeDraftNote();
    }
    if (isFormStep(h)) routedStep = h;
    if (h === 'step4') buildReview();
    if (h === 'done') buildDone();
    if (st === 'status') loadStatus();
    if (focusOnRoute) {
      var f = focusOnRoute;
      focusOnRoute = null;
      setTimeout(function () { try { f.focus(); } catch (e) {} }, 0);
    } else if (stepChange && !firstRoute) {
      var heading = document.querySelector('#' + h + ' h1.steptitle');
      if (heading) {
        setTimeout(function () {
          if ((location.hash || '#step1').replace('#', '') !== h) return;
          try { heading.focus({ preventScroll: true }); } catch (e3) {}
        }, 0);
      }
    }
    firstRoute = false;
  }
  function placeDraftNote() {
    var note = document.getElementById('draftNote');
    var step = document.querySelector('.screen.on');
    if (!note || !step) return;
    var anchor = step.querySelector('.idrow, .q') || step.querySelector('#review') || step.querySelector('.nav');
    if (anchor) anchor.parentNode.insertBefore(note, anchor);
    note.hidden = false;
  }
  function hideDraftNote() {
    draftNoteOn = false;
    var note = document.getElementById('draftNote');
    if (note) note.hidden = true;
  }
  function nameBareInputs() {
    function label(el, en, th) {
      if (!el) return;
      el.dataset.enAria = en;
      el.dataset.thAria = th;
      el.setAttribute('aria-label', curLang === 'th' ? th : en);
    }
    document.querySelectorAll('#qrows .row input[type="text"]').forEach(function (el, i) {
      label(el, 'Research question ' + (i + 1), 'คำถามวิจัยข้อ ' + (i + 1));
    });
    document.querySelectorAll('#rankRows .rankrow').forEach(function (row, i) {
      label(row.querySelector('.crit-name'), 'Criteria ' + (i + 1), 'เกณฑ์ที่ ' + (i + 1));
      label(row.querySelector('.crit-weight'), 'Weight ' + (i + 1), 'น้ำหนักที่ ' + (i + 1));
      var x = row.querySelector('.rankx');
      if (!x) return;
      x.dataset.enAria = 'Remove criteria';
      x.dataset.thAria = 'ลบเกณฑ์';
      var t = curLang === 'th' ? 'ลบเกณฑ์' : 'Remove criteria';
      x.setAttribute('aria-label', t);
      x.title = t;
    });
  }
  function countNode(el) {
    if (!el || el.name === 'website' || el.classList.contains('weight')) return null;
    if (el.id === 'ctySearch') {
      var box = el.closest('.cp-box');
      var next = box && box.nextElementSibling;
      return next && next.classList.contains('count') ? next : null;
    }
    var wrap = el.closest && el.closest('.inbox');
    var sib = wrap ? wrap.nextElementSibling : el.nextElementSibling;
    return sib && sib.classList.contains('count') ? sib : null;
  }
  function placeCount(el, node) {
    if (el.id === 'ctySearch') el.closest('.cp-box').insertAdjacentElement('afterend', node);
    else if (el.closest && el.closest('.inbox')) el.closest('.inbox').insertAdjacentElement('afterend', node);
    else el.insertAdjacentElement('afterend', node);
  }
  function textLimit(el) {
    if (!el || el.name === 'website' || el.classList.contains('weight') || el.classList.contains('crit-name') || el.classList.contains('crit-weight')) return 0;
    if (el.tagName === 'TEXTAREA') return 3000;
    if (el.type === 'text') return 300;
    return 0;
  }
  function refreshCount(el) {
    var max = textLimit(el);
    if (!max) return;
    if (el.maxLength !== max) el.maxLength = max;
    var node = countNode(el);
    if (!node) {
      node = document.createElement('p');
      node.className = 'count';
      placeCount(el, node);
    }
    var n = el.value.length;
    var show = n * 5 > max * 4;
    node.hidden = !show;
    node.textContent = n + ' / ' + max;
  }
  function wireLimits(root) {
    (root || document).querySelectorAll('input[type="text"], textarea').forEach(refreshCount);
  }

  function bind() {
    bindPicker();
    document.querySelectorAll('.lang button').forEach(function (b) {
      b.addEventListener('click', function () { setLang(b.dataset.lang); });
    });
    var wrap = document.querySelector('.wrap');
    wrap.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var t = e.target;
      if (!t || !t.classList || !t.classList.contains('sr')) return;
      if (t.type !== 'checkbox' && t.type !== 'radio') return;
      e.preventDefault();
      if (t.type === 'checkbox') t.checked = !t.checked;
      else if (!t.checked) t.checked = true;
      else return;
      t.dispatchEvent(new Event('change', { bubbles: true }));
    });
    wrap.addEventListener('beforeinput', function (e) {
      var t = e.target;
      if (!t || !t.classList || !t.classList.contains('crit-weight')) return;
      if (e.inputType === 'insertText' && e.data === '-') {
        e.preventDefault();
        t.dataset.neg = '1';
        return;
      }
      if (t.dataset.neg === '1' && e.inputType === 'insertText') {
        e.preventDefault();
        return;
      }
      if (t.dataset.neg === '1' && e.inputType && e.inputType.indexOf('delete') === 0) delete t.dataset.neg;
    });
    wrap.addEventListener('focusout', function (e) {
      var t = e.target;
      if (t && t.classList && t.classList.contains('crit-weight')) delete t.dataset.neg;
    });
    wrap.addEventListener('input', function (e) {
      var t = e.target;
      if (!t || !t.classList) return;
      dirty = true;
      if (t.classList.contains('crit-weight')) {
        if (typeof t.valueAsNumber === 'number' && t.valueAsNumber < 0) t.value = '';
        else {
          var cleaned = cleanWeightStr(t.value);
          if (t.value !== cleaned) t.value = cleaned;
        }
      }
      if (t.closest && t.closest('#rankRows')) updateRankTotal();
      if (t.tagName === 'TEXTAREA' || t.type === 'text') refreshCount(t);
      if (t.id === 'hard') updateHardWarn();
      var n = stepNum(t);
      if (n && attempted[n]) validateStep(n, false);
      persist();
    });
    wrap.addEventListener('change', function (e) {
      var t = e.target;
      if (!t || !t.classList) return;
      dirty = true;
      if (t.id === 'dept') syncDept();
      if (t.classList.contains('crit-weight')) {
        if (typeof t.valueAsNumber === 'number' && t.valueAsNumber < 0) t.value = '';
        else {
          var cleanedW = cleanWeightStr(t.value);
          if (t.value !== cleanedW) t.value = cleanedW;
        }
        updateRankTotal();
      }
      if (t.type === 'checkbox' || t.type === 'radio') {
        syncChoice(t);
        syncOther(t);
        if (t.name === 'countries') {
          syncCompare(true);
          if (t.value === 'Other') {
            if (t.checked) setTimeout(function () { cpSearchInput().focus(); }, 0);
            else { cpSearchInput().value = ''; cpClose(); }
          }
        }
      }
      if (t.id === 'hard') updateHardWarn();
      var n = stepNum(t);
      if (n && attempted[n]) validateStep(n, false);
      persist();
    });
    function holdForNewCompare(prevCount) {
      if (!(prevCount < 2 && countryCount() >= 2)) return false;
      syncCompare();
      var box = compareBox();
      if (box) {
        requestAnimationFrame(function () {
          try { box.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
          catch (e) { box.scrollIntoView(true); }
        });
      }
      return true;
    }
    function followNav(a) {
      var n = stepNum(a);
      var search = n === 2 ? cpSearchInput() : null;
      var pending = !!(search && search.value.trim());
      var prevCount = n === 2 ? countryCount() : 0;
      commitPendingCountry();
      if (n === 2 && pending && holdForNewCompare(prevCount)) return;
      attempted[n] = true;
      if (validateStep(n, true)) return;
      location.hash = a.getAttribute('href');
    }
    document.querySelectorAll('.nav .right > a.btn:not(.backreview)').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        followNav(a);
      });
    });
    document.querySelectorAll('a.backreview').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        followNav(a);
      });
    });
    document.getElementById('submitBtn').addEventListener('click', submitForm);
    document.getElementById('retryBtn').addEventListener('click', submitForm);
    document.getElementById('review').addEventListener('click', function (e) {
      var a = e.target.closest ? e.target.closest('a') : null;
      if (a && a.closest('.rev-head')) fromReview = true;
    });
    document.querySelectorAll('[data-add]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var max = btn.dataset.max ? +btn.dataset.max : 0;
        addTextRow(btn.dataset.add, max, btn);
        persist();
      });
    });
    document.getElementById('addRank').addEventListener('click', addRankRow);
    document.getElementById('rankRows').addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.rankx');
      if (!b) return;
      var row = b.closest('.rankrow');
      if (row) removeRankRow(row);
    });
    document.getElementById('qrows').addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.rowx');
      if (!b) return;
      var row = b.closest('.row');
      if (row) removeRow(row);
    });
    function confirmClear(e) {
      if (e) e.preventDefault();
      var msg = curLang === 'th' ? 'ล้างคำตอบทั้งหมด?' : 'Clear all your answers?';
      if (!window.confirm(msg)) return;
      hideDraftNote();
      dirty = false;
      try { localStorage.removeItem(DRAFT_KEY); } catch (err) {}
      fromReview = false;
      resetForm();
      if (location.hash && location.hash !== '#step1') location.hash = '#step1';
      else route();
    }
    document.getElementById('clearAnswers').addEventListener('click', confirmClear);
    document.getElementById('draftFresh').addEventListener('click', confirmClear);
    document.getElementById('draftDismiss').addEventListener('click', hideDraftNote);
    document.getElementById('trackLink').addEventListener('click', function () {
      if (receipt && receipt.ticket) document.getElementById('ticketSearch').value = receipt.ticket;
    });
    document.getElementById('statusLink').addEventListener('click', function () {
      if (this.getAttribute('href') === '#status') document.getElementById('ticketSearch').value = '';
    });
    document.getElementById('ticketSearch').addEventListener('input', renderStatus);
    document.getElementById('sortSel').addEventListener('change', renderStatus);
    document.getElementById('statusRetry').addEventListener('click', loadStatus);
    document.querySelector('#done a[href="#step1"]').addEventListener('click', function () {
      submittedLock = true;
      setWarnVisible(document.getElementById('doneHardWarn'), false);
    });
  }

  function init() {
    var routed = false;
    var orig = route;
    route = function () { routed = true; orig(); };
    bind();
    setHardMin();
    try { localStorage.removeItem(DRAFT_LEGACY); } catch (eLegacy) {}
    receipt = loadReceipt();
    var saved = loadDraft();
    suppress = true;
    loadCachedSheetOptions();
    syncDept();
    syncCompare(true);
    if (saved) {
      applyData(saved.data);
      if (isFormStep(saved.step)) lastFormStep = saved.step;
      if (draftHasAnswers(saved.data)) draftNoteOn = true;
    }
    if ((saved && saved.lang === 'th') || (!saved && receipt && receipt.lang === 'th')) setLang('th');
    window.addEventListener('hashchange', route);
    if ((!location.hash || location.hash === '#') && saved && isFormStep(saved.step) && saved.step !== 'step1') {
      location.hash = '#' + saved.step;
    }
    refreshRows('qrows');
    refreshRankRows();
    suppress = false;
    nameBareInputs();
    wireLimits(document);
    updateHardWarn();
    if (!routed) route();
    if (draftNoteOn) placeDraftNote();
    fetchSheetOptions();
  }

  init();
})();
