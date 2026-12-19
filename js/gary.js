/* Gary the raccoon as an 84×104 pixel sprite with eight frames. Every level has its own face, pose and prop.
   gary(level) returns markup; the sprite sheet is drawn the first time a level is needed. */

const FRAMES = 8, GW = 84, GH = 104, HEAD = 36;
const INK = '#120c18', FUR = '#8a8fb8', FUR2 = '#6f74a0', DARK = '#2b2640', PALE = '#f4f2ff', MOUTH = '#a01c42', TONGUE = '#ff7d9c';

/* A mug of points. Gary drinks points. */
const mug = (x, y, fill) => [
  [`M${x + 20} ${y - 16}h18v30h-18`, '#e9fff2', { w: 7 }], [box(x - 24, y - 26, 48, 54), '#e9fff2'], [box(x - 18, y - 14, 36, 36), fill],
  [box(x + 10, y - 14, 8, 36), null, { dark: 0.7, clip: true }], [box(x - 26, y - 34, 52, 14) + box(x - 18, y - 42, 16, 10) + box(x + 4, y - 40, 14, 10), '#ffffff'],
  [box(x - 8, y - 6, 6, 22) + box(x - 8, y - 6, 18, 6) + box(x + 4, y - 6, 6, 12) + box(x - 8, y + 2, 18, 5), INK]
];
const arm = (d) => [d, FUR2, { w: 30 }];
const paw = (x, y) => [circle(x, y, 18), DARK];
const white = (x, r = 18) => [circle(x, 132, r), '#ffffff'];
const pupil = (x, y, r = 9) => [[circle(x, y, r), INK], [box(x - 6, y - 7, 5, 5), '#ffffff']];
const star = (x, y, r) => {
  let p = 'M';
  for (let i = 0; i < 10; i++) { const a = Math.PI * i / 5 - Math.PI / 2, k = i % 2 ? r * 0.5 : r; p += `${x + Math.cos(a) * k} ${y + Math.sin(a) * k}L`; }
  return p.slice(0, -1) + 'Z';
};
const awake = (f) => f !== 6;   // one blink per loop
const shut = [['M98 132h28M174 132h28', PALE, { w: 5 }]];
const swirl = (x, f) => [[circle(x, 132, 14), INK, { w: 5, dash: [58, 30] }], [box(x - 3 + [0, 4, 0, -4][f % 4], 129 + [-4, 0, 4, 0][f % 4], 7, 7), INK]];

