/* Pure game rules: no DOM in here. Answer matching, scoring, levels, round building, storage. */

/* ---------- storage ---------- */
const store = {
  get(key, fallback) {
    try { const v = JSON.parse(localStorage.getItem('drunkillion.' + key)); return v === null ? fallback : v; } catch { return fallback; }
  },
  set(key, value) { try { localStorage.setItem('drunkillion.' + key, JSON.stringify(value)); } catch { /* private mode: play on */ } }
};

/* ---------- random ---------- */
function seeded(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (list, rnd = Math.random) => list[Math.floor(rnd() * list.length)];
function shuffle(list, rnd = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function todayKey(d = new Date()) {
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

/* ---------- answers ---------- */
function norm(s) {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ')
    .replace(/[’'‘.!*]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(the|a|an) (?=.)/, '');
}
const squash = (s) => norm(s).replace(/ /g, '');

/* Markers like '#Nature' in the prompt files set the category of everything after them. */
const FIRST_CRATE = ('Words and myths,Words and myths,Everyday things,Food and drink,Food and drink,Food and drink,Food and drink,Nature,Nature,Music,' +
  'Everyday things,Music,Games and tech,Places,Places,Places,Places,Places,Places,Places,Places,Nature,History,' +
  'Screen and stage,Screen and stage,Screen and stage,Screen and stage,Games and tech,Music,Music,Sport,Sport,Games and tech,Sport,' +
  'Words and myths,Everyday things,Words and myths,Everyday things,Screen and stage,Nature,Sport,Food and drink,Everyday things,Everyday things').split(',');
{
  let cat = null;
  const real = [];
  PROMPTS.forEach((p) => {
    if (typeof p === 'string') { cat = p.slice(1); return; }
    p.cat = p.cat || (p.parent ? null : cat || FIRST_CRATE[real.length]);
    real.push(p);
  });
  PROMPTS.splice(0, PROMPTS.length, ...real);
}

/* Every answer in the house, used to spot typos without hinting whether the word is right for this prompt. */
const DICTIONARY = new Map();

PROMPTS.forEach((p, id) => {
  p.id = id;
  p.family = id;
  p.answers = [];
  p.index = new Map();
  if (p.options || p.parent) return;
  p.a.split('|').forEach((shelf, tier) => shelf.split(',').forEach((entry) => {
    const names = entry.trim().split('/');
    const answer = { name: names[0], tier };
    if (p.index.has(squash(names[0]))) return;
    p.answers.push(answer);
    names.forEach((n) => {
      const k = squash(n);
      if (!p.index.has(k)) p.index.set(k, answer);
      if (!DICTIONARY.has(k)) DICTIONARY.set(k, n);
    });
  }));
});
/* Letter spin-offs borrow the matching answers from their parent. */
PROMPTS.filter((p) => p.parent).forEach((p) => {
  const c = p.letter.toLowerCase();
  p.family = p.parent.id;
  p.cat = p.parent.cat;
  p.answers = p.parent.answers.filter((a) => norm(a.name)[0] === c);
  p.parent.index.forEach((a, k) => { if (p.answers.includes(a)) p.index.set(k, a); });
});
const PLAYABLE = PROMPTS.filter((p) => p.options || p.answers.length >= (p.parent ? 6 : 1));
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = [], prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], prev2[j - 2] + 1);
    }
    prev2 = prev; prev = row;
  }
  return prev[b.length];
}

/* Rough sound of a word, so "farmasy" and "pharmacy" land together. */
const soundCache = new Map();
function sound(k) {
  if (!soundCache.has(k)) {
    soundCache.set(k, k.replace(/ph/g, 'f').replace(/^kn/, 'n').replace(/^wr/, 'r').replace(/ck|q/g, 'k').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k')
      .replace(/z/g, 's').replace(/x/g, 'ks').replace(/(.)\1+/g, '$1').replace(/(?!^)[aeiouyh]/g, ''));
  }
  return soundCache.get(k);
}

const plurals = (k) => [k, k.replace(/s$/, ''), k.replace(/es$/, ''), k.replace(/ies$/, 'y'), k + 's'];
const slack = (k) => (k.length >= 13 ? 3 : k.length >= 9 ? 2 : k.length >= 5 ? 1 : 0);

/* Closest key in a Map to k. `extra` loosens it for "did you mean". */
function nearest(index, k, extra = 0) {
  const max = slack(k) && slack(k) + extra;
  if (!max) return null;
  let best = null, bestD = 99;
  for (const key of index.keys()) {
    if (key.length < 5 || Math.abs(key.length - k.length) > 3) continue;
    const d = distance(k, key, 4);
    if (d > max && !(d <= (sound(k).length > 3 ? 4 : 3) && sound(k).length > 2 && sound(key) === sound(k))) continue;
    if (d < bestD || (d === bestD && key.length > best.length)) { best = key; bestD = d; }   // dropped letters are the likeliest typo
  }
  return best;
}

/* Returns { answer, fuzzy } or null. Forgives plurals and small typos, never short words,
   and never bends one real word into another (Australia is not a typo for Austria). */
