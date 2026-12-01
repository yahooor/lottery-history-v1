'use strict';
/* 开奖历史查询 V1（第二轮完善）—— 纯静态，无后端。
   数据接口：data/hongkong.json / data/macau.json（结构见 README.md）
   原则：单条数据格式错误只跳过该条并提示，绝不让整个页面崩溃；
   更新时间以 JSON 的 updatedAt 为准显示，无 updatedAt 时明确写「未知」，不伪装最新。 */

/* ================= 纯逻辑（可独立测试） ================= */
var MAX_DRAWS = 10, MIN_NUM = 1, MAX_NUM = 49;

function isIntInRange(v){ return Number.isInteger(v) && v >= MIN_NUM && v <= MAX_NUM; }

function isValidDateString(s){
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  var p = s.split('-'), y = +p[0], m = +p[1], d = +p[2];
  var dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/* 校验单期数据，返回错误数组（空数组 = 通过）。
   特别号码独立校验：只查自身范围，不与正选号码做重复判断，两者分别统计。 */
function validateDraw(d){
  var errs = [];
  if (!d || typeof d !== 'object' || Array.isArray(d)) return ['记录不是对象'];
  if (typeof d.issue !== 'string' || !d.issue.trim()) errs.push('期号无效');
  if (!isValidDateString(d.date)) errs.push('日期格式无效（应为 YYYY-MM-DD 且为真实日期）');
  if (!Array.isArray(d.numbers)) errs.push('正选号码不是数组');
  else {
    if (d.numbers.length !== 6) errs.push('正选号码必须为 6 个');
    if (!d.numbers.every(isIntInRange)) errs.push('正选号码必须为 1–49 的整数');
    if (new Set(d.numbers).size !== d.numbers.length) errs.push('正选号码有重复');
  }
  if (!isIntInRange(d.special)) errs.push('特别号码必须为 1–49 的整数');
  return errs;
}

/* 把 draws 分成合法/非法两组，非法组带原因，不抛异常 */
function partitionDraws(draws){
  var valid = [], invalid = [];
  (Array.isArray(draws) ? draws : []).forEach(function(d, i){
    var errs = validateDraw(d);
    if (errs.length) invalid.push({ index: i, issue: (d && d.issue) || '(无期号)', errors: errs });
    else valid.push(d);
  });
  return { valid: valid, invalid: invalid };
}

/* 只取最新 10 期：按日期从新到旧排序后再截断，不依赖 JSON 里的书写顺序 */
function latestDraws(draws){
  return draws.slice().sort(function(a, b){ return a.date < b.date ? 1 : (a.date > b.date ? -1 : 0); }).slice(0, MAX_DRAWS);
}

/* 频次统计：正选与特别分开；1–49 全部初始化为 0，出现 0 次也会显示 */
function countFreq(draws, key){
  var counts = {};
  for (var n = MIN_NUM; n <= MAX_NUM; n++) counts[n] = 0;
  latestDraws(draws).forEach(function(d){
    var vals = (key === 'special') ? [d.special] : d.numbers;
    vals.forEach(function(v){ if (counts[v] !== undefined) counts[v]++; });
  });
  return counts;
}

if (typeof module !== 'undefined' && module.exports){
  module.exports = { isValidDateString: isValidDateString, validateDraw: validateDraw,
    partitionDraws: partitionDraws, latestDraws: latestDraws, countFreq: countFreq };
}

/* ================= 页面渲染（浏览器环境） ================= */
if (typeof document !== 'undefined'){
  var RED = [1,2,7,8,12,13,18,19,23,24,29,30,34,35,40,45,46];
  var BLUE = [3,4,9,10,14,15,20,25,26,31,36,37,41,42,47,48];
  function ballColor(n){ return RED.indexOf(n) >= 0 ? 'red' : (BLUE.indexOf(n) >= 0 ? 'blue' : 'green'); }
  function pad(n){ return (n < 10 ? '0' : '') + n; }
  function ballEl(n, extraClass){
    var s = document.createElement('span');
    s.className = 'ball ' + ballColor(n) + (extraClass ? ' ' + extraClass : '');
    s.textContent = pad(n);
    return s;
  }

  /* 栏目切换 */
  var tabs = document.querySelectorAll('.tab');
  tabs.forEach(function(tab){
    tab.addEventListener('click', function(){
      tabs.forEach(function(t){ t.classList.remove('is-active'); t.setAttribute('aria-selected','false'); });
      tab.classList.add('is-active'); tab.setAttribute('aria-selected','true');
      document.querySelectorAll('.panel').forEach(function(p){ p.hidden = true; p.classList.remove('is-active'); });
      var panel = document.getElementById('panel-' + tab.dataset.tab);
      if (panel){ panel.hidden = false; panel.classList.add('is-active'); }
    });
  });

  function renderDraws(draws){
    var list = document.getElementById('hk-list');
    list.textContent = '';
    draws.forEach(function(d){
      var card = document.createElement('article'); card.className = 'draw-card';
      var meta = document.createElement('div'); meta.className = 'draw-meta';
      var issue = document.createElement('span'); issue.className = 'issue';
      issue.textContent = '第 ' + d.issue + ' 期';
      var date = document.createElement('span'); date.textContent = d.date;
      meta.appendChild(issue); meta.appendChild(date);
      var balls = document.createElement('div'); balls.className = 'balls';
      d.numbers.forEach(function(n){ balls.appendChild(ballEl(n)); });
      var plus = document.createElement('span'); plus.className = 'plus'; plus.textContent = '+';
      balls.appendChild(plus); balls.appendChild(ballEl(d.special, 'special'));
      var label = document.createElement('div'); label.className = 'special-label';
      label.textContent = '最后一个为特别号码';
      card.appendChild(meta); card.appendChild(balls); card.appendChild(label);
      list.appendChild(card);
    });
  }

  function renderFreq(containerId, counts){
    var box = document.getElementById(containerId);
    box.textContent = '';
    for (var n = MIN_NUM; n <= MAX_NUM; n++){
      var item = document.createElement('div'); item.className = 'freq-item';
      var b = ballEl(n); if (counts[n] === 0) b.classList.add('dim');
      var c = document.createElement('span'); c.className = 'freq-count';
      var strong = document.createElement('strong'); strong.textContent = counts[n];
      c.appendChild(strong); c.appendChild(document.createTextNode(' 次'));
      item.appendChild(b); item.appendChild(c); box.appendChild(item);
    }
  }

  function showEmpty(msg){
    document.getElementById('hk-list').textContent = '';
    document.getElementById('hk-stats').hidden = true;
    var e = document.getElementById('hk-empty'); e.hidden = false;
    e.querySelector('.empty-text').textContent = msg;
  }

  function loadHongKong(){
    var status = document.getElementById('hk-status');
    var warning = document.getElementById('hk-warning');
    fetch('data/hongkong.json', { cache: 'no-store' })
      .then(function(r){ if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function(data){
        if (!data || typeof data !== 'object' || !Array.isArray(data.draws))
          throw new Error('数据结构错误：顶层必须是对象且 draws 必须是数组');
        if (!data.draws.length){ status.textContent = ''; showEmpty('暂无开奖数据。'); return; }
        var parts = partitionDraws(data.draws);
        if (!parts.valid.length){
          status.textContent = '';
          showEmpty('数据格式错误：没有任何一期数据通过校验，暂不展示。');
          return;
        }
        if (parts.invalid.length){
          warning.hidden = false;
          warning.textContent = '提示：有 ' + parts.invalid.length + ' 期数据格式错误，已跳过不展示（' +
            parts.invalid.map(function(x){ return x.issue; }).join('、') + '）。其余数据正常显示。';
          console.warn('跳过的无效数据：', parts.invalid);
        }
        var latest = latestDraws(parts.valid);
        status.textContent = (data.isDemo ? '演示数据 · ' : '') + '最近 ' + latest.length +
          ' 期 · 数据更新时间：' + (isValidDateString(data.updatedAt) ? data.updatedAt : '未知');
        document.getElementById('hk-empty').hidden = true;
        document.getElementById('hk-stats').hidden = false;
        renderDraws(latest);
        renderFreq('hk-freq-main', countFreq(parts.valid, 'numbers'));
        renderFreq('hk-freq-special', countFreq(parts.valid, 'special'));
      })
      .catch(function(err){
        status.classList.add('error');
        status.textContent = '数据加载失败：' + err.message +
          '。请通过本地静态服务器预览（见 README），不要直接双击打开 index.html（浏览器会拦截 JSON 读取）。';
        showEmpty('数据暂不可用，请稍后重试。');
        console.error('香港码数据加载失败：', err);
      });
  }

  loadHongKong();
  /* 澳门码栏目为静态说明，无数据加载；接入授权数据源后，
     仿照 loadHongKong() 读取 data/macau.json 渲染即可。 */
}
