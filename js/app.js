/* 专注陪伴型学习机器人
 * 纯前端实现：任务 → 计时陪伴 → 结束复盘 → 打卡存档
 * 数据保存在浏览器 localStorage，不依赖后端；联网时可接入任意 OpenAI 兼容模型。
 */
(function () {
  'use strict';

  var STORE_KEY = 'focus_companion_v1';
  var RING_C = 2 * Math.PI * 52; // 326.73

  /* ---------------- 数据层 ---------------- */
  var store = {
    records: [],
    settings: { apiBase: '', apiKey: '', model: '' }
  };

  function loadStore() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var data = JSON.parse(raw);
      if (Array.isArray(data.records)) store.records = data.records;
      if (data.settings) {
        store.settings.apiBase = data.settings.apiBase || '';
        store.settings.apiKey = data.settings.apiKey || '';
        store.settings.model = data.settings.model || '';
      }
    } catch (e) {
      console.warn('读取本地数据失败', e);
    }
  }

  function saveStore() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(store));
    } catch (e) {
      console.warn('保存本地数据失败', e);
    }
  }

  /* ---------------- 时间工具 ---------------- */
  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function dateKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function fmtClock(sec) {
    sec = Math.max(0, Math.round(sec));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return pad(m) + ':' + pad(s);
  }

  function fmtDuration(min) {
    min = Math.round(min);
    if (min < 60) return min + ' 分钟';
    var h = Math.floor(min / 60);
    var m = min % 60;
    return m ? h + ' 小时 ' + m + ' 分' : h + ' 小时';
  }

  function timeLabel(ts) {
    var d = new Date(ts);
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function humanGap(sec) {
    sec = Math.max(0, Math.round(sec));
    if (sec < 60) return sec + ' 秒';
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return s ? m + ' 分 ' + s + ' 秒' : m + ' 分钟';
  }

  /* ---------------- 状态 ---------------- */
  var state = {
    status: 'idle',
    duration: 25 * 60,
    remaining: 25 * 60,
    task: '',
    startedAt: null,
    pausedAt: null,
    pauseAccum: 0,
    distractions: 0,
    timerId: null,
    chatBusy: false,
    history: [],
    aways: 0,
    awaySec: 0,
    awaySince: null
  };

  function recalcRemaining() {
    var now = Date.now();
    var pauseMs = state.pauseAccum;
    if (state.status === 'paused' && state.pausedAt) {
      pauseMs += (now - state.pausedAt);
    }
    var elapsedMs = state.startedAt ? (now - state.startedAt - pauseMs) : 0;
    state.remaining = Math.max(0, Math.round((state.duration * 1000 - elapsedMs) / 1000));
  }

  /* ---------------- DOM ---------------- */
  var $ = function (id) { return document.getElementById(id); };
  var el = {
    todayDate: $('todayDate'),
    taskInput: $('taskInput'),
    durationChips: $('durationChips'),
    startBtn: $('startBtn'),
    timeText: $('timeText'),
    stateText: $('stateText'),
    taskNow: $('taskNow'),
    pauseBtn: $('pauseBtn'),
    finishBtn: $('finishBtn'),
    ringFg: $('ringFg'),
    messages: $('messages'),
    quickBtns: $('quickBtns'),
    chatForm: $('chatForm'),
    chatInput: $('chatInput'),
    botStatus: $('botStatus'),
    streakNum: $('streakNum'),
    todayNum: $('todayNum'),
    totalNum: $('totalNum'),
    weekChart: $('weekChart'),
    recList: $('recList'),
    exportBtn: $('exportBtn'),
    reportBtn: $('reportBtn'),
    settingsBtn: $('settingsBtn'),
    settingsMask: $('settingsMask'),
    apiBase: $('apiBase'),
    apiModel: $('apiModel'),
    apiKey: $('apiKey'),
    settingsCancel: $('settingsCancel'),
    settingsSave: $('settingsSave'),
    toast: $('toast')
  };

  var toastTimer = null;
  function toast(text) {
    el.toast.textContent = text;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.hidden = true; }, 2200);
  }

  /* ---------------- 对话区 ---------------- */
  var _lastPaintRemaining = -1;
  var _lastPaintedStatus = '';

  function addMessage(text, who, opts) {
    opts = opts || {};
    var div = document.createElement('div');
    div.className = 'msg ' + (who || 'bot') + (opts.review ? ' review' : '');
    div.textContent = text;
    el.messages.appendChild(div);
    el.messages.scrollTop = el.messages.scrollHeight;
    return div;
  }

  function addReviewCard(data, review, aiText) {
    var div = document.createElement('div');
    div.className = 'msg review';

    var tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = aiText ? 'AI 复盘' : '本次复盘';
    div.appendChild(tag);

    var title = document.createElement('b');
    title.textContent = data.task;
    div.appendChild(title);
    div.appendChild(document.createTextNode('　' + review.level));
    div.appendChild(document.createElement('br'));

    var line1 = document.createElement('span');
    line1.textContent = '有效专注 ';
    var focusB = document.createElement('b');
    focusB.textContent = data.minutes + ' 分钟';
    div.appendChild(line1);
    div.appendChild(focusB);
    div.appendChild(document.createTextNode(
      '（计划 ' + data.planned + ' 分钟，完成度 ' + review.focusRate + '%）'
    ));
    div.appendChild(document.createElement('br'));

    var line2 = document.createElement('span');
    line2.textContent = '走神记录 ';
    var distB = document.createElement('b');
    distB.textContent = data.distractions + ' 次';
    div.appendChild(line2);
    div.appendChild(distB);
    if (data.aways) {
      div.appendChild(document.createTextNode(
        '，其中离开页面 ' + data.aways + ' 次、累计 ' + humanGap(data.awaySec || 0)
      ));
    }
    div.appendChild(document.createElement('br'));

    var adviceText = aiText || review.advice;
    var adviceLines = adviceText.split('\n');
    adviceLines.forEach(function (line) {
      div.appendChild(document.createTextNode(line));
      div.appendChild(document.createElement('br'));
    });

    var meta = document.createElement('span');
    meta.className = 'meta';
    meta.textContent = timeLabel(data.startedAt || Date.now()) + ' – ' +
      timeLabel(data.endAt) + '　·　已自动打卡';
    div.appendChild(meta);

    el.messages.appendChild(div);
    el.messages.scrollTop = el.messages.scrollHeight;
    return div;
  }

  function updateReviewCard(card, record, review, aiText) {
    var taskTitle = record.task;
    var data = {
      task: taskTitle,
      minutes: record.minutes,
      planned: record.planned,
      distractions: record.distractions,
      aways: record.aways || 0,
      awaySec: record.awaySec || 0,
      startedAt: record.startedAt,
      endAt: record.endAt
    };
    var newCard = addReviewCard(data, review, aiText);
    card.replaceWith(newCard);
    return newCard;
  }

  function setBotState(text, live) {
    el.botStatus.textContent = text;
    el.botStatus.className = 'bot-state' + (live ? ' live' : '');
  }

  /* ---------------- 内置陪伴话术 ---------------- */
  var LINES = {
    welcome: [
      '我在。把任务和时长定下来，我们就开始。',
      '今天想推进哪一件？写下来，剩下的交给我陪你。'
    ],
    start: [
      '好，{duration}的专注开始。手机放远一点，我在旁边看着时间。',
      '{task} — 就从这一小段开始。中途走神也没关系，跟我说一声就行。',
      '开始了。不用追求完美，先把这一段完整走完。'
    ],
    distracted: [
      '没关系，走神一次不算失败，回来就好。\n要不要把刚才那个念头记在纸角，等结束再想？',
      '发现了就说明你还在状态里。深呼吸一下，把注意力放回{task}。',
      '轻轻回来就行，不用自责。我们还有{left}。'
    ],
    back: [
      '欢迎回来，接着刚才那一步往下走。',
      '回来得正好，我们继续。'
    ],
    tired: [
      '累是真的累，不是你不够努力。\n先把肩膀放松，喝口水，再决定要不要继续。',
      '疲劳的时候硬撑效率很低。要不要把剩下的时间切成两段，中间休息 5 分钟？'
    ],
    rest: [
      '可以，休息 5 分钟：站起来、看远处、别刷短视频。回来我叫你。',
      '休息也是专注的一部分。定个 5 分钟，别让休息变成下一场分心。'
    ],
    finish: [
      '这一段结束了，先别急着评价自己，看看数据。',
      '完成一段就是完成一段，我们来看这次的情况。'
    ],
    idle: [
      '现在是待机状态。定好任务和时长，点"开始专注"，我就上线。',
      '我在待机。准备好就点开始，不用跟我打招呼。'
    ],
    unknown: [
      '嗯，我听着。要不要先说说现在卡在哪一步？',
      '这个我没太听懂，但我在。你可以说"走神了""有点累"，或者直接说任务卡在哪。',
      '先不用想太远，回到眼前这一小步就行。'
    ]
  };

  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function fill(text) {
    return text
      .replace(/\{task\}/g, state.task ? '「' + state.task + '」' : '手头这件事')
      .replace(/\{duration\}/g, fmtDuration(state.duration / 60))
      .replace(/\{left\}/g, fmtClock(state.remaining));
  }

  /* ---------------- 模型调用（可选） ---------------- */
  /* 两种接法：
   *   A. 用 node server.js 打开时，走本地服务的 /api/chat 代理，Key 只存在服务端；
   *   B. 直接双击 index.html 时，按页面「模型设置」里填的地址 + Key 直连（部分厂商接口有跨域限制）。
   */
  var serverModel = { on: false, model: '' };

  function detectServerModel() {
    if (location.protocol === 'file:') return;
    fetch('/api/config', { cache: 'no-store' }).then(function (r) {
      return r.ok ? r.json() : null;
    }).then(function (cfg) {
      if (!cfg || !cfg.ok) return;
      serverModel.on = true;
      serverModel.model = cfg.model || '';
      addMessage('已经连上模型（' + serverModel.model + '），可以随便跟我聊，不只是学习。', 'bot');
    }).catch(function () { /* 没有本地服务就继续用内置话术 */ });
  }

  function hasModel() {
    if (serverModel.on) return true;
    return !!(store.settings.apiBase && store.settings.apiKey && store.settings.model);
  }

  function callModel(messages) {
    var useServer = serverModel.on;
    var url = useServer
      ? '/api/chat'
      : store.settings.apiBase.replace(/\/+$/, '') + '/chat/completions';
    var headers = { 'Content-Type': 'application/json' };
    if (!useServer) headers['Authorization'] = 'Bearer ' + store.settings.apiKey;

    var controller = new AbortController();
    var timeoutId = setTimeout(function () { controller.abort(); }, 20000);

    return fetch(url, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({
        model: useServer ? serverModel.model : store.settings.model,
        messages: messages,
        temperature: 0.7,
        max_tokens: 500
      }),
      signal: controller.signal
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (data) {
      var text = data && data.choices && data.choices[0] && data.choices[0].message
        ? data.choices[0].message.content : '';
      if (!text) throw new Error('empty');
      return text.trim();
    }).catch(function (err) {
      if (err && err.name === 'AbortError') {
        console.warn('模型调用超时（12s），使用内置话术');
      } else {
        console.warn('模型调用失败，使用内置话术', err);
      }
      throw err;
    }).then(function (text) {
      clearTimeout(timeoutId);
      return text;
    }, function (err) {
      clearTimeout(timeoutId);
      throw err;
    });
  }

  function systemPrompt() {
    return [
      '你是「专注陪伴型学习机器人」，一个陪学生自习的 AI 伙伴，可以自称小专。',
      '语气温柔、安静、口语化，不用感叹号堆情绪，不说教，不灌鸡汤，每次回复 2 到 4 行。',
      '你可以接住学生的情绪、闲聊和提问，也可以聊学习以外的事，但始终站在陪着 ta 学习的位置上，不评判、不催逼。',
      '当前上下文：状态 ' + state.status + '；任务 ' + (state.task || '还没设定') +
        '；总时长 ' + fmtDuration(state.duration / 60) + '；剩余 ' + fmtClock(state.remaining) +
        '；手动记录走神 ' + state.distractions + ' 次；离开页面 ' + (state.aways || 0) + ' 次。',
      '现在是 ' + new Date().toLocaleString('zh-CN', { hour12: false }) + '，被问到时间就按这个回答，不要自己编。',
      '如果对方问学习或专注方法，先给一句能马上照做的小建议，再简单解释原因。'
    ].join('\n');
  }

  function pushHistory(role, content) {
    if (!content) return;
    state.history.push({ role: role, content: content });
    if (state.history.length > 12) state.history = state.history.slice(-12);
  }

  /* ---------------- 机器人回复 ---------------- */
  function botReply(userText, act) {
    if (state.chatBusy) { toast('机器人还在想，请稍等'); return; }
    state.chatBusy = true;

    var fallback = function () {
      var text;
      if (act === 'distracted') text = pick(LINES.distracted);
      else if (act === 'back') text = pick(LINES.back);
      else if (act === 'tired') text = pick(LINES.tired);
      else if (act === 'rest') text = pick(LINES.rest);
      else if (state.status === 'idle' || state.status === 'done') text = pick(LINES.idle);
      else text = pick(LINES.unknown);
      addMessage(fill(text), 'bot');
      state.chatBusy = false;
      setBotState(state.status === 'running' ? '陪伴中' : '待机', state.status === 'running');
    };

    if (!hasModel()) { fallback(); return; }

    var userMsg = userText || (act === 'distracted' ? '我走神了' : act === 'tired' ? '我有点累' : '我在学习');
    var history = [{ role: 'system', content: systemPrompt() }]
      .concat(state.history.slice(-10))
      .concat([{ role: 'user', content: userMsg }]);

    callModel(history).then(function (text) {
      addMessage(text, 'bot');
      pushHistory('user', userMsg);
      pushHistory('assistant', text);
      state.chatBusy = false;
      setBotState(state.status === 'running' ? '陪伴中' : '待机', state.status === 'running');
    }).catch(function () {
      fallback();
      toast('模型暂时没连上，已用内置话术');
    });
  }

  /* ---------------- 离开页面检测 ---------------- */
  function markAway() {
    if (state.status !== 'running') return;
    if (state.awaySince) return;
    state.awaySince = Date.now();
  }

  function markBack() {
    if (!state.awaySince) return;
    var gap = Date.now() - state.awaySince;
    state.awaySince = null;
    if (state.status !== 'running') return;
    if (gap < 1500) return;
    var sec = Math.round(gap / 1000);
    state.aways += 1;
    state.awaySec += sec;
    addMessage('你刚刚离开了 ' + humanGap(sec) + '。不扣分，只是记下来——回来就好。', 'bot');
    setBotState('陪伴中', true);
  }

  /* ---------------- 计时 ---------------- */
  function paintTimer() {
    // 性能优化：剩余秒数与状态都没变化时才跳过 DOM 更新
    if (_lastPaintRemaining === state.remaining && _lastPaintedStatus === state.status) return;
    _lastPaintRemaining = state.remaining;
    _lastPaintedStatus = state.status;

    el.timeText.textContent = fmtClock(state.remaining);
    var ratio = state.duration > 0 ? state.remaining / state.duration : 0;
    el.ringFg.style.strokeDasharray = RING_C.toFixed(2);
    el.ringFg.style.strokeDashoffset = (RING_C * ratio).toFixed(2);

    if (state.status === 'idle') el.stateText.textContent = '准备开始';
    else if (state.status === 'running') el.stateText.textContent = '专注中';
    else if (state.status === 'paused') el.stateText.textContent = '已暂停';
    else if (state.status === 'done') el.stateText.textContent = '已完成';
  }

  function setButtons() {
    var running = state.status === 'running';
    var active = running || state.status === 'paused';
    el.startBtn.disabled = active;
    el.startBtn.textContent = state.status === 'done' ? '再来一段' : '开始专注';
    el.pauseBtn.disabled = !active;
    el.pauseBtn.textContent = running ? '暂停' : '继续';
    el.finishBtn.disabled = !active;
  }

  function tick() {
    if (state.status !== 'running' || !state.startedAt) return;
    recalcRemaining();
    paintTimer();
    if (state.remaining <= 0) finishSession(true);
  }

  function startTimer() {
    clearInterval(state.timerId);
    state.timerId = setInterval(tick, 1000);
  }

  function startSession() {
    var task = el.taskInput.value.trim();
    var activeChip = el.durationChips.querySelector('.chip.is-active');
    var minutes = activeChip ? parseInt(activeChip.getAttribute('data-min'), 10) : 25;

    if (!task) {
      el.taskInput.focus();
      toast('先写一下这次要做什么');
      return;
    }

    state.status = 'running';
    state.task = task;
    state.duration = minutes * 60;
    state.remaining = state.duration;
    state.startedAt = Date.now();
    state.pausedAt = null;
    state.pauseAccum = 0;
    state.distractions = 0;
    state.history = [];
    state.aways = 0;
    state.awaySec = 0;
    state.awaySince = null;
    _lastPaintRemaining = -1;
    _lastPaintedStatus = '';

    el.taskNow.textContent = task;
    el.messages.innerHTML = '';
    setBotState('陪伴中', true);
    paintTimer();
    setButtons();
    startTimer();

    addMessage(fill(pick(LINES.start)), 'bot');
    addMessage('小提示：不用一直盯着计时，我会替你看着。', 'bot');
  }

  function togglePause() {
    if (state.status === 'running') {
      state.status = 'paused';
      state.pausedAt = Date.now();
      recalcRemaining();
      clearInterval(state.timerId);
      paintTimer();
      setButtons();
      setBotState('暂停中', false);
      addMessage('先停一下，想继续的时候点"继续"。', 'bot');
    } else if (state.status === 'paused') {
      state.pauseAccum += (Date.now() - state.pausedAt);
      state.pausedAt = null;
      state.status = 'running';
      recalcRemaining();
      startTimer();
      paintTimer();
      setButtons();
      setBotState('陪伴中', true);
      addMessage('继续，我们从刚才的位置接着走。', 'bot');
    }
  }

  function finishSession(auto) {
    if (state.status !== 'running' && state.status !== 'paused') return;

    clearInterval(state.timerId);

    if (state.awaySince) state.awaySince = null;

    if (auto) {
      state.remaining = 0;
    } else {
      if (state.status === 'paused' && state.pausedAt) {
        state.pauseAccum += (Date.now() - state.pausedAt);
        state.pausedAt = null;
      }
      recalcRemaining();
    }

    var elapsedSec = state.duration - state.remaining;
    var minutes = Math.max(1, Math.round(elapsedSec / 60));
    var completed = auto || state.remaining <= 0;

    state.status = 'done';
    state.pausedAt = null;
    paintTimer();
    setButtons();
    setBotState('已完成', false);

    var now = Date.now();
    var record = {
      id: 'r' + now,
      task: state.task,
      minutes: minutes,
      planned: Math.round(state.duration / 60),
      date: dateKey(),
      startedAt: state.startedAt,
      endAt: now,
      distractions: state.distractions,
      aways: state.aways,
      awaySec: state.awaySec,
      completed: !!completed
    };
    store.records.unshift(record);
    saveStore();
    renderRecords();

    var review = buildReview(record);
    var reviewCard = addReviewCard(record, review, null);
    requestReviewFromModel(record, review, reviewCard);
  }

  function buildReview(r) {
    var focusRate = Math.min(100, Math.round((r.minutes / r.planned) * 100));
    var level = focusRate >= 90 ? '完整' : focusRate >= 60 ? '基本完成' : '提前结束';
    var advice;
    if (r.aways >= 2) {
      advice = '这次离开页面 ' + r.aways + ' 次、累计 ' + humanGap(r.awaySec || 0) + '，多半是手机在拉你。下次把手机放到抽屉或书包里，只把计时器留在眼前。';
    } else if (r.distractions >= 3) {
      advice = '这次走神 ' + r.distractions + ' 次，多半不是意志力问题，而是手机或环境在拉扯你。下次把手机放到伸手够不到的地方，试试只做 25 分钟。';
    } else if (r.distractions >= 1) {
      advice = '走神 ' + r.distractions + ' 次，属于正常范围。下次走神时先写下那个念头，再回来，会比硬压着更省力。';
    } else if (focusRate >= 90) {
      advice = '全程没有中断，状态很稳。把今天的开始时间记下来，明天同一时间再开始，习惯会更快成型。';
    } else {
      advice = '这次没有记录到走神，说明节奏是顺的。下次可以试着把任务再拆小一点，收尾会更轻松。';
    }
    return { level: level, focusRate: focusRate, advice: advice };
  }

  function requestReviewFromModel(record, localReview, card) {
    if (!hasModel()) return;
    var prompt = [
      { role: 'system', content: systemPrompt() },
      {
        role: 'user',
        content: '我刚结束一段学习：任务「' + record.task + '」，计划 ' + record.planned +
          ' 分钟，实际 ' + record.minutes + ' 分钟，走神 ' + record.distractions +
          ' 次。请给我一段 3 行以内的复盘：先肯定一句，再指出一个具体问题，最后给一条明天就能用的小建议。'
      }
    ];
    callModel(prompt).then(function (text) {
      updateReviewCard(card, record, localReview, text);
    }).catch(function () { /* 保留本地复盘 */ });
  }

  /* ---------------- 记录渲染 ---------------- */
  function renderRecords() {
    var records = store.records;
    var today = dateKey();

    var todayMinutes = records.filter(function (r) { return r.date === today; })
      .reduce(function (s, r) { return s + r.minutes; }, 0);

    el.todayNum.textContent = todayMinutes;
    el.totalNum.textContent = records.length;
    el.streakNum.textContent = calcStreak(records);

    renderWeek(records);
    renderList(records);
  }

  function calcStreak(records) {
    if (!records.length) return 0;
    var days = {};
    records.forEach(function (r) { days[r.date] = true; });

    var cursor = new Date();
    if (!days[dateKey(cursor)]) cursor.setDate(cursor.getDate() - 1);
    var count = 0;
    while (days[dateKey(cursor)]) {
      count++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return count;
  }

  function renderWeek(records) {
    el.weekChart.innerHTML = '';
    var labels = ['日', '一', '二', '三', '四', '五', '六'];
    var maxMin = 1;

    var days = [];
    for (var i = 6; i >= 0; i--) {
      var d = new Date();
      d.setDate(d.getDate() - i);
      var key = dateKey(d);
      var minutes = records.filter(function (r) { return r.date === key; })
        .reduce(function (s, r) { return s + r.minutes; }, 0);
      days.push({ key: key, label: labels[d.getDay()], minutes: minutes, today: key === dateKey() });
      if (minutes > maxMin) maxMin = minutes;
    }

    days.forEach(function (day) {
      var bar = document.createElement('div');
      bar.className = 'bar' + (day.today ? ' today' : '');
      var fill = document.createElement('i');
      var h = day.minutes ? Math.max(8, Math.round((day.minutes / maxMin) * 56)) : 4;
      fill.style.height = h + 'px';
      fill.title = day.key + ' · ' + day.minutes + ' 分钟';
      var label = document.createElement('span');
      label.textContent = day.label;
      bar.appendChild(fill);
      bar.appendChild(label);
      el.weekChart.appendChild(bar);
    });
  }

  function renderList(records) {
    if (!records.length) {
      el.recList.innerHTML = '<li class="empty">还没有专注记录，从今天开始吧</li>';
      return;
    }
    var frag = document.createDocumentFragment();
    records.slice(0, 12).forEach(function (r) {
      var li = document.createElement('li');
      var task = document.createElement('span');
      task.className = 'r-task';
      task.textContent = r.task;
      var meta = document.createElement('span');
      meta.className = 'r-meta';
      meta.textContent = (r.date === dateKey() ? '今天 ' : r.date.slice(5) + ' ') + r.minutes + ' 分钟';
      li.appendChild(task);
      li.appendChild(meta);
      frag.appendChild(li);
    });
    el.recList.innerHTML = '';
    el.recList.appendChild(frag);
  }

  /* ---------------- 今日报告 ---------------- */
  function closeReport() {
    var mask = document.getElementById('reportMask');
    if (mask && mask.parentNode) mask.parentNode.removeChild(mask);
  }

  function reportRow(label, value) {
    var row = document.createElement('div');
    row.className = 'report-row';
    var k = document.createElement('span');
    k.className = 'report-k';
    k.textContent = label;
    var v = document.createElement('b');
    v.className = 'report-v';
    v.textContent = value;
    row.appendChild(k);
    row.appendChild(v);
    return row;
  }

  function openReport() {
    closeReport();
    var today = dateKey();
    var list = store.records.filter(function (r) { return r.date === today; });
    var chronological = list.slice().reverse(); // 从早到晚

    var mask = document.createElement('div');
    mask.className = 'dialog-mask';
    mask.id = 'reportMask';
    var dialog = document.createElement('div');
    dialog.className = 'dialog report-dialog';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');

    var title = document.createElement('h3');
    title.textContent = '今日报告';
    dialog.appendChild(title);

    var sub = document.createElement('p');
    sub.className = 'dialog-tip';
    sub.textContent = today + ' · 共 ' + list.length + ' 段专注';
    dialog.appendChild(sub);

    if (!list.length) {
      var empty = document.createElement('p');
      empty.className = 'report-empty';
      empty.textContent = '今天还没有完成的专注段。先完整走完一段 25 分钟，报告就有内容了。';
      dialog.appendChild(empty);
    } else {
      var minutes = list.reduce(function (s, r) { return s + r.minutes; }, 0);
      var doneCount = list.filter(function (r) { return r.completed; }).length;
      var dist = list.reduce(function (s, r) { return s + (r.distractions || 0); }, 0);
      var aways = list.reduce(function (s, r) { return s + (r.aways || 0); }, 0);
      var awaySec = list.reduce(function (s, r) { return s + (r.awaySec || 0); }, 0);

      var grid = document.createElement('div');
      grid.className = 'report-grid';
      var kpis = [
        ['专注时长', fmtDuration(minutes)],
        ['完成段数', doneCount + ' / ' + list.length],
        ['平均每段', Math.round(minutes / list.length) + ' 分钟'],
        ['走神 / 离开', dist + ' 次 / ' + aways + ' 次']
      ];
      kpis.forEach(function (pair) {
        var card = document.createElement('div');
        card.className = 'report-kpi';
        var b = document.createElement('b');
        b.textContent = pair[1];
        var s = document.createElement('span');
        s.textContent = pair[0];
        card.appendChild(b);
        card.appendChild(s);
        grid.appendChild(card);
      });
      dialog.appendChild(grid);

      // 按结束小时聚合
      var hours = {};
      chronological.forEach(function (r) {
        var h = new Date(r.endAt || r.startedAt).getHours();
        if (!hours[h]) hours[h] = { minutes: 0, aways: 0, dist: 0 };
        hours[h].minutes += r.minutes;
        hours[h].aways += (r.aways || 0);
        hours[h].dist += (r.distractions || 0);
      });
      var hourKeys = Object.keys(hours).map(Number).sort(function (a, b) { return a - b; });
      var maxMin = hourKeys.reduce(function (m, h) { return Math.max(m, hours[h].minutes); }, 1);

      var barsTitle = document.createElement('div');
      barsTitle.className = 'report-sub';
      barsTitle.textContent = '哪个时段在专注';
      dialog.appendChild(barsTitle);

      var bars = document.createElement('div');
      bars.className = 'report-bars';
      hourKeys.forEach(function (h) {
        var item = document.createElement('div');
        item.className = 'report-bar';
        var label = document.createElement('span');
        label.className = 'report-bar-label';
        label.textContent = pad(h) + ':00';
        var track = document.createElement('i');
        track.className = 'report-bar-track';
        var fill = document.createElement('u');
        fill.style.width = Math.max(6, Math.round((hours[h].minutes / maxMin) * 100)) + '%';
        track.appendChild(fill);
        var val = document.createElement('span');
        val.className = 'report-bar-val';
        val.textContent = hours[h].minutes + ' 分钟';
        item.appendChild(label);
        item.appendChild(track);
        item.appendChild(val);
        bars.appendChild(item);
      });
      dialog.appendChild(bars);

      var worstHour = -1;
      hourKeys.forEach(function (h) {
        if (worstHour < 0 || hours[h].aways + hours[h].dist > hours[worstHour].aways + hours[worstHour].dist) {
          worstHour = h;
        }
      });
      var worst = (worstHour >= 0 && (hours[worstHour].aways + hours[worstHour].dist) > 0)
        ? pad(worstHour) + ':00 前后最容易被打断'
        : '今天没有明显的高危时段';

      dialog.appendChild(reportRow('最容易断的时段', worst));
      dialog.appendChild(reportRow('离开页面累计', humanGap(awaySec)));

      var tip = document.createElement('p');
      tip.className = 'report-tip';
      var tipText;
      if (aways >= 2) {
        tipText = '今天有 ' + aways + ' 次离开页面。明天开始前把手机放到视线之外，这一段大概率能完整走完。';
      } else if (dist >= 2) {
        tipText = '手动记了 ' + dist + ' 次走神。下次走神时把念头写在一张纸上，写完再回来，比硬压着省力。';
      } else if (doneCount === list.length) {
        tipText = '今天的每一段都完整走完了，把开始时间记下来，明天同一时间再开始。';
      } else {
        tipText = '有 ' + (list.length - doneCount) + ' 段提前结束。明天把任务再拆小一点，收尾会轻松很多。';
      }
      tip.textContent = tipText;
      dialog.appendChild(tip);
    }

    var actions = document.createElement('div');
    actions.className = 'dialog-actions';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn primary';
    btn.textContent = '知道了';
    btn.addEventListener('click', closeReport);
    actions.appendChild(btn);
    dialog.appendChild(actions);

    mask.appendChild(dialog);
    mask.addEventListener('click', function (e) {
      if (e.target === mask) closeReport();
    });
    document.body.appendChild(mask);
  }

  /* ---------------- 交互绑定 ---------------- */
  function bind() {
    el.durationChips.addEventListener('click', function (e) {
      var chip = e.target.closest('.chip');
      if (!chip) return;
      Array.prototype.forEach.call(el.durationChips.children, function (c) {
        c.classList.remove('is-active');
      });
      chip.classList.add('is-active');
      if (state.status === 'idle' || state.status === 'done') {
        state.duration = parseInt(chip.getAttribute('data-min'), 10) * 60;
        state.remaining = state.duration;
        paintTimer();
      }
    });

    el.startBtn.addEventListener('click', startSession);
    el.pauseBtn.addEventListener('click', togglePause);
    el.finishBtn.addEventListener('click', function () { finishSession(false); });

    el.quickBtns.addEventListener('click', function (e) {
      var btn = e.target.closest('button');
      if (!btn) return;
      var act = btn.getAttribute('data-act');
      var text = btn.textContent;
      if (act === 'distracted') {
        if (state.status === 'running' || state.status === 'paused') {
          state.distractions += 1;
        }
      }
      addMessage(text, 'user');
      botReply(text, act);
    });

    el.chatForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var text = el.chatInput.value.trim();
      if (!text) return;
      addMessage(text, 'user');
      el.chatInput.value = '';
      botReply(text, 'chat');
    });

    el.reportBtn.addEventListener('click', openReport);

    el.exportBtn.addEventListener('click', function () {
      var blob = new Blob([JSON.stringify(store.records, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = '专注记录_' + dateKey() + '.json';
      a.click();
      URL.revokeObjectURL(a.href);
      toast('记录已导出');
    });

    el.settingsBtn.addEventListener('click', function () {
      el.apiBase.value = store.settings.apiBase;
      el.apiModel.value = store.settings.model;
      el.apiKey.value = store.settings.apiKey;
      el.settingsMask.hidden = false;
    });
    el.settingsCancel.addEventListener('click', function () { el.settingsMask.hidden = true; });
    el.settingsMask.addEventListener('click', function (e) {
      if (e.target === el.settingsMask) el.settingsMask.hidden = true;
    });
    el.settingsSave.addEventListener('click', function () {
      store.settings.apiBase = el.apiBase.value.trim();
      store.settings.model = el.apiModel.value.trim();
      store.settings.apiKey = el.apiKey.value.trim();
      saveStore();
      el.settingsMask.hidden = true;
      toast(hasModel() ? '已接入模型' : '已切换回内置话术');
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { markAway(); } else { markBack(); }
    });
    window.addEventListener('blur', markAway);
    window.addEventListener('focus', markBack);

    window.addEventListener('keydown', function (e) {
      if (e.target.tagName === 'INPUT') return;
      if (e.code === 'Space' && (state.status === 'running' || state.status === 'paused')) {
        e.preventDefault();
        togglePause();
      }
    });

    window.addEventListener('beforeunload', function () { saveStore(); });
  }

  /* ---------------- 初始化 ---------------- */
  function init() {
    loadStore();
    bind();
    var d = new Date();
    var weeks = ['日', '一', '二', '三', '四', '五', '六'];
    el.todayDate.textContent = (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 · 周' + weeks[d.getDay()];

    paintTimer();
    setButtons();
    renderRecords();
    setBotState('待机', false);

    addMessage('我是你的专注陪伴机器人。写下一个具体任务，选好时长，我们开始。', 'bot');
    if (store.records.length) {
      var todayMin = store.records.filter(function (r) { return r.date === dateKey(); })
        .reduce(function (s, r) { return s + r.minutes; }, 0);
      if (todayMin > 0) {
        addMessage('今天已经专注 ' + fmtDuration(todayMin) + '，状态在积累。', 'bot');
      }
    }

    detectServerModel();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