function findAnswer(prompt, text, exactOnly = false) {
  const k = squash(text);
  if (!k) return null;
  const forms = plurals(k);
  for (const form of forms) if (form && prompt.index.has(form)) return { answer: prompt.index.get(form), fuzzy: false };
  if (exactOnly || forms.some((f) => DICTIONARY.has(f))) return null;
  const key = nearest(prompt.index, k);
  return key ? { answer: prompt.index.get(key), fuzzy: true } : null;
}

/* ---------- autocorrect ---------- */
const SMALL_WORDS = /^(a|an|and|the|of|in|on|to|for|at|by|or|de|la|with)$/;

/* Tidies spacing, capitals and apostrophes. Mixed-case text is left exactly as typed. */
function tidy(text) {
  let t = text.replace(/\s+/g, ' ').replace(/\s+([,.!?])/g, '$1').replace(/([,.!?])\1+$/, '$1').replace(/(\w)'(\w)/g, '$1’$2').trim();
  if (t === t.toLowerCase()) t = t.split(' ').map((w, i) => (i && SMALL_WORDS.test(w) ? w : w.replace(/^[^a-zà-ÿ]*[a-zà-ÿ]/i, (c) => c.toUpperCase()))).join(' ');
  return t;
}
function tidyName(text) {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t !== t.toLowerCase()) return t;   // "DJ Steve" and "McKay" know what they’re doing
  return t.replace(/(^|[\s\-'’.])([a-zà-ÿ])/g, (m, gap, c) => gap + c.toUpperCase());
}

/* Suggestion for a half-typed answer, or null when there is nothing worth saying. */
function suggestAnswer(prompt, text) {
  const k = squash(text);
  if (k.length < 5 || findAnswer(prompt, text, true) || plurals(k).some((f) => DICTIONARY.has(f))) return null;
  for (const key of DICTIONARY.keys()) if (key.startsWith(k)) return null;   // still typing: never finish words for them
  const own = nearest(prompt.index, k);
  if (own) return prompt.index.get(own) && DICTIONARY.get(own) || null;
  const any = nearest(DICTIONARY, k);
  return any ? DICTIONARY.get(any) : null;
}
/* Looser check, only used once a wrong answer has been submitted. */
function didYouMean(prompt, text) {
  const k = squash(text);
  if (k.length < 6 || plurals(k).some((f) => DICTIONARY.has(f))) return null;
  const key = nearest(prompt.index, k, 1);
  return key && key[0] === k[0] ? DICTIONARY.get(key) : null;
}

const NAMES = new Map(('Aaron,Abigail,Adam,Adrian,Alexander,Alexandra,Alexis,Alice,Amanda,Amber,Amelia,Andrea,Andrew,Angela,Anthony,Ashley,Austin,Barbara,Benjamin,Bethany,Bradley,Brandon,Brian,Brittany,Caitlin,Cameron,Carlos,Caroline,Catherine,Charles,Charlie,Charlotte,Chelsea,Chloe,Christian,Christina,Christopher,Claire,Connor,Courtney,Daniel,Danielle,David,Deborah,Dennis,Dominic,Dylan,Edward,Eleanor,Elizabeth,Emily,Emma,Ethan,Eugene,Evelyn,Frances,Francis,Frank,Gabriel,George,Georgia,Gerald,Grace,Graham,Gregory,Hannah,Harold,Harriet,Harrison,Harry,Heather,Henry,Holly,Isaac,Isabel,Isabella,Jacob,Jasmine,Jason,Jeffrey,Jennifer,Jeremy,Jessica,Jonathan,Jordan,Joseph,Joshua,Julia,Justin,Katherine,Kathleen,Katie,Keith,Kelly,Kenneth,Kevin,Kimberly,Lauren,Lawrence,Leonard,Lillian,Linda,Logan,Louise,Lucas,Madison,Margaret,Maria,Marilyn,Martin,Matthew,Megan,Melissa,Michael,Michelle,Mohammed,Molly,Monica,Nancy,Natalie,Nathan,Nathaniel,Nicholas,Nicole,Oliver,Olivia,Pamela,Patricia,Patrick,Peter,Philip,Rachel,Raymond,Rebecca,Richard,Robert,Roger,Russell,Samantha,Samuel,Sandra,Sarah,Scott,Sharon,Shawn,Sophia,Sophie,Spencer,Stephanie,Stephen,Steven,Susan,Taylor,Teresa,Theodore,Thomas,Tiffany,Timothy,Tyler,Vanessa,Victor,Victoria,Vincent,Walter,Wayne,William,Zachary').split(',').map((n) => [n.toLowerCase(), n]));
/* Names are personal, so this only ever suggests: a capital letter, or a likely slip like "Jessicca". */
function suggestName(text) {
  const t = tidyName(text), k = t.toLowerCase();
  let best = t;
  if (/^[a-z]{6,}$/.test(k) && !NAMES.has(k) && ![...NAMES.keys()].some((n) => n.startsWith(k))) {
    for (const [key, name] of NAMES) if (key[0] === k[0] && key.length > 4 && [...key].sort().join('') !== k && distance(k, key, 1) === 1) { best = name; break; }
  }
  return best && best !== text.trim() ? best : null;
}
/* ---------- scoring ---------- */
const DOUBLE_PENALTY = 40, KEG_PENALTY = 50, OVERRULE_PTS = 45;

function scoreFor(basePts, twist, doubled) {
  let pts = basePts;
  if (twist?.type === 'happy') pts = Math.round(pts * 1.5 / 5) * 5;
  if (twist?.type === 'clock') pts += 20;
  return doubled ? pts * 2 : pts;
}

/* Shorter games scale the ladder down so every level stays reachable. */
const threshold = (i, rounds) => Math.round(LEVELS[i].at * rounds / 7 / 5) * 5;
function levelOf(score, rounds) {
  let l = 0;
  while (l < LEVELS.length - 1 && score >= threshold(l + 1, rounds)) l++;
  return l;
}
function progress(score, rounds) {
  const l = levelOf(score, rounds);
  if (l === LEVELS.length - 1) return { level: l, left: 0, meter: 100 };
  const lo = threshold(l, rounds), hi = threshold(l + 1, rounds);
  return { level: l, left: hi - score, meter: ((l + (score - lo) / (hi - lo)) / (LEVELS.length - 1)) * 100 };
}

/* ---------- building a night ---------- */
function bannedLetter(prompt, rnd) {
  const counts = {};
  prompt.answers.filter((a) => a.tier < 3).forEach((a) => { const c = norm(a.name)[0]; counts[c] = (counts[c] || 0) + 1; });
  const top = Object.keys(counts).filter((c) => /[a-z]/.test(c)).sort((x, y) => counts[y] - counts[x] || x.localeCompare(y)).slice(0, 3);
  return pick(top, rnd).toUpperCase();
}

/* Questions already seen on this device, newest first. Covers this session and the games before it. */
const seenLog = {
  ids: () => store.get('recent', []),
  add(ids) { store.set('recent', [...new Set(ids.concat(this.ids()))].slice(0, PROMPTS.length)); },
  /* Unseen questions in random order, then seen ones starting with the longest ago, so a pool never runs dry. */
  order(pool, rnd, seen) {
    const at = new Map(seen.map((id, i) => [id, i]));
    return shuffle(pool.filter((p) => !at.has(p.id)), rnd).concat(pool.filter((p) => at.has(p.id)).sort((a, b) => at.get(b.id) - at.get(a.id)));
  }
};

/* Takes `count` prompts, spreading them over categories and never two from one family. Rules loosen only if they must. */
function draw(pool, count, taken = []) {
  const out = [];
  for (const strict of [2, 1, 0]) {
    for (const p of pool) {
      if (out.length >= count) return out;
      const all = out.concat(taken);
      if (all.includes(p) || all.some((q) => q.family === p.family && strict)) continue;
      if (strict === 2 && (all.some((q) => q.cat === p.cat) || (p.parent && all.some((q) => q.parent)))) continue;
      out.push(p);
    }
  }
  return out;
}

/* players: how many answer each prompt. keg: typed prompts with deep shelves only. */
function buildRounds(count, rnd, { seen = [], players = 1, keg = false } = {}) {
  const typedPool = seenLog.order(PLAYABLE.filter((p) => !p.options && p.answers.length >= (keg ? 25 : players * 3)), rnd, seen);
  const tapPool = seenLog.order(PLAYABLE.filter((p) => p.options), rnd, seen);
  const taps = keg ? 0 : count >= 7 ? 2 : 1;
  const typed = draw(typedPool, count - taps), tapped = draw(tapPool, taps);
  const chosen = [typed[0], ...shuffle(typed.slice(1).concat(tapped), rnd)];   // open with a typed one
  const rounds = chosen.map((prompt) => ({ prompt, twist: null }));
  if (keg) return rounds;
  const slots = shuffle(chosen.map((_, i) => i).slice(1), rnd);   // round one is always plain
  const kinds = shuffle(['happy', 'clock', 'bouncer'], rnd).slice(0, count >= 7 ? 3 : count >= 5 ? 2 : 1);
  kinds.forEach((type) => {
    const at = slots.findIndex((i) => !chosen[i].options && (type !== 'bouncer' || (chosen[i].answers.length >= 30 && !chosen[i].letter)));
    if (at < 0) return;
    const i = slots.splice(at, 1)[0];
    rounds[i].twist = { type, letter: type === 'bouncer' ? bannedLetter(chosen[i], rnd) : null };
  });
  return rounds;
}

/* In a party each player gets their own tap question, so nobody copies. */
function sameKind(prompt, used) {
  const pool = seenLog.order(PLAYABLE.filter((p) => p.kind === prompt.kind && !used.includes(p.id)), Math.random, seenLog.ids());
  return pool[0] || prompt;
}
/* ---------- high scores ---------- */
const scores = {
  all: () => store.get('scores', []),
  add(rows) {
    const list = this.all().concat(rows).sort((a, b) => b.score - a.score || a.when - b.when).slice(0, 60);
    store.set('scores', list);
  },
  best: (mode) => Math.max(0, ...scores.all().filter((r) => !mode || r.mode === mode).map((r) => r.score))
};
