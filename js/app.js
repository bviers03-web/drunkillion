/* Screens, components and game flow. Buttons carry data-do="action"; see `actions` at the bottom. */

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NAME_MAX = 14;

let G = null;          // the game in progress
let clock = null;      // round timer
let ambient = null;    // home screen level cycling
let setup = Object.assign({ names: ['', ''], mode: 'same', rounds: 5 }, store.get('setup', {}));
let boardTab = 'all';

/* ================= components ================= */

const btn = (label, action, cls = '', attrs = '') => `<button class="btn ${cls}" data-do="${action}" ${attrs}>${label}</button>`;

const logo = () => '<h1 class="logo" aria-label="Drunkillion"><span class="logoArt" aria-hidden="true"></span></h1>';
function meter(score, rounds) {
  const p = progress(score, rounds);
  const marks = LEVELS.map((l, i) => `<i style="left:${i / (LEVELS.length - 1) * 100}%;--c:${l.color}" class="${i <= p.level ? 'on' : ''}"></i>`).join('');
  const text = p.level === LEVELS.length - 1 ? 'Maximum level. There is nothing after this.' : `<b>${p.left}</b> points to ${LEVELS[p.level + 1].name}`;
  return `<div class="meter" role="progressbar" aria-label="Drunkenness" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(p.meter)}"><div class="tube"><div class="fill" style="width:${p.meter}%"></div>${marks}</div><p>${text}</p></div>`;
}

const bubble = (text) => `<p class="bubble" id="bubble">${esc(text)}</p>`;

/* Ranked rows, used by standings, game over and the leaderboard. */
function ranking(rows, hi = []) {
  const top = Math.max(1, rows[0]?.score || 1);
  return `<ol class="ranks">${rows.map((r, i) => `<li class="${i === 0 ? 'lead' : ''} ${hi.includes(r) ? 'mine' : ''}" style="--lv:${LEVELS[r.level].color};--w:${r.score / top * 100}%">
    <span class="place">${i + 1}</span>${gary(r.level, 'mini')}
    <span class="who"><b>${esc(r.name)}</b><small>${LEVELS[r.level].name}${r.sub ? ' · ' + esc(r.sub) : ''}</small></span>
    <span class="pts">${r.score}</span></li>`).join('')}</ol>`;
}

/* What was on the shelves, with the ones people picked marked. */
function shelves(prompt, taken) {
  const rows = TIERS.map((t, i) => {
    const all = prompt.answers.filter((a) => a.tier === i);
    if (!all.length) return '';
    const mine = all.filter((a) => taken.has(a));
    const rest = shuffle(all.filter((a) => !taken.has(a))).slice(0, Math.max(0, 3 - mine.length));
    const left = all.length - mine.length - rest.length;
    return `<li style="--c:${t.color}"><span class="cost">${t.pts}</span><span>${mine.map((a) => `<mark>${esc(a.name)}</mark>`).concat(rest.map((a) => esc(a.name))).join(', ')}${left > 0 ? ` <small>+${left} more</small>` : ''}</span></li>`;
  }).reverse().join('');
  return `<section class="shelves"><h3>What was on the shelf</h3><ul>${rows}</ul></section>`;
}

/* The same panel for tap questions: every option, what it paid, and the fact. */
function optionCard(prompt, picked) {
  const free = prompt.kind === 'rather' || prompt.kind === 'pref';
  const rows = [...prompt.options].sort((a, b) => b.right - a.right || b.tier - a.tier)
    .map((o) => `<li style="--c:${o.right ? TIERS[o.tier].color : '#8f86a3'}"><span class="cost">${o.right ? TIERS[o.tier].pts : 0}</span><span>${o === picked ? `<mark>${esc(o.name)}</mark>` : esc(o.name)}</span></li>`).join('');
  return `<section class="shelves"><h3>${free ? 'What Gary would have paid' : 'The answer'}</h3>${prompt.kind === 'rather' ? '' : `<p class="fact">${esc(prompt.q)}</p>`}${prompt.kind === 'quiz' ? '' : `<p class="note">${esc(prompt.fact)}</p>`}<ul>${rows}</ul></section>`;
}

/* ================= autocorrect ================= */

let fixTimer = null;
const rejected = new Set();   // spellings the player told us to leave alone

function hideFix() { clearTimeout(fixTimer); document.querySelector('.fix')?.remove(); }

/* Shows "Did you mean X?" under a field. `go` means the answer was already submitted, so choosing finishes the job. */
function offerFix(input, word, go = false) {
  hideFix();
  (input.closest('form, .nameRow, .field')).insertAdjacentHTML('afterend', `<div class="fix" data-for="${input.id}" data-word="${esc(word)}" data-go="${go ? 1 : ''}">
    <span>Did you mean</span><button type="button" class="yes" data-do="fixYes">${icon('check')}<b>${esc(word)}</b></button><button type="button" class="no" data-do="fixNo">${icon('cross')}Keep mine</button></div>`);
  if (go) $('live').textContent = `Did you mean ${word}?`;
}

