/* The pixel-art workshop. Shapes are stamped onto a tiny grid with hard edges (no anti-aliasing),
   outlined, and cached as sprite sheets that CSS plays with steps(). No image files anywhere. */

const px = {
  rgba: (hex) => { const n = parseInt(hex.slice(1), 16); return (255 << 24 | (n & 255) << 16 | (n >> 8 & 255) << 8 | n >> 16) >>> 0; },
  canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; },
  scratch: null,

  /* Stamps shapes [path, colour, options] onto a new w×h layer. Options: w stroke width, dash, flip mirror at x=150,
     clip only where already painted, dark darken by factor, dither every other pixel. */
  layer(w, h, matrix, shapes, outline = '#0b0716') {
    if (!this.scratch || this.scratch.canvas.width !== w || this.scratch.canvas.height !== h) this.scratch = this.canvas(w, h).getContext('2d', { willReadFrequently: true });
    const g = this.scratch, buf = new Uint32Array(w * h);
    for (const [path, colour, o = {}] of shapes) {
      for (const flip of o.both ? [false, true] : [!!o.flip]) {
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
        g.setTransform(flip ? matrix.translate(300, 0).scale(-1, 1) : matrix);
        g.fillStyle = g.strokeStyle = '#fff'; g.lineWidth = o.w || 1; g.lineCap = o.cap || 'round'; g.lineJoin = 'round'; g.setLineDash(o.dash || []);
        const p = new Path2D(path);
        if (o.w) g.stroke(p); else g.fill(p);
        const data = g.getImageData(0, 0, w, h).data, ink = colour && this.rgba(colour);
        for (let i = 0; i < buf.length; i++) {
          if (data[i * 4 + 3] < 120 || ((o.clip || o.dark) && !buf[i]) || (o.dither && (i % w + (i / w | 0)) % 2)) continue;
          if (o.dark) { const v = buf[i], k = o.dark; buf[i] = (255 << 24 | ((v >> 16 & 255) * k & 255) << 16 | ((v >> 8 & 255) * k & 255) << 8 | (v & 255) * k & 255) >>> 0; } else buf[i] = ink;
        }
      }
    }
    if (outline) {
      const src = buf.slice(), ink = this.rgba(outline);
      for (let i = 0; i < buf.length; i++) {
        const x = i % w;
        if (!src[i] && ((x && src[i - 1]) || (x < w - 1 && src[i + 1]) || src[i - w] || src[i + w])) buf[i] = ink;
      }
    }
    return buf;
  },
  merge(into, top) { for (let i = 0; i < top.length; i++) if (top[i]) into[i] = top[i]; return into; },

  /* Draws frames side by side and returns a PNG data URL. */
  sheet(w, h, frames, draw) {
    const c = this.canvas(w * frames, h), g = c.getContext('2d');
    for (let f = 0; f < frames; f++) g.putImageData(new ImageData(new Uint8ClampedArray(draw(f).buffer), w, h), f * w, 0);
    return c.toDataURL();
  },
  css(rule) { (this.style = this.style || document.head.appendChild(document.createElement('style'))).append(rule + '\n'); },

  /* Nearest-neighbour blow-up, for masks (which browsers would otherwise smooth). */
  grid(w, h, scale, on) {
    const c = this.canvas(w * scale, h * scale), g = c.getContext('2d');
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = on(x, y); if (v) { g.fillStyle = v === true ? '#fff' : v; g.fillRect(x * scale, y * scale, scale, scale); } }
    return c.toDataURL();
  }
};

