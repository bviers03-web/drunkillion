/* Sound (all synthesised, no files) and particles. */

const calm = matchMedia('(prefers-reduced-motion: reduce)');

const sfx = {
  on: store.get('sound', true),
  ctx: null,
  /* Browsers only allow audio after a tap, so this runs on the first one. */
  wake() {
    if (!this.on) return;
    try {
      this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch { this.ctx = null; }
  },
  toggle() { this.on = !this.on; store.set('sound', this.on); if (this.on) { this.wake(); this.tap(); } return this.on; },
  tone(freq, at, len, { type = 'square', vol = 0.06, to = freq, wobble = 0 } = {}) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime + at, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
    if (wobble) {
      const lfo = this.ctx.createOscillator(), depth = this.ctx.createGain();
      lfo.frequency.value = 7; depth.gain.value = wobble;
      lfo.connect(depth).connect(o.detune); lfo.start(t); lfo.stop(t + len);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(this.ctx.destination);
    o.start(t); o.stop(t + len + 0.02);
  },
  tap() { this.tone(420, 0, 0.07, { to: 620 }); },
  tick(hot) { this.tone(hot ? 1100 : 800, 0, 0.04, { vol: 0.04 }); },
  good(tier, level) {
    const notes = [392, 494, 587, 784, 988, 1175];
    for (let i = 0; i <= tier; i++) this.tone(notes[i], i * 0.07, 0.2, { type: 'triangle', vol: 0.14, wobble: level * 22 });
    if (level > 2) this.hic(0.5);
  },
  bad() { this.tone(240, 0, 0.5, { type: 'sawtooth', to: 70, vol: 0.09 }); this.tone(180, 0.08, 0.5, { type: 'sawtooth', to: 55, vol: 0.07 }); },
  hic(at = 0) { this.tone(260, at, 0.09, { type: 'sine', to: 900, vol: 0.16 }); },
  gulp() { [0, 0.16, 0.32].forEach((t) => this.tone(180, t, 0.12, { type: 'sine', to: 420, vol: 0.18 })); },
  level(level) {
    this.gulp();
    [392, 523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.5 + i * 0.09, 0.4, { type: 'sawtooth', vol: 0.06, wobble: level * 30 }));
    this.hic(1.2);
  },
  boom() {
    if (!this.on || !this.ctx) return;
    const c = this.ctx, n = c.sampleRate, b = c.createBuffer(1, n, n), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 4;
    const s = c.createBufferSource(), g = c.createGain();
    s.buffer = b; g.gain.value = 0.35; s.connect(g).connect(c.destination); s.start();
    this.tone(120, 0, 0.7, { type: 'sine', to: 30, vol: 0.4 });
  }
};
const buzz = (pattern) => { try { navigator.vibrate?.(pattern); } catch { /* not supported */ } };

/* Pixel confetti on one canvas that only runs while something is moving. */
const fx = {
  bits: [], running: false,
  burst(colors, count = 60, x = innerWidth / 2, y = innerHeight * 0.45) {
    if (calm.matches) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, v = 3 + Math.random() * 11;
      this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 5, r: 3 + Math.random() * 8, c: pick(colors), ring: Math.random() < 0.4, life: 1 });
    }
    this.bits = this.bits.slice(-260);   // newest win, so phones never choke
    if (!this.running) { this.running = true; this.last = performance.now(); requestAnimationFrame(() => this.draw()); }
  },
  draw() {
    const cv = document.getElementById('fx'), g = cv.getContext('2d');
    if (cv.width !== innerWidth || cv.height !== innerHeight) { cv.width = innerWidth; cv.height = innerHeight; }
    g.clearRect(0, 0, cv.width, cv.height);
    const now = performance.now(), k = Math.min(60, (now - this.last) / 16.7); this.last = now;   // same speed at any frame rate
    this.bits = this.bits.filter((b) => b.life > 0 && b.y < cv.height + 20);
    for (const b of this.bits) {
      b.x += b.vx * k; b.y += b.vy * k + 0.16 * k * k; b.vy += 0.32 * k; b.vx *= 0.985 ** k; b.life -= 0.011 * k;
      if (b.life < 0.35 && Math.floor(b.life * 40) % 2) continue;   // flicker out, arcade style
      const s = Math.round(b.r / 3) * 4 + 4, x = Math.round(b.x / 4) * 4, y = Math.round(b.y / 4) * 4;   // chunky, on the pixel grid
      g.fillStyle = b.c;
      if (b.ring) { g.fillRect(x - s, y, s * 3, s); g.fillRect(x, y - s, s, s * 3); } else g.fillRect(x, y, s, s);
    }
    if (this.bits.length) requestAnimationFrame(() => this.draw()); else this.running = false;
  }
};
