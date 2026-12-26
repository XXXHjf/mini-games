(() => {
  'use strict';

  const RULES = 'five-day-v1';
  const DAY = 600;
  const OPEN = 60;
  const CLOSE = 550;
  const TOTAL = 5 * DAY;
  const CAPITAL = 10000;
  const UPPER = 1000;
  const LOWER = -1000;
  const beats = [[65, 1], [95, 1], [125, 2]];
  const percent = value => (value >= 0 ? '+' : '') + (value / 100).toFixed(2) + '%';
  const points = value => (value > 0 ? '+' : '') + value.toLocaleString('en-US');
  const dayName = day => '第' + '一二三四五'[day] + '天';

  // Independent practice scene, also used when the playback script is unavailable.
  const practice = {
    id: 'practice', name: '星星练习场', group: 'practice', shape: '练习',
    days: [
      { open: 240, close: 1000, preview: [[18, 342], [39, 649]], points:
        [[60, 768], [152, 889], [205, 1000], [291, 763], [421, 454], [530, 1000]] },
      { open: -450, close: -230, points: [[60, -432], [208, -300], [309, 260, 'gap'], [518, -201]] },
      { open: 1000, close: 1000, points: [[60, 1000]] },
      { open: 370, close: -150, points: [[60, 361], [210, 633], [324, -365, 'gap'], [519, -150]] },
      { open: -280, close: 490, points: [[60, -323], [198, 1000], [310, 349], [531, 469]] },
    ],
  };

  const isQuote = q => Number.isInteger(q) && q >= LOWER && q <= UPPER;

  function ordered(pointsList, min, max) {
    if (!Array.isArray(pointsList) || !pointsList.length) return false;
    return pointsList.every((point, index) => Array.isArray(point) && point.length >= 2 &&
      point.length <= 3 && (point.length === 2 || point[2] === 'gap') &&
      Number.isInteger(point[0]) && point[0] >= min && point[0] <= max && isQuote(point[1]) &&
      (!index || point[0] >= pointsList[index - 1][0]));
  }

  function validSample(sample) {
    return sample && typeof sample.id === 'string' && typeof sample.name === 'string' &&
      typeof sample.group === 'string' && typeof sample.shape === 'string' &&
      Array.isArray(sample.days) && sample.days.length === 5 && sample.days.every((day, index) => {
        if (!day || !isQuote(day.open) || !isQuote(day.close) || !ordered(day.points, OPEN, CLOSE - 1) ||
            day.points[0][0] !== OPEN) return false;
        if (index !== 0) return true;
        const [entry] = day.points;
        const firstBoard = day.points.find(point => point[1] === UPPER);
        return day.close === UPPER && entry[1] >= 750 && entry[1] < UPPER &&
          (!firstBoard || firstBoard[0] - OPEN >= 130) &&
          (day.open < 750
            ? ordered(day.preview, 1, OPEN - 1) && day.preview.every(point => point[1] < 750)
            : day.open === entry[1]);
      });
  }

  function checksum(sample) {
    // A non-cryptographic check for accidental changes to generated playback data.
    const source = JSON.stringify(sample);
    let result = 2166136261;
    for (let index = 0; index < source.length; index++) {
      result = Math.imul(result ^ source.charCodeAt(index), 16777619);
    }
    return (result >>> 0).toString(16);
  }

  function installPack(pack) {
    if (!pack || pack.format !== 1 || pack.rules !== RULES || pack.source !== 'simulation' ||
        pack.precision !== 100 || typeof pack.batch !== 'string' || !pack.integrity ||
        !Array.isArray(pack.samples) || pack.samples.length !== pack.count) return [];
    const seen = new Set();
    return pack.samples.filter(sample => {
      if (!validSample(sample) || seen.has(sample.id) || pack.integrity[sample.id] !== checksum(sample)) return false;
      seen.add(sample.id);
      return true;
    });
  }

  function isOneWord(day) {
    return Math.abs(day.open) === UPPER && day.open === day.close && day.points.every(point => point[1] === day.open);
  }

  function picker(samples, first, initial, random) {
    const byId = new Map(samples.map(sample => [sample.id, sample]));
    const run = initial && Array.isArray(initial.recent)
      ? initial.recent.filter(id => byId.has(id)).slice(-Math.max(1, samples.length - 1)) : [];
    let remaining = initial && Array.isArray(initial.remaining)
      ? Array.from(new Set(initial.remaining.filter(id => byId.has(id)))) : [];
    return {
      draw() {
        if (!samples.length) return practice;
        if (!remaining.length) remaining = samples.map(sample => sample.id);
        const history = run.map(id => byId.get(id));
        const previous = history[history.length - 1];
        const recent = new Set(run.slice(-Math.max(0, samples.length - 1)));
        const eligible = remaining.filter(id => !recent.has(id));
        const pool = (eligible.length ? eligible : remaining).map(id => byId.get(id));
        const noFlat = pool.filter(sample => !sample.days.some(isOneWord) ||
          !history.slice(-4).some(last => last.days.some(isOneWord)));
        const choices = noFlat.length ? noFlat : pool;
        const differentGroup = choices.filter(sample => history.length < 2 ||
          !history.slice(-2).every(last => last.group === sample.group));
        const groups = differentGroup.length ? differentGroup : choices;
        const differentShape = groups.filter(sample => !previous || previous.shape !== sample.shape);
        const candidates = differentShape.length ? differentShape : groups;
        const selected = (!previous && byId.get(first)) || candidates[Math.floor(random() * candidates.length)];
        remaining = remaining.filter(id => id !== selected.id);
        run.push(selected.id);
        if (run.length >= samples.length) run.shift();
        return selected;
      },
      state: () => ({ recent: run.slice(), remaining: remaining.slice() }),
    };
  }

  function quoteAt(current, next, tick) {
    if (!next || next[0] <= current[0] || next[2] === 'gap' ||
        Math.abs(current[1]) === UPPER || Math.abs(next[1]) === UPPER) return current[1];
    const fraction = (tick - current[0]) / (next[0] - current[0]);
    return Math.round(current[1] + (next[1] - current[1]) * fraction);
  }

  function create(sample, batch) {
    const receipts = [];
    const inputs = [];
    const days = [];
    let active = 0;
    let elapsed = 0;
    let dayIndex = 0;
    let tick = 0;
    let day, q, previousClose, cursor, lastPoint, trace, markers;
    let board, boardCount, skipped, dayBuy, daySale, status, fastUntil, touchedUpper, heavenEarth;
    let cash = CAPITAL;
    let position = null;
    let order = null;
    let sale = null;
    let serial = 0;
    let buys = 0;
    let sells = 0;
    let wins = 0;
    let best = null;
    let longest = 0;
    let expired = null;
    let boughtBreak = false;
    let reversal = false;
    let story = '';
    let finished = false;
    let result = null;

    const price = quote => previousClose * (1 + quote / 10000);
    const equity = () => cash + (position ? position.units * price(q) : 0);

    function report(kind, message) {
      status = message;
      receipts.push({ kind, message, day: dayIndex, tick, at: elapsed });
    }

    function plot(at, quote, kind) {
      trace.push({ tick: at, q: quote, kind });
    }

    function buy(quote, kind, message) {
      const cost = price(quote);
      position = { id: ++serial, day: dayIndex, cost, capital: cash, units: cash / cost,
        reserved: false, boards: 0, sawBreak: false };
      cash = 0;
      order = null;
      sale = null;
      buys++;
      dayBuy = true;
      if (kind === 'break-fill') boughtBreak = true;
      markers.push({ tick, q: quote, side: 'buy' });
      report(kind, message);
    }

    function sell(quote, opening) {
      const exit = price(quote);
      cash = position.units * exit;
      const gain = Math.round(cash) - Math.round(position.capital);
      sells++;
      if (gain > 0) wins++;
      best = best === null ? gain : Math.max(best, gain);
      position = null;
      sale = { day: dayIndex, price: exit, response: null };
      daySale = true;
      markers.push({ tick, q: quote, side: 'sell' });
      report('sell', (opening ? '预约开盘卖出 ' : '已卖出 ') + percent(quote) + ' · ' + points(gain) + ' 分');
    }

    function trackAfterSale() {
      if (!sale || sale.response !== null) return;
      const change = Math.round((price(q) / sale.price - 1) * 10000);
      if (Math.abs(change) < 300) return;
      sale.response = change;
      story = dayName(sale.day) + '卖出后，价格' + (change > 0 ? '又涨 ' : '回落 ') + percent(Math.abs(change)).slice(1);
      report('story', '卖后' + (change > 0 ? '又涨 ' : '回落 ') + percent(Math.abs(change)).slice(1));
    }

    function startBoard(fromOpen) {
      board = { id: ++serial, start: tick, depth: fromOpen ? 8 : boardCount ? 2 : 4 };
      boardCount++;
    }

    function setQuote(quote, kind) {
      const before = q;
      if (Math.abs(before) !== UPPER && Math.abs(quote) === UPPER && !kind) plot(tick, before);
      if (before === UPPER && quote !== UPPER) {
        plot(tick, before);
        if (order) buy(UPPER, 'break-fill', '排到 +10.00% · 现 ' + percent(quote));
        else if (board) report('open-board', tick - board.start >= 25 ? '炸板 · 恢复交易' : '触板回落');
        if (position) position.sawBreak = true;
        board = null;
      }
      if (before === LOWER && quote !== LOWER) {
        plot(tick, before);
        if (position && position.day !== dayIndex) report('unlocked', '跌停打开 · 现在可卖');
      }
      q = quote;
      if (quote === UPPER) {
        touchedUpper = true;
        if (!board) startBoard(tick === OPEN && day.open === UPPER);
      }
      if (quote === LOWER) {
        if (touchedUpper) heavenEarth = true;
      }
      plot(tick, q, kind || (Math.abs(before) === UPPER && before !== q ? 'jump' : undefined));
    }

    function begin(index, base) {
      dayIndex = index;
      tick = 0;
      day = sample.days[index];
      previousClose = base;
      q = day.open;
      cursor = 0;
      lastPoint = [0, q];
      trace = [];
      markers = [];
      plot(0, q, 'open');
      board = null;
      boardCount = 0;
      skipped = 0;
      fastUntil = -1;
      dayBuy = false;
      daySale = false;
      touchedUpper = q === UPPER;
      heavenEarth = false;
      status = q === 0 ? '平开' : (q < 0 ? '低开 ' : '高开 ') + percent(q);
      if (position) {
        position.sawBreak = false;
        if (position.reserved) {
          position.reserved = false;
          if (q === LOWER) report('reservation-failed', '开盘没卖出 · 跌停锁住');
          else sell(q, true);
        }
      } else if (days.length && days[days.length - 1].unfilled && q < 0) {
        story = '昨晚空仓，躲过' + dayName(dayIndex) + '低开';
        report('story', story);
      }
      if (!daySale) trackAfterSale();
    }

    function expireOrder() {
      if (!order) return null;
      const remaining = order.ahead;
      expired = expired === null ? remaining : Math.min(expired, remaining);
      order = null;
      report('expired', '差 ' + remaining + ' 格 · 今天没排到');
      return remaining;
    }

    function titleFor(score) {
      if (!buys) return expired === null ? '全程观众' : expired === 1 ? '差一格上车' : '排队观察员';
      if (score < 0) return boughtBreak ? '开板接球手' : '过山车乘客';
      if (!score) return '原地漂移';
      if (reversal) return '下车刚刚好';
      if (longest >= 3) return '三板钉子户';
      return score >= 1000 ? '弯道超车' : '小有斩获';
    }

    function closeDay() {
      const unfilled = expireOrder();
      q = day.close;
      plot(tick, q, 'close');
      trackAfterSale();
      const value = Math.round(equity());
      const change = value - (days.length ? days[days.length - 1].value : CAPITAL);
      const sealed = q === UPPER;
      if (position) {
        position.boards = sealed ? position.boards + 1 : 0;
        longest = Math.max(longest, position.boards);
      }
      if (!position && sale && sale.day < dayIndex && sale.response >= 300 && price(q) < sale.price) {
        reversal = true;
        story = dayName(sale.day) + '卖飞，' + dayName(dayIndex) + (heavenEarth && q === LOWER ? '躲过天地板' : '躲过回落');
      }
      const held = Boolean(position);
      const action = dayBuy ? (daySale ? '卖→买' : '买') : daySale ? '卖' : held ? '拿' : '空';
      days.push({ q, value, change, sealed, held, action, unfilled });
      if (unfilled === null) {
        const closeLabel = isOneWord(day) ? (sealed ? '一字涨停' : '一字跌停')
          : sealed ? (boardCount > 1 ? '回封' : '收板') : q === LOWER ? '收跌停' : '收盘';
        const holdLabel = held && sealed && position.sawBreak ? ' · 扛住回封'
          : held && position.boards >= 2 ? ' · 拿住 ' + position.boards + ' 板' : '';
        report('close', closeLabel + ' · ' + points(change) + ' 分' + holdLabel);
      } else if (isOneWord(day) && sealed) {
        status = '一字封住 · 差 ' + unfilled + ' 格没排到';
      }
    }

    function complete() {
      finished = true;
      const value = days[days.length - 1].value;
      const score = value - CAPITAL;
      const summary = position ? (day.close === LOWER ? '最后一天收在跌停，持仓按收盘估值'
        : dayName(position.day) + '买入，持有到最后收盘')
        : expired !== null ? '有一笔排单等到收盘' : buys ? '最后收盘时已经空仓' : '五天空仓，净值没变';
      result = { value, score, buys, sells, wins, best, longest, expired, estimated: Boolean(position),
        title: titleFor(score), story: story || summary };
    }

    function opening() {
      if (dayIndex === 0 && day.open < 750) {
        for (const point of day.preview) {
          if (point[0] === tick) {
            q = point[1];
            plot(tick, q, 'preview');
          }
        }
      }
    }

    function queueBeat() {
      if (!board || !order) return;
      const beat = beats.find(entry => tick - board.start === entry[0]);
      if (!beat || order.at >= tick) return;
      order.ahead -= beat[1];
      if (order.ahead <= 0) buy(UPPER, 'fill', '排到 +10.00% · 今天买入');
    }

    function fastForward() {
      if (Math.abs(q) !== UPPER || skipped >= 305) return;
      const start = board ? board.start : flatStart;
      // A board with fills keeps at least 1.10 s after its last possible fill.
      const delay = board && board.depth < 8 ? 235 : 150;
      if (tick - start !== delay) return;
      const change = day.points.slice(cursor).find(point => point[1] !== q || point[2] === 'gap');
      const target = Math.min((change ? change[0] : CLOSE) - 35, tick + 305 - skipped);
      if (target - tick < 50) return;
      plot(tick, q);
      plot(target, q, 'fast');
      skipped += target - tick;
      while (cursor < day.points.length && day.points[cursor][0] <= target) cursor++;
      tick = target;
      elapsed = dayIndex * DAY + tick;
      fastUntil = tick + 35;
      if (!order) report('fast', '⏩ 恢复播放');
    }

    let flatStart = OPEN;
    function continuous(allowSkip) {
      while (cursor < day.points.length && day.points[cursor][0] === tick) {
        const next = day.points[cursor++];
        if (next[1] === LOWER && (q !== LOWER || tick === OPEN)) flatStart = tick;
        setQuote(next[1], next[2] || (tick === OPEN ? 'first' : undefined));
        lastPoint = next;
        trackAfterSale();
      }
      // An already-resting order meets the market before a new input does.
      queueBeat();
      if (allowSkip) fastForward();
      q = quoteAt(lastPoint, day.points[cursor], tick);
      trackAfterSale();
    }

    function step(allowSkip) {
      elapsed++;
      tick++;
      if (tick === DAY) {
        if (dayIndex === 4) complete();
        else begin(dayIndex + 1, price(day.close));
      } else if (tick < OPEN) opening();
      else if (tick < CLOSE) continuous(allowSkip);
      else if (tick === CLOSE) closeDay();
    }

    function advance(activeTick) {
      const target = Math.max(active, Math.floor(activeTick));
      while (active < target && !finished) {
        active++;
        step(true);
      }
    }

    function action() {
      const make = (id, label, detail, token, side) =>
        ({ id, label, detail, key: dayIndex + '/' + id + '/' + (token || 0), side: side || id });
      if (finished) return make('none', '本局结束', '', 0, 'wait');
      if (tick < OPEN) return make('none', dayIndex ? '开盘揭晓' : '首攻揭晓',
        dayIndex ? '开盘后可操作' : '首攻达到 +7.50% 后接手', 0, 'wait');
      if (tick >= CLOSE) return make('none', '已收盘', dayIndex === 4 ? '正在结算' : '准备进入下一天', 0, 'wait');
      if (order) return make('cancel', '撤单', '前方还剩 ' + order.ahead + ' 格', order.id, 'queue');
      if (position) {
        if (position.day === dayIndex) {
          if (dayIndex === 4) return make('finish', '看收盘', '按收盘市值估算 · 今日仓未卖', position.id, 'hold');
          return position.reserved
            ? make('unreserve', '取消预约', '已预约下一交易日开盘卖', position.id, 'hold')
            : make('reserve', '预约明早卖', '今天买入 · 不点就继续拿', position.id, 'hold');
        }
        if (q === LOWER) return make('none', '等开板', '跌停暂时卖不出', position.id, 'wait');
        return make('sell', '卖出', dayIndex === 4 ? '不卖则按收盘市值算' : '不点就过夜', position.id);
      }
      if (q === UPPER) {
        if (dayIndex === 4) return make('none', '等开板', '末日涨停时暂停买入', 0, 'wait');
        return make('queue', '排板', '开板按涨停价接', board.id, 'queue');
      }
      return make('buy', '买入', dayIndex === 4 ? '按今天收盘算' : tick >= CLOSE - 60
        ? '临收盘 · 默认过夜' : '今天买 · 明天可卖');
    }

    function press(shown, activeTick) {
      advance(activeTick);
      if (!shown || shown.id === 'none') return false;
      const current = action();
      inputs.push({ day: dayIndex, tick, active, action: shown.id, key: shown.key, accepted: shown.key === current.key });
      if (shown.key !== current.key) {
        if (shown.id === 'buy' && shown.key === dayIndex + '/buy/0' && current.id === 'queue') {
          report('blocked', '已触板 · 可排板');
        }
        return false;
      }
      switch (current.id) {
        case 'buy':
          buy(q, 'buy', '已买入 ' + percent(q) + (dayIndex === 4 ? ' · 收盘估值' : ' · 明天可卖'));
          break;
        case 'sell':
          sell(q, false);
          break;
        case 'queue':
          order = { id: ++serial, at: tick, ahead: board.depth };
          report('queue', '已排板 · 前方 ' + order.ahead + ' 格');
          break;
        case 'cancel':
          order = null;
          report('cancel', '已撤单 · 可重新排队');
          break;
        case 'reserve':
        case 'unreserve':
          position.reserved = current.id === 'reserve';
          report(current.id, position.reserved ? '已预约下一交易日开盘卖' : '已取消明早卖出预约');
          break;
        case 'finish':
          plot(tick, q);
          while (tick < CLOSE) step(false);
          trace[trace.length - 1].kind = 'fast-close';
          break;
      }
      return true;
    }

    function read() {
      const waitingText = tick < OPEN ? (dayIndex === 0 ? '首攻预览' : day.open === 0 ? '平开'
        : (day.open < 0 ? '低开 ' : '高开 ') + percent(day.open)) : tick >= CLOSE ? '今日收盘'
        : tick < fastUntil ? '⏩ 恢复播放' : q === UPPER ? (tick - board.start >= 25 ? '封住' : '触板')
        : q === LOWER ? '跌停锁住' : tick >= CLOSE - 100 ? '将收盘' : '盘中';
      const value = Math.round(equity());
      const depthNames = { 2: '薄', 4: '中', 8: '厚' };
      return { day: dayIndex, tick, active, elapsed, q, price: price(q), previousClose, value, score: value - CAPITAL, days,
        phase: waitingText, finished, result, action: action(), trace, markers, status,
        depth: board && depthNames[board.depth], queued: order && order.ahead,
        queueStalled: Boolean(order && board && tick - board.start >= 125),
        holding: position && { cost: position.cost, costQ: (position.cost / previousClose - 1) * 10000,
          fresh: position.day === dayIndex, floating: value - Math.round(position.capital) } };
    }

    begin(0, 100);
    return { advance, press, read, receipts, inputs, sample, batch };
  }

  const pack = window.LimitUpPatternPack;
  const samples = installPack(pack);
  window.LimitUpEngine = { rules: RULES, total: TOTAL, percent, points, create, samples, practice,
    batch: samples.length ? pack.batch : 'practice', first: samples.length ? pack.first : practice.id,
    picker, installPack };
})();