const circle = (x, y, r, ry = r) => `M${x - r} ${y}A${r} ${ry} 0 1 0 ${x + r} ${y}A${r} ${ry} 0 1 0 ${x - r} ${y}Z`;
const box = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}z`;

/* ---------- icons ---------- */
const ICONS = {
  play: '##...|####.|#####|####.|##...',
  home: '...#...|..###..|.#####.|#######|.##.##.|.##.##.',
  trophy: '#######|#.###.#|#.###.#|.#####.|...#...|..###..',
  sound: '..#..#.|.##...#|###.#.#|###.#.#|.##...#|..#..#.',
  mute: '..#....|.##.#.#|###..#.|###..#.|.##.#.#|..#....',
  party: '.#...#.|###.###|.#...#.|###.###|###.###|###.###',
  moon: '..###..|.###...|###....|###....|.###..#|..####.',
  help: '.####.|##..##|...##.|..##..|......|..##..',
  crown: '#..#..#|##.#.##|#######|#######|.......|#######',
  check: '......#|.....##|#...##.|##.##..|.###...|..#....',
  cross: '##...##|.##.##.|..###..|..###..|.##.##.|##...##',
  again: '..####.|.#....#|.#.....|###..##|.#...##|..###..',
  share: '....##.|..####.|##..##.|##.....|..###..|....##.',
  bolt: '...##.|..##..|.#####|...##.|..##..|.##...'
};
function icon(name) {
  const rows = ICONS[name].split('|');
  let d = '';
  rows.forEach((r, y) => [...r].forEach((c, x) => { if (c === '#') d += `M${x} ${y}h1v1h-1z`; }));
  return `<svg class="ico" viewBox="0 0 ${rows[0].length} ${rows.length}" style="width:${rows[0].length * 3}px" shape-rendering="crispEdges" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`;
}

/* ---------- logo ---------- */
const LETTERS = {
  D: '####.|##.##|##.##|##.##|##.##|##.##|####.', R: '####.|##.##|##.##|####.|####.|##.##|##.##', U: '##.##|##.##|##.##|##.##|##.##|#####|.###.',
  N: '##..##|###.##|######|##.###|##..##|##..##|##..##', K: '##.##|##.##|####.|###..|####.|##.##|##.##', I: '####|.##.|.##.|.##.|.##.|.##.|####',
  L: '##...|##...|##...|##...|##...|#####|#####', O: '.###.|#####|##.##|##.##|##.##|#####|.###.'
};
function drawLogo() {
  const W = 112, H = 60, tilt = [0, 0, -3, 4, -6, 5, -8, 10, -10, 14, 26];
  const colours = ['#39ff88', '#39ff88', '#b9ff2b', '#b9ff2b', '#ffe14d', '#ffa21f', '#ffa21f', '#ff6a2b', '#ff3350', '#ff4fa3', '#c05cff'];
  px.css(`.logoArt{background-image:url(${px.sheet(W, H, 4, (f) => {
    const out = new Uint32Array(W * H);
    let x = 3;
    [...'DRUNKILLION'].forEach((ch, i) => {
      if (i === 5) x = 4;
      const rows = LETTERS[ch].split('|'), w = rows[0].length * 3, top = i < 5 ? 4 : 32;
      let d = '', shine = '';
      rows.forEach((r, y) => [...r].forEach((c, n) => { if (c === '#') { d += box(n * 3, y * 3, 3, 3); if (y < 2) shine += box(n * 3, y * 3, 3, 3); } }));
      const turn = tilt[i] + [0, 1, 0, -1][(f + i) % 4] * (i > 2 ? i * 0.5 : 0);
      const at = (dy) => new DOMMatrix().translate(x + w / 2, top + 21 + dy).rotate(turn).translate(-w / 2, -21);
      px.merge(out, px.layer(W, H, at(2), [[d, colours[i]], [d, colours[i], { dark: 0.45 }]]));
      px.merge(out, px.layer(W, H, at(0), [[d, colours[i]], [shine, '#ffffff', { clip: true, dither: true }]], null));
      x += w + 3;
    });
    return out;
  })})}`);
}

/* ---------- keg ---------- */
function drawKeg() {
  const barrel = 'M28 44Q80 28 132 44 152 110 132 176 80 192 28 176 8 110 28 44z';
  px.css(`.kegArt{background-image:url(${px.sheet(44, 54, 4, (f) => px.layer(44, 54, new DOMMatrix().scale(0.25).translate(6, 18), [
    ['M80 38V22Q84 8 104 12T128 4', '#e8d6a8', { w: 7 }],
    [barrel, '#b85c2c'], ['M106 30h60v160h-60q16-76 0-160z', null, { dark: 0.62, clip: true }], ['M54 34q-14 76 0 150M82 30v160', '#7d3a1a', { w: 4, clip: true, cap: 'butt' }],
    ['M10 66q70 14 140 0M10 154q70 14 140 0', '#5b5680', { w: 15, clip: true, cap: 'butt' }], ['M24 66q28 6 40 6M24 154q28 6 40 6', '#a9a4d0', { w: 5, clip: true, cap: 'butt' }],
    [circle(80, 111, 27), '#0b0716'], [box(62, 98, 12, 12) + box(86, 98, 12, 12) + box(68, 120, 24, 6) + box(62, 126, 6, 6) + box(92, 126, 6, 6), '#ff3350'],
    [circle(130, 2, f % 2 ? 15 : 10), f % 2 ? '#ff6a2b' : '#ffa21f'], [circle(130, 2, f % 2 ? 6 : 5), '#ffffff'],
    [f % 2 ? box(146, -14, 5, 5) + box(112, -14, 5, 5) : box(148, 10, 5, 5) + box(128, -17, 5, 5), '#ffe14d']
  ]))})}`);
}
const kegArt = '<span class="kegArt" aria-hidden="true"></span>';

/* ---------- scenery ---------- */
function drawScenery() {
  const rnd = seeded(11), W = 160, H = 156, map = new Map(), put = (x, y, c) => map.set(((x + W) % W) + ',' + y, c);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (y % 8 === 0 || (x + (y / 8 | 0) % 2 * 8) % 16 === 0) put(x, y, '#1b1330');
  const bottles = [[7, 22, 3, 7], [9, 18, 3, 6], [6, 26, 2, 9], [11, 15, 3, 6], [8, 20, 4, 4]], tints = ['#1f5a3c', '#5c2c6e', '#6b3a1c', '#641f38', '#2c3f78', '#4b5a1e'];
  for (const shelf of [47, 99, 151]) {
    for (let x = 3; x < W - 10;) {
      const [w, h, neck, nh] = pick(bottles, rnd), tint = pick(tints, rnd), nx = x + (w - neck >> 1);
      if (rnd() < 0.84) {
        for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) if (!(y === 0 && (i === 0 || i === w - 1))) put(x + i, shelf - h + y, i === 1 ? '#8d86b3' : tint);
        for (let y = 0; y < nh; y++) for (let i = 0; i < neck; i++) put(nx + i, shelf - h - nh + y, y < 2 ? '#8d86b3' : tint);
        for (let y = 0; y < 5; y++) for (let i = 2; i < w - 1; i++) put(x + i, shelf - 10 + y, '#a59cc4');
      }
      x += w + 3 + Math.floor(rnd() * 5);
    }
    for (let x = 0; x < W; x++) { put(x, shelf, '#5a3a78'); put(x, shelf + 1, '#3b2556'); put(x, shelf + 2, '#3b2556'); put(x, shelf + 3, '#0b0716'); }
  }
  px.css(`#bar{background-image:url(${px.grid(W, H, 1, (x, y) => map.get(x + ',' + y) || '#120c22')})}`);
  const crest = (x) => Math.round(3 + Math.sin(x / 32 * Math.PI * 2) * 2.4);
  px.css(`:root{--wave:url(${px.grid(32, 8, 4, (x, y) => y >= crest(x))});--crest:url(${px.grid(32, 8, 4, (x, y) => y === crest(x) || (y === crest(x) + 2 && x % 5 < 2))})}`);
  px.css(`.rays{background-image:url(${px.grid(64 * 4, 64, 1, (x, y) => {
    const f = x / 64 | 0, dx = x % 64 - 31.5, dy = y - 31.5;
    return Math.floor((Math.atan2(dy, dx) / Math.PI * 12 + 12) + f / 2) % 2 === 0;
  })})}`);
}