/* Waits for a pause in typing so it never slows a keystroke down. */
function watchTyping(input) {
  hideFix();
  if (!input.value.trim() || rejected.has(squash(input.value))) return;
  fixTimer = setTimeout(() => {
    if (!input.isConnected) return;
    const word = input.id === 'answer' ? suggestAnswer(round().prompt, input.value) : suggestName(input.value);
    if (word) offerFix(input, word.slice(0, input.maxLength));
  }, input.id === 'answer' ? 250 : 500);
}

function closeFix(accept) {
  const bar = document.querySelector('.fix'), input = bar && $(bar.dataset.for);
  if (!input) return;
  const { word, go } = bar.dataset;
  if (accept) { input.value = word; saveField(input); } else rejected.add(squash(input.value));
  hideFix();
  input.focus({ preventScroll: true });
  if (go) submit();
}

/* ================= stage helpers ================= */

function show(name, html) {
  hideFix();
  clearInterval(clock); clearInterval(ambient);
  document.body.dataset.screen = name;
  $('screen').innerHTML = html;
  scrollTo(0, 0);
}

/* Tints the whole bar and raises the liquid. */
function paint(level, fill) {
  const b = document.body;
  b.className = b.className.replace(/\blv\d\b/, 'lv' + level);
  b.style.setProperty('--lv', LEVELS[level].color);
  b.style.setProperty('--fill', fill);
}
const paintFor = (p) => { const g = progress(p.score, G.rounds.length); paint(g.level, 8 + g.meter * 0.72); };

function countTo(el, from, to) {
  clearInterval(el.timer);
  if (from === to || calm.matches) { el.textContent = to; return; }
  const t0 = performance.now();
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  el.timer = setInterval(() => {
    const k = Math.min(1, (performance.now() - t0) / 800);
    el.textContent = Math.round(from + (to - from) * (1 - (1 - k) ** 3));
    if (k === 1) clearInterval(el.timer);
  }, 30);
}

function say(text) { const b = $('bubble'); if (b) { b.textContent = text; b.classList.remove('in'); void b.offsetWidth; b.classList.add('in'); } $('live').textContent = text; }
const focusSoon = (sel) => setTimeout(() => document.querySelector(sel)?.focus({ preventScroll: true }), 400);

/* ================= home ================= */

function home() {
  G = null;
  const daily = store.get('daily', {}), done = daily.day === todayKey(), best = scores.best();
  show('home', `<div class="home">
    <div class="intro">${logo()}
      <p class="tagline">Every point gets you closer to a disaster.</p>
      <label class="field">Your name<input id="soloName" autocapitalize="words" spellcheck="false" maxlength="${NAME_MAX}" autocomplete="nickname" placeholder="Player 1" value="${esc(store.get('name', ''))}"></label>
      <div class="menu">
        ${btn(icon('play') + 'Play', 'solo', 'big')}
        ${btn(`<span>${icon('moon')}Tonight’s round</span><small>${done ? `Done: ${daily.score} points. New one at midnight.` : 'One try. Same seven prompts all day.'}</small>`, 'daily', 'orange')}
        ${btn(`<span>${icon('party')}Multiplayer</span><small>2 to 8 friends, one device</small>`, 'setup', 'purple')}
        <div class="row">${btn(icon('help') + 'Instructions', 'how', 'ghost')}${btn(icon('trophy') + 'Leaderboard', 'board', 'ghost')}</div>
      </div>
      ${best ? `<p class="best">Your house record: <b>${best}</b></p>` : ''}
    </div>
    <div class="stage"><div id="homeGary"></div><div class="counter"><span id="homeLevel"></span></div></div>
  </div>`);
  let l = 0;
  const pose = () => {
    $('homeGary').innerHTML = gary(l, 'pop');
    $('homeLevel').innerHTML = `<b>${LEVELS[l].name}</b>${LEVELS[l].desc}`;
    paint(l, 10 + l * 8);
    l = (l + 1) % LEVELS.length;
  };
  pose();
  ambient = setInterval(pose, 2600);
}

/* ================= multiplayer setup ================= */

