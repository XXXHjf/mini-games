(function () {
  'use strict';

  if (!window.ChoiceTest) {
    window.ChoiceTest = {};
  }

  function createFxRenderer(canvas) {
    if (!canvas || typeof canvas.getContext !== 'function') {
      return {
        resize: function () {},
        burst: function () {},
        trail: function () {},
        confetti: function () {}
      };
    }

    var ctx = canvas.getContext('2d');
    var particles = [];
    var width = 1;
    var height = 1;
    var rafId = 0;
    var lastTime = 0;

    function resize() {
      var rect = canvas.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function ensureLoop() {
      if (rafId || particles.length === 0) {
        return;
      }
      lastTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
      rafId = window.requestAnimationFrame(tick);
    }

    function tick(now) {
      rafId = 0;
      var dt = Math.min(0.05, Math.max(0.008, (now - lastTime) / 1000));
      lastTime = now;

      ctx.clearRect(0, 0, width, height);

      var alive = [];
      var i;
      var p;
      for (i = 0; i < particles.length; i += 1) {
        p = particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          continue;
        }
        p.vy += p.gravity * dt;
        p.vx *= 0.96;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;

        var alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.shape === 'rect') {
          ctx.fillRect(-p.size * 0.65, -p.size * 0.38, p.size * 1.3, p.size * 0.76);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        alive.push(p);
      }

      particles = alive;
      if (particles.length > 0) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    }

    function trail(x, y, color) {
      if (particles.length > 140) {
        return;
      }
      particles.push({
        x: x,
        y: y,
        vx: (Math.random() - 0.5) * 32,
        vy: (Math.random() - 0.5) * 32,
        gravity: 20,
        size: 5 + Math.random() * 5,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 4,
        life: 0.28 + Math.random() * 0.14,
        maxLife: 0.42,
        color: color,
        shape: 'dot'
      });
      ensureLoop();
    }

    function burst(x, y, color, direction) {
      var count = 18;
      var i;
      for (i = 0; i < count; i += 1) {
        var spread = (Math.random() - 0.5) * 1.4;
        var baseAngle = direction < 0 ? Math.PI : 0;
        var angle = baseAngle + spread;
        var speed = 130 + Math.random() * 260;
        var life = 0.42 + Math.random() * 0.25;
        particles.push({
          x: x,
          y: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 60,
          gravity: 520,
          size: 7 + Math.random() * 6,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 10,
          life: life,
          maxLife: life,
          color: i % 3 === 0 ? '#FFD166' : color,
          shape: i % 2 === 0 ? 'rect' : 'dot'
        });
      }
      ensureLoop();
    }

    function confetti(accentColor, secondaryColor) {
      var palette = [accentColor || '#FF5C35', secondaryColor || '#00C2A8', '#FFD166', '#FFF8EE'];
      var count = 42;
      var i;
      for (i = 0; i < count; i += 1) {
        var angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.8;
        var speed = 210 + Math.random() * 340;
        var life = 0.9 + Math.random() * 0.7;
        particles.push({
          x: width * (0.25 + Math.random() * 0.5),
          y: height * 0.28,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 40,
          gravity: 480,
          size: 8 + Math.random() * 7,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 12,
          life: life,
          maxLife: life,
          color: palette[i % palette.length],
          shape: i % 3 === 0 ? 'dot' : 'rect'
        });
      }
      ensureLoop();
    }

    resize();
    return {
      resize: resize,
      burst: burst,
      trail: trail,
      confetti: confetti
    };
  }

  window.ChoiceTest.createFxRenderer = createFxRenderer;
})();
