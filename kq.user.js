// ==UserScript==
// @name         K中 作業小考查詢
// @namespace    k-center
// @version      3.0.23
// @description  米豆奶右下角加「K中查詢」按鈕：查詢 K中到班學生的作業、小考與老師規定，含行政模式（只讀取，不修改米豆奶）
// @match        https://wenyanwen.mido-9.com/*
// @updateURL    https://raw.githubusercontent.com/denghongli1021/kq-query/main/kq.user.js
// @downloadURL  https://raw.githubusercontent.com/denghongli1021/kq-query/main/kq.user.js
// @grant        GM_openInTab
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
  var LOCALDOC_DEF = 'C:/Users/dengh/Documents/文言文/K書中心工作須知.html';
  function localDocPath() { try { return localStorage.getItem('kq-localdoc') || LOCALDOC_DEF; } catch (e) { return LOCALDOC_DEF; } }
  function openLocal(anchor) {
    var url = 'file:///' + encodeURI(localDocPath().replace(/\\/g, '/')) + (anchor ? '#' + encodeURIComponent(anchor) : '');
    try { if (typeof GM_openInTab === 'function') { GM_openInTab(url, { active: true, insert: true }); return; } } catch (e) {}
    prompt('瀏覽器不允許直接開本機檔案。請複製下面的網址，貼到新分頁的網址列：', url);
  }
  function setLocalPath() {
    var p = prompt('本機「K書中心工作須知.html」的完整路徑（換電腦時改這裡）：', localDocPath());
    if (p) { try { localStorage.setItem('kq-localdoc', p.trim().replace(/^file:\/\/\//, '').replace(/^"|"$/g, '')); } catch (e) {} }
  }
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
    '.kq-gw{display:flex;gap:14px;align-items:flex-start;margin-top:10px}.kq-gn{width:230px;flex:none;position:sticky;top:0;background:#fff;border:1px solid #d0d7de;border-radius:8px;padding:8px;font-size:13px;max-height:calc(100vh - 150px);overflow:auto}.kq-gn input{width:100%;height:30px;border:1px solid #d0d7de;border-radius:6px;padding:0 8px;margin-bottom:6px}.kq-gn .h{font-weight:700;margin:8px 0 2px;color:#57606a}.kq-gn a{display:block;padding:3px 6px;border-radius:5px;color:#1f2328;cursor:pointer;text-decoration:none}.kq-gn a:hover{background:#f6f8fa}.kq-gn a.on{background:#ddf4ff;color:#0550ae;font-weight:600}' +
    '.kq-gc{flex:1;min-width:0;background:#fff;border:1px solid #d0d7de;border-radius:8px;padding:6px 22px 24px;line-height:1.75}.kq-gc h2{font-size:20px;border-bottom:2px solid #d0d7de;padding-bottom:4px}.kq-gc h3{font-size:16px;margin-top:18px}.kq-gc table{border-collapse:collapse;width:100%;margin:8px 0;font-size:13px}.kq-gc th,.kq-gc td{border:1px solid #d0d7de;padding:5px 8px;vertical-align:top;text-align:left}.kq-gc th{background:#f6f8fa}.kq-gc blockquote{margin:8px 0;padding:6px 12px;background:#fff8c5;border-left:4px solid #d4a72c}.kq-gc li{margin:2px 0}.kq-gc .task-list,.kq-gc ul.kq-ck{list-style:none;padding-left:4px}.kq-gc label{cursor:pointer}.kq-gc mark{background:#fff3a0}.kq-hit{outline:3px solid #f2cc60;border-radius:4px}.kq-sr{display:block;padding:6px 8px;border-top:1px solid #eaeef2;cursor:pointer}.kq-sr:hover{background:#f6f8fa}.kq-card{border:1px solid #d0d7de;border-radius:8px;padding:8px 14px;margin:10px 0}.kq-card.now{border-color:#d4a72c;background:#fffbea}@media (max-width:800px){.kq-gw{flex-direction:column}.kq-gn{width:100%;position:static;max-height:none}}' +
    '.kq-bw{display:flex;gap:14px;align-items:flex-start;margin-top:4px}.kq-bl{width:420px;flex:none;position:sticky;top:0;max-height:calc(100vh - 170px);overflow:auto;padding-right:4px}.kq-ph{display:flex;justify-content:space-between;align-items:center;cursor:pointer;user-select:none;padding:4px 6px;border-radius:6px}.kq-ph:hover{background:#eef1f4}.kq-bl .kq-ti{padding:5px 10px;margin:4px 0;font-size:13.5px}.kq-bl .kq-ph{margin-top:10px}.kq-ti.next{border-color:#1f6feb;box-shadow:0 0 0 2px #ddf4ff}.kq-nx{background:#1f6feb;color:#fff;margin-right:6px}.kq-prog{flex:1;max-width:140px;height:8px;background:#eaeef2;border-radius:4px;overflow:hidden;margin:0 6px}.kq-prog i{display:block;height:100%;background:#2da44e}.kq-sf{height:26px!important;border-radius:13px!important;font-size:12px}.kq-sf.on{background:#1f6feb!important;color:#fff;border-color:#1f6feb!important}#kq-bq{height:26px;border:1px solid #d0d7de;border-radius:13px;padding:0 10px;font:inherit;font-size:12px}.kq-sch{display:flex;flex-wrap:wrap;gap:4px;align-items:center}.kq-scs{margin-left:auto}.kq-sc.in{border-left:4px solid #2da44e}.kq-sc .r{cursor:pointer;border-radius:4px}.kq-sc .r:hover{background:#f6f8fa}.kq-l{padding-left:8px}.kq-rd{margin:4px 0 2px 8px;padding:6px 10px;background:#fffbea;border:1px solid #f2e3a3;border-radius:6px}.kq-rd ul{margin:0;padding-left:18px}.kq-rd a{color:#0969da}.kq-more2{display:inline-block;margin-top:4px;font-size:12px;color:#0969da;cursor:pointer}.kq-br{flex:1;min-width:0}.kq-alert{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.kq-alert a{display:inline-block;padding:4px 10px;border-radius:14px;font-size:13px;cursor:pointer;border:1px solid #d0d7de;background:#fff;color:#1f2328;text-decoration:none}.kq-alert a.bad{background:#ffebe9;border-color:#ffcecb;color:#cf222e}.kq-alert a.ok{background:#dafbe1;border-color:#aceebb;color:#1a7f37}.kq-ph{font-weight:700;margin:12px 0 2px;color:#57606a;font-size:13px}.kq-sc{background:#fff;border:1px solid #d0d7de;border-radius:8px;margin:0 0 8px;padding:8px 12px}.kq-sc .n{margin-right:4px}.kq-sc .n{font-weight:700;font-size:15px;color:#0969da;cursor:pointer}.kq-sc .r{border-top:1px solid #eaeef2;padding:3px 0;font-size:13px}@media (max-width:900px){.kq-bw{flex-direction:column}.kq-bl{width:100%}}' +
    '.kq-live{font-size:12px;color:#57606a;cursor:pointer;white-space:nowrap;padding:2px 6px;border-radius:10px}.kq-live:hover{background:#f6f8fa}.kq-toast{position:fixed;right:18px;bottom:18px;z-index:2147483002;background:#1f2328;color:#fff;padding:10px 14px;border-radius:8px;box-shadow:0 6px 20px rgba(0,0,0,.25);font-size:14px;max-width:420px;transition:opacity .5s}.kq-toast b{color:#7ee2a8}' +
    '.kq-dtb{background:#dafbe1;color:#1a7f37;border:1px solid #aceebb}.kq-sc .r.dt{background:#f3fbf5}.kq-sc .r.dt:hover{background:#e6f7ea}tr.kq-dt td{background:#f3fbf5}' +
    '.kq-rtabs{display:flex;gap:4px;border-bottom:1px solid #d0d7de;margin-bottom:8px}.kq-rt{height:32px!important;border:1px solid transparent!important;border-bottom:0!important;border-radius:8px 8px 0 0!important;background:transparent!important;font-weight:600;color:#57606a;cursor:pointer;padding:0 12px}.kq-rt.on{background:#fff!important;border-color:#d0d7de!important;color:#1f2328;margin-bottom:-1px}.kq-rt.hot{color:#cf222e}.kq-pg{background:#fff;border:1px solid #d0d7de;border-radius:8px;margin:0 0 8px;overflow:hidden}.kq-pg.zero{opacity:.75}.kq-pgh{display:flex;justify-content:space-between;align-items:center;padding:8px 12px;cursor:pointer;font-weight:600;background:#f6f8fa}.kq-pgh:hover{background:#eef1f4}.kq-pgb{padding:8px 12px}.kq-pgl>div{border-top:1px solid #eaeef2;padding:4px 0;font-size:13px}.kq-pgl>div:first-child{border-top:0}.kq-ops{border:1px solid #c8d1dc;border-radius:8px;padding:8px 12px;margin:8px 0;background:#f8fafc}.kq-opsh{display:flex;align-items:center;gap:8px;margin-bottom:4px}.kq-opsh button{margin-left:auto}.kq-opsc{display:grid;grid-template-columns:1fr 1fr;gap:10px;font-size:13px;margin-top:6px}.kq-opsc ol,.kq-opsc ul{margin:2px 0;padding-left:20px}@media (max-width:900px){.kq-opsc{grid-template-columns:1fr}}.kq-path{display:inline-flex;flex-wrap:wrap;align-items:center;gap:2px;font-size:12px}.kq-path span{background:#ddf4ff;color:#0550ae;border-radius:4px;padding:0 6px}.kq-path i{font-style:normal;color:#8c959f}.kq-om,.kq-cp{height:24px;border:1px solid #d0d7de;border-radius:6px;background:#fff;cursor:pointer;font-size:12px;padding:0 8px;margin:2px 4px 2px 0}.kq-om{border-color:#1f6feb;color:#1f6feb}.kq-om:hover{background:#ddf4ff}.kq-cp:hover{background:#f6f8fa}.kq-cp.main{border-color:#2da44e;color:#1a7f37;font-weight:600}.kq-where{margin:6px 0;font-size:13px}.kq-notes{margin:4px 0;font-size:13px}.kq-notes b{margin-right:6px}' +
    '.kq-ti{background:#fff;border:1px solid #d0d7de;border-radius:8px;padding:8px 12px;margin:6px 0}.kq-th{display:flex;gap:8px;align-items:flex-start}.kq-tt{cursor:pointer;flex:1}.kq-tt:hover{color:#0969da}.kq-tw{color:#8c959f;font-size:12px}.kq-ti.ok .kq-tt{color:#8c959f;text-decoration:line-through}.kq-todo input{margin-top:4px;cursor:pointer}.kq-td{margin:6px 0 2px 24px;padding:6px 10px;background:#f6f8fa;border-radius:6px;font-size:13px}.kq-td ul{margin:0;padding-left:18px}.kq-td li{margin:2px 0}.kq-tdoc{display:inline-block;margin-top:4px;font-size:12px;color:#0969da;cursor:pointer}.kq-go{margin-left:auto;white-space:nowrap;color:#0969da;cursor:pointer;font-size:13px}' +
    '.kq-copy{font-size:12px;font-weight:400;color:#0969da;cursor:pointer;margin-left:8px}' +
    '.kq-clamp{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.kq-more{display:inline-block;margin-top:2px;font-size:12px;color:#0969da;cursor:pointer;user-select:none}.kq-more:hover{text-decoration:underline}' +
    '#kq-bar #kq-doc{border-color:#1a7f37;background:#dafbe1;color:#1a7f37}' +
    '.kq-rules{background:#fffbea;border:1px solid #e9d38a;border-radius:8px;margin:10px 0;padding:10px 14px}.kq-rules h3{margin:0 0 6px;font-size:15px}.kq-rules .c{margin-top:6px;font-weight:600}.kq-rules ul{margin:2px 0 0 0;padding-left:20px}.kq-rules li{margin:1px 0}' +
    '#kq-tip{position:fixed;display:none;z-index:2147483001;max-width:560px;line-height:1.6;max-height:70vh;overflow:hidden;background:#fff;border:1px solid #d0d7de;border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.18);padding:8px 10px;font-size:13px;pointer-events:none}.kq-tip-h{font-weight:600;margin-bottom:4px}.kq-tip-r{border-top:1px solid #eaeef2;padding:4px 0;white-space:pre-wrap}' +
    '.kq-sort{cursor:pointer;white-space:nowrap;color:#0969da!important;user-select:none}.kq-sort:hover{background:#eef4ff!important}.kq-dir tbody tr{cursor:pointer}.kq-dir tbody tr:hover{background:#f6f8fa}.kq-dir a{color:#0969da;font-weight:600;text-decoration:none;font-size:15px}.kq-s{display:inline-block;font-size:12px;padding:1px 8px;border-radius:10px;margin:1px 4px 1px 0;background:#ddf4ff;color:#0550ae}' +
    '#kq-msg{padding:40px;text-align:center;color:#57606a}@media (max-width:700px){.kq-pre{max-width:220px}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var today = new Date(), from = new Date(); from.setDate(from.getDate() - 30);
  var root = document.createElement('div'); root.id = 'kq-root'; root.setAttribute('data-v', KQV);
  root.innerHTML =
    '<div id="kq-bar"><h1>K中 作業小考查詢 <span style="font-size:11px;color:#8c959f;font-weight:400">v3.0.23</span></h1>' +
    '<span class="kq-mode"><button data-m="both">⚡ 解題＋行政</button><button data-m="jie" class="on">解題</button><button data-m="admin">行政</button><button data-m="guide">📖 須知</button></span>' +
    '<label>起<input type="date" id="kq-s" value="' + ymd(from) + '"></label>' +
    '<label>迄<input type="date" id="kq-e" value="' + ymd(today) + '"></label>' +
    '<span class="kq-quick"><button data-d="7">近7天</button> <button data-d="14">近14天</button> <button data-d="30">近1個月</button></span>' +
    '<button class="pri" id="kq-load" title="用上面的起迄日期重新載入（畫面會先清空）">載入</button><button id="kq-refresh" title="重新抓最新的聯絡簿、登入紀錄、時數等資料，畫面不清空、保留目前位置（快捷鍵 F5）">🔄 重新整理</button><a id="kq-live" class="kq-live" title="每 60 秒自動檢查新的簽到／簽退（只讀取登入紀錄）。點一下暫停或繼續">🟢 即時更新</a>' +
    '<span id="kq-jiectl" style="display:contents">' +
    '<label>到班<select id="kq-vis"><option value="today" selected>今天有到K中</option><option value="range">期間內有到K中</option></select></label>' +
    '<label>狀態<select id="kq-st"><option value="pend">未完成＋今天完成</option><option value="today">今天完成（要登記）</option><option value="hw">作業未完成</option><option value="qz">小考未完成</option><option value="done">已完成</option><option value="k">K中要處理的全部</option><option value="all">全部</option></select></label>' +
    '<label>科目<select id="kq-sub"><option value="">全部</option></select></label>' +
    '<label>年級<select id="kq-gr"><option value="">全部</option></select></label>' +
    '<label>班級<select id="kq-cls"><option value="">全部</option></select></label>' +
    '<label>老師<select id="kq-t"><option value="">全部</option></select></label>' +
    '<label>學生<input id="kq-stu" placeholder="姓名關鍵字" size="8"></label>' +
    '<label>分組<select id="kq-grp"><option value="student">依學生</option><option value="cls">依班級</option><option value="date">依日期</option></select></label>' +
    '<button id="kq-flow">🧭 解題流程</button><button id="kq-doc">📘 看詳細規定</button>' +
    '<button id="kq-back" style="display:none">← 回目錄</button><button id="kq-all">看全部明細</button><button id="kq-print">🖨 印登記表</button><button id="kq-csv">匯出 CSV</button></span><button id="kq-close">關閉 ✕</button></div>' +
    '<div id="kq-tip"></div><div id="kq-sum"></div><div id="kq-main"><div id="kq-msg">選好日期後按「載入」。只列出在 K書中心「登入記錄」裡有到班的學生。只讀取資料，不會修改米豆奶。</div></div>';
  document.body.appendChild(root);
  var $ = function (id) { return document.getElementById(id); };
  var TIPS = {}, TIPN = 0, CUR_TIP = null;
  function tipAttr(h) { var id = 't' + (++TIPN); TIPS[id] = h; return ' data-tip="' + id + '"'; }
  function tipHide() { CUR_TIP = null; var t = $('kq-tip'); if (t) t.style.display = 'none'; }
  function tipPos(ev) {
    var tip = $('kq-tip'), w = tip.offsetWidth, h = tip.offsetHeight, x = ev.clientX + 16, y = ev.clientY + 16;
    if (x + w > innerWidth - 8) x = Math.max(8, ev.clientX - w - 16);
    if (y + h > innerHeight - 8) y = Math.max(8, innerHeight - h - 8);
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  root.addEventListener('mouseover', function (e) {
    var el = e.target.closest && e.target.closest('[data-tip]');
    if (!el || el === CUR_TIP) return;
    var h = TIPS[el.getAttribute('data-tip')]; if (typeof h === 'function') h = h();
    CUR_TIP = el; var tip = $('kq-tip');
    if (!h) { tip.style.display = 'none'; return; }
    tip.innerHTML = h; tip.style.display = 'block'; tipPos(e);
  });
  root.addEventListener('mousemove', function (e) { if (CUR_TIP) tipPos(e); });
  root.addEventListener('mouseout', function (e) {
    if (!CUR_TIP) return;
    var to = e.relatedTarget;
    if (to && CUR_TIP.contains(to)) return;
    var el2 = to && to.closest && to.closest('[data-tip]');
    if (el2 === CUR_TIP) return;
    tipHide();
  });
  root.addEventListener('click', function () { tipHide(); }, true);
  function fmtMin(m) { m = +m || 0; var h = Math.floor(Math.abs(m) / 60), r = Math.abs(m) % 60; return (m < 0 ? '-' : '') + (h ? h + ' 小時' : '') + (r || !h ? ' ' + r + ' 分' : ''); }
  function kbookOf(n) { var k = (KBOOK || []).filter(function (x) { return x.name === n; })[0]; return k ? k.giftLeft + k.bought : null; }
  function tipList(head, rows, more) { return '<div class="kq-tip-h">' + head + '</div>' + (rows.length ? rows.map(function (r) { return '<div class="kq-tip-r">' + r + '</div>'; }).join('') : '<div class="kq-tip-r kq-muted">沒有</div>') + (more ? '<div class="kq-tip-r kq-muted">' + more + '</div>' : ''); }
  function detailRowsTip(d) {
    var rs = rulesFor(d.teacher, d.cls);
    return '<div class="kq-tip-h">' + esc(d.date) + '　' + esc(d.cls) + '<span class="kq-muted">（' + esc(d.teacher) + '・' + esc(d.subject) + '）</span></div>' +
      (d.hasHw ? '<div class="kq-tip-r"><b>作業</b> ' + (d.hsHw ? badge(null, '高中作業 K中不處理') : stateBadges(d.hasHw, d.hwTrack, d.hwDone, d.hwRev, d.hwT)) + '<br>' + esc(d.hwText) + '</div>' : '') +
      (d.hasQz ? '<div class="kq-tip-r"><b>小考</b> ' + stateBadges(d.hasQz, d.qzTrack, d.qzDone, d.qzRev, d.qzT) + '<br>' + esc(d.qzText) + (d.score ? '<br>成績：' + esc(d.score) : '') + '</div>' : '') +
      (d.qzNext && d.qzNext !== d.qzText ? '<div class="kq-tip-r">下次課堂小考：' + esc(d.qzNext) + '</div>' : '') +
      (d.note ? '<div class="kq-tip-r">備註：' + esc(d.note) + '</div>' : '') +
      (d.files.length ? '<div class="kq-tip-r">檔案：' + esc(d.files.map(function (f) { return f.name; }).join('、')) + '</div>' : '') +
      '<div class="kq-tip-r"><b>老師規定</b>' + (rs.length ? '<ul style="margin:2px 0 0;padding-left:18px">' + rs.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '<span class="kq-muted">　沒有特別規定，依通則</span>') + '</div>';
  }

  var DATA = [], VIEW = [], ALL = [], VIS = {}, VIS_TODAY = {}, MODE = 'dir', SEL = null, ORD = 'desc', PRINT_NAMES = [], FLT = {}, RAWALL = [];

  root.querySelectorAll('.kq-quick button').forEach(function (b) {
    b.onclick = function () { var d = new Date(); d.setDate(d.getDate() - (+b.dataset.d)); $('kq-s').value = ymd(d); $('kq-e').value = ymd(new Date()); load(); };
  });
  $('kq-close').onclick = function () { root.style.display = 'none'; };
  $('kq-load').onclick = function () { load(); };
  $('kq-refresh').onclick = function () { tipHide(); if (APP === 'guide') { GDOC = null; } load(true); };
  document.addEventListener('keydown', function (ev) { if (root.style.display !== 'none' && ev.key === 'F5' && !ev.ctrlKey) { ev.preventDefault(); $('kq-refresh').click(); } });
  $('kq-live').onclick = function () { LIVE_ON = !LIVE_ON; try { localStorage.setItem('kq-live', LIVE_ON ? 'on' : 'off'); } catch (e) {} liveStamp(); if (LIVE_ON) pollToday(); };
  ['kq-vis', 'kq-st', 'kq-sub', 'kq-gr', 'kq-cls', 'kq-t', 'kq-grp'].forEach(function (id) { $(id).onchange = render; });
  $('kq-stu').oninput = render;
  $('kq-csv').onclick = exportCsv;
  $('kq-print').onclick = printForm;
  root.querySelectorAll('.kq-mode button').forEach(function (b) { b.onclick = function () { setApp(b.getAttribute('data-m')); }; });
  $('kq-doc').onclick = function () { openLocal(''); };
  $('kq-doc').title = '開啟本機有截圖的完整版工作須知';
  $('kq-flow').onclick = function () { goGuide('flow'); };
  $('kq-main').addEventListener('click', function (e) {
    if (e.target.classList && e.target.classList.contains('kq-more')) {
      var nd = e.target.previousElementSibling, open = nd.classList.toggle('kq-clamp');
      e.target.textContent = open ? 'more ▾' : 'less ▴'; return;
    } if (e.target.classList && e.target.classList.contains('kq-doclink')) { e.stopPropagation(); goGuide('各班老師特殊要求'); } });
  $('kq-back').onclick = function () { MODE = 'dir'; SEL = null; render(); };
  $('kq-all').onclick = function () { MODE = 'detail'; SEL = null; render(); };

  function fillSel(id, vals) {
    var s = $(id), cur = s.value;
    s.innerHTML = '<option value="">全部</option>' + vals.map(function (v) { return '<option>' + esc(v) + '</option>'; }).join('');
    if (vals.indexOf(cur) >= 0) s.value = cur;
  }
  function uniq(k) { var o = {}; ALL.forEach(function (d) { if (d[k]) o[d[k]] = 1; }); return Object.keys(o).sort(); }

  // 今天完成：今天載入時還沒完成、後來變完成的；或備註寫了今天日期的
  function recKey(d) { return d.student + '|' + d.date + '|' + d.cls + '|' + d.hwText + '|' + d.qzText; }
  function markToday(rows) {
    var now = new Date(), td = ymd(now), key = 'kq-pend-' + td, mem = lsGet(key, {});
    var re = new RegExp('(^|[^0-9])0?' + (now.getMonth() + 1) + '\\s*[/／]\\s*0?' + now.getDate() + '(?![0-9])');
    rows.forEach(function (d) {
      var k = recKey(d), pend = d.hwPending || d.qzPending, tracked = (d.hasHw && d.hwTrack) || (d.hasQz && d.qzTrack);
      if (pend) mem[k] = 1;
      d.noteToday = re.test(d.note);
      d.doneToday = !pend && tracked && (!!mem[k] || d.noteToday);
    });
    lsSet(key, mem);
    try { Object.keys(localStorage).forEach(function (k) { if (/^kq-pend-/.test(k) && k !== key) localStorage.removeItem(k); }); } catch (e) {}
  }
  function load(quiet) {
    quiet = quiet === true;
    var s = $('kq-s').value, e = $('kq-e').value;
    if (!s || !e || s > e) { alert('日期區間有誤'); return; }
    if (quiet && LOADING) return;
    LOADING = true;
    var rb = $('kq-refresh'), st = $('kq-main').scrollTop;
    if (rb) { rb.disabled = true; rb.textContent = '⏳ 更新中…'; }
    if (!quiet) $('kq-main').innerHTML = '<div id="kq-msg">讀取中…</div>';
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
      markToday(RAWALL);
      ALL = RAWALL.filter(function (d) { return VIS[d.student] || VIS_TODAY[d.student]; });
      fillSel('kq-sub', uniq('subject')); fillSel('kq-gr', uniq('grade')); fillSel('kq-cls', uniq('cls')); fillSel('kq-t', uniq('teacher'));
      if (APP === 'guide') renderGuide(); else if (APP === 'both') renderBoth(); else if (APP === 'admin') renderAdmin(); else render();
      LIVE_AT = new Date(); startLive(); liveStamp();
      LOADING = false; if (rb) { rb.disabled = false; rb.textContent = '🔄 重新整理'; }
      if (quiet) { $('kq-main').scrollTop = st; toast('✅ 已重新整理（' + new Date().toTimeString().slice(0, 5) + '）'); }
    }).catch(function (err) {
      LOADING = false; if (rb) { rb.disabled = false; rb.textContent = '🔄 重新整理'; }
      if (quiet) { toast('⚠ 重新整理失敗：' + esc(err.message) + '<br>請確認米豆奶還在登入狀態'); return; }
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
    if (APP === 'guide') { renderGuide(); return; }
    if (APP === 'both') { renderBoth(); return; }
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
      if (stv === 'pend') return d.hwPending || d.qzPending || d.doneToday;
      if (stv === 'today') return d.doneToday;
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
          return '<tr' + (d.doneToday ? ' class="kq-dt"' : '') + '><td>' + esc(d.date.slice(5)) + (d.doneToday ? '<div>' + badge(true, '✓ 今天完成') + '</div><div class="kq-muted">記得登記</div>' : '') + '</td>' +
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
      var dt = recs.filter(function (d) { return d.doneToday; });
      info[n] = { dt: dt, pend: pend, subj: subj, hw: hw, qz: qz, today: !!VIS_TODAY[n], cnt: v.length, last: v.map(function (x) { return x.tin; }).sort().pop() || '' };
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
          '<td>' + (I.hw ? badge(false, '作業 ' + I.hw) : '') + (I.qz ? badge(false, '小考 ' + I.qz) : '') + (I.dt.length ? '<span class="kq-b kq-dtb">✓ 今天完成 ' + I.dt.length + '</span>' : '') + (!I.hw && !I.qz && !I.dt.length ? badge(true, '無') : '') + '</td></tr>';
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
        }).join('') : '<div class="kq-tip-r kq-muted">沒有未完成的作業或小考</div>') +
          (info[n].dt.length ? '<div class="kq-tip-h" style="margin-top:6px;color:#1a7f37">✓ 今天完成 ' + info[n].dt.length + ' 筆（記得登記）</div>' + info[n].dt.map(function (d) { return '<div class="kq-tip-r"><b>' + esc(d.date.slice(5)) + '</b> ' + esc(d.cls) + (d.hasHw && d.hwTrack ? '<div>作業：' + esc(d.hwText) + '</div>' : '') + (d.hasQz && d.qzTrack ? '<div>小考：' + esc(d.qzText) + '</div>' : '') + (d.note ? '<div class="kq-muted">備註：' + esc(d.note) + '</div>' : '') + '</div>'; }).join('') : '');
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
  var BOTH_OPEN = {}, BOTH_ALL = false, TODO_OPEN = {}, TODO_ALL = false, APP = 'jie', ATAB = 'todo', KBOOK = null, LOGROWS = [], CLS_CACHE = {}, ADATE = '', SHOWALLH = false;
  try { APP = localStorage.getItem('kq-app') || 'both'; if (!localStorage.getItem('kq-both-seen')) { APP = 'both'; localStorage.setItem('kq-both-seen', '1'); } } catch (e) {}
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
    if (m === 'guide') renderGuide(); else if (m === 'both') renderBoth(); else if (m === 'admin') renderAdmin(); else render();
  }
  function loadAdminExtra() {
    CLS_CACHE = {}; UNF7 = null;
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

  // ===== 📖 須知 mode =====
  var GDOC = null, GSEC = 'flow', GQ = '', GHIT = '';
  function goGuide(anchor) { GSEC = anchor || 'flow'; GQ = ''; GHIT = anchor; setApp('guide'); }
  function loadGuide() {
    if (GDOC) return Promise.resolve(GDOC);
    var bin = Uint8Array.from(atob(DOC_GZ), function (c) { return c.charCodeAt(0); });
    return new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).text().then(function (h) {
      var d = new DOMParser().parseFromString(h, 'text/html'), main = d.querySelector('main'), secs = [], grp = '', cur = null;
      Array.prototype.slice.call(main.children).forEach(function (el) {
        if (el.tagName === 'H1') { grp = el.textContent.trim(); cur = null; return; }
        if (el.tagName === 'H2') { cur = { id: el.id, title: el.textContent.trim(), grp: grp, html: '' }; secs.push(cur); }
        if (cur) cur.html += el.outerHTML;
      });
      GDOC = secs; return secs;
    });
  }
  var FLOW = [
    ['上班', '拿「作業小考完成登記表」，表頭填今天日期、自己的名字', ['上班時行政會交付登記表；下班前要交回', '「不要編輯」米豆奶，填登記表就好']],
    ['學生進班', '確認學生有簽到（臉部辨識）', ['路徑：系統＞K書中心系統＞登入紀錄', '機器辨識不了：K書中心＞登入／出 輸入姓名手動簽到，秒數改 00（家長會收到通知，小心使用）', '還是不能簽 → 可能時數異常，告訴 K中行政老師']],
    ['學生進班', '在登記表填「學生姓名」「今日欲完成」', ['只填補習班的作業、小考；自習、問學校作業不用填', '班級至少填年級＋科目，例：國二數學資優 → 「國二數」', '一天要完成一個以上課程，分開填', '教師日誌寫「今日是否有作業／小考：否」＝不在 K中處理，略過', '高中課程的作業 K中一律不處理']],
    ['學生進班', '問今天要完成什麼，並看上週有沒有未完成', ['用本工具「解題」模式點學生：黃框是該班老師的規定，表格是未完成項目', '上週有未完成 → 督促完成或約時間，並告訴 K中行政老師']],
    ['批改', '找教師日誌確認範圍，再拿解答批改', ['路徑：系統＞聯絡簿系統＞聯絡簿填寫＞選日期＞選班級', '批改前一定先確認範圍', '先到該班櫃子拿紙本解答；沒有紙本才用米豆奶上的解答檔', '答案好像有錯：先對紙本答案，紙本也沒改 → 告訴 K中行政老師；不要直接跟學生說答案錯', '同時有人要批改又要解題 → 立刻請行政老師協助']],
    ['批改', '改完馬上勾「已批改，未檢討」，考卷紅筆寫「未訂正」＋分數', ['批改後請學生先自行訂正，不會的再來問', '各班老師的特別要求看學生頁黃框，或本頁「4. 各班老師特殊要求」']],
    ['檢討', '檢討、控制時間', ['順序：批改作業 → 檢討作業 → 批改小考 → 檢討小考；作業檢討完才能小考', '單次解題 15～20 分鐘；超時請學生排隊並告知等待時間', '學生自行檢討每 10 分鐘看一次，超過 20 分鐘直接幫他檢討', '小考 1 小時內', '國小、國中生要盯著把錯誤訂正寫在作業考卷上；國一要檢查每個錯題都有訂正過程', '卡題：看詳解或問在場解題老師，還不行就回報行政老師']],
    ['登記', '登記檢討結果', ['小考檢討完：把「未訂正」劃掉寫 OK；只檢討部分就保留「未訂正」，在「其他」寫進度', '教師日誌範圍全部完成，才可勾「檢討完成」並寫檢討老師', '學生自己檢討 → 檢討老師寫學生本人；老師上課檢討 → 寫「上課老師」', '答對率、分數填「其他」；同堂多份考卷分數填同欄並註明考卷名稱', '學生說寫完但米豆奶沒紀錄 → 請他拿作業來檢查，問是誰檢討的再登記']],
    ['隨時', '維持自習室秩序、注意自己的規範', ['看學生有沒有睡覺、聊天打鬧，可不定時進自習室', '和學生互動時不做自己的事、不滑手機', '上班待在自習室或解題區，不外出、不趴睡；吃飽再上班']],
    ['學生離開', '確認學生完成進度', ['離開前確認今天要完成的有沒有完成，登記表有沒有記到']],
    ['下班', '交接、交登記表', ['負責的學生轉交給現場老師', '檢查登記表是否完整，交給 K中行政老師', '所有考卷一律留下交給行政老師']]
  ];
  var PERIODIC = [
    { t: '週日 K中段考複習', when: '段考日前一週的週日', m: [], d: ['開放學生到 K中複習（會安排解題老師）', '問家長、學生參加意願及要不要練習卷，統計人數與名單', '從題庫找段考範圍題目出考卷，交代給當天負責的解題老師', '出考卷只保留文言文教育、科目、範圍，其餘欄位一律刪除'], a: 'k中行政工作事項' },
    { t: '段考卷蒐集', when: '每次段考後', m: [], d: ['國中、高中每次段考各科考卷，一間學校一個年級一份即可；國中務必拿到正確答案', '用掃描全能王做成 PDF，上傳雲端「暫存區」，檔名貼到 LINE 群組記事本「段考卷蒐集（檔名紀錄）」', '詳細步驟、檔名格式、5 種檔案類型 → 「10. 蒐集段考卷步驟」'], a: '蒐集段考卷步驟' },
    { t: '解題老師考試', when: '每年 2、6、10 月中', m: [2, 6, 10], d: ['歷史紀錄、題庫與答案：Google Drive (G:)＞我的雲端硬碟＞自習班老師資料夾', '修改 Google 報名表單、設截止日，把連結傳到 LINE 自習班老師群組；報名後主動確認填表內容', '考完用官方帳號告知結果、時薪、解題老師規範，並詢問排班意願', '時薪＝底薪 300 元＋通過科目數 × 50 元，考試下個月起適用 4 個月；算完告訴本部櫃台可排班時間及時薪', '考試情況與結果做成 Excel 紀錄'], a: 'k中行政工作事項' },
    { t: '回覆官方帳號家長問題', when: '不定期', m: [], d: ['本部櫃台會釘選家長問題並通知行政，確認後回覆；也可主動檢查和 K中有關的訊息', '常見：作業小考完成進度、學習狀況 → 用「解題」模式查學生', '聯絡簿的家長回覆 → 行政模式「家長回覆」分頁'], a: '不定期工作' },
    { t: '讀書計畫', when: '有人交代時', m: [], d: ['本部櫃台／家長／老師／學生交代時，在規定時間內用表格製作，和家長、學生確認可行', 'K中、學生各留一份；以週為單位安排，避免日進度', '確認練習範圍、從題庫出題；依計畫監督並紀錄執行狀況'], a: '不定期工作' }
  ];
  function lsGet(k, d) { try { return JSON.parse(localStorage.getItem(k) || '') || d; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function renderGuide() {
    if (APP !== 'guide') return Promise.resolve();
    $('kq-sum').innerHTML = '📖 工作須知：左邊選章節或搜尋。勾選只存在這台電腦。';
    if (!GDOC) $('kq-main').innerHTML = '<div id="kq-msg">讀取中…</div>';
    return loadGuide().then(function (secs) {
      var own = [['flow', '🧭 解題老師上班流程', '解題'], ['periodic', '🗓 週期性／不定期工作', '行政']];
      var target = GSEC, hitEl = null;
      if (!own.some(function (o) { return o[0] === target; }) && !secs.some(function (x) { return x.id === target; })) {
        secs.forEach(function (x) { if (x.html.indexOf('id="' + target + '"') >= 0) { GSEC = x.id; hitEl = target; } });
        if (!hitEl) GSEC = 'flow';
      }
      var nav = '<div class="kq-gn"><input id="kq-gq" placeholder="🔍 搜尋須知（例：時數、A4、柏勳）" value="' + esc(GQ) + '">';
      ['解題', '行政', '共用資料'].forEach(function (g) {
        nav += '<div class="h">' + g + '</div>';
        own.forEach(function (o) { if (o[2] === g) nav += '<a data-s="' + o[0] + '" class="' + (GSEC === o[0] && !GQ ? 'on' : '') + '">' + o[1] + '</a>'; });
        secs.forEach(function (x) { if (x.grp === g) nav += '<a data-s="' + esc(x.id) + '" class="' + (GSEC === x.id && !GQ ? 'on' : '') + '">' + esc(x.title) + (x.id === 'k中行政工作事項檢核表' ? '（新人打勾）' : '') + '</a>'; });
      });
      nav += '<div style="margin-top:10px"><a id="kq-gfull">🖼 開有截圖的完整版</a><a id="kq-gpath" class="kq-muted" style="font-size:12px">⚙ 設定本機檔案位置</a></div></div>';
      var content = '';
      if (GQ) {
        var q = GQ.toLowerCase(), res = [];
        secs.forEach(function (x) {
          var box = document.createElement('div'); box.innerHTML = x.html;
          box.querySelectorAll('li,p,tr,h3,blockquote').forEach(function (el, i) {
            if (el.querySelector('li,p,tr')) return;
            var t = el.textContent.replace(/\s+/g, ' ').trim();
            if (t.toLowerCase().indexOf(q) >= 0) res.push({ s: x, i: i, t: t, tag: el.tagName });
          });
        });
        FLOW.forEach(function (f) { var t = f[1] + '：' + f[2].join('；'); if (t.toLowerCase().indexOf(q) >= 0) res.push({ s: { id: 'flow', title: '🧭 解題老師上班流程' }, t: t }); });
        PERIODIC.forEach(function (p) { var t = p.t + '：' + p.d.join('；'); if (t.toLowerCase().indexOf(q) >= 0) res.push({ s: { id: 'periodic', title: '🗓 週期性／不定期工作' }, t: t }); });
        content = '<h2>搜尋「' + esc(GQ) + '」：' + res.length + ' 筆</h2>' + (res.length ? res.map(function (r) {
          var t = esc(r.t).replace(new RegExp(esc(GQ).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), function (m) { return '<mark>' + m + '</mark>'; });
          return '<a class="kq-sr" data-s="' + esc(r.s.id) + '" data-i="' + (r.i == null ? '' : r.i) + '"><span class="kq-muted">' + esc(r.s.title) + '</span><br>' + t + '</a>';
        }).join('') : '<p class="kq-muted">找不到，換個關鍵字試試。</p>');
      } else if (GSEC === 'flow') {
        var td = ymd(new Date()), key = 'kq-flow-' + td, done = lsGet(key, {});
        var nd = FLOW.filter(function (f, i) { return done[i]; }).length;
        content = '<h2>🧭 解題老師上班流程 <span class="kq-muted" style="font-size:13px;font-weight:400">今天已完成 ' + nd + ' / ' + FLOW.length + '（每天重新開始）</span></h2><p class="kq-muted">照順序做；點標題展開細節。學生的作業小考狀態和各班規定，切回「解題」模式點學生姓名看。</p>' +
          '<div class="kq-todo">' + FLOW.map(function (f, i) {
            return '<div class="kq-ti' + (done[i] ? ' ok' : '') + '"><div class="kq-th"><input type="checkbox" data-i="' + i + '"' + (done[i] ? ' checked' : '') + '><span class="kq-tt"><span class="kq-b kq-na">' + f[0] + '</span> ' + esc(f[1]) + ' <span class="kq-tw">▾</span></span></div><div class="kq-td" style="display:none"><ul>' + f[2].map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div></div>';
          }).join('') + '</div>';
      } else if (GSEC === 'periodic') {
        var mo = new Date().getMonth() + 1;
        content = '<h2>🗓 週期性／不定期工作</h2><p class="kq-muted">不是每天做，但時間到了要記得。這個月要注意的會用黃底標出。</p>' + PERIODIC.map(function (p) {
          var now = p.m.indexOf(mo) >= 0;
          return '<div class="kq-card' + (now ? ' now' : '') + '"><b>' + esc(p.t) + '</b> <span class="kq-b ' + (now ? 'kq-mid' : 'kq-na') + '">' + esc(p.when) + (now ? '・就是這個月' : '') + '</span><ul>' + p.d.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul><a class="kq-tdoc" data-s="' + esc(p.a) + '">看須知原文 →</a></div>';
        }).join('');
      } else {
        var sec = secs.filter(function (x) { return x.id === GSEC; })[0];
        content = sec.html;
      }
      $('kq-main').innerHTML = '<div class="kq-gw">' + nav + '<div class="kq-gc" id="kq-gc">' + content + '</div></div>';
      var gc = $('kq-gc');
      // onboarding checklist persistence
      if (!GQ && GSEC === 'k中行政工作事項檢核表') {
        var ob = lsGet('kq-onboard', {}), boxes = gc.querySelectorAll('input[type=checkbox]');
        boxes.forEach(function (cb, i) { cb.disabled = false; var k = cb.parentNode.textContent.trim().slice(0, 40); cb.checked = !!ob[k]; cb.onchange = function () { ob[k] = cb.checked; lsSet('kq-onboard', ob); upd(); }; });
        var pg = document.createElement('div'); pg.className = 'kq-arow'; gc.insertBefore(pg, gc.children[1]);
        function upd() { var n = Array.prototype.filter.call(boxes, function (b) { return b.checked; }).length; pg.innerHTML = badge(n === boxes.length ? true : 'mid', '新人熟悉進度 ' + n + ' / ' + boxes.length) + '<span class="kq-muted">　勾選會一直保留在這台電腦（不會每天重來）</span> <button id="kq-obr">全部清除</button>'; $('kq-obr').onclick = function () { if (confirm('清除所有新人檢核勾選？')) { ob = {}; lsSet('kq-onboard', ob); boxes.forEach(function (b) { b.checked = false; }); upd(); } }; }
        upd();
      }
      if (!GQ && GSEC === 'flow') {
        gc.querySelectorAll('.kq-todo input').forEach(function (cb) { cb.onchange = function () { var key = 'kq-flow-' + ymd(new Date()), dn = lsGet(key, {}); dn[cb.getAttribute('data-i')] = cb.checked; lsSet(key, dn); renderGuide(); }; });
        gc.querySelectorAll('.kq-tt').forEach(function (t) { t.onclick = function () { var d = t.closest('.kq-ti').querySelector('.kq-td'), op = d.style.display === 'none'; d.style.display = op ? '' : 'none'; t.querySelector('.kq-tw').textContent = op ? '▴' : '▾'; }; });
      }
      $('kq-main').querySelectorAll('.kq-gn a[data-s], .kq-tdoc[data-s]').forEach(function (a) { a.onclick = function () { GSEC = a.getAttribute('data-s'); GQ = ''; GHIT = ''; renderGuide(); $('kq-main').scrollTop = 0; }; });
      gc.querySelectorAll('.kq-sr').forEach(function (a) { a.onclick = function () { GSEC = a.getAttribute('data-s'); var i = a.getAttribute('data-i'); GQ = ''; GHIT = i === '' ? '' : '#' + i; renderGuide(); }; });
      gc.querySelectorAll('a[href^="#"]').forEach(function (a) { a.onclick = function (ev) { ev.preventDefault(); goGuide(decodeURIComponent(a.getAttribute('href').slice(1))); }; });
      $('kq-gfull').onclick = function () { openLocal(/^(flow|periodic)$/.test(GSEC) || GQ ? '' : GSEC); };
      $('kq-gpath').onclick = setLocalPath;
      var qi = $('kq-gq'), tmr; qi.oninput = function () { clearTimeout(tmr); tmr = setTimeout(function () { GQ = qi.value.trim(); renderGuide().then(function () { var n = $('kq-gq'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }); }, 300); };
      var hit = null;
      if (hitEl) hit = gc.querySelector('[id="' + hitEl.replace(/"/g, '') + '"]');
      else if (GHIT && GHIT.charAt(0) === '#') hit = gc.querySelectorAll('li,p,tr,h3,blockquote')[+GHIT.slice(1)];
      GHIT = '';
      if (hit) { hit.classList.add('kq-hit'); setTimeout(function () { if (hit.scrollIntoView) hit.scrollIntoView({ block: 'center' }); }, 30); }
    }).catch(function (err) { $('kq-main').innerHTML = '<div id="kq-msg">須知讀取失敗：' + esc(err.message) + '</div>'; });
  }
  function computeAdmin() {
    var td = ymd(new Date());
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
    return { recentVis: recentVis, askRe: askRe, RAW: RAW, lastMon: lastMon, lastSun: lastSun, lastWeek: lastWeek, low: low, odd: odd, chk: chk, reps: reps, repAsk: repAsk };
  }
  function todoItems(A) {
    var chk = A.chk, lastWeek = A.lastWeek, low = A.low, repAsk = A.repAsk;
      var todayN = Object.keys(VIS_TODAY).length, inNow = Object.keys(VIS_TODAY).filter(function (n) { return VIS_TODAY[n].some(function (x) { return !x.tout; }); }).length;
      return [
        ['keep', '看 Keep（K中每日備忘）與特殊事項', '', '附錄3', [
          'Keep＝Google Keep 共用記事「K中每日備忘」（釘選在最上面），K中電腦上直接開',
          '到班先看 Keep：自己負責的事項都要回覆',
          '「特殊事項」每次上班都要重新看一次（可能有新交代）',
          '教師日誌沒填、還沒完成的，記在 Keep 的「未填教師日誌」：只寫「10/24國三自」＝老師還沒填；檢查有問題就括號註明，例「10/23國三自(作業答案未上傳)」',
          '前一天的教師日誌未填，櫃台會通知；「前一天之前」的未填，K中要自己通知老師',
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
  }


  // ===== 即時更新今天的到班名單（只讀取登入紀錄）=====
  var LOADING = false, LIVE_T = null, LIVE_ON = true, LIVE_AT = null, LIVE_PENDING = false, LIVE_SEC = 60;
  try { LIVE_ON = localStorage.getItem('kq-live') !== 'off'; } catch (e) {}
  function startLive() { if (LIVE_T) return; LIVE_T = setInterval(pollToday, LIVE_SEC * 1000); }
  function liveStamp() {
    var el = $('kq-live'); if (!el) return;
    el.innerHTML = (LIVE_ON ? '🟢 即時更新' : '⏸ 已暫停') + (LIVE_AT ? '・' + LIVE_AT.toTimeString().slice(0, 5) : '');
  }
  function toast(html) {
    var t = document.createElement('div'); t.className = 'kq-toast'; t.innerHTML = html;
    root.appendChild(t); setTimeout(function () { t.style.opacity = '0'; }, 7000); setTimeout(function () { t.remove(); }, 7600);
  }
  function rerenderLive() {
    var ae = document.activeElement;
    if (ae && root.contains(ae) && /INPUT|SELECT|TEXTAREA/.test(ae.tagName) && ae.type !== 'checkbox') { LIVE_PENDING = true; return; }
    LIVE_PENDING = false; tipHide();
    var st = $('kq-main').scrollTop;
    if (APP === 'both') renderBoth();
    else if (APP === 'jie') render();
    else if (APP === 'admin' && (ATAB === 'sign' || ATAB === 'todo')) renderAdmin();
    $('kq-main').scrollTop = st;
  }
  root.addEventListener('focusout', function () { if (LIVE_PENDING) setTimeout(rerenderLive, 50); });
  function pollToday() {
    if (!LIVE_ON || root.style.display === 'none' || document.hidden) return;
    var td = ymd(new Date());
    post('/yii/battle/battle-login-all', { other: { template: 'attendances', start_time: td, end_time: td } }).then(function (rows) {
      var m = {}, lr = [];
      rows.forEach(function (r) {
        var n = decode(r[1]); if (!n) return;
        var x = { tin: decode(r[2]), tout: decode(r[3]), cost: decode(r[4]) };
        (m[n] = m[n] || []).push(x); lr.push({ name: n, tin: x.tin, tout: x.tout, cost: x.cost });
      });
      var sig = function (o) { return Object.keys(o).sort().map(function (n) { return n + ':' + o[n].map(function (x) { return x.tin + '-' + x.tout; }).join(','); }).join('|'); };
      LIVE_AT = new Date();
      if (sig(m) === sig(VIS_TODAY)) { liveStamp(); return; }
      var came = [], left = [];
      Object.keys(m).forEach(function (n) {
        var old = VIS_TODAY[n] || [];
        m[n].forEach(function (x) {
          var o = old.filter(function (y) { return y.tin === x.tin; })[0];
          if (!o) came.push(n + ' ' + x.tin.slice(11, 16));
          else if (!o.tout && x.tout) left.push(n + ' ' + x.tout.slice(11, 16));
        });
      });
      VIS_TODAY = m;
      Object.keys(m).forEach(function (n) {
        var v = VIS[n] = VIS[n] || [];
        m[n].forEach(function (x) { var o = v.filter(function (y) { return y.tin === x.tin; })[0]; if (o) { o.tout = x.tout; o.cost = x.cost; } else v.push(x); });
      });
      LOGROWS = LOGROWS.filter(function (x) { return x.tin.slice(0, 10) !== td; }).concat(lr);
      ALL = RAWALL.filter(function (d) { return VIS[d.student] || VIS_TODAY[d.student]; });
      if (came.length || left.length) toast((came.length ? '🔔 新到班：<b>' + esc(came.join('、')) + '</b>' : '') + (came.length && left.length ? '<br>' : '') + (left.length ? '👋 簽退：' + esc(left.join('、')) : ''));
      liveStamp(); rerenderLive();
    }).catch(function () { liveStamp(); });
  }

  // ===== 米豆奶操作指南（路徑＋步驟＋規定；只帶你到頁面，不替你修改）=====
  var OPS = {
    cw: { t: '登記作業／小考進度', path: ['系統', '聯絡簿系統', '聯絡簿填寫'], m: ['聯絡簿填寫'],
      s: ['選「上課日期」→ 選「班級」→ 找到學生那一列', '「作業是否寫完成」「作業是否檢討完成」照實際選；選「作業檢討老師」', '小考同上；有分數填「小考成績」', '「備註」寫完成日期＋項目（下面可一鍵複製）', '存檔前再看一次，家長看得到'],
      r: ['備註格式：「6/1作業改完，未檢討」「6/1作業完成」「6/1作業未寫完」（小考同）；不只一項要標示項目', '教師日誌範圍全部完成，才可勾「檢討完成」並選檢討老師', '老師指定上課檢討的 → 檢討老師選「上課老師」', '作業有考卷時，分數登記在備註欄；柏勳班答對率登記在講義＋備註欄', '所有高中課程的作業 K中不處理', '家長看得到備註，用詞注意'] },
    login: { t: '手動簽到／簽退', path: ['系統', 'K書中心系統', 'K書中心', '登入／出'], m: ['登入/出', '登入／出', '登入/登出'],
      s: ['輸入學生姓名', '手動簽到的秒數改成 00', '簽完到「登入紀錄」確認'],
      r: ['學生一定要先試人臉辨識', '家長會收到通知，小心使用', '還是無法簽到 → 可能時數異常，看「時數不足處理」'] },
    logrec: { t: '查看／修正簽到退紀錄', path: ['系統', 'K書中心系統', '登入紀錄'], m: ['登入紀錄', '登入記錄'],
      s: ['找到學生當天的紀錄', '時間不確定先調閱監視器', '手動修正簽到或簽退時間（例如沒簽退、跨天）'],
      r: ['每天下班前檢查當天整天的紀錄', '修正後時數會跟著變，修之前先確認'] },
    hours: { t: '時數不足、時數異常處理', path: ['系統', 'K書中心系統', 'K書中心', '登入／出'], m: ['登入/出', '登入／出', '登入/登出'],
      s: ['通知在右上角站內訊息＞查看歷史訊息＞其他站內訊息（低於 2 小時、時數為 0）', '在「登入／出」右側搜尋學生姓名，看欠餘時數', '到「登入紀錄」查簽到退有沒有異常（例如跨天），有就修正', '沒有異常 → K中時數用完：用官方帳號通知家長，詢問是否購買時數', '處理完留言在 Keep「K中每日備忘」'],
      r: ['剩餘＝本月剩餘贈送＋剩餘自購', '低於 2 小時就要處理'] },
    notify: { t: '發送上週未完成通知', path: ['管理', '主管簽核'], m: ['主管簽核'],
      s: ['點班級 → 往下滑出現「預發通知」', '選日期 → 點「同意」', '每天發送；家長會立刻收到'],
      r: ['送出前用本工具「待處理＞上週未完成」核對名單', '送出就無法收回，日期要選對'] },
    journal: { t: '查教師日誌、列印資料', path: ['系統', '聯絡簿系統', '聯絡簿填寫'], m: ['聯絡簿填寫'],
      s: ['選日期 → 選班級，看作業／小考範圍', '對照下方上傳的檔案和日誌內容是否一致', '列印：考卷份數＝該班人數，解答印 1 份'],
      r: ['老師填寫截止是隔日中午 12 點', '答案印 A4；考卷、校用卷 B4（柏勳自編卷 A3 雙面）', '每張紙本寫上教師日誌的日期與班級', '沒填的記到 Keep「未填教師日誌」；更早的要自己通知老師'] },
    student: { t: '查學生資料（班級、家長聯絡）', path: ['資料', '學生資料'], m: ['學生資料'],
      s: ['搜尋學生姓名', '可看上課班級、學校、年級、照片、家長聯絡方式'], r: ['家長資料只用於工作聯繫'] },
    reply: { t: '回覆家長', path: ['官方帳號（LINE）', '或 聯絡簿家長回覆'], m: [],
      s: ['本部櫃台會釘選家長問題並通知行政', '先用本工具查該學生的作業小考進度', '確認後在官方帳號回覆'],
      r: ['常見問題：作業小考完成進度、學習狀況', '不確定的先問上課老師或正職老師再回'] }
  };
  function findMenu(labels) {
    var as = document.querySelectorAll('a'), norm = function (x) { return String(x).replace(/\s+/g, '').replace(/／/g, '/'); };
    var want = (labels || []).map(norm);
    for (var i = 0; i < as.length; i++) { var a = as[i]; if (root.contains(a)) continue; var t = norm(a.textContent); if (want.indexOf(t) >= 0) return a; }
    return null;
  }
  function openMenu(key) {
    var o = OPS[key]; if (!o) return;
    var a = findMenu(o.m);
    if (!a) { toast('請在米豆奶左側選單點：<b>' + esc(o.path.join(' ＞ ')) + '</b>'); return; }
    var h = a.getAttribute('href') || '';
    if (h && !/^(#|javascript:)/i.test(h)) { window.open(a.href, '_blank'); toast('已在新分頁打開：' + esc(o.path.join(' ＞ '))); }
    else { root.style.display = 'none'; a.click(); toast('已切到米豆奶：' + esc(o.path.join(' ＞ ')) + '（右下角「K中查詢」可回來）'); }
  }
  function pathHtml(o) { return '<span class="kq-path">' + o.path.map(function (p) { return '<span>' + esc(p) + '</span>'; }).join('<i>＞</i>') + '</span>'; }
  function opsCard(key, extra) {
    var o = OPS[key]; if (!o) return '';
    return '<div class="kq-ops"><div class="kq-opsh"><b>🧭 ' + esc(o.t) + '</b>' + (o.m.length ? '<button class="kq-om" data-m="' + key + '">🔗 在米豆奶打開</button>' : '') + '</div>' +
      '<div>' + pathHtml(o) + '</div>' + (extra || '') +
      '<div class="kq-opsc"><div><b>步驟</b><ol>' + o.s.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol></div>' +
      '<div><b>規定</b><ul>' + o.r.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div></div></div>';
  }
  function opsTip(key) { var o = OPS[key]; return o ? '<div class="kq-tip-h">🧭 ' + esc(o.t) + '</div><div class="kq-tip-r">' + esc(o.path.join(' ＞ ')) + '</div><div class="kq-muted">點一下在米豆奶打開這一頁</div>' : ''; }
  function mdToday() { var d = new Date(); return (d.getMonth() + 1) + '/' + d.getDate(); }
  function noteChips(d) {
    var md = mdToday(), out = [];
    if (d.hasHw && d.hwTrack && !d.hsHw) out.push(['作業', d.hwDone && d.hwRev ? '作業完成' : d.hwDone ? '作業改完，未檢討' : '作業未寫完']);
    if (d.hasQz && d.qzTrack) out.push(['小考', d.qzDone && d.qzRev ? '小考完成' : d.qzDone ? '小考改完，未檢討' : '小考未寫完']);
    var all = ['作業完成', '作業改完，未檢討', '作業未寫完', '小考完成', '小考改完，未檢討', '小考未寫完'].filter(function (x) { return out.some(function (o) { return x.indexOf(o[0]) === 0; }); });
    var sug = out.map(function (o) { return md + o[1]; }).join('；');
    return '<div class="kq-notes"><b>備註一鍵複製</b>' + (sug ? '<button class="kq-cp main" data-c="' + esc(sug) + '"' + tipAttr('依米豆奶目前狀態建議的備註；點一下複製') + '>📋 ' + esc(sug) + '</button>' : '') +
      all.map(function (x) { return '<button class="kq-cp" data-c="' + esc(md + x) + '">' + esc(md + x) + '</button>'; }).join('') + '</div>';
  }
  function regGuide(d) {
    var rs = rulesFor(d.teacher, d.cls);
    return '<div class="kq-rd">' + (d.note ? '<div><b>目前備註</b>：' + esc(d.note) + '</div>' : '<div class="kq-muted">目前沒有備註</div>') + (d.score ? '<div><b>成績</b>：' + esc(d.score) + '</div>' : '') +
      (d.files.length ? '<div><b>檔案</b>：' + d.files.map(function (f) { return '<a target="_blank" href="' + esc(f.href) + '">' + esc(f.name) + '</a>'; }).join('　') + '</div>' : '') +
      '<div><b>老師規定</b>' + (rs.length ? '<ul>' + rs.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '：依通則') + '</div>' +
      '<div class="kq-where">📍 到米豆奶登記：' + pathHtml(OPS.cw) + ' → 日期 <b>' + esc(d.date) + '</b> → 班級 <b>' + esc(d.cls) + '</b> → <b>' + esc(d.student) + '</b> <button class="kq-om" data-m="cw">🔗 打開</button></div>' +
      noteChips(d) +
      '<div class="kq-muted">檢討老師：上課老師檢討選「上課老師」；學生自己檢討寫學生本人（登記表）；範圍全部完成才勾檢討完成。</div></div>';
  }
  function copyText(t, el) {
    function ok() { if (el) { var o = el.textContent; el.textContent = '✓ 已複製'; setTimeout(function () { el.textContent = o; }, 1200); } }
    try { navigator.clipboard.writeText(t).then(ok, function () { prompt('複製', t); }); } catch (e) { prompt('複製', t); }
  }
  // ===== ⚡ 解題＋行政 =====
  var BOTH_RT = 'stu', BOTH_GO = {}, BOTH_PH = {}, BOTH_EXP = {}, BOTH_ROW = {}, BOTH_SF = 'all', BOTH_Q = '', UNF7 = null;
  function renderBoth() {
    if (APP !== 'both') return;
    tipHide();
    var td = ymd(new Date()), A = computeAdmin(), items = todoItems(A), IT = {};
    items.forEach(function (it) { IT[it[0]] = it; });
    var names = Object.keys(VIS_TODAY), isIn = function (n) { return VIS_TODAY[n].some(function (x) { return !x.tout; }); };
    var inNow = names.filter(isIn);
    var dA = lsGet('kq-todo-' + td, {}), dF = lsGet('kq-flow-' + td, {});
    var PH = [
      ['☀ 到班先做', ['a:keep', 'a:log', 'f:0', 'a:tutor']],
      ['👦 學生來了（每位學生都跑一次）', ['f:1', 'f:2', 'f:3', 'f:4', 'f:5', 'f:6', 'f:7', 'a:reg']],
      ['👀 隨時注意', ['a:order', 'f:8', 'a:rep', 'a:tel']],
      ['🌙 下班前', ['f:9', 'a:sign', 'a:form', 'a:file', 'a:week', 'a:hrs', 'f:10']]
    ];
    var OPMAP = { 'a:log': 'journal', 'a:sign': 'logrec', 'a:reg': 'cw', 'a:week': 'notify', 'a:hrs': 'hours', 'a:rep': 'reply', 'f:1': 'login', 'f:4': 'journal', 'f:7': 'cw' };
    function isDone(c) { return c.charAt(0) === 'a' ? !!dA[c.slice(2)] : !!dF[c.slice(2)]; }
    var nextCode = null; PH.forEach(function (p) { p[1].forEach(function (c) { if (!nextCode && !isDone(c)) nextCode = c; }); });
    function itemHtml(code) {
      var t = code.charAt(0), k = code.slice(2), title, det, go = '', shot = '', doc = '', on = isDone(code);
      if (t === 'a') { var it = IT[k]; if (!it) return ''; title = it[1]; det = it[4]; go = it[2]; shot = it[3]; doc = it[5]; }
      else { var f = FLOW[+k]; title = f[1]; det = f[2]; }
      var open = BOTH_OPEN[code], nx = code === nextCode;
      var tipH = '<div class="kq-tip-h">' + esc(title) + '</div><ul style="margin:2px 0;padding-left:18px">' + det.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul><div class="kq-muted">點一下展開；勾方框代表完成</div>';
      return '<div class="kq-ti' + (on ? ' ok' : '') + (nx ? ' next' : '') + '"><div class="kq-th"><input type="checkbox" data-c="' + code + '"' + (on ? ' checked' : '') + '>' +
        '<span class="kq-tt" data-c="' + code + '"' + tipAttr(tipH) + '>' + (nx ? '<span class="kq-b kq-nx">下一步</span>' : '') + esc(title) + ' <span class="kq-tw">' + (open ? '▴' : '▾') + '</span></span>' +
        (go ? '<a class="kq-go" data-t="' + go + '"' + tipAttr('到行政模式的分頁看細節') + '>查看 →</a>' : '') + '</div>' +
        '<div class="kq-td"' + (open ? '' : ' style="display:none"') + '><ul>' + det.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' +
        (OPMAP[code] ? '<div class="kq-where">📍 ' + pathHtml(OPS[OPMAP[code]]) + ' <button class="kq-om" data-m="' + OPMAP[code] + '">🔗 打開</button></div>' : '') +
        (doc ? '<a class="kq-tdoc" data-a="' + esc(doc) + '">看須知原文 →</a>' : '') + (shot ? '　<a class="kq-tdoc" data-l="' + esc(shot === '附錄10' ? '附錄10-1' : shot) + '">🖼 看截圖（' + shot + '）→</a>' : '') + '</div></div>';
    }
    var total = 0, nd = 0;
    var phHtml = PH.map(function (p, i) {
      var pd = p[1].filter(isDone).length; total += p[1].length; nd += pd;
      var all = pd === p[1].length, open = BOTH_PH[i] == null ? !all : BOTH_PH[i];
      return '<div class="kq-ph" data-p="' + i + '"><span>' + (open ? '▾' : '▸') + ' ' + p[0] + '</span><span class="kq-b ' + (all ? 'kq-ok' : pd ? 'kq-mid' : 'kq-na') + '">' + pd + '/' + p[1].length + (all ? ' ✓' : '') + '</span></div>' +
        '<div class="kq-pb"' + (open ? '' : ' style="display:none"') + '>' + p[1].map(itemHtml).join('') + '</div>';
    }).join('');
    // ---- alert chips with hover previews ----
    var recsOf = {}; ALL.forEach(function (d) { (recsOf[d.student] = recsOf[d.student] || []).push(d); });
    function tm(x) { return x.tin.slice(11, 16) + '–' + (x.tout ? x.tout.slice(11, 16) : '在班'); }
    var al = [
      ['sign', '🚪 在班 ' + inNow.length + '／今天 ' + names.length, '', function () { return tipList('今天到班（' + names.length + ' 人）', names.map(function (n) { return '<b>' + esc(n) + '</b>　' + esc(VIS_TODAY[n].map(tm).join('、')) + (isIn(n) ? ' ' + badge('mid', '尚未簽退') : ''); }), '下班前確認每個人都有簽退'); }],
      ['hrs', '⌛ 時數不足 ' + A.low.length, A.low.length ? 'bad' : 'ok', function () { return tipList('剩餘時數低於 2 小時', A.low.slice(0, 15).map(function (k) { return '<b>' + esc(k.name) + '</b>　剩 ' + fmtMin(k.left) + (k.left <= 0 ? ' ' + badge(false, '用完') : ''); }), A.low.length > 15 ? '還有 ' + (A.low.length - 15) + ' 人' : '處理：查簽到退是否異常 → 沒異常就用官方帳號通知家長，處理完留言在 Keep'); }],
      ['sign', '⚠ 簽到退異常 ' + A.odd.length, A.odd.length ? 'bad' : 'ok', function () { return tipList('可能有問題的簽到退', A.odd.slice(0, 12).map(function (o) { return '<b>' + esc(o.x.name) + '</b>　' + esc(o.x.tin.slice(5, 16)) + '　' + esc(o.why.join('、')); }), '時間不確定可調閱監視器，到「登入紀錄」手動修正'); }],
      ['chk', '📝 登記待補 ' + A.chk.length, A.chk.length ? 'bad' : 'ok', function () { return tipList('米豆奶登記不完整', A.chk.slice(0, 12).map(function (d) { return '<b>' + esc(d.date.slice(5)) + ' ' + esc(d.student) + '</b>　' + esc(d.cls) + '<br><span class="kq-muted">' + esc(d._issues.join('；')) + '</span>'; }), '備註格式：6/1作業改完，未檢討／6/1作業完成／6/1作業未寫完'); }],
      ['week', '📣 上週未完成 ' + A.lastWeek.length, A.lastWeek.length ? '' : 'ok', function () { var g = {}; A.lastWeek.forEach(function (d) { (g[d.cls] = g[d.cls] || {})[d.student] = 1; }); return tipList('上週（' + A.lastMon.slice(5) + '～' + A.lastSun.slice(5) + '）未完成', Object.keys(g).sort().map(function (c) { return '<b>' + esc(c) + '</b>　' + esc(Object.keys(g[c]).join('、')); }), '到「管理＞主管簽核」點班級發送'); }],
      ['rep', '💬 家長可能要回 ' + A.repAsk, A.repAsk ? 'bad' : 'ok', function () { var askRe = /[?？]|請問|麻煩|是否|可以|能否|怎麼|為什麼|嗎/; return tipList('家長回覆（像問題的）', A.reps.filter(function (d) { return askRe.test(d._reply); }).slice(0, 8).map(function (d) { return '<b>' + esc(d.date.slice(5)) + ' ' + esc(d.student) + '</b>　' + esc(d._reply.slice(0, 80)); }), ''); }],
      ['unf', '⏰ 未填教師日誌 ' + (UNF7 ? UNF7.length : '…'), UNF7 ? (UNF7.length ? 'bad' : 'ok') : '', function () { return UNF7 ? tipList('近 7 天未填寫的教師日誌', UNF7.map(function (x) { return esc(x); }), '記在 Keep「未填教師日誌」；前一天的櫃台會通知，更早的要 K中自己通知老師') : '讀取中…'; }]
    ];
    // ---- students ----
    names.sort(function (a, b) { return (isIn(b) - isIn(a)) || (VIS_TODAY[a][0].tin < VIS_TODAY[b][0].tin ? -1 : 1); });
    var info = {};
    names.forEach(function (n) {
      var R = recsOf[n] || [], P = R.filter(function (d) { return d.hwPending || d.qzPending || d.doneToday; }).sort(function (a, b) { return (b.doneToday - a.doneToday) || (a.date < b.date ? 1 : -1); });
      info[n] = { dt: R.filter(function (d) { return d.doneToday; }).length, R: R, P: P, hw: P.filter(function (d) { return d.hwPending; }).length, qz: P.filter(function (d) { return d.qzPending; }).length };
    });
    var cnt = { all: names.length, in: inNow.length, pend: names.filter(function (n) { return info[n].P.length; }).length };
    var shown = names.filter(function (n) { return (BOTH_SF === 'all' || (BOTH_SF === 'in' ? isIn(n) : info[n].P.length)) && (!BOTH_Q || n.indexOf(BOTH_Q) >= 0); });
    function profileTip(n) {
      var I = info[n], cls = {}, left = kbookOf(n), v = VIS[n] || [];
      I.R.forEach(function (d) { cls[d.cls] = d.teacher; });
      return '<div class="kq-tip-h">' + esc(n) + '</div>' +
        '<div class="kq-tip-r">今天：' + esc(VIS_TODAY[n].map(tm).join('、')) + '<br>期間到班 ' + v.length + ' 次' + (left != null ? '<br>K書中心剩餘時數：' + fmtMin(left) + (left < 120 ? ' ' + badge(false, '不足 2 小時') : '') : '') + '</div>' +
        '<div class="kq-tip-r"><b>上課班級</b>' + (Object.keys(cls).length ? Object.keys(cls).sort().map(function (c) {
          var rs = rulesFor(cls[c], c);
          return '<div style="margin-top:3px">' + esc(c) + '<span class="kq-muted">（' + esc(cls[c]) + '）</span>' + (rs.length ? '<ul style="margin:0;padding-left:18px">' + rs.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') + '</div>';
        }).join('') : '<span class="kq-muted">　期間內沒有聯絡簿紀錄</span>') + '</div>' +
        '<div class="kq-muted">點姓名看完整明細</div>';
    }
    var stu = shown.map(function (n) {
      var I = info[n], subj = {}, left = kbookOf(n), exp = BOTH_EXP[n], lim = exp ? I.P.length : 3;
      I.R.forEach(function (d) { (subj[d.subject] = subj[d.subject] || {})[d.cls + '（' + d.teacher + '）'] = 1; });
      return '<div class="kq-sc' + (isIn(n) ? ' in' : '') + '"><div class="kq-sch"><span class="n" data-n="' + esc(n) + '"' + tipAttr(function () { return profileTip(n); }) + '>' + esc(n) + '</span>' + visText(n) +
        (left != null && left < 120 ? badge(false, '時數剩 ' + fmtMin(left)) : '') +
        Object.keys(subj).sort().map(function (k) { return '<span class="kq-s"' + tipAttr('<div class="kq-tip-h">' + esc(k) + '</div>' + Object.keys(subj[k]).map(function (c) { return '<div class="kq-tip-r">' + esc(c) + '</div>'; }).join('')) + '>' + esc(k) + '</span>'; }).join('') +
        '<span class="kq-scs">' + (I.dt ? '<span class="kq-b kq-dtb">✓ 今天完成 ' + I.dt + '</span>' : '') + (I.hw ? badge(false, '作業 ' + I.hw) : '') + (I.qz ? badge(false, '小考 ' + I.qz) : '') + (!I.P.length ? badge(true, '都完成了') : '') + '</span></div>' +
        I.P.slice(0, lim).map(function (d, j) {
          var rk = n + '|' + d.date + '|' + d.cls + '|' + d.hwText + '|' + d.qzText, ro = BOTH_ROW[rk];
          if (d.doneToday) return '<div class="r dt" data-rk="' + esc(rk) + '"' + tipAttr(function () { return detailRowsTip(d) + '<div class="kq-muted">今天完成：記得在登記表／米豆奶登記（點一下展開）</div>'; }) + '><span class="kq-b kq-dtb">✓ 今天完成・記得登記</span> <b>' + d.date.slice(5) + '</b> ' + esc(d.cls) + '<span class="kq-muted">（' + esc(d.teacher) + '）</span> <span class="kq-tw">' + (ro ? '▴' : '▾') + '</span>' +
            (d.hasHw && d.hwTrack && !d.hsHw ? '<div class="kq-l">' + stateBadges(d.hasHw, d.hwTrack, d.hwDone, d.hwRev, d.hwT) + ' 作業：' + esc(d.hwText) + '</div>' : '') +
            (d.hasQz && d.qzTrack ? '<div class="kq-l">' + stateBadges(d.hasQz, d.qzTrack, d.qzDone, d.qzRev, d.qzT) + ' 小考：' + esc(d.qzText) + (d.score ? '（' + esc(d.score) + '）' : '') + '</div>' : '') +
            (ro ? regGuide(d) : '') + '</div>';
          return '<div class="r" data-rk="' + esc(rk) + '"' + tipAttr(function () { return detailRowsTip(d) + '<div class="kq-muted">點一下展開：備註、規定、米豆奶登記路徑和備註複製</div>'; }) + '><b>' + d.date.slice(5) + '</b> ' + esc(d.cls) + '<span class="kq-muted">（' + esc(d.teacher) + '）</span> <span class="kq-tw">' + (ro ? '▴' : '▾') + '</span>' +
            (d.hwPending ? '<div class="kq-l">' + stateBadges(true, true, d.hwDone, d.hwRev, '') + ' 作業：' + esc(d.hwText) + '</div>' : '') +
            (d.qzPending ? '<div class="kq-l">' + stateBadges(true, true, d.qzDone, d.qzRev, '') + ' 小考：' + esc(d.qzText) + '</div>' : '') +
            (ro ? regGuide(d) : '') + '</div>';
        }).join('') +
        (I.P.length > 3 ? '<a class="kq-more2" data-n="' + esc(n) + '">' + (exp ? '收合 ▴' : '還有 ' + (I.P.length - 3) + ' 筆，展開 ▾') + '</a>' : '') + '</div>';
    }).join('');
    // ---- 待處理（全部集中在這裡）----
    var dtRows = []; names.forEach(function (n) { (recsOf[n] || []).forEach(function (d) { if (d.doneToday) dtRows.push(d); }); });
    var md = mdToday();
    function grp(id, icon, title, n, rows, opsKey, extra) {
      var open = BOTH_GO[id] != null ? BOTH_GO[id] : n > 0;
      return '<div class="kq-pg' + (n ? '' : ' zero') + '" id="kq-pg-' + id + '"><div class="kq-pgh" data-g="' + id + '"><span>' + (open ? '▾' : '▸') + ' ' + icon + ' ' + title + '</span>' + (n ? badge(false, String(n)) : badge(true, '0 ✓')) + '</div>' +
        '<div class="kq-pgb"' + (open ? '' : ' style="display:none"') + '>' + (rows.length ? '<div class="kq-pgl">' + rows.slice(0, 30).map(function (r) { return '<div>' + r + '</div>'; }).join('') + (rows.length > 30 ? '<div class="kq-muted">還有 ' + (rows.length - 30) + ' 筆</div>' : '') + '</div>' : '<div class="kq-muted">目前沒有</div>') + (extra || '') +
        (opsKey ? opsCard(opsKey) : '') + '</div></div>';
    }
    var wk = {}; A.lastWeek.forEach(function (d) { (wk[d.cls] = wk[d.cls] || {})[d.student] = 1; });
    var askRe2 = /[?？]|請問|麻煩|是否|可以|能否|怎麼|為什麼|嗎/, askList = A.reps.filter(function (d) { return askRe2.test(d._reply); });
    var groups = [
      ['dt', '✅', '今天完成，要登記', dtRows.length, dtRows.map(function (d) { var sug = noteChips(d).match(/data-c="([^"]*)"/); return '<b>' + esc(d.student) + '</b>　' + esc(d.date.slice(5)) + ' ' + esc(d.cls) + (sug ? ' <button class="kq-cp" data-c="' + sug[1] + '">📋 ' + sug[1] + '</button>' : ''); }), 'cw'],
      ['chk', '📝', '米豆奶登記不完整', A.chk.length, A.chk.map(function (d) { return '<b>' + esc(d.student) + '</b>　' + esc(d.date.slice(5)) + ' ' + esc(d.cls) + '<br><span class="kq-muted">' + esc(d._issues.join('；')) + (d.note ? '｜目前備註：' + esc(d.note) : '') + '</span>'; }), 'cw'],
      ['out', '🚪', '還在班（下班前確認都有簽退）', inNow.length, inNow.map(function (n) { return '<b>' + esc(n) + '</b>　簽到 ' + esc(VIS_TODAY[n].map(function (x) { return x.tin.slice(11, 16); }).join('、')); }), 'logrec'],
      ['odd', '⚠', '簽到退異常', A.odd.length, A.odd.map(function (o) { return '<b>' + esc(o.x.name) + '</b>　' + esc(o.x.tin.slice(5, 16)) + (o.x.tout ? '～' + esc(o.x.tout.slice(11, 16)) : '') + '　' + esc(o.why.join('、')); }), 'logrec'],
      ['hrs', '⌛', '時數不足（低於 2 小時）', A.low.length, A.low.map(function (k) { return '<b>' + esc(k.name) + '</b>　剩 ' + fmtMin(k.left) + (k.left <= 0 ? ' ' + badge(false, '用完') : ''); }), 'hours'],
      ['week', '📣', '上週未完成通知（' + A.lastMon.slice(5) + '～' + A.lastSun.slice(5) + '）', A.lastWeek.length, Object.keys(wk).sort().map(function (c) { var nm = Object.keys(wk[c]); return '<b>' + esc(c) + '</b>　' + esc(nm.join('、')) + ' <button class="kq-cp" data-c="' + esc(nm.join('、')) + '">📋 複製名單</button>'; }), 'notify'],
      ['unf', '⏰', '近 7 天未填教師日誌', UNF7 ? UNF7.length : 0, (UNF7 || []).map(function (x) { return esc(x); }), 'journal', UNF7 && UNF7.length ? '<button class="kq-cp" data-c="' + esc(UNF7.map(function (x) { return x.replace(' ', ''); }).join('\n')) + '">📋 複製成 Keep 格式</button>' : ''],
      ['rep', '💬', '家長回覆（可能要回）', askList.length, askList.map(function (d) { return '<b>' + esc(d.student) + '</b>　' + esc(d.date.slice(5)) + ' ' + esc(d.cls) + '<br>' + esc(d._reply); }), 'reply']
    ];
    var PEND = { total: 0, html: '' };
    groups.forEach(function (g) { if (g[0] !== 'out') PEND.total += g[3] ? 1 : 0; });
    PEND.html = '<div class="kq-muted" style="margin:4px 0 8px">今天要處理的事都集中在這裡。展開每一項可以看名單、到米豆奶的路徑、步驟和規定。數字是「有幾件」，紅色＝還有事要做。</div>' +
      groups.map(function (g) { return grp(g[0], g[1], g[2], g[3], g[4], g[5], g[6]); }).join('');
    PEND.total = groups.filter(function (g) { return g[0] !== 'out' && g[3]; }).length;
    $('kq-sum').innerHTML = '⚡ 解題＋行政：右邊「待處理」集中所有要做的事；需要到米豆奶操作時看「米豆奶操作」或展開項目裡的 📍 路徑。滑鼠停在東西上會顯示細節。';
    $('kq-main').innerHTML = '<div class="kq-alert">' + al.map(function (a, i) { return '<a class="' + a[2] + '" data-t="' + a[0] + '"' + tipAttr(a[3]) + '>' + a[1] + '</a>'; }).join('') + '</div>' +
      '<div class="kq-bw"><div class="kq-bl"><div class="kq-arow"><b>今日流程</b><div class="kq-prog"' + tipAttr('今天完成 ' + nd + ' / ' + total + ' 項。勾選只存在這台電腦，每天重新開始；和「行政」「須知」裡的勾選是同一份。') + '><i style="width:' + Math.round(nd / total * 100) + '%"></i></div><span class="kq-muted">' + nd + '/' + total + '</span><button id="kq-ball" style="margin-left:auto">' + (BOTH_ALL ? '收合 ▴' : '全部展開 ▾') + '</button></div>' +
      '<div class="kq-todo">' + phHtml + '</div></div>' +
      '<div class="kq-br"><div class="kq-rtabs">' + [['stu', '👦 今天學生 ' + names.length], ['todo', '📋 待處理 ' + PEND.total], ['ops', '🧭 米豆奶操作']].map(function (t) { return '<button class="kq-rt' + (BOTH_RT === t[0] ? ' on' : '') + (t[0] === 'todo' && PEND.total ? ' hot' : '') + '" data-r="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      (BOTH_RT === 'todo' ? PEND.html : BOTH_RT === 'ops' ? '<div class="kq-muted" style="margin:4px 0 8px">需要自己到米豆奶操作時看這裡：路徑、步驟、規定。按「🔗 在米豆奶打開」會帶你到那一頁（本工具只讀取，不會替你修改）。</div>' + Object.keys(OPS).map(function (k) { return opsCard(k); }).join('') :
      '<div class="kq-arow">' +
      [['all', '全部'], ['in', '在班'], ['pend', '要處理']].map(function (f) { return '<button class="kq-sf' + (BOTH_SF === f[0] ? ' on' : '') + '" data-f="' + f[0] + '">' + f[1] + ' ' + cnt[f[0]] + '</button>'; }).join('') +
      '<input id="kq-bq" placeholder="找學生" value="' + esc(BOTH_Q) + '" size="8"><button id="kq-bprint" style="margin-left:auto"' + tipAttr('把今天到班學生的未完成作業小考印成「作業小考完成登記表」') + '>🖨 印今天的登記表</button></div>' +
      (stu || '<div id="kq-msg">' + (names.length ? '沒有符合的學生' : '今天還沒有學生簽到') + '</div>')) + '</div></div>';
    var M = $('kq-main');
    M.querySelectorAll('.kq-todo input').forEach(function (cb) { cb.onchange = function () {
      var c = cb.getAttribute('data-c'), k = c.slice(2), key = (c.charAt(0) === 'a' ? 'kq-todo-' : 'kq-flow-') + ymd(new Date()), o = lsGet(key, {});
      o[k] = cb.checked; lsSet(key, o); renderBoth(); }; });
    M.querySelectorAll('.kq-tt').forEach(function (t) { t.onclick = function () { var c = t.getAttribute('data-c'), d = t.closest('.kq-ti').querySelector('.kq-td'), op = d.style.display === 'none'; d.style.display = op ? '' : 'none'; BOTH_OPEN[c] = op; t.querySelector('.kq-tw').textContent = op ? '▴' : '▾'; }; });
    M.querySelectorAll('.kq-ph').forEach(function (h) { h.onclick = function () { var i = h.getAttribute('data-p'), b = h.nextElementSibling, op = b.style.display === 'none'; b.style.display = op ? '' : 'none'; BOTH_PH[i] = op; h.firstChild.textContent = (op ? '▾' : '▸') + h.firstChild.textContent.slice(1); }; });
    M.querySelectorAll('.kq-tdoc').forEach(function (a) { a.onclick = function () { if (a.hasAttribute('data-l')) openLocal(a.getAttribute('data-l')); else goGuide(a.getAttribute('data-a')); }; });
    M.querySelectorAll('.kq-go').forEach(function (a) { a.onclick = function (ev) { ev.preventDefault(); ATAB = a.getAttribute('data-t'); setApp('admin'); }; });
    var AL2G = { sign: 'out', hrs: 'hrs', chk: 'chk', week: 'week', rep: 'rep', unf: 'unf' };
    M.querySelectorAll('.kq-alert a').forEach(function (a, i) { a.onclick = function (ev) { ev.preventDefault(); var g = i === 2 ? 'odd' : AL2G[a.getAttribute('data-t')]; BOTH_RT = 'todo'; BOTH_GO[g] = true; renderBoth(); var el = $('kq-pg-' + g); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start' }); }; });
    M.querySelectorAll('.kq-rt').forEach(function (b) { b.onclick = function () { BOTH_RT = b.getAttribute('data-r'); renderBoth(); }; });
    M.querySelectorAll('.kq-pgh').forEach(function (h) { h.onclick = function () { var g = h.getAttribute('data-g'), b = h.nextElementSibling, op = b.style.display === 'none'; b.style.display = op ? '' : 'none'; BOTH_GO[g] = op; h.firstChild.textContent = (op ? '▾' : '▸') + h.firstChild.textContent.slice(1); }; });
    M.querySelectorAll('.kq-cp').forEach(function (b) { b.onclick = function (ev) { ev.stopPropagation(); copyText(b.getAttribute('data-c'), b); }; });
    M.querySelectorAll('.kq-om').forEach(function (b) { b.onclick = function (ev) { ev.stopPropagation(); openMenu(b.getAttribute('data-m')); }; });
    M.querySelectorAll('.kq-sc .n').forEach(function (a) { a.onclick = function () { MODE = 'detail'; SEL = a.getAttribute('data-n'); $('kq-vis').value = 'today'; setApp('jie'); }; });
    M.querySelectorAll('.kq-sc .r').forEach(function (r) { r.onclick = function (ev) { if (ev.target.closest('a,button,.kq-rd')) return; var k = r.getAttribute('data-rk'); BOTH_ROW[k] = !BOTH_ROW[k]; renderBoth(); }; });
    M.querySelectorAll('.kq-more2').forEach(function (a) { a.onclick = function () { var n = a.getAttribute('data-n'); BOTH_EXP[n] = !BOTH_EXP[n]; renderBoth(); }; });
    M.querySelectorAll('.kq-sf').forEach(function (b) { b.onclick = function () { BOTH_SF = b.getAttribute('data-f'); renderBoth(); }; });
    var bq = $('kq-bq'), bt; if (bq) bq.oninput = function () { clearTimeout(bt); bt = setTimeout(function () { BOTH_Q = bq.value.trim(); renderBoth(); var x = $('kq-bq'); x.focus(); x.setSelectionRange(x.value.length, x.value.length); }, 250); };
    $('kq-ball').onclick = function () { BOTH_ALL = !BOTH_ALL; BOTH_OPEN = {}; BOTH_PH = {}; if (BOTH_ALL) PH.forEach(function (p, i) { BOTH_PH[i] = true; p[1].forEach(function (c) { BOTH_OPEN[c] = true; }); }); renderBoth(); };
    if ($('kq-bprint')) $('kq-bprint').onclick = function () { DATA = ALL.filter(function (d) { return VIS_TODAY[d.student]; }); FLT = {}; PRINT_NAMES = names.slice(); printForm(); };
    if (UNF7 === null) {
      UNF7 = [];
      var days = []; for (var i = 1; i <= 7; i++) days.push(addDays(td, -i));
      Promise.all(days.map(getClasses)).then(function (all) {
        var out = []; days.forEach(function (d, i) { all[i].forEach(function (c) { if (/未填寫/.test(c.status)) out.push((+d.slice(5, 7)) + '/' + (+d.slice(8)) + ' ' + c.cls); }); });
        UNF7 = out; if (APP === 'both' && !document.activeElement.id) renderBoth();
        else if (APP === 'both') { var a = M.querySelector('.kq-alert a[data-t=unf]'); if (a) { a.textContent = '⏰ 未填教師日誌 ' + out.length; a.className = out.length ? 'bad' : 'ok'; } }
      }).catch(function () { UNF7 = null; });
    }
  }
  function renderAdmin() {
    if (APP !== 'admin') return;
    var td = ymd(new Date()), s = $('kq-s').value, e = $('kq-e').value;
    var A = computeAdmin(), recentVis = A.recentVis, askRe = A.askRe, RAW = A.RAW, lastMon = A.lastMon, lastSun = A.lastSun, lastWeek = A.lastWeek, low = A.low, odd = A.odd, chk = A.chk, reps = A.reps, repAsk = A.repAsk;
    if (!ADATE) { ADATE = addDays(td, -1); }
    var tabs = [['todo', '✅ 今日待辦'], ['log', '📋 教師日誌／列印'], ['unf', '⏰ 未填寫教師日誌'], ['week', '📣 上週未完成 (' + lastWeek.length + ')'], ['hrs', '⌛ 時數不足 (' + low.length + ')'], ['sign', '🚪 簽到退異常 (' + odd.length + ')'], ['chk', '📝 米豆奶登記檢查 (' + chk.length + ')'], ['rep', '💬 家長回覆' + (repAsk ? '（' + repAsk + ' 則可能要回覆）' : '')]];
    $('kq-sum').innerHTML = '行政模式：資料期間 <b>' + esc(s) + ' ～ ' + esc(e) + '</b>（上方「起／迄」可改）　上週＝' + lastMon.slice(5) + '～' + lastSun.slice(5);
    var TABTIP = { todo: '依「行政工作事項檢核表」整理的每日工作，可以打勾，點文字看步驟', log: '選日期看每班教師日誌的範圍和檔案，照著列印考卷、解答', unf: '近 14 天還沒填寫或還沒發送的教師日誌，可複製成 Keep 格式', week: '上週作業／小考沒完成的學生，依班級整理，用來到「管理＞主管簽核」發通知', hrs: 'K書中心剩餘時數低於 2 小時的學生（本月剩餘贈送＋剩餘自購）', sign: '今天的簽到退，以及期間內跨天、沒簽退、時間怪怪的紀錄', chk: '米豆奶聯絡簿登記不完整：檢討完成卻沒選老師、備註沒寫日期', rep: '家長在聯絡簿的回覆，看起來像問題的會標黃' };
    tipHide();
    var html = '<div class="kq-atabs">' + tabs.map(function (t) { return '<button data-t="' + t[0] + '" class="' + (ATAB === t[0] ? 'on' : '') + '"' + tipAttr(TABTIP[t[0]]) + '>' + t[1] + '</button>'; }).join('') + '</div><div id="kq-abody"><div id="kq-msg">讀取中…</div></div>';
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
        var keepTxt = []; days.slice().reverse().forEach(function (d) { var j = days.indexOf(d); all[j].forEach(function (c) { if (/未填寫/.test(c.status)) keepTxt.push((+d.slice(5, 7)) + '/' + (+d.slice(8)) + c.cls); }); });
        set('<div class="kq-arow kq-muted">近 14 天還沒填寫或還沒發送的教師日誌（不含 K中月租）。未完成的要記在 Keep「K中每日備忘」的「未填教師日誌」，之後再補印資料；前一天的櫃台會通知，更早的要 K中自己通知老師。' + (keepTxt.length ? ' <a class="kq-copy" data-c="' + esc(keepTxt.join('\n')) + '">複製成 Keep 格式（' + keepTxt.length + ' 行）</a>' : '') + '</div>' + tbl(['上課日', '班級', '狀態', '截止'], rows));
        body.querySelectorAll('.kq-copy').forEach(function (a) { a.onclick = function (ev) { ev.stopPropagation(); var t = a.getAttribute('data-c'); try { navigator.clipboard.writeText(t); a.textContent = '已複製 ✓'; } catch (e) { prompt('複製', t); } }; });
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
      var items = todoItems({ chk: chk, lastWeek: lastWeek, low: low, repAsk: repAsk });
      var nDone = items.filter(function (it) { return done[it[0]]; }).length;
      set('<div class="kq-arow"><b>' + td + ' 行政待辦</b><span class="kq-muted">　已完成 ' + nDone + ' / ' + items.length + '（勾選只存在這台電腦，每天重新開始）</span><button id="kq-todo-all" style="margin-left:auto">' + (TODO_ALL ? '全部收合 ▴' : '全部展開說明 ▾') + '</button></div>' +
        '<div class="kq-muted" style="margin:2px 0 4px">點項目文字可展開「要做什麼」；滑鼠停在文字上也會顯示。附錄截圖在「📘 看詳細規定」。</div>' +
        '<div class="kq-todo">' + items.map(function (it) {
          var open = TODO_ALL || TODO_OPEN[it[0]];
          return '<div class="kq-ti' + (done[it[0]] ? ' ok' : '') + '" data-k="' + it[0] + '"><div class="kq-th"><input type="checkbox" data-k="' + it[0] + '"' + (done[it[0]] ? ' checked' : '') + '>' +
            '<span class="kq-tt"' + tipAttr('<div class="kq-tip-h">' + esc(it[1]) + '</div><ul style="margin:2px 0;padding-left:18px">' + it[4].map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul><div class="kq-muted">點一下展開／收合</div>') + '>' + esc(it[1]) + ' <span class="kq-tw">' + (open ? '▴' : '▾') + '</span></span>' +
            (it[2] ? '<a class="kq-go" data-t="' + it[2] + '">查看 →</a>' : '') + '</div>' +
            '<div class="kq-td"' + (open ? '' : ' style="display:none"') + '><ul>' + it[4].map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' +
            '<a class="kq-tdoc" data-a="' + esc(it[5]) + '">看須知原文 →</a>' + (it[3] ? '　<a class="kq-tdoc kq-shot" data-l="' + esc(it[3] === '附錄10' ? '附錄10-1' : it[3]) + '">🖼 看截圖（' + it[3] + '）→</a>' : '') + '<a style="display:none"></a></div></div>';
        }).join('') + '</div>');
      body.querySelectorAll('.kq-todo input').forEach(function (cb) { cb.onchange = function () { done[cb.getAttribute('data-k')] = cb.checked; try { localStorage.setItem(key, JSON.stringify(done)); } catch (er) {} cb.closest('.kq-ti').classList.toggle('ok', cb.checked); }; });
      body.querySelectorAll('.kq-tt').forEach(function (t) { t.onclick = function () { var box = t.closest('.kq-ti'), k = box.getAttribute('data-k'), d = box.querySelector('.kq-td'), op = d.style.display === 'none'; d.style.display = op ? '' : 'none'; TODO_OPEN[k] = op; t.querySelector('.kq-tw').textContent = op ? '▴' : '▾'; }; });
      body.querySelectorAll('.kq-tdoc').forEach(function (a) { a.onclick = function () { if (a.hasAttribute('data-l')) openLocal(a.getAttribute('data-l')); else goGuide(a.getAttribute('data-a')); }; });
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
    b.title = '版本 3.0.23';
    b.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147482000;padding:10px 16px;border:0;border-radius:20px;background:#1f6feb;color:#fff;font-size:14px;box-shadow:0 2px 8px rgba(0,0,0,.25);cursor:pointer';
    b.onclick = function () { KQ_OPEN(); };
    document.body.appendChild(b);
  }
  if (document.body) add(); else addEventListener('DOMContentLoaded', add);
})();