function setupScreen() {
  paint(2, 14);
  const opt = (group, value, label, sub) => `<label class="choice"><input type="radio" name="${group}" id="${group}-${value}" value="${value}" ${String(setup[group]) === String(value) ? 'checked' : ''}><span><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span></label>`;
  show('setup', `<div class="panel">
    <h1>Who’s in?</h1>
    <div id="names">${setup.names.map((n, i) => `<div class="nameRow"><label class="sr" for="p${i}">Player ${i + 1} name</label><input id="p${i}" data-player="${i}" maxlength="${NAME_MAX}" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Player ${i + 1}" value="${esc(n)}">${setup.names.length > 2 ? `<button class="x" data-do="dropPlayer" data-i="${i}" aria-label="Remove player ${i + 1}">${icon('cross')}</button>` : ''}</div>`).join('')}</div>
    ${setup.names.length < 8 ? btn('Add a player', 'addPlayer', 'ghost') : ''}
    <fieldset><legend>Game</legend><div class="choices">
      ${opt('mode', 'same', 'Same Round', 'Same prompt for everyone. No repeats.')}
      ${opt('mode', 'keg', 'Hot Keg', 'Answer fast, pass it on, don’t be holding it.')}</div></fieldset>
    <fieldset><legend>Rounds</legend><div class="choices three">${opt('rounds', 3, '3')}${opt('rounds', 5, '5')}${opt('rounds', 7, '7')}</div></fieldset>
    ${btn('Start the party', 'party', 'big')}
  </div>`);
}

/* ================= starting a game ================= */

function startGame(mode, names, rounds) {
  const daily = mode === 'daily';
  const rnd = daily ? seeded([...todayKey()].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261)) : Math.random;
  const keg = mode === 'keg';
  G = {
    mode, r: 0, turn: 0, ups: [], taken: new Set(),
    rounds: buildRounds(rounds, rnd, { seen: daily ? [] : seenLog.ids(), players: names.length, keg }),
    players: names.map((name) => ({ name, score: 0, doubleLeft: true, log: [] }))
  };
  seenLog.add(G.rounds.map((r) => r.prompt.id));
  beginRound();
}

const isParty = () => G.players.length > 1;
const round = () => G.rounds[G.r];
const current = () => G.players[(G.r + G.turn) % G.players.length];
const levelFor = (p) => levelOf(p.score, G.rounds.length);

function addPoints(p, delta) {
  const before = levelFor(p);
  p.score = Math.max(0, p.score + delta);
  const after = levelFor(p), queued = G.ups.find((u) => u.p === p);
  if (queued) { queued.to = after; G.ups = G.ups.filter((u) => u.to > u.from); }
  else if (after > before) G.ups.push({ p, from: before, to: after });
  return after - before;
}

function beginRound() {
  G.turn = 0; G.taken = new Set(); G.ups = [];
  if (G.mode === 'keg') kegIntro(); else if (isParty()) handoff(); else ask();
}

function handoff() {
  const p = current();
  paintFor(p);
  show('handoff', `<div class="center"><p class="kicker">Round ${G.r + 1} of ${G.rounds.length}</p>
    ${gary(levelFor(p), 'hero pop')}<h1>Pass it to ${esc(p.name)}</h1>
    <p>${G.turn && round().prompt.options ? 'Same kind of question, but you get your own. No copying.' : G.turn ? `${G.taken.size ? 'Used answers are off the table.' : 'Nobody has scored yet.'} Same prompt, your turn.` : 'You’re up first. Everyone else, look away.'}</p>
    ${btn(`I’m ${esc(p.name)}`, 'ready', 'big')}</div>`);
  focusSoon('[data-do=ready]');
}

/* ================= asking ================= */

function hud(p) {
  const l = levelFor(p);
  return `<header class="hud">
    <div class="scoreBox"><span id="score">${p.score}</span><span class="unit">points</span></div>
    <div class="status"><p class="lvName"><b id="lvName">${LEVELS[l].name}</b><span>${isParty() ? esc(p.name) + ' · ' : ''}Round ${G.r + 1}/${G.rounds.length}</span></p><div id="meterBox">${meter(p.score, G.rounds.length)}</div></div>
  </header>`;
}

function gameScreen(p, play) {
  const l = levelFor(p);
  paintFor(p);
  show('game', `<div class="game">${hud(p)}<section class="play" id="play">${play}</section>
    <aside class="side"><div id="garyBox">${gary(l)}</div>${bubble(pick(LEVELS[l].lines))}</aside></div>`);
}

function refreshHud(p, from, { swapGary = true } = {}) {
  const l = levelFor(p);
  countTo($('score'), from, p.score);
  $('meterBox').innerHTML = meter(p.score, G.rounds.length);
  if (swapGary) { $('lvName').textContent = LEVELS[l].name; $('garyBox').innerHTML = gary(l, 'hop'); paintFor(p); }
}

const answerForm = (label) => `<form id="form" autocomplete="off"><label class="sr" for="answer">Your answer</label>
  <input id="answer" maxlength="60" placeholder="One answer…" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go">
  <button class="btn send">${label}</button></form>`;

function ask() {
  if (G.turn && round().prompt.options) {
    round().prompt = sameKind(round().prompt, G.used = (G.used || G.rounds.map((r) => r.prompt.id)));
    G.used.push(round().prompt.id); seenLog.add([round().prompt.id]);
  }
  const p = current(), { prompt, twist } = round(), tap = prompt.options, free = prompt.kind === 'rather' || prompt.kind === 'pref';
  if (tap) G.options = prompt.kind === 'tf' ? tap : shuffle(tap);
  const secs = twist?.type === 'clock' ? 12 : 25;
  G.phase = 'ask'; G.double = false;
  gameScreen(p, `
    ${prompt.kind === 'rather' ? '' : `<p class="cat">${prompt.cat}</p>`}
    ${twist ? `<p class="twist ${twist.type}"><b>${TWISTS[twist.type].name}:</b> ${TWISTS[twist.type].text.replace('{x}', twist.letter)}</p>` : ''}
    <h1 class="prompt">${esc(prompt.q)}</h1><p class="note">${esc(prompt.note)}</p>
    <div class="timer" id="timer"><div><i id="sand"></i></div><b id="secs">${secs}</b></div>
    ${tap ? `<div class="taps ${prompt.kind}">${G.options.map((o, i) => `<button class="tapBtn t${i}" data-do="tap" data-i="${i}"><kbd>${i + 1}</kbd><span>${esc(o.name)}</span></button>`).join('')}</div>` : answerForm('Pour it') + '<p class="hint" id="hint" role="status"></p>'}
    ${p.doubleLeft && !free ? `<button class="double" data-do="double" aria-pressed="false"><b>Double shot</b><span>×2 if right, −${DOUBLE_PENALTY} if wrong. Once a game.</span></button>` : ''}`);
  $('answer')?.focus({ preventScroll: true });
  const end = performance.now() + 1200 + secs * 1000;   // a beat to read the prompt first
  let last = secs + 1;
  clock = setInterval(() => {
    const left = Math.min(secs, Math.max(0, (end - performance.now()) / 1000)), whole = Math.ceil(left);
    $('sand').style.width = left / secs * 100 + '%';
    if (whole !== last) {
      last = whole; $('secs').textContent = whole;
      $('timer').classList.toggle('hot', whole <= 5);
      if (whole <= 5 && whole > 0) sfx.tick(whole <= 3);
    }
    if (left <= 0) settle({ kind: 'late', text: tidy($('answer')?.value || '') });
  }, 80);
}

function nudge(message) {
  $('hint').textContent = message;
  const f = $('form'); f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake');
  $('answer').select(); sfx.tick(); buzz(40);
}

function submit() {
  const text = $('answer').value.trim();
  if (!text) return nudge('Type something. Anything. Not that though.');
  if (G.phase === 'keg') return kegAnswer(text);
  if (G.phase !== 'ask') return;
  const { prompt, twist } = round(), kept = rejected.has(squash(text)), hit = findAnswer(prompt, text, kept);
  if (twist?.type === 'bouncer' && norm(hit ? hit.answer.name : text)[0] === twist.letter.toLowerCase()) return nudge(`Bouncer says no. Nothing starting with ${twist.letter}.`);
  if (hit && G.taken.has(hit.answer)) return nudge(pick(TAKEN_LINES));
  if (!hit && !kept) {
    const word = didYouMean(prompt, text);
    if (word) { nudge('Close to something. Check the spelling?'); return offerFix($('answer'), word, true); }
  }
  settle(hit ? { kind: 'hit', text, ...hit } : { kind: 'miss', text: tidy(text) });
}

/* A tapped option is either right (with its own shelf) or a miss. */
function tapAnswer(i) {
  const o = G.phase === 'ask' && G.options?.[i];
  if (o) settle({ kind: o.right ? 'hit' : 'miss', text: o.name, answer: o });
}

/* Scores the answer and swaps the form for the result. */
function settle(res) {
  if (G.phase !== 'ask') return;
  G.phase = 'result'; clearInterval(clock); hideFix();
  const p = current(), { prompt, twist } = round(), from = p.score, hit = res.kind === 'hit';
  const doubled = G.double;
  if (doubled) p.doubleLeft = false;
  const pts = hit ? scoreFor(TIERS[res.answer.tier].pts, twist, doubled) : doubled ? -Math.min(DOUBLE_PENALTY, from) : 0;
  const diff = addPoints(p, pts);
  if (hit && !prompt.options) G.taken.add(res.answer);
  p.log.push({ q: prompt.kind === 'rather' ? 'Would you rather' : prompt.q, text: hit ? res.answer.name : res.text, tier: hit ? res.answer.tier : -1, pts });
  G.last = { p, pts, doubled };

  const tier = hit ? TIERS[res.answer.tier] : null;
  const lastUp = G.turn === G.players.length - 1, canVote = isParty() && res.kind === 'miss' && !prompt.options;
  $('play').innerHTML = `<div class="result ${hit ? 'hit' : 'miss'}" style="--c:${hit ? tier.color : '#8f86a3'}">
      <p class="tierName">${hit ? tier.name : res.kind === 'late' ? 'Too slow' : 'Nope'}</p>
      <p class="gain">${pts > 0 ? '+' : ''}${pts || 0}</p>
      <p class="said">${hit ? esc(res.answer.name) : res.text ? `“${esc(res.text)}”` : 'No answer'}${doubled ? ' · double shot' : ''}</p>
      ${hit && res.fuzzy ? `<p class="fine">Autocorrected from “${esc(res.text)}”. Slurring already?</p>` : ''}
    </div>
    <div class="row stick">${btn(nextLabel(lastUp), 'next', 'big')}${canVote ? btn(`Table votes it in, +${OVERRULE_PTS * (doubled ? 2 : 1)}`, 'overrule', 'ghost') : ''}</div>`;
  if (lastUp || prompt.options) document.querySelector('.game').insertAdjacentHTML('beforeend', prompt.options ? optionCard(prompt, res.answer) : shelves(prompt, G.taken));
  refreshHud(p, from, { swapGary: diff <= 0 });
  say(hit ? pick(tier.say) : diff < 0 ? pick(DOWN_LINES) : pick(res.kind === 'late' ? TIMEOUT_LINES : MISS_LINES));
  if (hit) {
    sfx.good(res.answer.tier, levelFor(p)); buzz(30);
    fx.burst([tier.color, '#fff', LEVELS[levelFor(p)].color], 16 + res.answer.tier * 22);
    if (res.answer.tier === 5) document.body.classList.add('quake'), setTimeout(() => document.body.classList.remove('quake'), 700);
  } else { sfx.bad(); buzz([60, 40, 60]); }
  focusSoon('[data-do=next]');
  queueUps(1500);
}

const nextLabel = (lastUp) => {
  const lastRound = G.r === G.rounds.length - 1;
  if (!lastUp) return 'Next player';
  if (isParty()) return 'See the standings';
  return lastRound ? 'See the damage' : 'Next round';
};

function overrule() {
  const { p, pts, doubled } = G.last, from = p.score, log = p.log[p.log.length - 1];
  const gain = OVERRULE_PTS * (doubled ? 2 : 1);
  addPoints(p, gain - pts);
  log.tier = 2; log.pts = gain;
  document.querySelector('[data-do=overrule]').remove();
  document.querySelector('.result').outerHTML = `<div class="result hit" style="--c:${TIERS[2].color}"><p class="tierName">Voted in</p><p class="gain">+${gain}</p><p class="said">${esc(log.text)}</p></div>`;
  refreshHud(p, from, { swapGary: !G.ups.length });
  say('Democracy is a beautiful, stupid thing.');
  sfx.good(2, levelFor(p));
  queueUps(1200);
}

function next() {
  if (G.ups.length) return showUps(advance);
  advance();
}

function advance() {
  if (G.mode === 'keg') return nextRound();
  if (G.phase === 'standings') return nextRound();
  if (!isParty()) return nextRound();
  G.turn++;
  if (G.turn < G.players.length) return handoff();
  standings();
}

function nextRound() {
  G.r++;
  if (G.r >= G.rounds.length) gameOver(); else beginRound();
}

const rankedPlayers = () => [...G.players].sort((a, b) => b.score - a.score)
  .map((p) => ({ name: p.name, score: p.score, level: levelFor(p), p }));

function standings() {
  if (G.r === G.rounds.length - 1) return nextRound();
  G.phase = 'standings';
  const rows = rankedPlayers(), gap = rows[0].score - rows[1].score;
  paint(rows[0].level, 30);
  show('standings', `<div class="panel"><h1>After round ${G.r + 1}</h1>
    <p>${gap ? `${esc(rows[0].name)} leads by ${gap}. Their raccoon is the bigger problem.` : `${esc(rows[0].name)} and ${esc(rows[1].name)} are tied. Awkward.`}</p>
    ${ranking(rows)}${btn('Next round', 'next', 'big')}</div>`);
  focusSoon('[data-do=next]');
}

/* ================= level up ================= */

function queueUps(delay) {
  clearTimeout(G.upTimer);
  if (!G.ups.length) return;
  const game = G;
  G.upTimer = setTimeout(() => { if (G === game && G.ups.length && $('overlay').hidden) showUps(); }, delay);
}

function showUps(done) {
  clearTimeout(G.upTimer);
  const up = G.ups.shift();
  if (!up) { $('overlay').hidden = true; return done?.(); }
  G.upDone = done;
  const L = LEVELS[up.to], o = $('overlay'), prog = progress(up.p.score, G.rounds.length);
  o.style.setProperty('--lv', L.color);
  o.innerHTML = `<div class="rays" aria-hidden="true"></div><div class="upCard">
    <p class="upTop">${isParty() ? esc(up.p.name) + ' levelled up' : 'Level up'}</p>
    <div class="morph"><div class="old">${gary(up.from)}</div><div class="new">${gary(up.to)}</div></div>
    <h2 id="upName" class="${L.name.length > 10 ? 'long' : ''}">${L.name}</h2>
    <p class="upMsg">${esc(L.up)}</p>
    <p class="upScore"><b id="upScore">0</b> points${prog.left ? `<span>${prog.left} to ${LEVELS[up.to + 1].name}</span>` : '<span>Top of the ladder</span>'}</p>
    ${btn(up.to === 6 ? 'I have become legend' : 'Keep pouring', 'upDone', 'big')}</div>`;
  o.hidden = false;
  countTo($('upScore'), Math.max(0, threshold(up.to, G.rounds.length) - 30), up.p.score);
  if ($('garyBox') && current() === up.p && G.mode !== 'keg') {
    paintFor(up.p); $('garyBox').innerHTML = gary(up.to); $('lvName').textContent = L.name;
  }
  $('live').textContent = `Level up: ${L.name}. ${L.up}`;
  sfx.level(up.to); buzz([30, 60, 30, 60, 120]);
  setTimeout(() => fx.burst([L.color, '#fff', '#ffa21f', '#c05cff'], 60 + up.to * 25), calm.matches ? 0 : 900);
  setTimeout(() => o.querySelector('button')?.focus({ preventScroll: true }), 900);
}

function upDone() {
  const done = G.upDone;
  if (G.ups.length) return showUps(done);
  $('overlay').hidden = true; $('overlay').innerHTML = '';
  if (done) done(); else document.querySelector('[data-do=next]')?.focus({ preventScroll: true });
}

/* ================= hot keg ================= */

function kegIntro() {
  const p = current();
  paintFor(p);
  show('handoff', `<div class="center"><p class="kicker">Round ${G.r + 1} of ${G.rounds.length}</p><div class="kegBig">${kegArt}</div>
    <h1>${esc(p.name)} holds the keg first</h1><p>Right answer, pass it on. Wrong answer, keep holding. No repeats, and nobody knows how long the fuse is.</p>${btn('Light the fuse', 'light', 'big')}</div>`);
  focusSoon('[data-do=light]');
}

function lightKeg() {
  const { prompt } = round();
  G.phase = 'keg';
  gameScreen(current(), `<p class="holder">Holding the keg: <b id="holder">${esc(current().name)}</b></p>
    <div class="kegRow"><div><h1 class="prompt">${esc(prompt.q)}</h1><p class="note">${esc(prompt.note)}</p></div><div class="keg" id="keg">${kegArt}</div></div>
    ${answerForm('Pass it')}<p class="hint" id="hint" role="status"></p><ul class="poured" id="poured"></ul>`);
  $('answer').focus({ preventScroll: true });
  const total = (24 + Math.random() * 20 + G.players.length * 2) * 1000, start = performance.now();
  let nextTick = 0;
  clock = setInterval(() => {
    const t = performance.now() - start, heat = t / total;
    $('keg').style.setProperty('--speed', Math.max(0.08, 0.7 - heat * 0.62) + 's');
    if (t > nextTick) { sfx.tick(heat > 0.7); nextTick = t + Math.max(130, 900 - heat * 800); }
    if (t >= total) kegBoom();
  }, 60);
}

function kegAnswer(text) {
  const { prompt } = round(), kept = rejected.has(squash(text)), hit = findAnswer(prompt, text, kept);
  const word = !hit && !kept && didYouMean(prompt, text);
  if (word) { nudge('Close to something. Check the spelling?'); return offerFix($('answer'), word, true); }
  if (!hit) { say(pick(MISS_LINES)); return nudge('Nope. Still holding it!'); }
  if (G.taken.has(hit.answer)) return nudge(pick(TAKEN_LINES));
  const p = current(), pts = TIERS[hit.answer.tier].pts;
  hideFix();
  G.taken.add(hit.answer);
  const diff = addPoints(p, pts);
  p.log.push({ q: prompt.kind === 'rather' ? 'Would you rather' : prompt.q, text: hit.answer.name, tier: hit.answer.tier, pts });
  sfx.good(hit.answer.tier, levelFor(p)); buzz(30);
  fx.burst([TIERS[hit.answer.tier].color, '#fff'], 14 + hit.answer.tier * 8);
  $('poured').insertAdjacentHTML('afterbegin', `<li style="--c:${TIERS[hit.answer.tier].color}"><b>+${pts}</b> ${esc(hit.answer.name)} <small>${esc(p.name)}</small></li>`);
  G.turn++;
  const n = current();
  $('holder').textContent = n.name; $('answer').value = ''; $('answer').focus({ preventScroll: true });
  $('hint').textContent = `+${pts} for ${p.name}${diff > 0 ? `, now ${LEVELS[levelFor(p)].name}` : ''}. Over to ${n.name}!`;
  document.querySelector('.hud').outerHTML = hud(n);
  $('garyBox').innerHTML = gary(levelFor(n), 'hop'); paintFor(n);
  say(pick(LEVELS[levelFor(n)].lines));
}

function kegBoom() {
  clearInterval(clock); G.phase = 'boom';
  const p = current(), lost = Math.min(KEG_PENALTY, p.score);
  addPoints(p, -lost);
  p.log.push({ q: round().prompt.q, text: 'Keg went off', tier: -1, pts: -lost });
  sfx.boom(); buzz([200, 60, 200]);
  fx.burst(['#ffa21f', '#ff3350', '#fff', '#a8552a'], 150);
  document.body.classList.add('quake'); setTimeout(() => document.body.classList.remove('quake'), 700);
  const rows = rankedPlayers();
  show('standings', `<div class="panel"><h1 class="boom">Boom.</h1><p>${esc(pick(BOOM_LINES).replaceAll('{n}', p.name))} ${lost ? `That’s −${lost}.` : 'Luckily they had no points to lose.'}</p>
    ${ranking(rows)}${btn(G.r === G.rounds.length - 1 ? 'See the damage' : 'Next round', 'next', 'big')}${shelves(round().prompt, G.taken)}</div>`);
  focusSoon('[data-do=next]');
  queueUps(1800);
}

/* ================= game over ================= */

function shareText() {
  const rows = rankedPlayers(), top = rows[0];
  if (isParty()) return ['DRUNKILLION', ...rows.map((r, i) => `${i + 1}. ${r.name}: ${r.score} (${LEVELS[r.level].name})`)].join('\n');
  return [`DRUNKILLION${G.mode === 'daily' ? ' · Tonight’s round ' + todayKey() : ''}`, `${top.score} points · ${LEVELS[top.level].name}`,
    top.p.log.map((x) => x.tier < 0 ? '⬛' : TIERS[x.tier].square).join('')].join('\n');
}

function gameOver() {
  const rows = rankedPlayers(), top = rows[0], mode = G.mode === 'daily' ? 'daily' : isParty() ? 'party' : 'solo';
  const oldBest = scores.best(), when = Date.now();
  if (!G.saved) {
    G.saved = true;
    scores.add(rows.map((r) => ({ name: r.name, score: r.score, level: r.level, mode, when })));
    if (mode === 'daily') store.set('daily', { day: todayKey(), score: top.score });
  }
  const tie = isParty() && rows[0].score === rows[1].score;
  const record = top.score > oldBest && top.score > 0, rounds = G.rounds.length;
  const nextUp = top.level < 6 ? `${threshold(top.level + 1, rounds) - top.score} more and you’d have been ${LEVELS[top.level + 1].name}.` : 'There is no level above this. We checked.';
  G.phase = 'over';
  paint(top.level, 10 + top.level * 10);
  const log = top.p.log.map((x) => `<li style="--c:${x.tier < 0 ? '#8f86a3' : TIERS[x.tier].color}"><b>${x.pts > 0 ? '+' : ''}${x.pts}</b><span>${esc(x.text || 'No answer')}<small>${esc(x.q)}</small></span></li>`).join('');
  show('over', `<div class="over">
    <div class="finale">${gary(top.level, 'hero pop')}</div>
    <div class="verdict">
      <p class="kicker">${isParty() ? (tie ? 'It’s a tie at the top' : `${esc(top.name)} wins the night`) : record ? 'New house record' : 'Closing time'}</p>
      <p class="final" id="final">0</p>
      <h1>${LEVELS[top.level].name}</h1>
      <p class="lead2">${esc(pick(VERDICTS[top.level]))} ${isParty() ? '' : nextUp}</p>
      ${isParty() ? ranking(rows) : `<ul class="log">${log}</ul>`}
      <div class="menu">${G.mode === 'daily' ? btn('Play a random round', 'solo', 'big') : btn('Play again', 'again', 'big')}
        <div class="row">${btn('Copy result', 'share', 'orange')}${btn('Leaderboard', 'board', 'ghost')}${btn('Return home', 'home', 'ghost')}</div></div>
      <textarea id="shareBox" class="shareBox" readonly hidden rows="5" aria-label="Your result to copy"></textarea>
    </div></div>`);
  countTo($('final'), 0, top.score);
  sfx.level(top.level);
  fx.burst([LEVELS[top.level].color, '#fff', '#39ff88', '#ffa21f'], 50 + top.level * 25);
}

async function share(button) {
  const text = shareText();
  try { await navigator.clipboard.writeText(text); button.textContent = 'Copied. Go brag.'; }
  catch { const b = $('shareBox'); b.hidden = false; b.value = text; b.focus(); b.select(); button.textContent = 'Copy it below'; }
}

/* ================= leaderboard ================= */

function board() {
  G = null;
  const tabs = { all: 'All', solo: 'Solo', daily: 'Tonight', party: 'Party' }, today = todayKey();
  const rows = scores.all().filter((r) => boardTab === 'all' || r.mode === boardTab)
    .filter((r) => boardTab !== 'daily' || todayKey(new Date(r.when)) === today).slice(0, 20)
    .map((r) => ({ ...r, sub: new Date(r.when).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) }));
  paint(rows[0]?.level || 0, 16);
  show('board', `<div class="panel"><h1>Wall of shame</h1>
    <div class="tabs" role="group" aria-label="Filter scores">${Object.entries(tabs).map(([k, v]) => `<button data-do="tab" data-tab="${k}" aria-pressed="${k === boardTab}">${v}</button>`).join('')}</div>
    ${rows.length ? ranking(rows) : `<div class="empty">${gary(0, 'hero')}<h2>Nobody’s embarrassed themselves yet</h2><p>Finish a game and your name goes up here.</p></div>`}
    <div class="row">${btn('Play', 'solo', 'big')}${btn('Return home', 'home', 'ghost')}</div></div>`);
}

/* ================= wiring ================= */

const soloName = () => [store.get('name', '').trim() || 'Player 1'];
/* Keeps name fields saved as they change. */
function saveField(t) {
  if (t.id === 'soloName') store.set('name', t.value);
  else if (t.dataset.player) { setup.names[+t.dataset.player] = t.value; saveSetup(); }
}
const saveSetup = () => store.set('setup', setup);
const playing = () => G && G.phase !== 'over';

const actions = {
  home,
  board,
  setup: setupScreen,
  solo: () => startGame('solo', soloName(), 7),
  daily: () => { if (store.get('daily', {}).day === todayKey()) { boardTab = 'daily'; board(); } else startGame('daily', soloName(), 7); },
  party: () => startGame(setup.mode, setup.names.map((n, i) => n.trim() || `Player ${i + 1}`), setup.rounds),
  again: () => startGame(G.mode, G.players.map((p) => p.name), G.rounds.length),
  addPlayer: () => { setup.names.push(''); saveSetup(); setupScreen(); $('p' + (setup.names.length - 1)).focus(); },
  dropPlayer: (b) => { setup.names.splice(+b.dataset.i, 1); saveSetup(); setupScreen(); },
  ready: ask,
  light: lightKeg,
  double: (b) => { G.double = !G.double; b.setAttribute('aria-pressed', G.double); $('answer')?.focus({ preventScroll: true }); },
  next, overrule, upDone,
  tap: (b) => tapAnswer(+b.dataset.i),
  fixYes: () => closeFix(true),
  fixNo: () => closeFix(false),
  share,
  tab: (b) => { boardTab = b.dataset.tab; board(); },
  how: () => $('how').showModal(),
  closeHow: () => $('how').close(),
  leave: () => playing() ? $('quit').showModal() : home(),
  stay: () => { $('quit').close(); $('answer')?.focus(); },
  quitNow: () => { $('quit').close(); clearTimeout(G?.upTimer); $('overlay').hidden = true; home(); },
  sound: () => { sfx.toggle(); soundLabel(); }
};

function soundLabel() { $('soundBtn').innerHTML = sfx.on ? icon('sound') + 'On' : icon('mute') + 'Off'; $('soundBtn').setAttribute('aria-label', sfx.on ? 'Sound on' : 'Sound off'); $('soundBtn').setAttribute('aria-pressed', sfx.on); }

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-do]');
  if (!b) return;
  sfx.wake();
  if (b.dataset.do !== 'sound') sfx.tap();
  actions[b.dataset.do](b);
});
document.addEventListener('submit', (e) => { e.preventDefault(); sfx.wake(); submit(); });
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.matches('#answer, #soloName, [data-player]')) { saveField(t); watchTyping(t); }
  else if (t.name === 'mode') { setup.mode = t.value; saveSetup(); }
  else if (t.name === 'rounds') { setup.rounds = +t.value; saveSetup(); }
});

/* Keyboard: Tab takes a suggestion, Escape refuses it, number keys pick a tap answer. */
document.addEventListener('keydown', (e) => {
  const bar = document.querySelector('.fix');
  if (bar && e.target.id === bar.dataset.for && (e.key === 'Tab' || e.key === 'Escape')) { e.preventDefault(); closeFix(e.key === 'Tab'); }
  else if (/^[1-4]$/.test(e.key) && e.target.tagName !== 'INPUT' && !e.repeat && !$('quit').open && !$('how').open) tapAnswer(+e.key - 1);
});
/* Keeps the phone keyboard up while tapping a suggestion. */
document.addEventListener('pointerdown', (e) => { if (e.target.closest('.fix button')) e.preventDefault(); });

drawScenery();
drawLogo();
drawKeg();$('shelfKey').innerHTML = [...TIERS].reverse().map((t) => `<p style="--c:${t.color};--w:${t.pts}%"><span>${t.name}</span><b>${t.pts}</b></p>`).join('');
soundLabel();
$('homeBtn').innerHTML = icon('home') + 'Home';
home();
/* Draw the remaining Garys while nothing else is going on. */
LEVELS.forEach((_, i) => setTimeout(() => ensureSprite(i), 300 + i * 120));
