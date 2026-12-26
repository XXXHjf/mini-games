(() => {
  'use strict';

  function create(canvas) {
    const context = canvas.getContext('2d');

    function draw(frame) {
      if (!context) return;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) return;
      const density = Math.min(3, window.devicePixelRatio || 1);
      const pixelsWide = Math.round(width * density);
      const pixelsHigh = Math.round(height * density);
      if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
        canvas.width = pixelsWide;
        canvas.height = pixelsHigh;
      }
      context.setTransform(density, 0, 0, density, 0, 0);
      context.clearRect(0, 0, width, height);
      const left = 12;
      const right = width - 49;
      const top = 19;
      const bottom = Math.max(top + 1, height - 24);
      const x = tick => left + (right - left) * tick / 600;
      const y = q => top + (bottom - top) * (1000 - q) / 2000;

      function line(x1, y1, x2, y2, color, weight, dash) {
        context.strokeStyle = color;
        context.lineWidth = weight || 1;
        context.setLineDash(dash || []);
        context.beginPath();
        context.moveTo(x1, y1);
        context.lineTo(x2, y2);
        context.stroke();
        context.setLineDash([]);
      }

      function label(value, px, py, color, alignment) {
        context.font = '11px system-ui, sans-serif';
        context.textAlign = alignment || 'left';
        context.fillStyle = color;
        context.fillText(value, px, py);
      }

      function dot(px, py, radius, color) {
        context.beginPath();
        context.arc(px, py, radius, 0, Math.PI * 2);
        context.fillStyle = color;
        context.fill();
      }

      [1000, 500, 0, -500, -1000].forEach(q => {
        const color = q === 1000 ? '#725135' : q === -1000 ? '#254d43' : q === 0 ? '#48465d' : '#282b3a';
        line(left, y(q), right, y(q), color, 1, q === 0 ? [4, 4] : undefined);
        if (q % 1000 === 0) label((q > 0 ? '+' : '') + q / 100 + '%', right + 6, y(q) + 4, '#a3a8bf');
      });
      [200, 400, 600].forEach(tick => line(x(tick), top, x(tick), bottom, '#252738', 1));
      label('开盘', left, height - 7, '#9298b1');
      label('收盘', right, height - 7, '#9298b1', 'right');

      if (frame.holding) {
        const costQ = frame.holding.costQ;
        const costY = y(Math.max(-1000, Math.min(1000, costQ)));
        const arrow = costQ > 1000.01 ? '↑ ' : costQ < -1000.01 ? '↓ ' : '';
        line(left, costY, right, costY, '#6ed9eb', 1, [3, 4]);
        label(arrow + '成本 ' + frame.holding.cost.toFixed(2), right - 4,
          costY < top + 15 ? costY + 15 : costY - 5, '#9ee8f4', 'right');
      }

      const trace = frame.trace;
      let previous = trace[0];
      const colorOf = q => q === 1000 ? '#ffd17d' : q < 0 ? '#5fe5a1' : '#ff7289';
      function segment(point) {
        const fromX = x(previous.tick);
        const toX = x(point.tick);
        const fromY = y(previous.q);
        const toY = y(point.q);
        const color = colorOf(point.q);
        if (point.kind === 'fast') {
          const middle = (fromX + toX) / 2;
          line(fromX, fromY, middle - 8, toY, color, 2);
          line(middle + 8, toY, toX, toY, color, 2);
          line(middle - 5, toY + 5, middle - 1, toY - 5, '#ffd17d', 1.5);
          line(middle + 1, toY + 5, middle + 5, toY - 5, '#ffd17d', 1.5);
        } else if (point.kind === 'gap' || point.kind === 'close' || point.kind === 'fast-close' ||
            (point.kind === 'first' && frame.day > 0)) {
          dot(fromX, fromY, 2.2, colorOf(previous.q));
          dot(toX, toY, 3, color);
        } else if (point.kind === 'preview' || point.kind === 'first') {
          line(fromX, fromY, toX, toY, '#727a9b', 1.5);
        } else {
          line(fromX, fromY, toX, toY, color, 2.2);
        }
        previous = point;
      }
      // Sparse control points are already at most a few per column. Keep their order
      // and draw even same-tick extremes before placing the live price dot.
      trace.slice(1).forEach(segment);
      if (frame.tick >= 60 && frame.tick < 550) segment({ tick: frame.tick, q: frame.q });
      frame.markers.forEach(mark => {
        const px = x(mark.tick);
        const py = y(mark.q);
        const tint = mark.side === 'buy' ? '#ffd17d' : '#9ee8f4';
        dot(px, py, 4, tint);
        label(mark.side === 'buy' ? '买' : '卖', px + 5, py < top + 15 ? py + 16 : py - 7, tint);
      });
      dot(x(previous.tick), y(previous.q), 3.5, colorOf(frame.q));
    }

    return { draw };
  }

  window.LimitUpChart = { create };
})();