const FACES = [
  { sway: 0.5, // Sober
    arms: () => [arm('M96 226Q66 256 78 300'), arm('M204 226Q234 256 222 300'), paw(80, 304), paw(220, 304)],
    eyes: (f) => (awake(f) ? [white(112, 15), white(188, 15), ...pupil(112, 132, 8), ...pupil(188, 132, 8)] : shut),
    mouth: () => [['M136 182h28', INK, { w: 5 }]],
    neck: () => [['M150 212l-32-18v36zM150 212l32-18v36z', '#ff3350'], [box(143, 204, 14, 16), '#8f1530']], hat: () => [] },
  { sway: 1.6, // Buzzed
    arms: () => [arm('M96 226Q62 250 74 300'), paw(76, 304), ...mug(246, 186, '#39ff88'), arm('M204 226Q250 250 234 214'), paw(234, 204)],
    eyes: (f) => (awake(f) ? [white(112, 18), white(188, 18), ...pupil(116, 130), ...pupil(192, 130)] : shut),
    mouth: () => [['M130 176q20 18 40 0', INK, { w: 5 }]],
    neck: () => [['M138 202h26v18h-26z', '#39ff88'], ['M142 220h20l8 46-18 14-16-14z', '#1fbf62'], ['M152 220h10l8 46-18 14z', '#128a44']], hat: () => [] },
  { sway: 4, // Tipsy
    arms: (f) => [...mug(40, 158 - (f % 4 === 1 ? 6 : 0), '#b9ff2b'), arm('M96 226Q50 230 46 190'), paw(47, 178), arm('M204 226Q240 256 226 300'), paw(224, 304)],
    eyes: () => [white(112), white(188), ...pupil(116, 139), ...pupil(184, 139), ['M90 110h44v20h-44zM166 110h44v16h-44z', '#57527a'], ['M90 130h44M166 126h44', INK, { w: 4 }]],
    mouth: () => [['M126 174q28 24 50-6z', MOUTH], ['M126 174q28 24 50-6z', INK, { w: 4 }]],
    neck: () => [['M134 204h30v16h-30z', '#b9ff2b'], ['M132 220h18l-8 52-20-8z', '#7fc400']],
    hat: () => [['M190-26l34 92q-40 14-76-4z', '#c05cff'], ['M190-26l34 92q-12 6-24 7z', '#7d27bd'], ['M176 12l26-2M164 42l46-6', '#b9ff2b', { w: 9, cap: 'butt' }], [circle(190, -28, 13), '#ffa21f']] },
  { sway: 3, bop: 2, // Feeling Good
    arms: () => [arm('M96 226Q40 240 44 206'), paw(44, 200), ['M40 196L14 176M46 190l4-28', DARK, { w: 12 }], arm('M204 226Q260 240 256 206'), paw(256, 200), ['M260 196l26-20M254 190l-4-28', DARK, { w: 12 }]],
    eyes: (f) => [['M72 112h156v10l-8 32h-48l-12-26h-20l-12 26h-48l-8-32z', INK], [box(86 + (f % 4) * 4, 122, 12, 22) + box(176 + (f % 4) * 4, 122, 12, 22), '#ffa21f'], [box(104 + (f % 4) * 4, 122, 5, 22) + box(194 + (f % 4) * 4, 122, 5, 22), '#ffe14d']],
    mouth: () => [['M118 172h64l-8 26h-48z', MOUTH], [box(122, 172, 56, 9), '#ffffff'], ['M118 172h64l-8 26h-48z', INK, { w: 4 }]],
    neck: () => [['M112 202q38 60 76 0', '#ffd23d', { w: 8, dash: [7, 7], cap: 'butt' }], [circle(150, 242, 17), '#ffd23d'], [box(142, 234, 16, 5) + box(142, 234, 5, 18) + box(142, 248, 16, 5) + box(153, 243, 5, 8), '#7a3d00']], hat: () => [] },
  { sway: 7, // Wasted
    arms: (f) => [arm(`M96 226Q36 214 34 ${168 + (f % 2) * 10}`), paw(34, 158 + (f % 2) * 10), ...mug(266, 270, '#ff6a2b'), arm('M204 226Q270 214 258 258'), paw(250, 258)],
    eyes: () => [white(112, 23), white(188, 17), ...pupil(101, 123, 10), ...pupil(196, 139, 7), ['M168 112h40v14h-40z', '#57527a'], ['M168 127h40', INK, { w: 4 }]],
    mouth: (f) => [['M120 172h60v12l-10 16h-40l-10-16z', MOUTH], ['M120 172h60v12l-10 16h-40l-10-16z', INK, { w: 4 }], [`M150 186h24v${26 + (f % 4 > 1 ? 6 : 0)}l-6 6h-12l-6-6z`, TONGUE], ['M162 190v22', '#c9446a', { w: 4 }]],
    neck: () => [['M102 210q48 26 92 2', '#ff6a2b', { w: 11 }]],
    hat: () => [['M106-24h76l52 102H62z', '#ffd98a'], ['M150-24h32l52 102h-52z', '#e59a3c'], ['M118-24h14l-28 102H88z', '#fff3cf'], ['M62 80h172', '#ff3350', { w: 10, dash: [10, 8], cap: 'butt' }], ['M144-26v-18', '#8a5a20', { w: 9, cap: 'butt' }]] },
  { sway: 5, // Absolutely Cooked
    arms: () => [arm('M96 226Q60 270 40 302'), paw(38, 306), arm('M204 226Q240 270 262 302'), paw(264, 306)],
    eyes: (f) => [white(112, 23), white(188, 23), ...swirl(112, f), ...swirl(188, f + 2)],
    mouth: (f) => [['M120 178l12-8 12 8 12-8 12 8 12-8v14l-10 14h-40l-10-14z', MOUTH], ['M120 178l12-8 12 8 12-8 12 8 12-8v14l-10 14h-40l-10-14z', INK, { w: 4 }], [box(164, 190, 8, 8 + (f % 4) * 7), '#a5f0ff'], [box(160, 212 + (f % 4) * 8, 14, f % 4 === 3 ? 0 : 1), '#a5f0ff']],
    neck: () => [['M108 208l84 10', '#ff3350', { w: 13 }]],
    hat: () => [['M140-52h28l36 116h-100z', '#ff6a2b'], ['M156-52h12l36 116h-34z', '#c23d12'], ['M129-16h50l9 26h-67zM114 34h80l7 18h-92z', '#ffffff'], ['M164-16h15l9 26h-18zM176 34h18l7 18h-20z', '#b9b4d6'], [box(82, 60, 144, 17), '#ff6a2b'], [box(82, 72, 144, 6), '#c23d12']] },
  { sway: 6, bop: 2, // Legendary Disaster
    arms: (f) => { const up = f % 2 ? 10 : 0; return [arm(`M96 226Q36 190 40 ${120 - up}`), paw(40, 110 - up), ...mug(264, 84 + up, '#c05cff'), arm(`M204 226Q264 190 260 ${126 + up}`), paw(252, 104 + up)]; },
    eyes: (f) => [[star(112, 134, f % 4 < 2 ? 27 : 22) + star(188, 134, f % 4 < 2 ? 22 : 27), '#ffe14d'], [box(106, 126, 7, 7) + box(182, 126, 7, 7), '#ffffff']],
    mouth: () => [['M110 170h80l-8 28-18 12h-28l-18-12z', MOUTH], [box(114, 170, 72, 10), '#ffffff'], [box(158, 170, 11, 10), '#ffb21f'], ['M134 198h32l-4 10h-24z', TONGUE], ['M110 170h80l-8 28-18 12h-28l-18-12z', INK, { w: 4 }]],
    neck: () => [['M96 202Q58 262 68 334H232Q242 262 204 202 150 240 96 202z', '#8a2fd0'], ['M196 202q50 60 36 132h-36z', '#5f1b96'], ['M94 202q56 42 112 0l6 18q-62 44-124 0z', '#ffffff'], [box(112, 214, 6, 6) + box(136, 226, 6, 6) + box(160, 226, 6, 6) + box(184, 214, 6, 6), INK]],
    hat: () => [['M96 70L82-6l38 36 30-52 30 52 38-36-14 76q-54 16-108 0z', '#ffd23d'], ['M218-6l-14 76q-16 5-32 7l8-47z', '#d98a0e'], [circle(150, -24, 10), '#ff3350'], [circle(84, -10, 9) + circle(216, -10, 9), '#39ff88'], [box(141, 46, 18, 16), '#c05cff'], [box(108, 48, 12, 12) + box(180, 48, 12, 12), '#ff3350']] }
];

