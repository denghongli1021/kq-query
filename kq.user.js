// ==UserScript==
// @name         K中 作業小考查詢
// @namespace    k-center
// @version      3.0.12
// @description  米豆奶右下角加「K中查詢」按鈕：查詢 K中到班學生的作業、小考與老師規定，含行政模式（只讀取，不修改米豆奶）
// @match        https://wenyanwen.mido-9.com/*
// @updateURL    https://raw.githubusercontent.com/denghongli1021/kq-query/main/kq.user.js
// @downloadURL  https://raw.githubusercontent.com/denghongli1021/kq-query/main/kq.user.js
// @grant        none
// ==/UserScript==
var KQ_OPEN = function () {
(function () {
  'use strict';
  if (!/mido-9\.com/.test(location.host)) { alert('請在米豆奶系統頁面（已登入）使用'); return; }
  var KQV = '16'; var old = document.getElementById('kq-root'); if (old && old.getAttribute('data-v') === KQV) { old.style.display = 'flex'; return; } if (old) old.remove();

  // ---------- helpers ----------
  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var deco = document.createElement('textarea');
  function decode(h) { deco.innerHTML = String(h || '').replace(/<[^>]+>/g, ''); return deco.value.replace(/\r/g, '').trim(); }
  function post(url, data) {
    var body = new URLSearchParams();
    (function add(prefix, v) {
      if (Array.isArray(v)) v.forEach(function (x, i) { add(prefix + '[' + i + ']', x); });
      else if (v && typeof v === 'object') Object.keys(v).forEach(function (k) { add(prefix ? prefix + '[' + k + ']' : k, v[k]); });
      else body.append(prefix, v == null ? '' : v);
    })('', data);
    return fetch(url, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest' }, body: body }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }
  var SUBJ = ['數學', '自然', '理化', '物理', '化學', '生物', '英文', '國文', '社會', '作文'];
  function subjectOf(cls) {
    for (var i = 0; i < SUBJ.length; i++) if (cls.indexOf(SUBJ[i]) >= 0) return SUBJ[i];
    if (/數/.test(cls)) return '數學';
    return '其他';
  }
  function gradeOf(cls) { var m = cls.match(/(國[一二三]|高[一二三]|小[一二三四五六]|中\/?高年級)/); if (m) return m[1]; if (/國中/.test(cls)) return '國中'; if (/國小|小[五六]/.test(cls)) return '國小'; return '個指/其他'; }
  function yes(v) { return /^是/.test(v || ''); }
  function none(v) { return !v || /^(無|沒有|暫無|no|none|-|－|x|X|\/)$/i.test(v.trim()); }

  function parseRow(r) {
    var cont = r[10] || {};
    var html = (cont.filter || cont.display || '') + '';
    var f = {};
    html.split(/<br\s*\/?>/i).forEach(function (seg) {
      var m = seg.match(/<b>\s*([^<]*?)\s*[:：]?\s*<\/b>([\s\S]*)/i);
      if (m) f[m[1].replace(/[:：]\s*$/, '').trim()] = decode(m[2]);
    });
    var files = [];
    String(cont.display || '').replace(/<a[^>]+href="(\/metronic\/showfile\/[^"]+)"[^>]*>([^<]*)<\/a>/g, function (_, h, n) { files.push({ href: h, name: decode(n) }); });
    function pick(test) { var k = Object.keys(f).filter(test)[0]; return k ? f[k] : ''; }
    var hwText = pick(function (k) { return /作業/.test(k) && !/是否|老師|檢討/.test(k); });
    var qzText = pick(function (k) { return /課前|K中|k中/.test(k) && /小考/.test(k); }) || pick(function (k) { return /小考/.test(k) && /範圍|內容/.test(k); });
    var qzNext = pick(function (k) { return /下次課堂小考/.test(k); });
    var hwFlag = pick(function (k) { return /今日是否有作業/.test(k); });
    var qzFlag = pick(function (k) { return /今日是否有小考/.test(k); });
    var hasHw = hwFlag ? yes(hwFlag) : !none(hwText);
    var hasQz = qzFlag ? yes(qzFlag) : !none(qzText);
    var hwDone = yes(f['作業是否寫完成']), hwRev = yes(f['作業是否檢討完成']);
    var qzDone = yes(f['小考是否寫完成']), qzRev = yes(f['小考是否檢討完成']);
    var cls = decode(r[7]);
    var hsHw = /^高/.test(gradeOf(cls));
    var hwTrack = '作業是否寫完成' in f && !hsHw, qzTrack = '小考是否寫完成' in f;
    return {
      status: decode(r[1]), date: decode(r[5]), teacher: decode(r[6]), cls: cls, student: decode(r[9]),
      subject: subjectOf(cls), grade: gradeOf(cls), progress: pick(function (k) { return /進度/.test(k); }),
      hwText: hwText, qzText: qzText, hasHw: hasHw, hasQz: hasQz,
      hwDone: hwDone, hwRev: hwRev, hwT: f['作業檢討老師'] || '', qzDone: qzDone, qzRev: qzRev, qzT: f['小考檢討老師'] || '',
      note: f['備註'] || '', files: files, replyHtml: r[11] || '', score: f['小考成績'] || '', qzNext: qzNext,
      hwTrack: hwTrack, qzTrack: qzTrack,
      hsHw: hsHw, hwPending: hasHw && hwTrack && !(hwDone && hwRev), qzPending: hasQz && qzTrack && !(qzDone && qzRev)
    };
  }

  var DOC_GZ = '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';
  function openDoc(anchor) {
    var w = window.open('about:blank', '_blank');
    var bin = Uint8Array.from(atob(DOC_GZ), function (c) { return c.charCodeAt(0); });
    new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).text().then(function (h) {
      var u = URL.createObjectURL(new Blob([h], { type: 'text/html;charset=utf-8' })) + (anchor ? '#' + encodeURIComponent(anchor) : '');
      if (w) w.location.href = u; else location.href = u;
    });
  }
  var GENERAL = ['所有高中課程的作業，K中一律不處理', '作業檢討完才能小考（老師另有交代除外）', '所有答案印 A4；考卷、校用卷印 B4', '老師指定上課檢討的作業／小考，檢討老師登記「上課老師」', '小考 1 小時內；自行檢討每 10 分鐘看一次，超過 20 分鐘直接幫忙檢討；單次解題 15～20 分鐘'];
  // lv: 國中 / 高中 / 個指 / '' (全部班級)
  var RULES = [
    { k: ['世平'], r: [['', '作業、小考訂正：給學生答案，請學生把正確答案謄寫到考卷上（老師上課檢討）'], ['國中', '國三國文：作業自行上課處理；小考批改＋學生謄上答案即可'], ['', '有小考時，全班考完後把考卷＋詳解放到老師座位上']] },
    { k: ['柏勳', '陳勳'], r: [['', '作業小考來 K中批改檢討'], ['', '講義作業要在講義上登記答對率（算「格子數」，不算題數），也登記在米豆奶備註欄'], ['', '所有訂正一律用紅筆；計算過程不要塗掉，訂正寫在空白處'], ['', '作業進度超前小考的話，可以先考小考'], ['', '只寫答案沒過程、錯題沒紅筆訂正 → 通報 K中行政老師／柏勳老師'], ['', '自編考卷與答案印 A3、每張 2 頁、雙面']] },
    { k: ['柏言'], r: [['國中', '作業小考來 K中批改檢討（作業答案在櫃子最上方資料夾）'], ['個指', '作業小考來 K中批改檢討'], ['高中', '作業小考自行上課處理（考卷印 A4）']] },
    { k: ['世東'], r: [['', '作業自行上課處理；小考來 K中批改檢討'], ['高中', '小考檢討可給詳解參考；考卷印 A4']] },
    { k: ['卓思良', '小卓'], r: [['國中', '作業小考來 K中批改檢討（作業答案在櫃子最上方資料夾）'], ['高中', '作業小考自行上課處理（有小考則印 A4）']] },
    { k: ['湘妮'], r: [['', '小考：給學生答案，請學生謄寫正確答案（老師上課檢討）'], ['國中', '作業自行上課處理；國三複習班學生自行決定，基本上不會到 K中']] },
    { k: ['金浩'], r: [['', '一題一題批改：對的打勾、錯的寫答案（老師會跳題出）'], ['', '訂正請學生用條列式把算式寫清楚（雲端有範例）'], ['', '考卷檢討完要在考卷上寫檢討老師姓名'], ['', '曙光專班、國一數學：週三老師統一輔導解題；國二數學以週三輔導為主；國三數學來 K中批改檢討']] },
    { k: ['怡君'], r: [['', '嚴格按老師答案批改（大小寫、句子要完全一致），不幫忙寫正確答案：漏字畫插入符號、拼錯圈起來打叉、選擇題也不寫答案'], ['', '作業、小考：批改＋學生謄上答案，老師上課檢討（考卷印 A4）']] },
    { k: ['國勝'], r: [['', '作業自行上課處理（老師另有交代除外）；小考寫完即可，課堂上由老師批改、檢討']] },
    { k: ['鈞宇'], r: [['', '作業自行上課處理；小考在 K中考、批改即可，老師上課檢討']] },
    { k: ['馬立', '治宇'], r: [['', '作業自行上課處理；小考來 K中批改檢討（考卷印 A4）'], ['', '小考：可以檢討的題目 K中先檢討；無法檢討的題目請學生標註起來，上課問老師']] },
    { k: ['門翰'], r: [['', '作業小考來 K中批改檢討，作業、小考盡量同一天完成']] },
    { k: ['建惟'], r: [['', '作業小考來 K中批改檢討（作業由 K中列印給學生）'], ['', '寫錯先打一個 X，訂正第二次還錯再加一個 X']] },
    { k: ['韋翔'], r: [['國中', '作業小考來 K中批改檢討（作業答案在櫃子最上方資料夾）'], ['個指', '作業小考自行上課處理']] },
    { k: ['皓琦'], r: [['', '張毓婕數學個指：作業小考來 K中批改檢討；其餘班級自行上課處理']] },
    { k: ['昀譱'], r: [['', '作業小考自行上課處理（老師另有交代除外）']] },
    { k: ['家偉', '駿瑋', '立皓', '宇柔', '延靜', '侃璇', '芳宜', '子昕', 'Iris', '瑋珊', '灝禹'], r: [['', '作業小考自行上課處理（老師另有交代除外）']] }
  ];
  function levelOf(cls) { return /\[個\]|個指/.test(cls) ? '個指' : /^(\d+)?高|高[一二三]/.test(cls) ? '高中' : '國中'; }
  function rulesFor(teacher, cls) {
    var tn = (teacher || '').replace(/\s/g, ''), lv = levelOf(cls), out = [];
    RULES.forEach(function (g) {
      if (g.k.some(function (k) { return tn.indexOf(k) >= 0 || cls.indexOf(k) >= 0; }))
        g.r.forEach(function (x) { if (!x[0] || x[0] === lv) out.push(x[1]); });
    });
    return out;
  }

  // ---------- UI ----------
  var css = '#kq-root{position:fixed;inset:0;z-index:2147483000;background:#f6f7f9;display:flex;flex-direction:column;font:14px/1.5 "Microsoft JhengHei","PingFang TC",sans-serif;color:#1f2328}' +
    '#kq-root *{box-sizing:border-box}#kq-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 14px;background:#fff;border-bottom:1px solid #d0d7de}' +
    '#kq-bar h1{font-size:16px;margin:0 8px 0 0}#kq-bar label{display:flex;align-items:center;gap:4px;font-size:13px;color:#57606a}' +
    '#kq-bar input,#kq-bar select{height:30px;border:1px solid #d0d7de;border-radius:6px;padding:0 6px;font:inherit;background:#fff}' +
    '#kq-bar button{height:30px;border:1px solid #d0d7de;border-radius:6px;padding:0 10px;background:#f6f8fa;cursor:pointer;font:inherit}' +
    '#kq-bar button.pri{background:#1f6feb;border-color:#1f6feb;color:#fff}.kq-quick button{height:26px!important;padding:0 8px!important;font-size:12px!important}' +
    '#kq-sum{padding:8px 14px;color:#57606a;font-size:13px;line-height:1.8}#kq-sum b{color:#1f2328}' +
    '#kq-main{flex:1;overflow:auto;padding:0 14px 24px}' +
    '.kq-grp{background:#fff;border:1px solid #d0d7de;border-radius:8px;margin:10px 0;overflow:hidden}' +
    '.kq-grp>h2{margin:0;font-size:15px;padding:8px 12px;background:#f6f8fa;border-bottom:1px solid #d0d7de;display:flex;gap:10px;align-items:center;cursor:pointer}' +
    '.kq-grp table{width:100%;border-collapse:collapse}.kq-grp th,.kq-grp td{padding:6px 10px;border-top:1px solid #eaeef2;vertical-align:top;text-align:left}' +
    '.kq-grp th{font-size:12px;color:#57606a;font-weight:600;background:#fafbfc;border-top:0}' +
    '.kq-pre{white-space:pre-wrap;max-width:420px}.kq-b{display:inline-block;font-size:11px;padding:0 6px;border-radius:10px;margin:1px 2px 1px 0;white-space:nowrap}' +
    '.kq-ok{background:#dafbe1;color:#1a7f37}.kq-no{background:#ffebe9;color:#cf222e}.kq-mid{background:#fff8c5;color:#9a6700}.kq-na{background:#eaeef2;color:#57606a}' +
    '.kq-muted{color:#8c959f;font-size:12px}.kq-files a{display:block;font-size:12px;color:#0969da}#kq-close{margin-left:auto}' +
    '.kq-mode{display:inline-flex;border:1px solid #1f6feb;border-radius:8px;overflow:hidden;margin-right:6px}#kq-bar .kq-mode button{border:0;border-radius:0;height:30px;background:#fff;color:#1f6feb;font-weight:600;padding:0 14px}#kq-bar .kq-mode button.on{background:#1f6feb;color:#fff}' +
    '.kq-atabs{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}.kq-atabs button{border:1px solid #d0d7de;background:#fff;border-radius:16px;padding:4px 12px;cursor:pointer;font:inherit;font-size:13px}.kq-atabs button.on{background:#1f2328;color:#fff;border-color:#1f2328}' +
    '.kq-arow{margin:6px 0 8px;display:flex;flex-wrap:wrap;gap:6px;align-items:center}.kq-arow input[type=date]{height:28px;border:1px solid #d0d7de;border-radius:6px;padding:0 6px}.kq-arow button{height:28px;border:1px solid #d0d7de;border-radius:6px;background:#f6f8fa;cursor:pointer}' +
    '.kq-at{width:100%;border-collapse:collapse;background:#fff;border:1px solid #d0d7de;border-radius:8px;overflow:hidden}.kq-at th,.kq-at td{padding:6px 10px;border-top:1px solid #eaeef2;text-align:left;vertical-align:top}.kq-at th{background:#f6f8fa;font-size:12px;color:#57606a}' +
    '.kq-ti{background:#fff;border:1px solid #d0d7de;border-radius:8px;padding:8px 12px;margin:6px 0}.kq-th{display:flex;gap:8px;align-items:flex-start}.kq-tt{cursor:pointer;flex:1}.kq-tt:hover{color:#0969da}.kq-tw{color:#8c959f;font-size:12px}.kq-ti.ok .kq-tt{color:#8c959f;text-decoration:line-through}.kq-todo input{margin-top:4px;cursor:pointer}.kq-td{margin:6px 0 2px 24px;padding:6px 10px;background:#f6f8fa;border-radius:6px;font-size:13px}.kq-td ul{margin:0;padding-left:18px}.kq-td li{margin:2px 0}.kq-tdoc{display:inline-block;margin-top:4px;font-size:12px;color:#0969da;cursor:pointer}.kq-go{margin-left:auto;white-space:nowrap;color:#0969da;cursor:pointer;font-size:13px}' +
    '.kq-copy{font-size:12px;font-weight:400;color:#0969da;cursor:pointer;margin-left:8px}' +
    '.kq-clamp{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.kq-more{display:inline-block;margin-top:2px;font-size:12px;color:#0969da;cursor:pointer;user-select:none}.kq-more:hover{text-decoration:underline}' +
    '#kq-bar #kq-doc{border-color:#1a7f37;background:#dafbe1;color:#1a7f37}' +
    '.kq-rules{background:#fffbea;border:1px solid #e9d38a;border-radius:8px;margin:10px 0;padding:10px 14px}.kq-rules h3{margin:0 0 6px;font-size:15px}.kq-rules .c{margin-top:6px;font-weight:600}.kq-rules ul{margin:2px 0 0 0;padding-left:20px}.kq-rules li{margin:1px 0}' +
    '#kq-tip{position:fixed;display:none;z-index:2147483001;max-width:520px;max-height:70vh;overflow:hidden;background:#fff;border:1px solid #d0d7de;border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.18);padding:8px 10px;font-size:13px;pointer-events:none}.kq-tip-h{font-weight:600;margin-bottom:4px}.kq-tip-r{border-top:1px solid #eaeef2;padding:4px 0;white-space:pre-wrap}' +
    '.kq-sort{cursor:pointer;white-space:nowrap;color:#0969da!important;user-select:none}.kq-sort:hover{background:#eef4ff!important}.kq-dir tbody tr{cursor:pointer}.kq-dir tbody tr:hover{background:#f6f8fa}.kq-dir a{color:#0969da;font-weight:600;text-decoration:none;font-size:15px}.kq-s{display:inline-block;font-size:12px;padding:1px 8px;border-radius:10px;margin:1px 4px 1px 0;background:#ddf4ff;color:#0550ae}' +
    '#kq-msg{padding:40px;text-align:center;color:#57606a}@media (max-width:700px){.kq-pre{max-width:220px}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var today = new Date(), from = new Date(); from.setDate(from.getDate() - 30);
  var root = document.createElement('div'); root.id = 'kq-root'; root.setAttribute('data-v', KQV);
  root.innerHTML =
    '<div id="kq-bar"><h1>K中 作業小考查詢 <span style="font-size:11px;color:#8c959f;font-weight:400">v3.0.12</span></h1>' +
    '<span class="kq-mode"><button data-m="jie" class="on">解題</button><button data-m="admin">行政</button></span>' +
    '<label>起<input type="date" id="kq-s" value="' + ymd(from) + '"></label>' +
    '<label>迄<input type="date" id="kq-e" value="' + ymd(today) + '"></label>' +
    '<span class="kq-quick"><button data-d="7">近7天</button> <button data-d="14">近14天</button> <button data-d="30">近1個月</button></span>' +
    '<button class="pri" id="kq-load">載入</button>' +
    '<span id="kq-jiectl" style="display:contents">' +
    '<label>到班<select id="kq-vis"><option value="today" selected>今天有到K中</option><option value="range">期間內有到K中</option></select></label>' +
    '<label>狀態<select id="kq-st"><option value="pend">未完成</option><option value="hw">作業未完成</option><option value="qz">小考未完成</option><option value="done">已完成</option><option value="k">K中要處理的全部</option><option value="all">全部</option></select></label>' +
    '<label>科目<select id="kq-sub"><option value="">全部</option></select></label>' +
    '<label>年級<select id="kq-gr"><option value="">全部</option></select></label>' +
    '<label>班級<select id="kq-cls"><option value="">全部</option></select></label>' +
    '<label>老師<select id="kq-t"><option value="">全部</option></select></label>' +
    '<label>學生<input id="kq-stu" placeholder="姓名關鍵字" size="8"></label>' +
    '<label>分組<select id="kq-grp"><option value="student">依學生</option><option value="cls">依班級</option><option value="date">依日期</option></select></label>' +
    '<button id="kq-doc">📘 看詳細規定</button>' +
    '<button id="kq-back" style="display:none">← 回目錄</button><button id="kq-all">看全部明細</button><button id="kq-print">🖨 印登記表</button><button id="kq-csv">匯出 CSV</button></span><button id="kq-close">關閉 ✕</button></div>' +
    '<div id="kq-tip"></div><div id="kq-sum"></div><div id="kq-main"><div id="kq-msg">選好日期後按「載入」。只列出在 K書中心「登入記錄」裡有到班的學生。只讀取資料，不會修改米豆奶。</div></div>';
  document.body.appendChild(root);
  var $ = function (id) { return document.getElementById(id); };
  var DATA = [], VIEW = [], ALL = [], VIS = {}, VIS_TODAY = {}, MODE = 'dir', SEL = null, ORD = 'desc', PRINT_NAMES = [], FLT = {}, RAWALL = [];

  root.querySelectorAll('.kq-quick button').forEach(function (b) {
    b.onclick = function () { var d = new Date(); d.setDate(d.getDate() - (+b.dataset.d)); $('kq-s').value = ymd(d); $('kq-e').value = ymd(new Date()); load(); };
  });
  $('kq-close').onclick = function () { root.style.display = 'none'; };
  $('kq-load').onclick = load;
  ['kq-vis', 'kq-st', 'kq-sub', 'kq-gr', 'kq-cls', 'kq-t', 'kq-grp'].forEach(function (id) { $(id).onchange = render; });
  $('kq-stu').oninput = render;
  $('kq-csv').onclick = exportCsv;
  $('kq-print').onclick = printForm;
  root.querySelectorAll('.kq-mode button').forEach(function (b) { b.onclick = function () { setApp(b.getAttribute('data-m')); }; });
  $('kq-doc').onclick = function () { openDoc(''); };
  $('kq-main').addEventListener('click', function (e) {
    if (e.target.classList && e.target.classList.contains('kq-more')) {
      var nd = e.target.previousElementSibling, open = nd.classList.toggle('kq-clamp');
      e.target.textContent = open ? 'more ▾' : 'less ▴'; return;
    } if (e.target.classList && e.target.classList.contains('kq-doclink')) { e.stopPropagation(); openDoc('各班老師特殊要求'); } });
  $('kq-back').onclick = function () { MODE = 'dir'; SEL = null; render(); };
  $('kq-all').onclick = function () { MODE = 'detail'; SEL = null; render(); };

  function fillSel(id, vals) {
    var s = $(id), cur = s.value;
    s.innerHTML = '<option value="">全部</option>' + vals.map(function (v) { return '<option>' + esc(v) + '</option>'; }).join('');
    if (vals.indexOf(cur) >= 0) s.value = cur;
  }
  function uniq(k) { var o = {}; ALL.forEach(function (d) { if (d[k]) o[d[k]] = 1; }); return Object.keys(o).sort(); }

  function load() {
    var s = $('kq-s').value, e = $('kq-e').value;
    if (!s || !e || s > e) { alert('日期區間有誤'); return; }
    $('kq-main').innerHTML = '<div id="kq-msg">讀取中…</div>';
    var td = ymd(new Date());
    function logins(a, b) {
      return post('/yii/battle/battle-login-all', { other: { template: 'attendances', start_time: a, end_time: b } }).then(function (rows) {
        var m = {};
        rows.forEach(function (r) {
          var n = decode(r[1]); if (!n) return;
          (m[n] = m[n] || []).push({ tin: decode(r[2]), tout: decode(r[3]), cost: decode(r[4]) });
        });
        return m;
      });
    }
    var visP = Promise.all([logins(s, e), logins(td, td)]);
    var cwP = post('/yii/coursework/coursework-log-ship', { start: s, end: e }).then(function (ship) {
      var done = 0, out = [], i = 0, total = ship.length;
      if (!total) return [];
      return new Promise(function (res, rej) {
        function next() {
          if (i >= total) return;
          var chunk = ship[i++];
          post('/yii/coursework/coursework-log', { other: {}, datas: chunk }).then(function (rows) {
            out = out.concat(rows); done++;
            $('kq-msg') && ($('kq-msg').textContent = '讀取中… ' + done + '/' + total);
            if (done === total) res(out); else next();
          }).catch(rej);
        }
        next(); next(); next();
      });
    });
    Promise.all([cwP, visP, loadAdminExtra()]).then(function (res) {
      var rows = res[0]; VIS = res[1][0]; VIS_TODAY = res[1][1];
      RAWALL = rows.map(parseRow).filter(function (d) { return d.student && !/^測試/.test(d.cls); });
      ALL = RAWALL.filter(function (d) { return VIS[d.student] || VIS_TODAY[d.student]; });
      fillSel('kq-sub', uniq('subject')); fillSel('kq-gr', uniq('grade')); fillSel('kq-cls', uniq('cls')); fillSel('kq-t', uniq('teacher'));
      if (APP === 'admin') renderAdmin(); else render();
    }).catch(function (err) {
      $('kq-main').innerHTML = '<div id="kq-msg">讀取失敗：' + esc(err.message) + '<br>請確認仍在登入狀態，重新整理米豆奶後再試。</div>';
    });
  }

  function badge(ok, txt) { return '<span class="kq-b ' + (ok === true ? 'kq-ok' : ok === false ? 'kq-no' : ok === 'mid' ? 'kq-mid' : 'kq-na') + '">' + esc(txt) + '</span>'; }
  function stateBadges(has, track, done, rev, t) {
    if (!has) return badge(null, '無');
    if (!track) return badge(null, '不需在K中處理');
    if (done && rev) return badge(true, '檢討完成') + (t && t !== '未選擇' ? '<span class="kq-muted">' + esc(t) + '</span>' : '');
    if (done) return badge('mid', '已寫完・未檢討');
    return badge(false, '未完成');
  }

  function render() {
    if (APP === 'admin') { renderAdmin(); return; }
    var visSet = $('kq-vis').value === 'today' ? VIS_TODAY : VIS;
    DATA = ALL.filter(function (d) { return visSet[d.student]; });
    (function () {
      var sb = $('kq-sub').value, g0 = $('kq-gr').value, o1 = {}, o2 = {};
      ALL.forEach(function (d) { if ((!sb || d.subject === sb) && (!g0 || d.grade === g0)) { o1[d.cls] = 1; o2[d.teacher] = 1; } });
      fillSel('kq-cls', Object.keys(o1).sort()); fillSel('kq-t', Object.keys(o2).sort());
    })();
    var stv = $('kq-st').value, sub = $('kq-sub').value, gr = $('kq-gr').value, cls = $('kq-cls').value, t = $('kq-t').value, q = $('kq-stu').value.trim();
    VIEW = DATA.filter(function (d) {
      if (sub && d.subject !== sub) return false;
      if (gr && d.grade !== gr) return false;
      if (cls && d.cls !== cls) return false;
      if (t && d.teacher !== t) return false;
      if (q && d.student.indexOf(q) < 0) return false;
      if (SEL && d.student !== SEL) return false;
      if (stv === 'pend') return d.hwPending || d.qzPending;
      if (stv === 'hw') return d.hwPending;
      if (stv === 'qz') return d.qzPending;
      if (stv === 'done') return ((d.hasHw && d.hwTrack) || (d.hasQz && d.qzTrack)) && !d.hwPending && !d.qzPending;
      if (stv === 'k') return (d.hasHw && d.hwTrack) || (d.hasQz && d.qzTrack);
      return true;
    }).sort(function (a, b) { var o = ORD === 'asc' ? 1 : -1; return a.date < b.date ? -o : a.date > b.date ? o : a.student.localeCompare(b.student, 'zh-Hant'); });

    var stuSet = {}, hwP = 0, qzP = 0;
    VIEW.forEach(function (d) { stuSet[d.student] = 1; if (d.hwPending) hwP++; if (d.qzPending) qzP++; });
    var noRec = Object.keys(visSet).filter(function (n) { return !ALL.some(function (d) { return d.student === n; }); });
    $('kq-sum').innerHTML = '到班學生 <b>' + Object.keys(visSet).length + '</b> 人' + (noRec.length ? '（無聯絡簿紀錄：' + esc(noRec.join('、')) + '）' : '') + '<br>期間 <b>' + esc($('kq-s').value) + ' ～ ' + esc($('kq-e').value) + '</b>　符合 <b>' + VIEW.length + '</b> 筆（共 ' + DATA.length + ' 筆）　學生 <b>' + Object.keys(stuSet).length + '</b> 人　作業未完成 <b>' + hwP + '</b>　小考未完成 <b>' + qzP + '</b>';

    $('kq-back').style.display = MODE === 'dir' ? 'none' : '';
    $('kq-all').style.display = MODE === 'dir' ? '' : 'none';
    if (MODE === 'dir') { renderDir(visSet, sub, gr, cls, t, q); return; }
    var gk = SEL ? 'student' : $('kq-grp').value, groups = {}, order = [];
    VIEW.forEach(function (d) {
      var k = gk === 'student' ? d.student : gk === 'cls' ? d.cls : d.date;
      if (!groups[k]) { groups[k] = []; order.push(k); }
      groups[k].push(d);
    });
    if (gk !== 'date') order.sort(function (a, b) { return a.localeCompare(b, 'zh-Hant'); });
    FLT = { sub: sub, gr: gr, cls: cls, t: t };
    PRINT_NAMES = SEL ? [SEL] : Object.keys(VIEW.reduce(function (o, d) { o[d.student] = 1; return o; }, {}));
    var showStu = gk !== 'student', showCls = gk !== 'cls';
    var rulesBox = '';
    if (SEL) {
      var seen = {}, cl = [];
      DATA.forEach(function (d) { if (d.student === SEL && !seen[d.cls] && (!sub || d.subject === sub) && (!gr || d.grade === gr) && (!cls || d.cls === cls) && (!t || d.teacher === t)) { seen[d.cls] = 1; cl.push(d); } });
      rulesBox = '<div class="kq-rules"><h3>上課注意事項（' + esc(SEL) + '）<a class="kq-doclink" style="font-size:12px;font-weight:400;margin-left:8px;color:#0969da;cursor:pointer">看各班老師特殊要求 →</a></h3>' +
        '<div class="kq-muted">通則：' + esc(GENERAL.join('；')) + '</div>' +
        cl.map(function (d) { var rs = rulesFor(d.teacher, d.cls); return '<div class="c">' + esc(d.cls) + '<span class="kq-muted">（' + esc(d.teacher) + '）</span></div>' + (rs.length ? '<ul>' + rs.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '<div class="kq-muted">沒有特別規定，依通則處理</div>'); }).join('') + '</div>';
    }
    if (!order.length) { $('kq-main').innerHTML = rulesBox + '<div id="kq-msg">沒有符合條件的項目（可把「狀態」改成「全部」）</div>'; return; }
    $('kq-main').innerHTML = rulesBox + order.map(function (k) {
      var rows = groups[k];
      var p = rows.filter(function (d) { return d.hwPending || d.qzPending; }).length;
      var vinfo = '';
      if (gk === 'student') {
        var tv = VIS_TODAY[k], v = VIS[k] || [];
        vinfo = tv ? '<span class="kq-b kq-ok">今天 ' + esc(tv.map(function (x) { return x.tin.slice(11, 16) + '–' + (x.tout ? x.tout.slice(11, 16) : '在班'); }).join('、')) + '</span>' : '';
        vinfo += '<span class="kq-muted">期間到班 ' + v.length + ' 次' + (v.length ? '・最近 ' + esc(v.map(function (x) { return x.tin; }).sort().pop().slice(5, 16)) : '') + '</span>';
      }
      return '<div class="kq-grp"><h2>' + esc(k) + ' ' + vinfo + ' <span class="kq-muted">' + rows.length + ' 筆' + (p ? '・未完成 ' + p : '') + '</span></h2><table><thead><tr><th class="kq-sort" title="點一下切換排序">上課日' + (ORD === 'asc' ? ' ▲' : ' ▼') + '<div class="kq-muted">' + (ORD === 'asc' ? '舊→新' : '新→舊') + '</div></th>' +
        (showStu ? '<th>學生</th>' : '') + (showCls ? '<th>班級／老師</th>' : '') +
        '<th>作業</th><th>小考範圍</th><th>備註</th><th>檔案</th></tr></thead><tbody>' +
        rows.map(function (d) {
          return '<tr><td>' + esc(d.date.slice(5)) + '</td>' +
            (showStu ? '<td>' + esc(d.student) + '</td>' : '') +
            (showCls ? '<td>' + esc(d.cls) + '<div class="kq-muted">' + esc(d.teacher) + '・' + esc(d.subject) + '</div></td>' : '') +
            '<td><div>' + (d.hsHw && d.hasHw ? badge(null, '高中作業 K中不處理') : stateBadges(d.hasHw, d.hwTrack, d.hwDone, d.hwRev, d.hwT)) + '</div><div class="kq-pre">' + esc(d.hwText) + '</div></td>' +
            '<td><div>' + stateBadges(d.hasQz, d.qzTrack, d.qzDone, d.qzRev, d.qzT) + '</div><div class="kq-pre">' + esc(d.qzText) + '</div>' + (d.score ? '<div class="kq-muted">成績：' + esc(d.score) + '</div>' : '') + (d.qzNext && d.qzNext !== d.qzText ? '<div class="kq-muted">下次課堂小考：' + esc(d.qzNext) + '</div>' : '') + '</td>' +
            '<td>' + (d.note.length > 60 || (d.note.match(/\n/g) || []).length > 2 ? '<div class="kq-pre kq-clamp">' + esc(d.note) + '</div><a class="kq-more">more ▾</a>' : '<div class="kq-pre">' + esc(d.note) + '</div>') + '</td>' +
            '<td class="kq-files">' + d.files.map(function (f) { return '<a target="_blank" href="' + esc(f.href) + '">' + esc(f.name) + '</a>'; }).join('') + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }).join('');
    $('kq-main').querySelectorAll('.kq-sort').forEach(function (th) { th.onclick = function () { ORD = ORD === 'asc' ? 'desc' : 'asc'; render(); }; });
    $('kq-main').querySelectorAll('.kq-grp>h2').forEach(function (h) { h.onclick = function () { var tb = h.nextElementSibling; tb.style.display = tb.style.display === 'none' ? '' : 'none'; }; });
  }

  function visText(n) {
    var tv = VIS_TODAY[n];
    return tv ? '<span class="kq-b kq-ok">今天 ' + esc(tv.map(function (x) { return x.tin.slice(11, 16) + '–' + (x.tout ? x.tout.slice(11, 16) : '在班'); }).join('、')) + '</span>' : '';
  }
  function renderDir(visSet, sub, gr, cls, t, q) {
    var names = Object.keys(visSet).filter(function (n) {
      if (q && n.indexOf(q) < 0) return false;
      if (!(sub || gr || cls || t)) return true;
      return DATA.some(function (d) { return d.student === n && (!sub || d.subject === sub) && (!gr || d.grade === gr) && (!cls || d.cls === cls) && (!t || d.teacher === t); });
    });
    var info = {};
    names.forEach(function (n) {
      var recs = DATA.filter(function (d) { return d.student === n; });
      var subj = {};
      recs.forEach(function (d) { (subj[d.subject] = subj[d.subject] || {})[d.cls + '（' + d.teacher + '）'] = 1; });
      var hw = recs.filter(function (d) { return d.hwPending; }).length, qz = recs.filter(function (d) { return d.qzPending; }).length;
      var v = VIS[n] || [];
      var pend = recs.filter(function (d) { return d.hwPending || d.qzPending; }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
      info[n] = { pend: pend, subj: subj, hw: hw, qz: qz, today: !!VIS_TODAY[n], cnt: v.length, last: v.map(function (x) { return x.tin; }).sort().pop() || '' };
    });
    names.sort(function (a, b) { return (info[b].today - info[a].today) || a.localeCompare(b, 'zh-Hant'); });
    FLT = { sub: sub, gr: gr, cls: cls, t: t }; PRINT_NAMES = names.slice();
    $('kq-main').innerHTML = !names.length ? '<div id="kq-msg">沒有符合條件的學生</div>' :
      '<div class="kq-grp"><h2>學生目錄 <span class="kq-muted">' + names.length + ' 人・點姓名看明細</span></h2><table class="kq-dir"><thead><tr><th>姓名</th><th>到班</th><th>報名科目（期間內有聯絡簿的班級）</th><th>未完成</th></tr></thead><tbody>' +
      names.map(function (n) {
        var I = info[n], ks = Object.keys(I.subj).sort();
        return '<tr data-n="' + esc(n) + '"><td><a href="javascript:void(0)">' + esc(n) + '</a></td>' +
          '<td>' + visText(n) + '<div class="kq-muted">期間 ' + I.cnt + ' 次' + (I.last ? '・最近 ' + esc(I.last.slice(5, 16)) : '') + '</div></td>' +
          '<td>' + (ks.length ? ks.map(function (k) { var c = Object.keys(I.subj[k]); return '<span class="kq-s" title="' + esc(c.join('\n')) + '">' + esc(k) + (c.length > 1 ? '×' + c.length : '') + '</span>'; }).join('') +
            '<div class="kq-muted">' + esc(ks.map(function (k) { return Object.keys(I.subj[k]).join('、'); }).join('、')) + '</div>' : '<span class="kq-muted">無聯絡簿紀錄</span>') + '</td>' +
          '<td>' + (I.hw ? badge(false, '作業 ' + I.hw) : '') + (I.qz ? badge(false, '小考 ' + I.qz) : '') + (!I.hw && !I.qz ? badge(true, '無') : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    var tip = $('kq-tip');
    $('kq-main').querySelectorAll('tr[data-n]').forEach(function (tr) {
      var n = tr.getAttribute('data-n');
      tr.onclick = function () { tip.style.display = 'none'; MODE = 'detail'; SEL = n; render(); };
      tr.onmouseenter = function () {
        var P = info[n].pend;
        tip.innerHTML = '<div class="kq-tip-h">' + esc(n) + '　未完成 ' + P.length + ' 筆（新→舊）</div>' + (P.length ? P.map(function (d) {
          return '<div class="kq-tip-r"><b>' + esc(d.date.slice(5)) + '</b> ' + esc(d.cls) + '<span class="kq-muted">（' + esc(d.teacher) + '）</span>' +
            (d.hwPending ? '<div>' + stateBadges(true, true, d.hwDone, d.hwRev, '') + '作業：' + esc(d.hwText) + '</div>' : '') +
            (d.qzPending ? '<div>' + stateBadges(true, true, d.qzDone, d.qzRev, '') + '小考：' + esc(d.qzText) + '</div>' : '') + '</div>';
        }).join('') : '<div class="kq-tip-r kq-muted">沒有未完成的作業或小考</div>');
        tip.style.display = 'block';
      };
      tr.onmousemove = function (ev) {
        var w = tip.offsetWidth, h = tip.offsetHeight, x = ev.clientX + 16, y = ev.clientY + 16;
        if (x + w > innerWidth - 8) x = Math.max(8, ev.clientX - w - 16);
        if (y + h > innerHeight - 8) y = Math.max(8, innerHeight - h - 8);
        tip.style.left = x + 'px'; tip.style.top = y + 'px';
      };
      tr.onmouseleave = function () { tip.style.display = 'none'; };
    });
  }

  function printForm() {
    if (!PRINT_NAMES.length) { alert('目前沒有學生可以列印'); return; }
    var now = new Date(), F = FLT;
    var cells = [];
    PRINT_NAMES.forEach(function (n) {
      var P = DATA.filter(function (d) {
        return d.student === n && (d.hwPending || d.qzPending) && (!F.sub || d.subject === F.sub) && (!F.gr || d.grade === F.gr) && (!F.cls || d.cls === F.cls) && (!F.t || d.teacher === F.t);
      }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
      if (!P.length) cells.push({ n: n });
      P.forEach(function (d) { cells.push({ n: n, d: d }); });
    });
    while (cells.length % 4) cells.push({});
    function u(v, w) { return '<span class="u" style="min-width:' + w + 'em">' + (v ? esc(v) : '') + '</span>'; }
    function box(on) { return on ? '☑' : '□'; }
    function cell(c) {
      var d = c.d, p = d ? d.date.split('-') : null;
      var gr = d ? d.grade.replace('個指/其他', '') : '', sb = d ? d.subject.charAt(0) : '';
      var info = d ? '<div class="info">' + esc(d.cls) + '（' + esc(d.teacher) + '）' +
        (d.hwPending ? '<br>作業：' + esc(d.hwText.replace(/\n+/g, ' ')) : '') + (d.qzPending ? '<br>小考：' + esc(d.qzText.replace(/\n+/g, ' ')) : '') + '</div>' : '';
      return '<td><div class="nm"><b>學生姓名</b>' + u(c.n, 6) + '</div>' +
        '<div><b>今日欲完成</b>' + u(p ? +p[1] : '', 1.5) + '<b>月/</b>' + u(p ? +p[2] : '', 1.5) + '<b>日</b>　' + u(gr, 2) + '<b>年級</b>　' + u(sb, 1.5) + '<b>科</b>　' + box(d && d.hwPending) + '作業　　　' + box(d && d.qzPending) + '小考</div>' + info +
        '<div><b>作業</b> □先前已批改 □已批改，未檢討 □僅檢討部分</div><div class="ind">□檢討完成(老師姓名:　　　)□其他' + u('', 11) + '</div>' +
        '<div><b>小考</b> □先前已批改，分數' + u('', 2) + ' □已批改，分數' + u('', 2) + '，未檢討 □僅檢討部分</div><div class="ind">□檢討完成(老師姓名:　　　)□其他' + u('', 11) + '</div></td>';
    }
    var pages = [];
    for (var i = 0; i < cells.length; i += 4) {
      pages.push('<div class="page"><div class="hd"><b>今日日期：' + now.getFullYear() + ' 年 ' + (now.getMonth() + 1) + ' 月 ' + now.getDate() + ' 日</b><b>老師姓名：' + u('', 8) + '</b></div><h1>作業小考完成登記表</h1><table>' +
        cells.slice(i, i + 4).map(function (c) { return '<tr>' + cell(c) + '</tr>'; }).join('') + '</table>' +
        '<div class="ft">*所有科目皆需先完成作業(包含檢討)，再行考試。<br>*請依照學生完成進度實時填寫此表格，僅可勾選當日處理狀況，選項可複選。<br>*若有除選項外的狀況，請填寫在「其他」欄位，並詳細填寫狀況。</div></div>');
    }
    var html = '<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><title>作業小考完成登記表 ' + ymd(now) + '</title><style>' +
      '@page{size:A4;margin:14mm 16mm}*{box-sizing:border-box}body{font-family:"DFKai-SB","標楷體","BiauKai","Kaiti TC",serif;font-size:13.5px;color:#000;margin:0}' +
      '.page{page-break-after:always;padding-top:4mm}.page:last-child{page-break-after:auto}' +
      '.hd{display:flex;justify-content:space-between;font-size:15px;margin:0 2em}h1{font-size:20px;text-align:center;margin:8px 0 10px}' +
      'table{width:100%;border-collapse:collapse}td{border:1px solid #000;padding:8px 8px 6px;height:54mm;vertical-align:top;line-height:1.75}' +
      '.nm{font-size:15px;margin-bottom:6px}.u{display:inline-block;border-bottom:1px solid #000;text-align:center;padding:0 2px;line-height:1.2}' +
      '.ind{padding-left:1.6em}.info{font-size:11px;color:#333;line-height:1.35;margin:1px 0 3px;max-height:4.2em;overflow:hidden}' +
      '.ft{font-size:12.5px;margin-top:4px;line-height:1.6}' +
      '@media screen{body{background:#eee}.page{background:#fff;width:210mm;margin:12px auto;padding:14mm 16mm}.pb{display:block;margin:12px auto;padding:8px 24px;font-size:15px}}@media print{.pb{display:none}}' +
      '</style></head><body><button class="pb" onclick="print()">列印</button>' + pages.join('') + '</body></html>';
    var w = window.open('', '_blank');
    if (!w) { alert('瀏覽器擋住了新視窗，請允許此網站開啟彈出式視窗'); return; }
    w.document.open(); w.document.write(html); w.document.close();
    setTimeout(function () { try { w.focus(); w.print(); } catch (e) {} }, 400);
  }

  // ================= 行政模式 =================
  var TODO_OPEN = {}, TODO_ALL = false, APP = 'jie', ATAB = 'todo', KBOOK = null, LOGROWS = [], CLS_CACHE = {}, ADATE = '', SHOWALLH = false;
  try { APP = localStorage.getItem('kq-app') || 'jie'; } catch (e) {}
  function addDays(d, n) { var x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + n); return ymd(x); }
  function mins(s) { var m = String(s || '').match(/-?\d+/); return m ? +m[0] : 0; }
  function getClasses(date) {
    if (CLS_CACHE[date]) return Promise.resolve(CLS_CACHE[date]);
    return post('/yii/coursework/get-coursework-classtypes-for-dp', { other: JSON.stringify({ date: date, template: 'coursework' }) }).then(function (rows) {
      var out = (rows || []).map(function (r) {
        var b = String(r[3] || '').match(/>([^<]+)<\/button>/);
        return { status: decode(r[1]), cls: b ? decode(b[1]) : decode(r[3]) };
      }).filter(function (x) { return x.cls && !/月租|^測試/.test(x.cls); });
      CLS_CACHE[date] = out; return out;
    });
  }
  function setApp(m) {
    APP = m; try { localStorage.setItem('kq-app', m); } catch (e) {}
    root.querySelectorAll('.kq-mode button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-m') === m); });
    $('kq-jiectl').style.display = m === 'jie' ? 'contents' : 'none';
    if (m === 'admin') renderAdmin(); else render();
  }
  function loadAdminExtra() {
    CLS_CACHE = {};
    var s = $('kq-s').value, e = $('kq-e').value;
    return Promise.all([
      post('/yii/battle/kbook-list-all', { other: { template: 'attendances' } }).catch(function () { return []; }),
      post('/yii/battle/battle-login-all', { other: { template: 'attendances', start_time: s, end_time: e } }).catch(function () { return []; })
    ]).then(function (r) {
      KBOOK = (r[0] || []).map(function (x) { return { name: decode(x[2]), code: decode(x[3]), gift: mins(decode(x[4])), giftLeft: mins(decode(x[5])), bought: mins(decode(x[6])) }; });
      LOGROWS = (r[1] || []).map(function (x) { return { name: decode(x[1]), tin: decode(x[2]), tout: decode(x[3]), cost: decode(x[4]) }; }).filter(function (x) { return x.name; });
    });
  }
  function tbl(head, rows) {
    return '<table class="kq-at"><thead><tr>' + head.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr></thead><tbody>' +
      (rows.length ? rows.join('') : '<tr><td colspan="' + head.length + '" class="kq-muted">沒有資料</td></tr>') + '</tbody></table>';
  }
  function fileLinks(fs) { return fs.map(function (f) { return '<a target="_blank" href="' + esc(f.href) + '">' + esc(f.name) + '</a>'; }).join(''); }
  function replyText(h) {
    var t = String(h || '').replace(/<a[\s\S]*?<\/a>/g, '').split(/<br\s*\/?>/i).map(decode).filter(function (x) { return x && !/^星星數/.test(x) && !/已簽核$/.test(x) && !/[：:]$/.test(x); });
    return t.join(' ');
  }
  function renderAdmin() {
    if (APP !== 'admin') return;
    var td = ymd(new Date()), s = $('kq-s').value, e = $('kq-e').value;
    var RAW = RAWALL;
    // ---- counts ----
    var lastMon = addDays(td, -((new Date().getDay() + 6) % 7) - 7), lastSun = addDays(lastMon, 6);
    var lastWeek = RAW.filter(function (d) { return d.date >= lastMon && d.date <= lastSun && (d.hwPending || d.qzPending); });
    var recentVis = {}; LOGROWS.forEach(function (x) { recentVis[x.name] = 1; });
    var low = (KBOOK || []).map(function (k) { k.left = k.giftLeft + k.bought; return k; }).filter(function (k) { return k.left < 120 && (SHOWALLH || recentVis[k.name]); }).sort(function (a, b) { return a.left - b.left; });
    var odd = LOGROWS.map(function (x) {
      var why = [], a = new Date(x.tin.replace(' ', 'T')), b = x.tout ? new Date(x.tout.replace(' ', 'T')) : null, h = a.getHours();
      if (!x.tout) { if (x.tin.slice(0, 10) < td) why.push('沒有簽退'); }
      else {
        var m = (b - a) / 60000;
        if (x.tin.slice(0, 10) !== x.tout.slice(0, 10)) why.push('跨天');
        if (m > 300) why.push('超過 5 小時（' + Math.round(m / 60 * 10) / 10 + ' 小時）');
        if (m < 5) why.push('停留不到 5 分鐘（可能重複刷臉）');
      }
      if (h < 7 || h >= 23) why.push('時間異常（' + x.tin.slice(11, 16) + '）');
      return { x: x, why: why };
    }).filter(function (o) { return o.why.length; }).sort(function (a, b) { return a.x.tin < b.x.tin ? 1 : -1; });
    var chk = RAW.filter(function (d) {
      d._issues = [];
      if (d.hwTrack && d.hwRev && (!d.hwT || d.hwT === '未選擇')) d._issues.push('作業檢討完成但沒選檢討老師');
      if (d.qzTrack && d.qzRev && (!d.qzT || d.qzT === '未選擇')) d._issues.push('小考檢討完成但沒選檢討老師');
      if (((d.hwTrack && d.hwDone) || (d.qzTrack && d.qzDone)) && !/\d{1,2}\/\d{1,2}/.test(d.note)) d._issues.push('已登記完成，但備註沒有寫日期（格式：6/1作業完成）');
      return d._issues.length;
    }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var reps = RAW.map(function (d) { d._reply = replyText(d.replyHtml); return d; }).filter(function (d) { return d._reply; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var askRe = /[?？]|請問|麻煩|是否|可以|能否|怎麼|為什麼|嗎/;
    var repAsk = reps.filter(function (d) { return askRe.test(d._reply); }).length;
    if (!ADATE) { ADATE = addDays(td, -1); }
    var tabs = [['todo', '✅ 今日待辦'], ['log', '📋 教師日誌／列印'], ['unf', '⏰ 未填寫教師日誌'], ['week', '📣 上週未完成 (' + lastWeek.length + ')'], ['hrs', '⌛ 時數不足 (' + low.length + ')'], ['sign', '🚪 簽到退異常 (' + odd.length + ')'], ['chk', '📝 米豆奶登記檢查 (' + chk.length + ')'], ['rep', '💬 家長回覆' + (repAsk ? '（' + repAsk + ' 則可能要回覆）' : '')]];
    $('kq-sum').innerHTML = '行政模式：資料期間 <b>' + esc(s) + ' ～ ' + esc(e) + '</b>（上方「起／迄」可改）　上週＝' + lastMon.slice(5) + '～' + lastSun.slice(5);
    var html = '<div class="kq-atabs">' + tabs.map(function (t) { return '<button data-t="' + t[0] + '" class="' + (ATAB === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div><div id="kq-abody"><div id="kq-msg">讀取中…</div></div>';
    $('kq-main').innerHTML = html;
    $('kq-main').querySelectorAll('.kq-atabs button').forEach(function (b) { b.onclick = function () { ATAB = b.getAttribute('data-t'); renderAdmin(); }; });
    var body = $('kq-abody');
    function set(h) { body.innerHTML = h; }
    if (ATAB === 'log') {
      getClasses(ADATE).then(function (cl) {
        var recs = RAW.filter(function (d) { return d.date === ADATE; });
        var byCls = {}; recs.forEach(function (d) { (byCls[d.cls] = byCls[d.cls] || []).push(d); });
        var names = cl.map(function (c) { return c.cls; }); Object.keys(byCls).forEach(function (c) { if (names.indexOf(c) < 0) cl.push({ cls: c, status: '已發送' }); });
        var inRange = ADATE >= s && ADATE <= e;
        set('<div class="kq-arow"><label>上課日期 <input type="date" id="kq-adate" value="' + ADATE + '"></label> <button id="kq-aprev">◀ 前一天</button><button id="kq-anext">後一天 ▶</button>' +
          '<span class="kq-muted">　檢查教師日誌與檔案是否一致；考卷份數＝該班學生數，解答印 1 份；紙本寫上日期與班級。老師填寫截止：隔天中午 12 點。' + (inRange ? '' : '　⚠ 此日期不在上方資料期間內，學生數與檔案可能不完整') + '</span></div>' +
          tbl(['班級／老師', '狀態', '考卷份數', '作業', '小考範圍', '要印的檔案'], cl.map(function (c) {
            var rs = byCls[c.cls] || [], d0 = rs[0];
            var stB = /未填寫/.test(c.status) ? badge(false, c.status) : /已發送/.test(c.status) ? badge(true, c.status) : badge('mid', c.status);
            var files = {}; rs.forEach(function (d) { d.files.forEach(function (f) { files[f.href] = f; }); });
            return '<tr><td><b>' + esc(c.cls) + '</b><div class="kq-muted">' + esc(d0 ? d0.teacher : '') + '</div></td><td>' + stB + '</td><td>' + (rs.length ? '<b>' + rs.length + '</b> 份' : '—') + '</td>' +
              '<td class="kq-pre">' + esc(d0 ? d0.hwText : '') + '</td><td class="kq-pre">' + esc(d0 ? d0.qzText : '') + '</td><td class="kq-files">' + fileLinks(Object.keys(files).map(function (k) { return files[k]; })) + '</td></tr>';
          })));
        $('kq-adate').onchange = function () { ADATE = this.value; renderAdmin(); };
        $('kq-aprev').onclick = function () { ADATE = addDays(ADATE, -1); renderAdmin(); };
        $('kq-anext').onclick = function () { ADATE = addDays(ADATE, 1); renderAdmin(); };
      }).catch(function (err) { set('<div id="kq-msg">讀取失敗：' + esc(err.message) + '</div>'); });
    } else if (ATAB === 'unf') {
      var days = []; for (var i = 1; i <= 14; i++) days.push(addDays(td, -i));
      Promise.all(days.map(getClasses)).then(function (all) {
        var rows = [], now = new Date();
        days.forEach(function (d, i) {
          all[i].forEach(function (c) {
            if (!/未填寫|已填寫/.test(c.status)) return;
            var dl = new Date(addDays(d, 1) + 'T12:00:00'), late = now > dl;
            rows.push('<tr><td>' + d.slice(5) + '</td><td><b>' + esc(c.cls) + '</b></td><td>' + (/未填寫/.test(c.status) ? badge(false, '未填寫') : badge('mid', '已填寫・未發送')) + '</td><td>' + (late ? badge(false, '已過截止') : badge('mid', '截止 ' + addDays(d, 1).slice(5) + ' 12:00')) + '</td></tr>');
          });
        });
        set('<div class="kq-arow kq-muted">近 14 天還沒填寫或還沒發送的教師日誌（不含 K中月租）。未完成的要記在 Keep，之後再補印資料。</div>' + tbl(['上課日', '班級', '狀態', '截止'], rows));
      }).catch(function (err) { set('<div id="kq-msg">讀取失敗：' + esc(err.message) + '</div>'); });
    } else if (ATAB === 'week') {
      var inR = lastMon >= s;
      var g = {}; lastWeek.forEach(function (d) { (g[d.cls] = g[d.cls] || []).push(d); });
      set('<div class="kq-arow kq-muted">上週（' + lastMon + '～' + lastSun + '）作業／小考還沒完成的學生，依班級整理，方便到「管理＞主管簽核」發送未完成通知。' + (inR ? '' : '　⚠ 上方資料期間沒有涵蓋整個上週，請把「起」往前調再載入。') + '</div>' +
        Object.keys(g).sort().map(function (c) {
          var rs = g[c].sort(function (a, b) { return a.student.localeCompare(b.student, 'zh-Hant') || (a.date < b.date ? 1 : -1); });
          var nm = {}; rs.forEach(function (d) { nm[d.student] = 1; });
          return '<div class="kq-grp"><h2>' + esc(c) + ' <span class="kq-muted">' + esc(rs[0].teacher) + '・' + Object.keys(nm).length + ' 人</span> <a class="kq-copy" data-c="' + esc(Object.keys(nm).join('、')) + '">複製名單</a></h2>' +
            tbl(['學生', '上課日', '作業', '小考'], rs.map(function (d) {
              return '<tr><td><b>' + esc(d.student) + '</b></td><td>' + d.date.slice(5) + '</td><td>' + (d.hwPending ? stateBadges(true, true, d.hwDone, d.hwRev, '') + ' ' + esc(d.hwText) : '') + '</td><td>' + (d.qzPending ? stateBadges(true, true, d.qzDone, d.qzRev, '') + ' ' + esc(d.qzText) : '') + '</td></tr>';
            })) + '</div>';
        }).join('') || '<div id="kq-msg">上週沒有未完成的項目</div>');
      body.querySelectorAll('.kq-copy').forEach(function (a) { a.onclick = function (ev) { ev.stopPropagation(); var t = a.getAttribute('data-c'); try { navigator.clipboard.writeText(t); a.textContent = '已複製 ✓'; } catch (e) { prompt('複製名單', t); } }; });
    } else if (ATAB === 'hrs') {
      set('<div class="kq-arow"><label><input type="checkbox" id="kq-hall"' + (SHOWALLH ? ' checked' : '') + '> 顯示全部學生（預設只看期間內有到 K中的學生）</label><span class="kq-muted">　剩餘＝本月剩餘贈送＋剩餘自購。低於 2 小時要通知；先到「登入紀錄」確認沒有簽到異常（例如跨天）再用官方帳號通知家長。</span></div>' +
        tbl(['學生', '剩餘合計', '本月剩餘贈送', '剩餘自購', '狀況'], low.map(function (k) {
          return '<tr><td><b>' + esc(k.name) + '</b><div class="kq-muted">' + esc(k.code) + '</div></td><td><b>' + k.left + '</b> 分鐘</td><td>' + k.giftLeft + ' / ' + k.gift + '</td><td>' + k.bought + '</td><td>' + (k.left <= 0 ? badge(false, '時數為 0') : badge('mid', '低於 2 小時')) + (recentVis[k.name] ? ' ' + badge(null, '期間內有到班') : '') + '</td></tr>';
        })));
      $('kq-hall').onchange = function () { SHOWALLH = this.checked; renderAdmin(); };
    } else if (ATAB === 'todo') {
      var key = 'kq-todo-' + td, done = {};
      try { done = JSON.parse(localStorage.getItem(key) || '{}'); } catch (er) {}
      var todayN = Object.keys(VIS_TODAY).length, inNow = Object.keys(VIS_TODAY).filter(function (n) { return VIS_TODAY[n].some(function (x) { return !x.tout; }); }).length;
      var items = [
        ['keep', '看 Keep 與特殊事項', '', '附錄3', [
          '到班先看 Keep：自己負責的事項都要回覆',
          '「特殊事項」每次上班都要重新看一次（可能有新交代）',
          '教師日誌沒填、還沒完成的，要記錄在 Keep',
          'Keep 所有內容都不可以刪除',
          '口頭交代的事情，最後雙方要確認結果並留文字給對方，避免遺漏'], 'k中行政工作事項檢核表'],
        ['log', '檢查教師日誌、列印資料', 'log', '附錄4', [
          '路徑：系統＞聯絡簿系統＞聯絡簿填寫',
          '範圍：前一天所有課程＋前一天之前所有未完成的教師日誌',
          '老師填寫截止是隔日中午 12 點（例：週四的課，週五中午後才看得到）',
          '檢查有沒有缺漏、錯誤、疑慮，有就向上課老師確認；沒填的記到 Keep（可看「未填寫教師日誌」分頁）',
          '確認日誌下方上傳的檔案和日誌內容相同再印',
          '考卷份數＝該班人數，解答印一份；答案 A4、考卷與校用卷 B4（柏勳自編卷 A3 雙面，其他例外看各班規定）',
          '每一張紙本都要寫上教師日誌的日期與班級',
          '高中課程的作業 K中不處理，不用印'], '米豆奶系統基本操作'],
        ['sign', '檢查當天整天的簽到退（今天 ' + todayN + ' 人到班，目前 ' + inNow + ' 人在班）', 'sign', '', [
          '路徑：系統＞K書中心系統＞登入紀錄',
          '提醒學生一定要用臉部辨識簽到、簽退',
          '人臉辨識失敗：系統＞K書中心系統＞K書中心＞登入／出 手動簽到，秒數改 00',
          '還是無法簽到，可能是時數異常 → 看「時數不夠、異常處理」',
          '下班前檢查整天紀錄：有沒有漏簽退、跨天、時間怪怪的；時間不確定可調閱監視器，再手動更改'], '米豆奶系統基本操作'],
        ['reg', '米豆奶作業、小考即時登記' + (chk.length ? '・待補 ' + chk.length + ' 筆' : ''), 'chk', '附錄5', [
          '路徑：系統＞聯絡簿系統＞聯絡簿填寫 → 找「當天該班」的日誌、學生姓名',
          '記錄：是否寫完（批改完）、是否檢討完成、檢討老師；完成日期打在備註欄',
          '備註格式：「6/1作業改完，未檢討」「6/1作業完成」「6/1作業未寫完」（小考同）；不只一項要標示是哪一項',
          '作業有考卷時，分數登記在備註欄；柏勳班答對率登記在講義＋備註欄',
          '老師指定上課檢討的 → 檢討老師登記「上課老師」',
          '家長看得到備註內容，用詞要注意',
          '解題老師的登記表下班前收回，由行政登記'], '米豆奶系統基本操作'],
        ['order', '管理自習區秩序、掌握學生進度', '', '', [
          '可不定時進自習室，或用監視器查看秩序',
          '學生到班：詢問今天要完成的科目、作業、考試或自習，可直接分配給解題老師',
          '第一次來的學生：介紹可用資源、簽到退方式、作業小考流程、飲食規定（解題區可飲食；自習室只可喝飲料和水）',
          '自行檢討每 10 分鐘看一次，超過 20 分鐘直接讓解題老師幫忙檢討',
          '小考控制在 1 小時內；作業改完、檢討訂正完才能小考（老師另有交代除外）',
          '解題老師忙時，行政可先批改再分配；排隊時先把改完的還給學生自行訂正',
          '學生離開前確認完成進度，自己記錄並追蹤後續'], '日常工作與學生相關'],
        ['tutor', '留意解題老師狀況、出席', '', '附錄13', [
          '依 LINE 自習班老師群組的班表確認解題老師上班；遲到、未到立即打電話通知本部櫃台',
          '觀察：解題卡住、速度太慢、單一學生超過 15～20 分鐘、學生看起來聽不懂 → 告知 K中正職老師',
          '排隊學生太多：打本部櫃台（撥號 11、14）問有沒有老師可以支援',
          '工作太多影響學生時，立即向在場有空的正職或解題老師求助',
          '出席異常（加班、遲到、早退、換人、未到、臨時請假）要告知櫃台，並用固定格式從官方賴留文字訊息給盈嫘'], '日常工作行政自行留意'],
        ['form', '收回、檢查解題老師登記表', '', '附錄9', [
          '解題老師上班時交付「作業小考完成登記表」，下班前收回',
          '檢查有沒有確實填寫，再登記到米豆奶',
          '疏失用固定格式通知解題老師：「解題老師工作須知」提到的沒做到都算'], 'k中行政工作事項檢核表'],
        ['file', '考卷歸檔、帶回判斷', '', '附錄10', [
          '未寫完、未檢討：考卷上手寫標示＋米豆奶註記，放回上課櫃對應日期的資料袋，並問學生何時再來',
          '已完成：老師有固定位置的放老師桌上',
          '學生要把考卷帶回：先問上課老師；聯絡不到時由行政看狀況判斷（家長要求、段考接近、學生信用）',
          '帶回要在米豆奶記錄，例：「6/1小考帶回」＋許可原因',
          '答案有誤：先跟上課老師確認再改紙本答案，不要直接跟學生說答案錯'], '日常工作行政自行留意'],
        ['week', '發送上週未完成通知' + (lastWeek.length ? '・上週未完成 ' + lastWeek.length + ' 筆' : ''), 'week', '附錄11', [
          '路徑：管理＞主管簽核',
          '點班級後往下滑會出現預發通知 → 選日期 → 點同意，家長會立即收到',
          '每天發送；送出前可先在「上週未完成」分頁核對名單'], '米豆奶系統基本操作'],
        ['hrs', '時數不夠、異常處理' + (low.length ? '・時數不足 ' + low.length + ' 人' : ''), 'hrs', '附錄12', [
          '看通知：右上角站內訊息＞查看歷史訊息＞其他站內訊息（低於 2 小時、時數為 0）',
          '在 K書中心＞登入／出 右側搜尋學生姓名，看欠餘時數',
          '到登入紀錄查簽到退有沒有異常（例如跨天）；可用監視器輔助，手動更改時間',
          '簽到退沒異常 → 就是 K中時數用完，用官方帳號通知家長並詢問是否購買時數',
          '處理完留言在 Keep，方便後續追蹤'], '米豆奶系統基本操作'],
        ['rep', '回覆家長' + (repAsk ? '・' + repAsk + ' 則可能要回覆' : ''), 'rep', '', [
          '本部櫃台會釘選家長問題並通知行政，確認後回覆；也可以主動檢查和 K中相關的家長訊息',
          '常見問題：作業小考完成進度、學習狀況 → 可切到「解題」模式查該學生',
          '聯絡簿的家長回覆看「家長回覆」分頁'], '不定期工作'],
        ['tel', '接電話', '', '', [
          '亮綠燈（內線）要接，亮紅燈（外線）不接',
          '熟悉分機號碼；本部櫃台撥 11、14'], 'k中行政工作事項檢核表']
      ];
      var nDone = items.filter(function (it) { return done[it[0]]; }).length;
      set('<div class="kq-arow"><b>' + td + ' 行政待辦</b><span class="kq-muted">　已完成 ' + nDone + ' / ' + items.length + '（勾選只存在這台電腦，每天重新開始）</span><button id="kq-todo-all" style="margin-left:auto">' + (TODO_ALL ? '全部收合 ▴' : '全部展開說明 ▾') + '</button></div>' +
        '<div class="kq-muted" style="margin:2px 0 4px">點項目文字可展開「要做什麼」；滑鼠停在文字上也會顯示。附錄截圖在「📘 看詳細規定」。</div>' +
        '<div class="kq-todo">' + items.map(function (it) {
          var open = TODO_ALL || TODO_OPEN[it[0]];
          return '<div class="kq-ti' + (done[it[0]] ? ' ok' : '') + '" data-k="' + it[0] + '"><div class="kq-th"><input type="checkbox" data-k="' + it[0] + '"' + (done[it[0]] ? ' checked' : '') + '>' +
            '<span class="kq-tt" title="' + esc(it[4].map(function (x) { return '・' + x; }).join('\n')) + '">' + esc(it[1]) + ' <span class="kq-tw">' + (open ? '▴' : '▾') + '</span></span>' +
            (it[2] ? '<a class="kq-go" data-t="' + it[2] + '">查看 →</a>' : '') + '</div>' +
            '<div class="kq-td"' + (open ? '' : ' style="display:none"') + '><ul>' + it[4].map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' +
            '<a class="kq-tdoc" data-a="' + esc(it[5]) + '">看工作須知原文' + (it[3] ? '（' + it[3] + ' 截圖）' : '') + ' →</a></div></div>';
        }).join('') + '</div>');
      body.querySelectorAll('.kq-todo input').forEach(function (cb) { cb.onchange = function () { done[cb.getAttribute('data-k')] = cb.checked; try { localStorage.setItem(key, JSON.stringify(done)); } catch (er) {} cb.closest('.kq-ti').classList.toggle('ok', cb.checked); }; });
      body.querySelectorAll('.kq-tt').forEach(function (t) { t.onclick = function () { var box = t.closest('.kq-ti'), k = box.getAttribute('data-k'), d = box.querySelector('.kq-td'), op = d.style.display === 'none'; d.style.display = op ? '' : 'none'; TODO_OPEN[k] = op; t.querySelector('.kq-tw').textContent = op ? '▴' : '▾'; }; });
      body.querySelectorAll('.kq-tdoc').forEach(function (a) { a.onclick = function () { openDoc(a.getAttribute('data-a')); }; });
      document.getElementById('kq-todo-all').onclick = function () { TODO_ALL = !TODO_ALL; TODO_OPEN = {}; renderAdmin(); };
      body.querySelectorAll('.kq-go').forEach(function (a) { a.onclick = function (ev) { ev.preventDefault(); ATAB = a.getAttribute('data-t'); renderAdmin(); }; });
    } else if (ATAB === 'sign') {
      var tnames = Object.keys(VIS_TODAY).sort(function (a, b) { return VIS_TODAY[a][0].tin < VIS_TODAY[b][0].tin ? -1 : 1; });
      set('<div class="kq-arow"><b>今天的簽到退（' + tnames.length + ' 人）</b><span class="kq-muted">　下班前確認每個人都有簽退；時間不確定可調閱監視器。</span></div>' +
        tbl(['學生', '簽到', '簽退', '扣除'], tnames.map(function (n) {
          return VIS_TODAY[n].map(function (x) { return '<tr><td><b>' + esc(n) + '</b></td><td>' + esc(x.tin.slice(11, 16)) + '</td><td>' + (x.tout ? esc(x.tout.slice(11, 16)) : badge('mid', '尚未簽退')) + '</td><td>' + esc(x.cost || '') + '</td></tr>'; }).join('');
        })) + '<div class="kq-arow" style="margin-top:14px"><b>期間內可能有問題的紀錄</b></div>' +
        '<div class="kq-arow kq-muted">登入紀錄裡可能有問題的紀錄。有疑問可調閱監視器，到「系統＞K書中心系統＞登入紀錄」手動修正（本工具不會修改）。</div>' +
        tbl(['學生', '簽到', '簽退', '扣除', '問題'], odd.map(function (o) {
          return '<tr><td><b>' + esc(o.x.name) + '</b></td><td>' + esc(o.x.tin.slice(5, 16)) + '</td><td>' + esc(o.x.tout ? o.x.tout.slice(5, 16) : '—') + '</td><td>' + esc(o.x.cost) + '</td><td>' + o.why.map(function (w) { return badge(false, w); }).join(' ') + '</td></tr>';
        })));
    } else if (ATAB === 'chk') {
      set('<div class="kq-arow kq-muted">米豆奶聯絡簿登記不完整的紀錄（家長看得到備註，請依格式補上）。</div>' +
        tbl(['上課日', '學生', '班級／老師', '問題', '目前備註'], chk.map(function (d) {
          return '<tr><td>' + d.date.slice(5) + '</td><td><b>' + esc(d.student) + '</b></td><td>' + esc(d.cls) + '<div class="kq-muted">' + esc(d.teacher) + '</div></td><td>' + d._issues.map(function (w) { return badge('mid', w); }).join('<br>') + '</td><td class="kq-pre">' + esc(d.note) + '</td></tr>';
        })));
    } else if (ATAB === 'rep') {
      set('<div class="kq-arow kq-muted">家長在聯絡簿的回覆（新→舊）。黃色標示的看起來像問題，可能需要回覆。</div>' +
        tbl(['上課日', '學生', '班級', '家長回覆'], reps.map(function (d) {
          var ask = askRe.test(d._reply);
          return '<tr' + (ask ? ' style="background:#fff8c5"' : '') + '><td>' + d.date.slice(5) + '</td><td><b>' + esc(d.student) + '</b></td><td>' + esc(d.cls) + '<div class="kq-muted">' + esc(d.teacher) + '</div></td><td class="kq-pre">' + esc(d._reply) + '</td></tr>';
        })));
    }
  }

  function exportCsv() {
    if (!VIEW.length) { alert('沒有資料可匯出'); return; }
    var head = ['上課日', '學生', '班級', '老師', '科目', '年級', '作業', '作業寫完', '作業檢討完成', '作業檢討老師', '小考範圍', '小考寫完', '小考檢討完成', '小考檢討老師', '小考成績', '備註'];
    var lines = [head].concat(VIEW.map(function (d) {
      return [d.date, d.student, d.cls, d.teacher, d.subject, d.grade, d.hwText, !d.hasHw ? '無' : !d.hwTrack ? '不需在K中' : (d.hwDone ? '是' : '否'), !d.hasHw || !d.hwTrack ? '' : (d.hwRev ? '是' : '否'), d.hwT,
        d.qzText, !d.hasQz ? '無' : !d.qzTrack ? '不需在K中' : (d.qzDone ? '是' : '否'), !d.hasQz || !d.qzTrack ? '' : (d.qzRev ? '是' : '否'), d.qzT, d.score, d.note];
    })).map(function (r) { return r.map(function (c) { return '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"'; }).join(','); });
    var blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'K中作業小考_' + $('kq-s').value + '_' + $('kq-e').value + '.csv'; a.click();
  }

  root.querySelectorAll('.kq-mode button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-m') === APP); });
  $('kq-jiectl').style.display = APP === 'jie' ? 'contents' : 'none';
  load();
})();

};
(function () {
  function add() {
    if (document.getElementById('kq-launch')) return;
    var b = document.createElement('button'); b.id = 'kq-launch'; b.textContent = 'K中查詢';
    b.title = '版本 3.0.12';
    b.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147482000;padding:10px 16px;border:0;border-radius:20px;background:#1f6feb;color:#fff;font-size:14px;box-shadow:0 2px 8px rgba(0,0,0,.25);cursor:pointer';
    b.onclick = function () { KQ_OPEN(); };
    document.body.appendChild(b);
  }
  if (document.body) add(); else addEventListener('DOMContentLoaded', add);
})();
