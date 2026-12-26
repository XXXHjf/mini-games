(() => {
  'use strict';

  const rise = '#FF2E4D';
  const fall = '#00E676';
  const gold = '#FFB300';
  const aqua = '#81F2E2';
  const ink = '#0B0E19';
  const colors = { buy: aqua, profit: '#FF6576', loss: fall, limit: gold, surge: '#FF8A5B', crash: '#00E676', break: '#FF4569' };
  const { duration, candleSeconds } = window.LimitUpEngine;
  const signed = number => (number > 0 ? '+' : '') + number;

  function rgba(hex, alpha) {
    const value = hex.replace('#', '');
    const r = parseInt(value.slice(0, 2), 16);
    const g = parseInt(value.slice(2, 4), 16);
    const b = parseInt(value.slice(4, 6), 16);
    return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
  }

  function create(canvas) {
    const ctx = canvas.getContext('2d');
    let width = 0;
    let height = 0;
    let dpr = 0;
    let marks = [];
    let rewards = [];
    let sparks = [];
    let recentFlash;
    let recentShake;
    let recentBanner;

    function resize() {
      const bounds = canvas.getBoundingClientRect();
      width = bounds.width;
      height = bounds.height;
      dpr = Math.min(window.devicePixelRatio || 1, 3);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(resize).observe(canvas);
    } else {
      window.addEventListener('resize', resize);
    }
    resize();

    function line(x1, y1, x2, y2, color, dash = []) {
      ctx.beginPath();
      ctx.setLineDash(dash);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    function grid(plot, frame) {
      const { left, right, top, bottom, x, y, end } = plot;
      const timeStep = end <= 10 ? 2 : 5;
      ctx.font = '10px system-ui, sans-serif';
      ctx.textBaseline = 'top';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#929AB4';
      for (let seconds = 0; seconds <= end; seconds += timeStep) {
        const xp = x(seconds);
        line(xp, top, xp, bottom, 'rgba(177, 188, 255, 0.071)', [2, 5]);
        ctx.fillText(seconds + 's', Math.max(left + 3, xp), bottom + 6);
      }

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      line(left, y(105), right, y(105), 'rgba(177, 188, 255, 0.082)', [2, 5]);
      line(left, y(95), right, y(95), 'rgba(177, 188, 255, 0.082)', [2, 5]);
      const references = [
        [110, '+10% 涨停', 'rgba(249, 174, 131, 0.451)', '#F0A789'],
        [100, '0% 平盘', 'rgba(159, 176, 232, 0.361)', '#B1B8CE'],
        [90, '-10% 跌停', 'rgba(116, 228, 185, 0.392)', '#89BFAC'],
      ];
      for (const [price, label, stroke, labelColor] of references) {
        const yp = y(price);
        ctx.shadowBlur = price === 110 && frame.isNearLimitUp ? 9 : 4;
        ctx.shadowColor = stroke;
        line(left, yp, right, yp, stroke, [4, 4]);
        ctx.shadowBlur = 0;
        ctx.fillStyle = labelColor;
        ctx.fillText(label, right + 5, yp);
      }
    }

    function drawCandles(candles, plot, time) {
      const { x, y, right, end } = plot;
      const half = Math.min(5, (x(candleSeconds) - x(0)) * 0.22);
      ctx.globalAlpha = 0.30;
      for (const candle of candles) {
        const xp = Math.min(right, x(Math.min(time, candle.time + candleSeconds * 0.5)));
        const color = candle.close >= candle.open ? rise : fall;
        line(xp, y(candle.high), xp, y(candle.low), color);
        ctx.fillStyle = color;
        ctx.fillRect(xp - half, y(Math.max(candle.open, candle.close)), half * 2, Math.max(1.5, Math.abs(y(candle.open) - y(candle.close))));
      }
      ctx.globalAlpha = 1;
    }

    function drawPosition(frame, holding, plot) {
      const { left, right, y } = plot;
      const costY = y(holding.price);
      const priceY = y(frame.price);
      const winning = frame.pct >= holding.pct;
      const color = winning ? gold : aqua;
      const fill = ctx.createLinearGradient(left, 0, right, 0);
      fill.addColorStop(0, rgba(color, 0.02));
      fill.addColorStop(1, rgba(color, 0.216));
      ctx.fillStyle = fill;
      ctx.fillRect(left, Math.min(costY, priceY), right - left, Math.abs(priceY - costY));
      line(left, costY, right, costY, rgba(color, 0.682), [7, 4]);
      return { costY, color };
    }

    function drawCostLabel({ costY, color }, { left, top, bottom }) {
      const label = '买入成本线';
      const labelY = costY > top + 17 ? costY - 9 : Math.min(bottom - 9, costY + 9);
      ctx.font = '10px system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(11, 14, 25, 0.8)';
      ctx.fillRect(left + 1, labelY - 7, ctx.measureText(label).width + 6, 14);
      ctx.fillStyle = color;
      ctx.fillText(label, left + 4, labelY);
    }

    function drawTrace(points, frame, plot, color) {
      const { x, y, right, bottom, left } = plot;
      const endX = x(frame.time);
      const endY = y(frame.price);
      const stride = Math.max(1, Math.floor(points.length / (right - left)));
      const path = new Path2D();
      path.moveTo(left, y(points[0].price));
      for (let index = stride; index < points.length; index += stride) {
        path.lineTo(x(points[index].time), y(points[index].price));
      }
      path.lineTo(endX, endY);
      const area = new Path2D(path);
      const rising = frame.pct >= 0;
      const edge = rising ? bottom : plot.top;
      area.lineTo(endX, edge);
      area.lineTo(left, edge);
      area.closePath();
      const fill = ctx.createLinearGradient(0, plot.top, 0, bottom);
      fill.addColorStop(rising ? 0 : 1, rgba(color, 0.298));
      fill.addColorStop(rising ? 1 : 0, rgba(color, 0.008));
      ctx.fillStyle = fill;
      ctx.fill(area);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.shadowColor = color;
      ctx.shadowBlur = frame.isNearLimitUp ? 12 : 5;
      ctx.stroke(path);
      ctx.shadowBlur = 0;
      ctx.lineCap = 'butt';
    }

    function roundedRect(x, y, width, height, radius) {
      const right = x + width;
      const bottom = y + height;
      const corner = Math.min(radius, width / 2, height / 2);
      ctx.beginPath();
      ctx.moveTo(x + corner, y);
      ctx.arcTo(right, y, right, bottom, corner);
      ctx.arcTo(right, bottom, x, bottom, corner);
      ctx.arcTo(x, bottom, x, y, corner);
      ctx.arcTo(x, y, right, y, corner);
      ctx.closePath();
    }

    function pill(x, y, width, height, border, fill) {
      roundedRect(x, y, width, height, 5);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = border;
      ctx.stroke();
    }

    function drawEndpoint(frame, holding, plot, color) {
      const { x, y, left, right, top, bottom } = plot;
      const xp = x(frame.time);
      const yp = y(frame.price);
      const ring = 8.5 + Math.sin(frame.time * (frame.isNearLimitUp ? 18 : 9)) * (2 + frame.heat);
      const aura = ctx.createRadialGradient(xp, yp, 1, xp, yp, ring);
      aura.addColorStop(0, rgba(color, 0.816));
      aura.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = aura;
      ctx.fillRect(xp - ring, yp - ring, ring * 2, ring * 2);
      ctx.fillStyle = '#FFF2E2';
      ctx.beginPath();
      ctx.arc(xp, yp, 2.6, 0, Math.PI * 2);
      ctx.fill();

      if (!holding) return;
      const floating = Math.round((frame.pct - holding.pct) * 100);
      const tag = '浮盈亏 ' + signed(floating);
      const labelColor = floating >= 0 ? '#FFC46D' : aqua;
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      const labelWidth = ctx.measureText(tag).width + 12;
      const leftEdge = xp - labelWidth - 9;
      const labelX = leftEdge >= left ? leftEdge : Math.min(right - labelWidth, xp + 9);
      const labelY = yp - 24 >= top ? yp - 24 : Math.min(bottom - 19, yp + 8);
      pill(labelX, labelY, labelWidth, 18, rgba(labelColor, 0.569), '#171923');
      ctx.fillStyle = labelColor;
      ctx.fillText(tag, labelX + 6, labelY + 9);
    }

    function drawMarks(plot) {
      const { x, y, top, bottom } = plot;
      ctx.font = '700 9px system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      for (const mark of marks) {
        const buying = mark.side === 'buy';
        const fill = buying ? aqua : '#FFAB90';
        const xp = x(mark.time);
        const yp = y(mark.price);
        const badgeY = Math.max(top, Math.min(bottom, yp + (buying ? 11 : -11)));
        line(xp, yp, xp, badgeY, rgba(fill, 0.69));
        ctx.beginPath();
        ctx.arc(xp, badgeY, 8, 0, Math.PI * 2);
        ctx.fillStyle = ink;
        ctx.fill();
        ctx.strokeStyle = fill;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = fill;
        ctx.fillText(buying ? '买' : '卖', xp, badgeY);
      }
    }

    function drawEffects(frame, plot) {
      const { x, y, left, right, top, bottom } = plot;
      const now = frame.time;
      sparks = sparks.filter(spark => now - spark.time < spark.life);
      rewards = rewards.filter(reward => now - reward.time < 1.32);
      for (const spark of sparks) {
        const age = now - spark.time;
        const xp = x(spark.time) + spark.dx * age;
        const yp = y(spark.price) + spark.dy * age + 94 * age * age;
        ctx.globalAlpha = 1 - age / spark.life;
        ctx.fillStyle = spark.color;
        ctx.fillRect(xp, yp, spark.size, spark.size);
      }
      ctx.font = '800 13px system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      for (const reward of rewards) {
        const age = now - reward.time;
        const padding = ctx.measureText(reward.text).width / 2 + 3;
        const xp = Math.min(right - padding, Math.max(left + padding, x(reward.time) + 22));
        const originY = Math.max(top + 64, Math.min(bottom - 8, y(reward.price) - 18));
        const yp = originY - reward.row * 15 - age * 24;
        ctx.globalAlpha = Math.min(1, (1.32 - age) * 2.7);
        ctx.lineWidth = 3;
        ctx.strokeStyle = ink;
        ctx.strokeText(reward.text, xp, yp);
        ctx.fillStyle = reward.color;
        ctx.fillText(reward.text, xp, yp);
      }
      ctx.globalAlpha = 1;

      if (recentFlash && now - recentFlash.time < 0.35) {
        ctx.globalAlpha = (1 - (now - recentFlash.time) / 0.35) * 0.18;
        ctx.fillStyle = colors[recentFlash.type];
        ctx.fillRect(0, 0, width, height);
        ctx.globalAlpha = 1;
      }
    }

    function draw(frame, round, holding) {
      if (dpr !== Math.min(window.devicePixelRatio || 1, 3)) resize();
      if (width < 100 || height < 48) return;
      ctx.clearRect(0, 0, width, height);
      const left = 13;
      const right = width - 59;
      const top = 16;
      const bottom = height - 22;
      const end = Math.min(duration, Math.max(6, frame.time + 0.68));
      const x = seconds => left + (right - left) * seconds / end;
      const y = price => top + (bottom - top) * (110 - price) / 20;
      const plot = { left, right, top, bottom, end, x, y };
      let shakeX = 0;
      let shakeY = 0;
      if (recentShake && frame.time - recentShake.time < 0.34) {
        const decay = 1 - (frame.time - recentShake.time) / 0.34;
        const amp = recentShake.strength * decay;
        shakeX = Math.sin(frame.time * 92) * amp;
        shakeY = Math.cos(frame.time * 118) * amp * 0.72;
      }

      ctx.save();
      ctx.translate(shakeX, shakeY);
      grid(plot, frame);
      ctx.save();
      ctx.beginPath();
      ctx.rect(left - 8, top - 10, right - left + 13, bottom - top + 20);
      ctx.clip();
      drawCandles(round.candles, plot, frame.time);
      if (frame.isLimitUp) {
        ctx.font = '900 38px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.globalAlpha = 0.21 + Math.sin(frame.time * 8) * 0.05;
        ctx.fillStyle = gold;
        ctx.fillText('涨停封板', (left + right) / 2, y(104), right - left - 10);
        ctx.globalAlpha = 1;
      } else if (recentBanner && frame.time - recentBanner.time < recentBanner.duration) {
        const age = frame.time - recentBanner.time;
        const fade = Math.min(1, age * 8) * Math.min(1, (recentBanner.duration - age) * 2.4);
        ctx.font = '900 30px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.globalAlpha = Math.max(0, fade * 0.38);
        ctx.fillStyle = recentBanner.color;
        ctx.fillText(recentBanner.text, (left + right) / 2, y(103), right - left - 14);
        ctx.globalAlpha = 1;
      } else if (frame.time < 2.6) {
        ctx.font = '900 28px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.globalAlpha = 0.14 + Math.sin(frame.time * 14) * 0.05;
        ctx.fillStyle = '#FF7E5F';
        ctx.fillText('开局冲板', (left + right) / 2, y(103), right - left - 14);
        ctx.globalAlpha = 1;
      }
      const costLine = holding ? drawPosition(frame, holding, plot) : null;
      const color = frame.isNearLimitUp ? gold : frame.pct >= 0 ? '#FF516C' : fall;
      drawTrace(round.points, frame, plot, color);
      drawMarks(plot);
      if (costLine) drawCostLabel(costLine, plot);
      drawEndpoint(frame, holding, plot, color);
      drawEffects(frame, plot);
      ctx.restore();
      ctx.restore();
    }

    function mark(side, frame) {
      marks.push({ side, time: frame.time, price: frame.price });
    }

    function reward(entries, frame) {
      entries.forEach(({ text, color }, row) => rewards.push({ text, color, row, time: frame.time, price: frame.price }));
    }

    function burst(frame, type) {
      const count = type === 'limit' || type === 'break' || type === 'crash' ? 28 : 16;
      for (let index = 0; index < count; index += 1) {
        const isDown = type === 'crash';
        sparks.push({
          time: frame.time, price: frame.price, life: 0.34 + Math.random() * 0.42,
          dx: (Math.random() - 0.5) * 195, dy: isDown ? (12 + Math.random() * 90) : (-29 - Math.random() * 110),
          color: index % 3 === 0 ? '#FFE8A9' : colors[type] || gold, size: 1.4 + Math.random() * 2.4,
        });
      }
    }

    function flash(type, time) { recentFlash = { type, time }; }

    function shake(strength, time) { recentShake = { strength, time }; }

    function banner(text, color, time, span) {
      recentBanner = { text, color, time, duration: span || 1.25 };
    }

    function reset() {
      marks = [];
      rewards = [];
      sparks = [];
      recentFlash = undefined;
      recentShake = undefined;
      recentBanner = undefined;
      ctx.clearRect(0, 0, width, height);
    }

    return { draw, mark, reward, burst, flash, shake, banner, reset };
  }

  window.LimitUpChart = { create };
})();
