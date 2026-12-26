(() => {
  'use strict';

  const RULES = 'five-day-v1';
  const DAY = 3000; // 30 seconds at 10 ms per tick.
  const SOURCE_OPEN = 60;
  const SOURCE_CLOSE = 550;
  const SAMPLES_PER_SECOND = 60;
  const CANDLE_TICKS = 80;
  const CAPITAL = 10000;
  const UPPER = 1000;
  const LOWER = -1000;
  const dayTick = time => Math.round(time * DAY / SOURCE_CLOSE);
  const beats = [[dayTick(65), 1], [dayTick(95), 1], [dayTick(125), 2]];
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
        if (!day || !isQuote(day.open) || !isQuote(day.close) || !ordered(day.points, SOURCE_OPEN, SOURCE_CLOSE - 1) ||
            day.points[0][0] !== SOURCE_OPEN) return false;
        if (index !== 0) return true;
        const [entry] = day.points;
        const firstBoard = day.points.find(point => point[1] === UPPER);
        return day.close === UPPER && entry[1] >= 750 && entry[1] < UPPER &&
          (!firstBoard || firstBoard[0] - SOURCE_OPEN >= 130) &&
          (day.open < 750
            ? ordered(day.preview, 1, SOURCE_OPEN - 1) && day.preview.every(point => point[1] < 750)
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

  function playback(day) {
    const anchors = (day.preview || []).concat(day.points).map(([time, quote, kind]) => [dayTick(time), quote, kind]);
    const points = [[0, day.open]];
    for (let index = 0; index < anchors.length; index++) {
      const [at, quote, kind] = anchors[index];
      const before = points[points.length - 1][1];
      const nextTime = index + 1 < anchors.length ? anchors[index + 1][0] : DAY;
      // The queue resolves when a limit releases. Ease from that first off-limit quote.
      const release = !kind && Math.abs(before) === UPPER && quote !== before &&
        Math.abs(quote) !== UPPER && nextTime > at;
      if (release) {
        points.push([at, before - Math.sign(before), 'release']);
        points.push([at + Math.min(60, Math.floor((nextTime - at) / 2)), quote]);
      } else {
        points.push([at, quote, kind]);
      }
    }
    points.push([DAY, day.close, 'close']);
    return points;
  }

  function quoteAt(current, next, tick) {
    const [from, start] = current;
    const [to, end, kind] = next;
    if (kind === 'gap' || kind === 'release' || (kind === 'close' && Math.abs(start) === UPPER) || start === end) return start;
    const p = (tick - from) / (to - from);
    const pace = end === UPPER ? Math.pow(p, 1.3) : p;
    const smooth = pace * pace * (3 - 2 * pace);
    const seconds = tick / 100;
    const wave = Math.sin(seconds * 8.7 + from) * 0.56 + Math.sin(seconds * 17.1 + from) * 0.22;
    const swing = Math.min(52, Math.abs(end - start) / 5);
    const trend = start + (end - start) * smooth + Math.sin(p * Math.PI) * swing * wave;
    return Math.max(LOWER + 1, Math.min(UPPER - 1, Math.round(trend)));
  }

  function create(sample, batch) {
    const receipts = [];
    const inputs = [];
    const days = [];
    let active = 0;
    let dayIndex = 0;
    let tick = 0;
    let day, q, previousClose, anchors, cursor, samples, trace, candles, markers;
    let board, boardCount, dayBuy, daySale, status, touchedUpper, heavenEarth;
    let oneWord, closed, openingNote;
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

    function report(kind, message, gain) {
      status = message;
      receipts.push({ kind, message, day: dayIndex, tick, at: active, gain });
    }

    function plot(kind) {
      trace.push({ tick, q, kind });
    }

    function sampleQuote(kind) {
      const index = Math.floor(Math.min(tick, DAY - 1) / CANDLE_TICKS);
      const candle = candles[index];
      if (candle && kind !== 'gap') {
        candle.high = Math.max(candle.high, q);
        candle.low = Math.min(candle.low, q);
        candle.close = q;
      } else {
        candles[index] = { tick, open: q, high: q, low: q, close: q };
      }
      plot(kind);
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
      report('sell', (opening ? '按预约卖出 ' : '已卖出 ') + percent(quote) + ' · ' + points(gain) + ' 分', gain);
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

    function setQuote(quote) {
      const before = q;
      if (before === UPPER && quote !== UPPER) {
        if (order) buy(UPPER, 'break-fill', '涨停打开，排单按 +10.00% 成交');
        else if (board) report('open-board', '涨停打开，可以交易了');
        if (position) position.sawBreak = true;
        board = null;
      }
      if (before === LOWER && quote !== LOWER) {
        if (position && position.day !== dayIndex) report('unlocked', '跌停打开，现在可以卖');
      }
      q = quote;
      if (quote === UPPER) {
        touchedUpper = true;
        if (!board) startBoard(tick === 0);
      }
      if (quote === LOWER) {
        if (touchedUpper) heavenEarth = true;
      }
    }

    function begin(index, base) {
      dayIndex = index;
      tick = 0;
      day = sample.days[index];
      previousClose = base;
      q = day.open;
      anchors = playback(day);
      cursor = 1;
      samples = 1;
      trace = [];
      candles = [];
      markers = [];
      sampleQuote('open');
      board = null;
      boardCount = 0;
      if (q === UPPER) startBoard(true);
      oneWord = isOneWord(day);
      closed = false;
      dayBuy = false;
      daySale = false;
      touchedUpper = q === UPPER;
      heavenEarth = false;
      const opening = q === 0 ? '平开' : (q < 0 ? '低开 ' : '高开 ') + percent(q);
      openingNote = (index ? '隔夜' : '今日') + opening + '，' + (position ? '持仓带入' : '空仓开盘');
      status = position ? '昨天的仓位，今天可以卖' : '现在可以按当前价买入';
      if (q === LOWER) status = position ? '跌停，暂时卖不出' : '开盘跌停';
      if (q === UPPER) status = position ? '开盘涨停，持仓可以卖' : '开盘涨停，可以排队买入';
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
      report('expired', '收盘还差 ' + remaining + ' 位，排单已取消');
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
      sampleQuote('close');
      closed = true;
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
      const account = held ? position.reserved ? '持仓过夜，已预约开盘卖出' : dayIndex === 4 ? '持仓按收盘价估值'
        : '持仓带到明天' : unfilled === null ? '空仓' : '差 ' + unfilled + ' 位没排到';
      report('close', '今日 ' + points(change) + ' 分 · ' + account);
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

    function queueBeat() {
      if (!board || !order) return;
      const beat = beats.find(entry => tick - board.start === entry[0]);
      if (!beat || order.at >= tick) return;
      order.ahead -= beat[1];
      if (order.ahead <= 0) buy(UPPER, 'fill', '排到了，按 +10.00% 买入');
    }

    function fastForward() {
      report('fast', '快进到今天收盘');
      plot();
      // The day is flat. Resolve remaining queue beats in order before closing.
      if (board && order) {
        for (const [offset] of beats) {
          const at = board.start + offset;
          if (at > tick && at < DAY) {
            tick = at;
            queueBeat();
          }
        }
      }
      tick = DAY;
      plot('fast');
      closeDay();
    }

    function step() {
      tick++;
      if (tick === DAY) {
        closeDay();
        return;
      }
      let plotted = false;
      while (anchors[cursor][0] === tick) {
        const [, quote, kind] = anchors[cursor++];
        if (kind === 'gap') plot();
        setQuote(quote);
        sampleQuote(kind);
        plotted = true;
      }
      if (!plotted) setQuote(quoteAt(anchors[cursor - 1], anchors[cursor], tick));
      queueBeat();
      trackAfterSale();
      if (tick * SAMPLES_PER_SECOND >= samples * 100) {
        if (!plotted) sampleQuote();
        samples++;
      }
    }

    function advance(activeTick) {
      const target = Math.max(active, Math.floor(activeTick));
      while (active < target && !closed && !finished) {
        active++;
        step();
      }
    }

    function action() {
      const make = (id, label, detail, token, side) =>
        ({ id, label, detail, key: dayIndex + '/' + id + '/' + (token || 0), side: side || id });
      if (finished) return make('none', '本局结束', '', 0, 'wait');
      if (closed) return dayIndex === 4
        ? make('summary', '看五日战绩', '五天交易已结束', 0, 'next')
        : make('next', '下一天开盘', '第 ' + (dayIndex + 2) + ' 天', 0, 'next');
      if (order) return make('cancel', '撤单', '前面还有 ' + order.ahead + ' 位', order.id, 'queue');
      if (position) {
        if (position.day === dayIndex) {
          if (dayIndex === 4) return make('none', '今天买的先持有', '收盘时按市值结算', position.id, 'hold');
          return position.reserved
            ? make('unreserve', '取消预约', '已预约明天开盘卖出', position.id, 'hold')
            : make('reserve', '预约明早卖', '今天买的，明天才能卖', position.id, 'hold');
        }
        if (q === LOWER) return make('none', '等开板', '跌停暂时卖不出', position.id, 'wait');
        return make('sell', '卖出', dayIndex === 4 ? '继续持有则按收盘价估值' : '继续持有会带到明天', position.id);
      }
      if (q === UPPER) {
        if (dayIndex === 4) return make('none', '等开板', '末日涨停时暂停买入', 0, 'wait');
        return make('queue', '排队买入', '涨停打开时按涨停价成交', board.id, 'queue');
      }
      return make('buy', '买入', dayIndex === 4 ? '持有到收盘，按收盘价估值' : '今天买，明天可卖');
    }

    function skipAction() {
      return oneWord && !closed ? { id: 'skip', key: dayIndex + '/skip' } : null;
    }

    function press(shown, activeTick) {
      advance(activeTick);
      if (!shown || shown.id === 'none') return false;
      const current = shown.id === 'skip' ? skipAction() : action();
      const accepted = Boolean(current && shown.key === current.key);
      inputs.push({ day: dayIndex, tick, active, action: shown.id, key: shown.key, accepted });
      if (!accepted) {
        if (shown.id === 'buy' && shown.key === dayIndex + '/buy/0' && current.id === 'queue') {
          report('blocked', '刚刚涨停，现在可以排队买入');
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
          report('queue', '已排队，前面还有 ' + order.ahead + ' 位');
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
        case 'skip':
          fastForward();
          break;
        case 'next':
          begin(dayIndex + 1, price(day.close));
          break;
        case 'summary':
          complete();
          break;
      }
      return true;
    }

    function read() {
      const phase = closed ? '今日收盘' : oneWord ? (q === UPPER ? '一字涨停' : '一字跌停')
        : tick < 100 ? '开盘' : q === UPPER ? '涨停' : q === LOWER ? '跌停'
        : tick >= DAY - 300 ? '即将收盘' : '盘中';
      const value = Math.round(equity());
      const depthNames = { 2: '薄', 4: '中', 8: '厚' };
      return { day: dayIndex, tick, active, q, price: price(q), previousClose, value, score: value - CAPITAL, days,
        phase, closed, finished, result, action: action(), skip: skipAction(), openingNote, trace, candles, markers, status,
        depth: !closed && board && depthNames[board.depth], queued: order && order.ahead,
        holding: position && { cost: position.cost, costQ: (position.cost / previousClose - 1) * 10000,
          fresh: position.day === dayIndex, floating: value - Math.round(position.capital) } };
    }

    begin(0, 100);
    return { advance, press, read, receipts, inputs, sample, batch };
  }

  const pack = window.LimitUpPatternPack;
  const samples = installPack(pack);
  window.LimitUpEngine = { rules: RULES, dayTicks: DAY, percent, points, create, samples, practice,
    batch: samples.length ? pack.batch : 'practice', first: samples.length ? pack.first : practice.id,
    picker, installPack };
})();
