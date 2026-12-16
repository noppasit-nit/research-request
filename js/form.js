/* Research request form. Payload keys match the Apps Script KEYS list. */
(function () {
  'use strict';

  var ENDPOINT = 'https://script.google.com/macros/s/AKfycbwnpILCDo8-P3nRT8WPioyXnZK76BrFCCQH3gaWwCpAvIFs0drzrjP1tbn32sV9l1gDZg/exec';
  var DRAFT_KEY = 'maleeResearchDraft';
  var RECEIPT_KEY = 'maleeResearchReceipt';
  var SCREENS = ['step1', 'step2', 'step3', 'step4', 'step5', 'step6', 'step7', 'step8', 'done', 'status'];

  var MSG = {
    fill: { en: 'Please fill this in', th: 'กรุณากรอกข้อมูลนี้' },
    choose: { en: 'Please choose one', th: 'กรุณาเลือก 1 ข้อ' },
    chooseAny: { en: 'Please choose at least one', th: 'กรุณาเลือกอย่างน้อย 1 ข้อ' },
    country: { en: 'Add at least one country', th: 'กรุณาเลือกอย่างน้อย 1 ประเทศ' },
    email: { en: 'Enter a valid email address', th: 'กรุณากรอกอีเมลให้ถูกต้อง' },
    date: { en: 'Please choose a date', th: 'กรุณาเลือกวันที่' },
    future: { en: 'The hard deadline must be in the future', th: 'กำหนดส่งต้องเป็นวันในอนาคต' },
    beforeHard: { en: 'This date must be on or before the hard deadline', th: 'วันที่นี้ต้องไม่เกินกำหนดส่งที่ช้าที่สุด' },
    question: { en: 'Add at least one question', th: 'กรุณาเพิ่มคำถามอย่างน้อย 1 ข้อ' },
    criterion: { en: 'Add at least one criterion', th: 'กรุณาเพิ่มเกณฑ์อย่างน้อย 1 ข้อ' },
    critName: { en: 'Please name this criterion', th: 'กรุณาระบุชื่อเกณฑ์' },
    deptOther: { en: 'Please type your department', th: 'กรุณาระบุแผนก' },
    range: { en: 'Enter both dates, with From on or before To', th: 'กรุณาระบุทั้งสองวัน โดยวันเริ่มต้องไม่เกินวันสิ้นสุด' },
    notPast: { en: 'This date can’t be before today', th: 'วันที่นี้ต้องไม่ก่อนวันนี้' },
    emailReview: { en: 'Not a valid email', th: 'อีเมลไม่ถูกต้อง' },
    afterHard: { en: 'Preferred date is after the hard deadline', th: 'วันที่ต้องการอยู่หลังกำหนดส่งที่ช้าที่สุด' }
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
  var lastFormStep = 'step1';
  var attempted = {};
  var focusOnRoute = null;
  var receipt = null;
  var statusRows = [];
  var statusLoaded = false;
  var statusToken = 0;
  var requestId = '';
  var weightBad = false;
  var draftNoteOn = false;
  var routedStep = '';
  var DRAFT_MS = 7 * 24 * 60 * 60 * 1000;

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
  function validEmail(v) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  }

  function syncChoice(input) {
    if (input.type === 'radio') {
      document.querySelectorAll('input[name="' + input.name + '"]').forEach(function (o) {
        var lab = o.closest('.chip, .card, .pcard, .seg label');
        if (lab) lab.classList.toggle('sel', o.checked);
      });
    } else {
      var lab2 = input.closest('.chip, .card, .pcard');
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
  function syncRecency() {
    var custom = false;
    document.querySelectorAll('input[name="recency"]').forEach(function (i) {
      if (i.checked && i.value === 'Custom') custom = true;
    });
    document.getElementById('customDates').style.display = custom ? 'flex' : 'none';
  }
  function syncRank() {
    var yes = radioValue('rank_score') === 'yes';
    var reveal = document.getElementById('rankReveal');
    reveal.style.display = yes ? '' : 'none';
    if (yes) reveal.setAttribute('aria-required', 'true');
    else reveal.removeAttribute('aria-required');
  }
  function syncProduct(t) {
    if (t && t.name === 'product') {
      if (t.value === 'Not a specific product' && t.checked) {
        document.querySelectorAll('input[name="product"]').forEach(function (i) {
          if (i !== t && i.checked) {
            i.checked = false;
            syncChoice(i);
          }
        });
      } else if (t.checked && t.closest && t.closest('.pcard')) {
        var ns = document.querySelector('input[name="product"][value="Not a specific product"]');
        if (ns && ns.checked) {
          ns.checked = false;
          syncChoice(ns);
        }
      }
    }
    syncCat(true);
  }
  function syncCat(clearIfHidden) {
    var any = document.querySelector('#step3 [data-multi-cards] input:checked');
    var box = document.getElementById('catQ');
    box.style.display = any ? '' : 'none';
    if (!any && clearIfHidden) {
      box.querySelectorAll('input[type="checkbox"]').forEach(function (c) {
        c.checked = false;
        syncChoice(c);
      });
      box.querySelectorAll('.chip-other-field').forEach(function (f) {
        f.classList.remove('show');
        var i = f.querySelector('input');
        if (i) i.value = '';
      });
    }
  }
  function syncDept() {
    var other = document.getElementById('dept').value === 'Other';
    document.getElementById('deptOtherField').classList.toggle('show', other);
  }

  /* step 4: countries -> compare question and source languages */
  var COUNTRY_LANGS = {
    'Thailand': ['Thai'], 'Vietnam': ['Vietnamese'], 'Philippines': ['Filipino'],
    'Indonesia': ['Indonesian'], 'Malaysia': ['Malay'], 'Singapore': ['English'],
    'Myanmar': ['Burmese'], 'Cambodia': ['Khmer'], 'Laos': ['Lao'], 'China': ['Chinese'],
    'Japan': ['Japanese'], 'South Korea': ['Korean'], 'Middle East': ['Arabic'], 'USA': ['English']
  };
  var LANG_LABELS = {
    'English': ['English', 'อังกฤษ'], 'Thai': ['Thai', 'ไทย'], 'Vietnamese': ['Vietnamese', 'เวียดนาม'],
    'Filipino': ['Filipino', 'ฟิลิปีโน'], 'Indonesian': ['Indonesian', 'อินโดนีเซีย'], 'Malay': ['Malay', 'มลายู'],
    'Chinese': ['Chinese', 'จีน'], 'Burmese': ['Burmese', 'พม่า'], 'Khmer': ['Khmer', 'เขมร'],
    'Lao': ['Lao', 'ลาว'], 'Japanese': ['Japanese', 'ญี่ปุ่น'], 'Korean': ['Korean', 'เกาหลี'], 'Arabic': ['Arabic', 'อาหรับ']
  };
  var BASE_LANGS = ['English', 'Thai', 'Vietnamese'];
  var langAuto = {};     /* language -> true if it is ticked only because a country added it */
  var langCountry = {};  /* language -> true if its chip was added by a country (not a base chip) */
  var langOffered = {};  /* language -> true if it was shown as an unticked 'offered' second language */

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
  function langInput(lang) {
    var found = null;
    document.querySelectorAll('#langChips input[name="sources_languages"]').forEach(function (i) {
      if (i.value === lang) found = i;
    });
    return found;
  }
  function ensureLangChip(lang) {
    var i = langInput(lang);
    if (i) return i;
    var chipsEl = document.getElementById('langChips');
    var lab = document.createElement('label');
    lab.className = 'chip';
    lab.setAttribute('data-country-lang', lang);
    var pair = LANG_LABELS[lang] || [lang, CC.langTh[lang] || lang];
    lab.innerHTML = '<input class="sr" type="checkbox" name="sources_languages"><span></span>';
    lab.querySelector('input').value = lang;
    var span = lab.querySelector('span');
    span.dataset.en = pair[0];
    span.dataset.th = pair[1];
    span.textContent = pair[curLang === 'th' ? 1 : 0];
    var other = document.getElementById('langOtherChip');
    if (other) chipsEl.insertBefore(lab, other);
    else chipsEl.appendChild(lab);
    langCountry[lang] = true;
    return lab.querySelector('input');
  }
  function neededLangs() {
    /* top languages: auto-ticked */
    var need = {};
    checks('countries').forEach(function (c) {
      (COUNTRY_LANGS[c] || []).forEach(function (l) { need[l] = true; });
    });
    extras.forEach(function (x) {
      var e = x.c && BYCODE[x.c];
      if (e && e[4].length) need[e[4][0]] = true;
    });
    return need;
  }
  function offeredLangs() {
    /* second languages of searched countries: chip shown, left unticked.
       Nothing offered when English is the top or the second language. */
    var off = {};
    var top = neededLangs();
    extras.forEach(function (x) {
      var e = x.c && BYCODE[x.c];
      if (!e || e[4].length < 2) return;
      if (e[4][0] === 'English' || e[4][1] === 'English') return;
      if (!top[e[4][1]]) off[e[4][1]] = true;
    });
    return off;
  }
  function dropCountryChip(lang) {
    var i = langInput(lang);
    if (!i || BASE_LANGS.indexOf(lang) >= 0) { delete langCountry[lang]; return; }
    var lab = i.closest('.chip');
    if (lab && lab.parentNode) lab.parentNode.removeChild(lab);
    delete langCountry[lang];
  }
  function onCountryChange() {
    var need = neededLangs();
    var off = offeredLangs();
    Object.keys(need).forEach(function (l) {
      var i = ensureLangChip(l);
      if (!i.checked) {
        i.checked = true;
        syncChoice(i);
        langAuto[l] = true;
      }
      delete langOffered[l];
    });
    Object.keys(off).forEach(function (l) {
      var had = !!langInput(l);
      var i = ensureLangChip(l);
      /* offer only a chip that was not there before, or that is already an untouched offer */
      if (!i.checked && (!had || langOffered[l])) langOffered[l] = true;
    });
    var all = {};
    Object.keys(langAuto).forEach(function (l) { all[l] = true; });
    Object.keys(langCountry).forEach(function (l) { all[l] = true; });
    Object.keys(langOffered).forEach(function (l) { all[l] = true; });
    Object.keys(all).forEach(function (l) {
      if (need[l]) return;
      var i = langInput(l);
      if (off[l]) {
        /* still offered by another country: an auto tick that lost its top country goes back to unticked */
        if (langAuto[l] && i) { i.checked = false; syncChoice(i); langOffered[l] = true; }
        delete langAuto[l];
        return;
      }
      if (langAuto[l] && i) {
        i.checked = false;
        syncChoice(i);
      }
      delete langAuto[l];
      delete langOffered[l];
      if (langCountry[l] && !(i && i.checked)) dropCountryChip(l);
    });
    syncCompare(true);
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
  function cpLive(msg) { var l = document.getElementById('ctyLive'); if (l) l.textContent = msg; }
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
    cpLive(typed ? '' : (curLang === 'th' ? 'พบ ' + cpItems.length + ' ประเทศ' : cpItems.length + (cpItems.length === 1 ? ' country found' : ' countries found')));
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
    onCountryChange();
    dirty = true;
    if (attempted[4]) validateStep(4, false);
    persist();
  }
  function cpPick(i) {
    var it = cpItems[i];
    if (!it) return;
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
      msgEn = it.e.en + ' added';
      msgTh = 'เพิ่ม ' + it.e.th + ' แล้ว';
    } else {
      if (!extras.some(function (x) { return x.c === it.e.c; })) extras.push({ c: it.e.c });
      msgEn = it.e.en + ' added';
      msgTh = 'เพิ่ม ' + it.e.th + ' แล้ว';
      renderExtras();
    }
    var inp2 = cpSearchInput();
    inp2.value = '';
    cpClose();
    afterCountryEdit();
    cpLive(curLang === 'th' ? msgTh : msgEn);
    inp2.focus();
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

  function onLangChange(t) {
    if (t.name !== 'sources_languages') return;
    delete langAuto[t.value];
    if (t.checked) delete langOffered[t.value]; /* ticked by hand: stays */
    if (!t.checked && langCountry[t.value] && !neededLangs()[t.value]) {
      if (offeredLangs()[t.value]) langOffered[t.value] = true;
      else dropCountryChip(t.value);
    }
  }

  function showTab(id) {
    var known = false;
    document.querySelectorAll('.ptabs button').forEach(function (x) {
      if (x.dataset.ptab === id) known = true;
    });
    if (!known) id = 'fj';
    document.querySelectorAll('.ptabs button').forEach(function (x) {
      var on = x.dataset.ptab === id;
      x.classList.toggle('on', on);
      x.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    document.querySelectorAll('[data-pgrid]').forEach(function (g) {
      g.classList.toggle('hidden', g.dataset.pgrid !== id);
    });
  }

  function critTotal() {
    var t = 0;
    document.querySelectorAll('#crows .weight').forEach(function (i) {
      var v = parseInt(i.value, 10);
      if (!isNaN(v)) t += v;
    });
    return t;
  }
  function namedCriteria() {
    var n = 0;
    document.querySelectorAll('#crows .crit').forEach(function (r) {
      var name = r.querySelector('input');
      if (name && name.value.trim()) n++;
    });
    return n;
  }
  function unnamedWeight() {
    var found = null;
    document.querySelectorAll('#crows .crit').forEach(function (r) {
      if (found) return;
      var ins = r.querySelectorAll('input');
      if (ins[0] && ins[1] && !ins[0].value.trim() && String(ins[1].value).trim()) found = ins[0];
    });
    return found;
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
    if (name === 'product_category' && document.getElementById('catQ').style.display === 'none') return null;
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
  function customRangeBad() {
    if (radioValue('recency') !== 'Custom') return false;
    var from = document.getElementById('recFrom').value;
    var to = document.getElementById('recTo').value;
    return !from || !to || from > to;
  }
  function isFormStep(s) {
    return /^step[1-8]$/.test(s || '');
  }
  function ensureRequestId() {
    if (!requestId) {
      requestId = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : ('r' + Date.now().toString(36) + Math.random().toString(36).slice(2));
    }
    return requestId;
  }
  function langOtherChecked() {
    var chip = document.getElementById('langOtherChip');
    if (!chip) return false;
    var i = chip.querySelector('input');
    return !!(i && i.checked);
  }
  function draftHasAnswers(d) {
    if (!d) return false;
    if (d.name || d.email || d.dept || d.dept_other || d.topic || d.decision || d.consumer || d.comp || d.nums || d.links || d.liked || d.hard) return true;
    if (d.research_type || d.purpose || d.format || d.length || d.report_language || d.recency || d.compare || d.rank) return true;
    function filled(list) {
      return Array.isArray(list) && list.some(function (x) { return String(x || '').trim(); });
    }
    if (filled(d.questions) || filled(d.options) || filled(d.used_by) || filled(d.product) || filled(d.product_category) || filled(d.countries) || filled(d.cover) || filled(d.countries_extra)) return true;
    if (Array.isArray(d.criteria) && d.criteria.some(function (c) { return c && ((c.name && String(c.name).trim()) || (c.weight && String(c.weight).trim())); })) return true;
    var langs = Array.isArray(d.sources_languages) ? d.sources_languages.filter(function (l) { return l && l !== 'Other'; }) : null;
    if (langs && (langs.length !== 1 || langs[0] !== 'English')) return true;
    if (d.sources_languages_added && String(d.sources_languages_other || '').trim()) return true;
    return false;
  }
  function updateTotal() {
    var e = document.getElementById('critTotal');
    if (!e) return;
    var t = critTotal();
    if (t === 100) weightBad = false;
    var th = curLang === 'th';
    var text;
    if (t === 100) text = th ? 'รวม 100 / 100' : 'Total 100 / 100';
    else if (t < 100) text = th ? ('รวม ' + t + ' / 100 · เพิ่มอีก ' + (100 - t)) : ('Total ' + t + ' / 100 · add ' + (100 - t));
    else text = th ? ('รวม ' + t + ' / 100 · ลดลง ' + (t - 100)) : ('Total ' + t + ' / 100 · remove ' + (t - 100));
    e.className = 'total' + (t === 100 ? ' ok' : (weightBad ? ' bad' : ''));
    e.textContent = text;
    var bar = document.getElementById('critBar');
    if (bar && bar.firstElementChild) {
      bar.firstElementChild.style.width = Math.min(t, 100) + '%';
      bar.setAttribute('aria-valuenow', String(Math.min(t, 100)));
      bar.setAttribute('aria-valuetext', text);
    }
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
        return id && !/Err$/.test(id) && id !== 'critTotal';
      });
      if (parts.length) el.setAttribute('aria-describedby', parts.join(' '));
      else el.removeAttribute('aria-describedby');
    });
  }
  function firstFocus(root) {
    return root ? root.querySelector('input, select, textarea') : null;
  }
  function firstEmptyCrit() {
    var rows = document.querySelectorAll('#crows .crit');
    for (var i = 0; i < rows.length; i++) {
      var name = rows[i].querySelector('input');
      if (name && !name.value.trim()) return name;
    }
    return document.querySelector('#crows input');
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
      if (!radioValue('research_type')) bad(document.getElementById('typeCards'), 'typeErr', MSG.choose);
      else flagOther('research_type', 'typeErr');
      if (!radioValue('purpose')) bad(document.getElementById('purposeCards'), 'purposeErr', MSG.choose);
      else flagOther('purpose', 'purposeErr');
      var anyQ = false;
      document.querySelectorAll('#qrows input').forEach(function (i) { if (i.value.trim()) anyQ = true; });
      if (!anyQ) bad(document.getElementById('qrows'), 'questionsErr', MSG.question);
      if (!val('decision')) bad(q('decision'), 'decisionErr', MSG.fill);
    } else if (n === 3) {
      flagOther('product_category', 'catErr');
    } else if (n === 4) {
      if (countriesMissing()) bad(document.getElementById('countries'), 'ctyErr', MSG.country);
      if (!document.querySelector('#coverChips input:checked')) bad(document.getElementById('coverChips'), 'coverErr', MSG.chooseAny);
      else flagOther('cover', 'coverErr');
      flagOther('sources_languages', 'langErr');
      if (!radioValue('recency')) bad(document.getElementById('recency'), 'recencyErr', MSG.choose);
      else if (customRangeBad()) {
        var fromEl = document.getElementById('recFrom');
        var toEl = document.getElementById('recTo');
        var focusDate = !fromEl.value ? fromEl : toEl;
        bad(document.getElementById('recency'), 'recencyErr', MSG.range, focusDate);
        [fromEl, toEl].forEach(function (el) {
          var badField = !el.value || (fromEl.value && toEl.value && fromEl.value > toEl.value);
          if (!badField) return;
          el.classList.add('invalid');
          el.setAttribute('aria-invalid', 'true');
          el.setAttribute('aria-describedby', 'recencyErr');
        });
      }
    } else if (n === 5) {
      if (radioValue('rank_score') === 'yes') {
        var reveal = document.getElementById('rankReveal');
        var nameless = unnamedWeight();
        if (nameless) bad(reveal, 'rankErr', MSG.critName, nameless);
        else if (namedCriteria() < 1) bad(reveal, 'rankErr', MSG.criterion, firstEmptyCrit());
        else if (critTotal() !== 100) {
          weightBad = true;
          updateTotal();
          var totalLine = document.getElementById('critTotal');
          if (totalLine && totalLine.scrollIntoView) {
            try { totalLine.scrollIntoView({ block: 'center' }); } catch (eScroll) {}
          }
          var weight = document.querySelector('#crows .weight');
          if (reveal) reveal.setAttribute('aria-invalid', 'true');
          if (weight) {
            weight.setAttribute('aria-invalid', 'true');
            weight.setAttribute('aria-describedby', 'critTotal');
          }
          if (!problem) problem = { focus: weight };
        }
      }
    } else if (n === 7) {
      if (!radioValue('format')) bad(document.getElementById('formatCards'), 'formatErr', MSG.choose);
      if (!radioValue('length')) bad(document.getElementById('lengthCards'), 'lengthErr', MSG.choose);
      if (!radioValue('report_language')) bad(document.getElementById('reportCards'), 'reportErr', MSG.choose);
      var liked = document.getElementById('liked').value;
      var hard = document.getElementById('hard').value;
      if (liked && liked < todayBangkok()) bad(q('preferred_date'), 'likedErr', MSG.notPast);
      else if (liked && hard && liked > hard) bad(q('preferred_date'), 'likedErr', MSG.beforeHard);
      if (!hard) bad(q('hard_deadline'), 'hardErr', MSG.date);
      else if (hard <= todayBangkok()) bad(q('hard_deadline'), 'hardErr', MSG.future);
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
    for (n = 1; n <= 7; n++) {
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

  function rowItems(box) {
    return box.querySelectorAll(box.id === 'crows' ? '.crit' : '.row');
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
  function syncOptNote() {
    var note = document.getElementById('optNote');
    if (!note) return;
    note.hidden = document.querySelectorAll('#orows .row').length < 6;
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
      if (addQ) addQ.style.display = rows.length >= 3 ? 'none' : '';
    }
    if (boxId === 'crows') {
      var addC = document.getElementById('addCrit');
      if (addC) addC.style.display = rows.length >= 5 ? 'none' : '';
      updateTotal();
    }
    if (boxId === 'orows') syncOptNote();
    persist();
  }
  function neighborRow(row, dir) {
    var sib = dir < 0 ? row.previousElementSibling : row.nextElementSibling;
    while (sib && !sib.classList.contains('row') && !sib.classList.contains('crit')) {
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
  function addCritRow() {
    var box = document.getElementById('crows');
    if (rowItems(box).length >= 5) return null;
    var r = document.createElement('div');
    r.className = 'crit';
    var phEn = 'e.g. Quality';
    var phTh = 'เช่น คุณภาพ';
    r.innerHTML = '<span class="inbox"><input type="text" maxlength="300" data-en-ph="' + phEn + '" data-th-ph="' + phTh + '" placeholder="' + (curLang === 'th' ? phTh : phEn) + '"></span><div class="pct"><input class="weight" type="text" inputmode="numeric" maxlength="3" placeholder="0–100"><span>%</span></div>';
    box.appendChild(r);
    wireLimits(r);
    refreshRows('crows');
    return r;
  }
  function addLangChip(focus) {
    if (document.getElementById('langOtherChip')) {
      document.getElementById('addLang').style.display = 'none';
      return;
    }
    var chipsEl = document.getElementById('langChips');
    var lab = document.createElement('label');
    lab.className = 'chip sel';
    lab.id = 'langOtherChip';
    lab.setAttribute('data-other', '');
    lab.innerHTML = '<input class="sr" type="checkbox" name="sources_languages" value="Other" checked><span data-en="Other" data-th="อื่น ๆ"></span>';
    lab.querySelector('span').textContent = curLang === 'th' ? 'อื่น ๆ' : 'Other';
    chipsEl.appendChild(lab);
    var f = chipsEl.nextElementSibling;
    if (f && f.classList.contains('chip-other-field')) f.classList.add('show');
    document.getElementById('addLang').style.display = 'none';
    if (focus && f) {
      var input = f.querySelector('input');
      if (input) input.focus();
    }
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
  function setCriteria(list) {
    list = Array.isArray(list) && list.length ? list : [{ name: '', weight: '' }, { name: '', weight: '' }];
    var box = document.getElementById('crows');
    var target = Math.max(2, Math.min(5, list.length));
    while (rowItems(box).length < target) addCritRow();
    while (rowItems(box).length > target) box.removeChild(rowItems(box)[rowItems(box).length - 1]);
    var rows = rowItems(box);
    for (var i = 0; i < rows.length; i++) {
      var ins = rows[i].querySelectorAll('input');
      var item = list[i] || { name: '', weight: '' };
      ins[0].value = item.name || '';
      ins[1].value = item.weight || '';
    }
    refreshRows('crows');
  }
  function setChecks(name, values) {
    var set = {};
    (values || []).forEach(function (v) { set[v] = true; });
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
  function cardOtherValue(name, otherValue) {
    var found = '';
    document.querySelectorAll('input[name="' + name + '"]').forEach(function (i) {
      if (i.value === otherValue) {
        var inline = i.closest('.card').querySelector('input.inline');
        if (inline) found = inline.value;
      }
    });
    return found;
  }
  function setCardOther(name, otherValue, text) {
    document.querySelectorAll('input[name="' + name + '"]').forEach(function (i) {
      if (i.value === otherValue) {
        var inline = i.closest('.card').querySelector('input.inline');
        if (inline) inline.value = text || '';
      }
    });
  }

  function collect() {
    var tabBtn = document.querySelector('.ptabs button.on');
    return {
      name: document.getElementById('name').value,
      email: document.getElementById('email').value,
      dept: document.getElementById('dept').value,
      dept_other: document.getElementById('deptOther').value,
      lang_auto: Object.keys(langAuto),
      lang_country: Object.keys(langCountry),
      lang_offered: Object.keys(langOffered),
      used_by: checks('used_by'),
      used_by_other: chipOtherValue('usedChips'),
      topic: document.getElementById('topic').value,
      research_type: radioValue('research_type'),
      research_type_other: cardOtherValue('research_type', 'Something else'),
      purpose: radioValue('purpose'),
      purpose_other: cardOtherValue('purpose', 'Other'),
      questions: (function () {
        var out = [];
        document.querySelectorAll('#qrows input').forEach(function (i) { out.push(i.value); });
        return out;
      })(),
      decision: document.getElementById('decision').value,
      product: checks('product'),
      product_tab: tabBtn ? tabBtn.dataset.ptab : 'fj',
      product_category: checks('product_category'),
      product_category_other: chipOtherValue('catChips'),
      consumer: document.getElementById('consumer').value,
      countries: checks('countries'),
      countries_extra: extras.map(function (x) { return x.c ? { c: x.c } : { t: x.t }; }),
      compare: radioValue('compare_side_by_side'),
      cover: checks('cover'),
      cover_other: chipOtherValue('coverChips'),
      recency: radioValue('recency'),
      recency_from: document.getElementById('recFrom').value,
      recency_to: document.getElementById('recTo').value,
      sources_languages: checks('sources_languages').filter(function (v) { return v !== 'Other'; }),
      sources_languages_other: langOtherChecked() ? chipOtherValue('langChips') : '',
      sources_languages_added: langOtherChecked(),
      options: (function () {
        var out = [];
        document.querySelectorAll('#orows input').forEach(function (i) { out.push(i.value); });
        return out;
      })(),
      rank: radioValue('rank_score'),
      criteria: (function () {
        var out = [];
        document.querySelectorAll('#crows .crit').forEach(function (r) {
          var ins = r.querySelectorAll('input');
          out.push({ name: ins[0].value, weight: ins[1].value });
        });
        return out;
      })(),
      comp: document.getElementById('comp').value,
      nums: document.getElementById('nums').value,
      links: document.getElementById('links').value,
      format: radioValue('format'),
      length: radioValue('length'),
      report_language: radioValue('report_language'),
      liked: document.getElementById('liked').value,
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
    setRadio('research_type', d.research_type || '');
    setCardOther('research_type', 'Something else', d.research_type_other);
    setRadio('purpose', d.purpose || '');
    setCardOther('purpose', 'Other', d.purpose_other);
    setSimpleRows('qrows', d.questions, 2, 3, document.querySelector('[data-add="qrows"]'), function () {
      addTextRow('qrows', 3, document.querySelector('[data-add="qrows"]'));
    });
    document.getElementById('decision').value = d.decision || '';
    setChecks('product', d.product);
    showTab(d.product_tab);
    syncCat(false);
    setChecks('product_category', d.product_category);
    setChipOther('catChips', d.product_category_other);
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
    setChecks('cover', d.cover);
    setChipOther('coverChips', d.cover_other);
    setRadio('recency', d.recency || '');
    syncRecency();
    document.getElementById('recFrom').value = d.recency_from || '';
    document.getElementById('recTo').value = d.recency_to || '';
    langAuto = {};
    langCountry = {};
    langOffered = {};
    (d.lang_offered || []).forEach(function (l) { langOffered[l] = true; });
    (d.lang_country || []).forEach(function (l) { ensureLangChip(l); });
    document.querySelectorAll('#langChips [data-country-lang]').forEach(function (lab) {
      var l = lab.getAttribute('data-country-lang');
      if ((d.lang_country || []).indexOf(l) < 0) lab.parentNode.removeChild(lab);
    });
    if (d.sources_languages_added) addLangChip(false);
    var savedLangs = Array.isArray(d.sources_languages) ? d.sources_languages.filter(function (v) { return v && v !== 'Other'; }) : null;
    var langList = (d.sources_languages || []).concat(d.sources_languages_added ? ['Other'] : []);
    if (!savedLangs || !savedLangs.length) {
      if (langList.indexOf('English') < 0) langList.push('English');
    }
    setChecks('sources_languages', langList);
    if (langOtherChecked()) setChipOther('langChips', d.sources_languages_other);
    if (d.lang_auto == null) onCountryChange();
    else (d.lang_auto || []).forEach(function (l) { langAuto[l] = true; });
    requestId = d.request_id || '';
    setSimpleRows('orows', d.options, 2, 0, document.querySelector('[data-add="orows"]'), function () {
      addTextRow('orows', 0, document.querySelector('[data-add="orows"]'));
    });
    setRadio('rank_score', d.rank || '');
    syncRank();
    setCriteria(d.criteria);
    document.getElementById('comp').value = d.comp || '';
    document.getElementById('nums').value = d.nums || '';
    document.getElementById('links').value = d.links || '';
    setRadio('format', d.format || '');
    setRadio('length', d.length || '');
    setRadio('report_language', d.report_language || '');
    document.getElementById('liked').value = d.liked || '';
    document.getElementById('hard').value = d.hard || '';
  }

  function persist() {
    if (suppress || submittedLock) return;
    var has = false;
    try {
      var existing = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
      has = !!(existing && existing.v === 2);
    } catch (e) { return; }
    if (!dirty && !has) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({
        v: 2, savedAt: Date.now(), step: lastFormStep, lang: curLang, data: collect()
      }));
    } catch (e2) {}
  }
  function loadDraft() {
    try {
      var raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || o.v !== 2 || !o.data) return null;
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
  function resetSubmitBtn() {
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
    document.querySelectorAll('#langChips [data-country-lang]').forEach(function (lab) { lab.parentNode.removeChild(lab); });
    langAuto = {};
    langCountry = {};
    langOffered = {};
    extras = [];
    renderExtras();
    cpClose();
    syncCompare(true);
    document.querySelectorAll('.chip-other-field').forEach(function (f) { f.classList.remove('show'); });
    var langChip = document.getElementById('langOtherChip');
    if (langChip && langChip.parentNode) langChip.parentNode.removeChild(langChip);
    document.getElementById('addLang').style.display = '';
    trimRows('qrows', 2);
    trimRows('orows', 2);
    trimRows('crows', 2);
    document.querySelector('[data-add="qrows"]').style.display = '';
    document.querySelector('[data-add="orows"]').style.display = '';
    document.getElementById('addCrit').style.display = '';
    var qi = document.querySelectorAll('#qrows .row');
    for (var a = 0; a < qi.length; a++) {
      var nspan = qi[a].querySelector('.n');
      if (nspan) nspan.textContent = String(a + 1);
    }
    var oi = document.querySelectorAll('#orows .row');
    for (var b = 0; b < oi.length; b++) {
      var nspan2 = oi[b].querySelector('.n');
      if (nspan2) nspan2.textContent = String(b + 1);
    }
    showTab('fj');
    syncRecency();
    syncRank();
    syncCat(false);
    weightBad = false;
    refreshRows('qrows');
    refreshRows('orows');
    refreshRows('crows');
    var n;
    for (n = 1; n <= 8; n++) {
      clearErrors(document.getElementById('step' + n));
      attempted[n] = false;
    }
    updateTotal();
    var enChip = langInput('English');
    if (enChip) { enChip.checked = true; syncChoice(enChip); }
    resetSubmitBtn();
    suppress = false;
  }

  function foldOther(values, otherText) {
    var out = [];
    (values || []).forEach(function (v) {
      if (v === 'Other') {
        var t = (otherText || '').trim();
        out.push(t ? 'Other: ' + t : 'Other');
      } else out.push(v);
    });
    return out;
  }
  function singleFold(value, flag, otherText) {
    if (!value) return '';
    if (value === flag) {
      var t = (otherText || '').trim();
      return t ? value + ': ' + t : value;
    }
    return value;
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
    var catOn = document.getElementById('catQ').style.display !== 'none';
    var rec = d.recency || '';
    if (d.recency === 'Custom') {
      var from = d.recency_from || '';
      var to = d.recency_to || '';
      rec = (from || to) ? ('Custom: ' + (from || '…') + ' – ' + (to || '…')) : 'Custom';
    }
    var rank;
    if (d.rank === 'no') rank = 'No';
    else if (d.rank === 'yes') {
      rank = [];
      (d.criteria || []).forEach(function (c) {
        var name = (c.name || '').trim();
        var w = String(c.weight || '').trim();
        if (!name && w === '') return;
        var item = { criterion: name };
        if (w !== '') item.weight = Number(w);
        rank.push(item);
      });
    } else rank = '';
    var langs = (d.sources_languages || []).slice();
    var extra = (d.sources_languages_other || '').trim();
    if (d.sources_languages_added && extra) langs.push(extra);
    return {
      name: (d.name || '').trim(),
      work_email: (d.email || '').trim(),
      department: d.dept === 'Other' ? (d.dept_other || '').trim() : (d.dept || ''),
      used_by: foldOther(d.used_by, d.used_by_other),
      topic: (d.topic || '').trim(),
      research_type: singleFold(d.research_type, 'Something else', d.research_type_other),
      purpose: singleFold(d.purpose, 'Other', d.purpose_other),
      questions: nonEmpty(d.questions),
      decision: (d.decision || '').trim(),
      product: d.product || [],
      product_category: catOn ? foldOther(d.product_category, d.product_category_other) : [],
      target_consumer: (d.consumer || '').trim(),
      countries: (function () {
        var out = [];
        (d.countries || []).forEach(function (v) { if (v !== 'Other') out.push(v); });
        (d.countries_extra || []).forEach(function (x) {
          if (x.c) out.push(BYCODE[x.c] ? BYCODE[x.c][1] : x.c);
          else if (String(x.t || '').trim()) out.push('Other: ' + String(x.t).trim());
        });
        return out;
      })(),
      compare_side_by_side: compareBox().style.display === 'none' ? '' : d.compare === 'yes' ? 'Yes' : d.compare === 'no' ? 'No' : '',
      cover: foldOther(d.cover, d.cover_other),
      recency: rec,
      sources_languages: langs,
      options: nonEmpty(d.options),
      ranking_criteria: rank,
      competitors: (d.comp || '').trim(),
      numbers_needed: (d.nums || '').trim(),
      useful_data: (d.links || '').trim(),
      format: d.format || '',
      length: d.length || '',
      report_language: d.report_language || '',
      preferred_date: d.liked || '',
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
    btn.dataset.en = 'Sending…';
    btn.dataset.th = 'กำลังส่ง…';
    btn.textContent = curLang === 'th' ? 'กำลังส่ง…' : 'Sending…';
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
        if (i && i.value.trim()) t += ': ' + i.value.trim();
      }
      out.push(t);
    });
    return out.join(', ');
  }
  function cardVal(k) {
    var c = qe(k).querySelector('[data-single] .card.sel, [role="radiogroup"] .card.sel');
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
  function critVals() {
    if (radioValue('rank_score') !== 'yes') return null;
    var out = [];
    document.querySelectorAll('#crows .crit').forEach(function (r) {
      var ins = r.querySelectorAll('input');
      var t = ins[0].value.trim();
      var n = ins[1].value.trim();
      if (t || n) out.push((t || '—') + (n ? ' ' + n + '%' : ''));
    });
    return out;
  }
  function recencyVal() {
    var c = qe('recency').querySelector('.card.sel');
    if (!c) return '';
    var t = c.querySelector('.t').textContent.trim();
    if (c.hasAttribute('data-custom')) {
      if (customRangeBad()) return '';
      var d = document.querySelectorAll('#customDates input');
      var a = fmtIso(d[0].value);
      var b = fmtIso(d[1].value);
      if (a || b) t += ': ' + (a || '…') + ' – ' + (b || '…');
    }
    return t;
  }
  function productVal() {
    var out = [];
    document.querySelectorAll('#step3 .pcard.sel .nm').forEach(function (n) { out.push(n.textContent.trim()); });
    document.querySelectorAll('#step3 [data-multi-cards] .card.sel .t').forEach(function (n) { out.push(n.textContent.trim()); });
    return out.join(', ');
  }
  function deptVal() {
    var d = document.getElementById('dept');
    if (!d.value) return '';
    if (d.value === 'Other') {
      return val('deptOther');
    }
    return d.options[d.selectedIndex].textContent.trim();
  }
  function totalMsg(tot) {
    return curLang === 'th' ? 'รวมต้องเท่ากับ 100 (ตอนนี้ ' + tot + ')' : 'Total must be 100 (now ' + tot + ')';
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
      ['research_type', 1, function () { return cardVal('research_type'); }],
      ['purpose', 1, function () { return cardVal('purpose'); }],
      ['questions', 1, function () { return listVals('#qrows input'); }],
      ['decision', 1, function () { return val('decision'); }]
    ] },
    { step: 3, rows: [
      ['product', 0, productVal],
      ['product_category', 0, function () { return document.getElementById('catQ').style.display === 'none' ? null : chipVals('product_category'); }],
      ['target_consumer', 0, function () { return val('consumer'); }]
    ] },
    { step: 4, rows: [
      ['countries', 1, countriesVal],
      ['compare_side_by_side', 0, function () { return compareBox().style.display === 'none' ? null : segVal('compare_side_by_side'); }],
      ['cover', 1, function () { return chipVals('cover'); }],
      ['recency', 1, recencyVal],
      ['sources_languages', 0, function () { return chipVals('sources_languages'); }]
    ] },
    { step: 5, rows: [
      ['options', 0, function () { return listVals('#orows input'); }],
      ['rank_score', 0, function () { return segVal('rank_score'); }],
      ['ranking_criteria', 0, critVals],
      ['competitors', 0, function () { return val('comp'); }],
      ['numbers_needed', 0, function () { return val('nums'); }]
    ] },
    { step: 6, rows: [
      ['useful_data', 0, function () { return val('links'); }]
    ] },
    { step: 7, rows: [
      ['format', 1, function () { return cardVal('format'); }],
      ['length', 1, function () { return cardVal('length'); }],
      ['report_language', 1, function () { return cardVal('report_language'); }],
      ['preferred_date', 0, function () { return fmtIso(val('liked')); }],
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
        var forceMiss = r[0] === 'ranking_criteria' && radioValue('rank_score') === 'yes' && namedCriteria() === 0;
        var liked = document.getElementById('liked').value;
        var hard = document.getElementById('hard').value;
        if (forceMiss || (r[1] && empty)) miss++;
        else if (r[0] === 'ranking_criteria' && Array.isArray(v) && v.length && (critTotal() !== 100 || unnamedWeight())) miss++;
        else if (r[0] === 'department' && document.getElementById('dept').value === 'Other' && !val('deptOther')) miss++;
        else if (incompleteOther(r[0])) miss++;
        else if (r[0] === 'work_email' && !validEmail(val('email'))) fix++;
        else if (r[0] === 'preferred_date' && liked && liked < todayBangkok()) miss++;
        else if (r[0] === 'preferred_date' && liked && hard && liked > hard) fix++;
        else if (r[0] === 'hard_deadline' && !empty && hard <= todayBangkok()) miss++;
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
        var forceMiss = r[0] === 'ranking_criteria' && radioValue('rank_score') === 'yes' && namedCriteria() === 0;
        if (forceMiss) {
          value.className = 'v miss';
          value.textContent = TXT.miss[curLang];
          var tot0 = critTotal();
          if (tot0 !== 100) value.appendChild(el('div', 'miss', totalMsg(tot0)));
        } else if (empty) {
          var kind = r[1] ? 'miss' : 'na';
          value.className = 'v ' + kind;
          value.textContent = TXT[kind][curLang];
        } else if (Array.isArray(v)) {
          v.forEach(function (line) { value.appendChild(el('div', '', line)); });
          if (r[0] === 'ranking_criteria' && critTotal() !== 100) value.appendChild(el('div', 'miss', totalMsg(critTotal())));
          if (r[0] === 'ranking_criteria' && unnamedWeight()) value.appendChild(el('div', 'miss', MSG.critName[curLang]));
        } else value.textContent = v;
        if (incompleteOther(r[0])) value.appendChild(el('div', 'miss', MSG.fill[curLang]));
        if (r[0] === 'work_email' && v && !validEmail(String(v).trim())) {
          value.appendChild(el('div', 'miss', MSG.emailReview[curLang]));
        }
        if (r[0] === 'preferred_date' && document.getElementById('liked').value && document.getElementById('liked').value < todayBangkok()) {
          value.appendChild(el('div', 'miss', MSG.notPast[curLang]));
        } else if (r[0] === 'preferred_date') {
          var hardVal = document.getElementById('hard').value;
          var likedVal = document.getElementById('liked').value;
          if (likedVal && hardVal && likedVal > hardVal) value.appendChild(el('div', 'miss', MSG.afterHard[curLang]));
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
      if (node.classList.contains('rowx')) node.title = text;
    });
    document.querySelectorAll('.pcard').forEach(function (c) {
      var img = c.querySelector('img');
      var nm = c.querySelector('.nm');
      if (img && nm) img.alt = nm.textContent.trim();
    });
    if (cpList() && !cpList().hidden) cpRender();
    renderStatus();
    updateTotal();
    buildReview();
    buildDone();
    dirty = true;
    if (!suppress && !submittedLock) persist();
  }

  function route() {
    var raw = (location.hash || '#step1').replace('#', '');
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
    if (h === 'step8' || h === 'done' || st === 'status') fromReview = false;
    document.body.classList.toggle('from-review', fromReview && /^step[1-7]$/.test(h));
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
    if (h === 'step8') buildReview();
    updateTotal();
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
    var anchor = step.querySelector('.q') || step.querySelector('#review') || step.querySelector('.nav');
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
    document.querySelectorAll('#orows .row input[type="text"]').forEach(function (el, i) {
      label(el, 'Option ' + (i + 1), 'ตัวเลือกที่ ' + (i + 1));
    });
    document.querySelectorAll('#crows .crit').forEach(function (row, i) {
      label(row.querySelector('input:not(.weight)'), 'Criterion ' + (i + 1), 'เกณฑ์ที่ ' + (i + 1));
      label(row.querySelector('.weight'), 'Importance ' + (i + 1), 'ความสำคัญที่ ' + (i + 1));
    });
  }
  function countNode(el) {
    if (!el || el.name === 'website' || el.classList.contains('weight')) return null;
    if (el.id === 'ctySearch') {
      var box = el.closest('.cp-box');
      var next = box && box.nextElementSibling;
      return next && next.classList.contains('count') ? next : null;
    }
    if (el.closest && el.closest('.crit')) return el.closest('.crit').querySelector(':scope > .count');
    var wrap = el.closest && el.closest('.inbox');
    var sib = wrap ? wrap.nextElementSibling : el.nextElementSibling;
    return sib && sib.classList.contains('count') ? sib : null;
  }
  function placeCount(el, node) {
    if (el.id === 'ctySearch') el.closest('.cp-box').insertAdjacentElement('afterend', node);
    else if (el.closest && el.closest('.crit')) el.closest('.crit').appendChild(node);
    else if (el.closest && el.closest('.inbox')) el.closest('.inbox').insertAdjacentElement('afterend', node);
    else el.insertAdjacentElement('afterend', node);
  }
  function textLimit(el) {
    if (!el || el.name === 'website' || el.classList.contains('weight')) return 0;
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
    var howToggle = document.getElementById('howToggle');
    howToggle.addEventListener('click', function () {
      var open = document.getElementById('how').classList.toggle('open');
      howToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      howToggle.dataset.en = open ? 'Hide steps' : 'See all steps';
      howToggle.dataset.th = open ? 'ซ่อนขั้นตอน' : 'ดูขั้นตอนทั้งหมด';
      howToggle.textContent = howToggle.dataset[curLang];
    });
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
    wrap.addEventListener('input', function (e) {
      var t = e.target;
      if (!t || !t.classList) return;
      dirty = true;
      if (t.classList.contains('weight')) {
        var v = String(t.value).replace(/\D/g, '').slice(0, 3);
        if (v !== '' && +v > 100) v = '100';
        if (t.value !== v) t.value = v;
        updateTotal();
      }
      if (t.tagName === 'TEXTAREA' || t.type === 'text') refreshCount(t);
      var n = stepNum(t);
      if (n && attempted[n]) validateStep(n, false);
      persist();
    });
    wrap.addEventListener('change', function (e) {
      var t = e.target;
      if (!t || !t.classList) return;
      dirty = true;
      if (t.id === 'dept') syncDept();
      if (t.type === 'checkbox' || t.type === 'radio') {
        syncChoice(t);
        syncOther(t);
        if (t.name === 'recency') syncRecency();
        if (t.name === 'rank_score') syncRank();
        if (t.name === 'product') syncProduct(t);
        if (t.name === 'countries') {
          onCountryChange();
          if (t.value === 'Other') {
            if (t.checked) setTimeout(function () { cpSearchInput().focus(); }, 0);
            else { cpSearchInput().value = ''; cpClose(); }
          }
        }
        if (t.name === 'sources_languages') onLangChange(t);
      }
      var n = stepNum(t);
      if (n && attempted[n]) validateStep(n, false);
      persist();
    });
    document.querySelectorAll('.nav .right > a.btn:not(.backreview)').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        var n = stepNum(a);
        attempted[n] = true;
        if (validateStep(n, true)) return;
        location.hash = a.getAttribute('href');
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
    document.getElementById('addCrit').addEventListener('click', function () {
      addCritRow();
      persist();
    });
    ['qrows', 'orows', 'crows'].forEach(function (id) {
      document.getElementById(id).addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('.rowx');
        if (!b) return;
        var row = b.closest('.row, .crit');
        if (row) removeRow(row);
      });
    });
    document.getElementById('addLang').addEventListener('click', function () {
      addLangChip(true);
      persist();
    });
    var tabs = document.querySelectorAll('.ptabs button');
    tabs.forEach(function (b, i) {
      b.addEventListener('click', function () {
        showTab(b.dataset.ptab);
        persist();
      });
      b.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        var n = e.key === 'ArrowRight' ? i + 1 : i - 1;
        if (n < 0) n = tabs.length - 1;
        if (n >= tabs.length) n = 0;
        showTab(tabs[n].dataset.ptab);
        tabs[n].focus();
        persist();
      });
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
    });
  }

  function init() {
    var routed = false;
    var orig = route;
    route = function () { routed = true; orig(); };
    bind();
    receipt = loadReceipt();
    var saved = loadDraft();
    suppress = true;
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
    refreshRows('orows');
    refreshRows('crows');
    suppress = false;
    nameBareInputs();
    wireLimits(document);
    if (!routed) route();
    if (draftNoteOn) placeDraftNote();
  }

  init();
})();