const HEADSHAPE = 'M150 58C205 58 236 88 244 122L262 142 240 148 246 166 222 166C204 190 178 200 150 200 122 200 96 190 78 166L54 166 60 148 38 142 56 122C64 88 95 58 150 58Z';
const BODY = 'M150 186C212 186 234 240 234 300Q234 338 190 338H110Q66 338 66 300C66 240 88 186 150 186Z';

function headShapes(level, f) {
  const face = FACES[level], clip = { clip: true };
  return [
    ['M70 98C50 62 56 30 78 26c22 2 38 22 42 42z', FUR2, { both: true }], ['M78 84C66 62 70 46 80 42c12 4 20 16 24 28z', '#f2a5b5', { both: true }],
    [HEADSHAPE, FUR], [box(141, 50, 18, 62), DARK, clip],
    ['M64 118C84 82 124 84 142 104L146 122 60 150z', PALE, { clip: true, both: true }], ['M148 116C124 94 82 106 62 134c-6 22 18 40 46 32 22-6 38-24 40-50z', DARK, { clip: true, both: true }],
    [circle(150, 174, 46, 34), PALE, clip], ['M212 50q34 80-14 160h80V50z', null, { dark: 0.78, clip: true }], ['M198 50q34 80-14 160h14q40-80 14-160z', null, { dark: 0.78, clip: true, dither: true }],
    ...(level ? [[circle(80, 166, 18, 10) + circle(220, 166, 18, 10), '#ff5b77', { clip: true, dither: level < 4 }]] : []),
    ...face.mouth(f), [box(138, 144, 24, 8) + box(142, 152, 16, 6) + box(146, 158, 8, 5), INK], [box(141, 145, 6, 4), '#a59cc4'], ...face.eyes(f), ...face.hat(f)
  ];
}

const ready = new Set();
function ensureSprite(level) {
  if (ready.has(level)) return;
  ready.add(level);
  const face = FACES[level], base = new DOMMatrix().scale(0.25).translate(18, 72);
  const spin = (deg, x, y, dy = 0) => base.translate(x, y + dy).rotate(deg).translate(-x, -y);
  const url = px.sheet(GW, GH, FRAMES, (f) => {
    const t = f / FRAMES * Math.PI * 2 * (face.bop || 1), lean = Math.sin(t) * face.sway, hop = face.bop ? -Math.abs(Math.sin(t)) * 8 : 0;
    const body = spin(lean, 150, 340, hop), head = spin(lean, 150, 340, hop).translate(150, 200).rotate(-Math.sin(t + 0.8) * face.sway * 0.9).translate(-150, -200).translate(0, Math.round(Math.sin(t)) * 4);
    const tail = 'M214 312C286 326 306 270 280 222', wag = body.translate(214, 316).rotate(Math.sin(f / FRAMES * Math.PI * 4) * 4).translate(-214, -316);
    const out = px.layer(GW, GH, wag, [[tail, FUR, { w: 40 }], [tail, DARK, { w: 42, dash: [17, 19], cap: 'butt' }], ['M214 330C300 344 324 280 298 222', null, { w: 14, dark: 0.75, clip: true }]]);
    px.merge(out, px.layer(GW, GH, body, [[BODY, FUR], [circle(146, 292, 50, 62), '#d5d4ee'], ['M196 180q40 80 0 170h60V180z', null, { dark: 0.75, clip: true }], ['M182 180q40 80 0 170h14q40-90 0-170z', null, { dark: 0.75, clip: true, dither: true }]]));
    px.merge(out, px.layer(GW, GH, base, [[circle(108, 333, 30, 13) + circle(192, 333, 30, 13), DARK]]));
    const parts = [face.arms(f), face.neck(f)];
    if (level === 6) parts.reverse();
    parts.forEach((s) => px.merge(out, px.layer(GW, GH, body, s)));
    return px.merge(out, px.layer(GW, GH, head, headShapes(level, f)));
  });
  const mini = px.sheet(HEAD, HEAD, 1, () => px.layer(HEAD, HEAD, new DOMMatrix().scale(1 / 7).translate(-24, 47), headShapes(level, 0)));
  px.css(`.g${level}{background-image:url(${url})}.m${level}{background-image:url(${mini})}`);
}

function gary(level, extra = '') {
  ensureSprite(level);
  const mini = extra.includes('mini');
  return `<span class="${mini ? 'm' : 'gary g'}${level} ${extra}" role="img" aria-label="Gary the raccoon, ${LEVELS[level].name.toLowerCase()}"></span>`;
}
