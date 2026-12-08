'use strict';

/* =========================================================
   Tokyo – quando dimentichi i dadi a casa
   ========================================================= */

const STORAGE_KEY = 'tokyo-state-v1';
const SETUP_KEY = 'tokyo-setup-v1';

const $ = (sel, root = document) => root.querySelector(sel);
const rand = (min, max) => Math.random() * (max - min) + min;
const randInt = (min, max) => Math.floor(rand(min, max + 1));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

/* ---------------- Dado 3D ---------------- */

const PIPS = {
  1: ['e'],
  2: ['a', 'i'],
  3: ['a', 'e', 'i'],
  4: ['a', 'c', 'g', 'i'],
  5: ['a', 'c', 'e', 'g', 'i'],
  6: ['a', 'c', 'd', 'f', 'g', 'i'],
};

// Rotazione del cubo che porta la faccia N verso lo spettatore
const FACE_ROT = {
  1: { x: 0, y: 0 },
  2: { x: 0, y: -90 },
  3: { x: -90, y: 0 },
  4: { x: 90, y: 0 },
  5: { x: 0, y: 90 },
  6: { x: 0, y: 180 },
};

function createDie() {
  const die = document.createElement('div');
  die.className = 'die';
  const cube = document.createElement('div');
  cube.className = 'cube';
  for (let n = 1; n <= 6; n++) {
    const face = document.createElement('div');
    face.className = `face f${n}`;
    PIPS[n].forEach((p) => {
      const pip = document.createElement('span');
      pip.className = `pip p-${p}`;
      face.appendChild(pip);
    });
    cube.appendChild(face);
  }
  die.appendChild(cube);
  die._rot = { x: 0, y: 0, z: 0 };
  return die;
}

/** Ruota il cubo fino a mostrare `value`, con qualche giro extra. */
function spinDie(die, value, duration) {
  const cube = die.firstChild;
  const from = die._rot;
  const base = FACE_ROT[value];
  const turnsX = randInt(2, 3);
  const turnsY = randInt(2, 3);
  const to = {
    x: base.x + 360 * (Math.ceil(from.x / 360) + turnsX),
    y: base.y + 360 * (Math.ceil(from.y / 360) + turnsY),
    z: 0,
  };
  const t = (r) => `rotateX(${r.x}deg) rotateY(${r.y}deg) rotateZ(${r.z}deg)`;
  const anim = cube.animate([{ transform: t(from) }, { transform: t(to) }], {
    duration,
    easing: 'cubic-bezier(0.15, 0.7, 0.25, 1)',
    fill: 'forwards',
  });
  die._rot = to;
  die.dataset.value = value;
  return anim.finished.then(() => {
    cube.style.transform = t(to);
    anim.cancel();
  });
}

function setDieInstant(die, value) {
  const r = FACE_ROT[value];
  die._rot = { x: r.x, y: r.y, z: 0 };
  die.firstChild.style.transform = `rotateX(${r.x}deg) rotateY(${r.y}deg)`;
  die.dataset.value = value;
}

/* ---------------- Sfondo: due dadi lanciati in loop ---------------- */

const bg = {
  running: false,
  dice: [],
};

function initBackgroundDice() {
  ['bg-die-1', 'bg-die-2'].forEach((id, i) => {
    const wrap = document.getElementById(id);
    const die = createDie();
    wrap.appendChild(die);
    const pos = { x: window.innerWidth * (i ? 0.62 : 0.18), y: window.innerHeight * 0.7, r: 0 };
    wrap.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
    setDieInstant(die, randInt(1, 6));
    bg.dice.push({ wrap, die, pos });
  });
}

async function throwBackgroundDie(d, i) {
  const size = 90;
  const W = window.innerWidth;
  const H = window.innerHeight;
  // ogni dado tende a restare nella "sua" metà dello schermo
  const half = W / 2;
  const minX = i === 0 ? 10 : half;
  const maxX = i === 0 ? half - size : W - size - 10;
  const to = {
    x: rand(minX, Math.max(minX, maxX)),
    y: rand(H * 0.08, H - size - 20),
    r: d.pos.r + rand(-180, 180),
  };
  const from = d.pos;
  // traiettoria con un piccolo arco (punto intermedio sollevato)
  const mid = {
    x: (from.x + to.x) / 2,
    y: Math.min(from.y, to.y) - rand(40, 120),
    r: (from.r + to.r) / 2,
  };
  const tr = (p, s = 1) => `translate(${p.x}px, ${p.y}px) rotate(${p.r}deg) scale(${s})`;
  const duration = rand(1100, 1500);

  const move = d.wrap.animate(
    [
      { transform: tr(from), offset: 0 },
      { transform: tr(mid, 1.25), offset: 0.45 },
      { transform: tr(to, 0.96), offset: 0.85 },
      { transform: tr(to), offset: 1 },
    ],
    { duration, easing: 'ease-out', fill: 'forwards' },
  );
  d.pos = to;
  await Promise.all([
    move.finished.then(() => {
      d.wrap.style.transform = tr(to);
      move.cancel();
    }),
    spinDie(d.die, randInt(1, 6), duration * 0.95),
  ]);
}

async function runBackgroundLoop() {
  if (bg.running) return;
  bg.running = true;
  await wait(400);
  while (bg.running) {
    await Promise.all(bg.dice.map((d, i) => throwBackgroundDie(d, i)));
    await wait(2000); // restano fermi 2 secondi
  }
}

function stopBackgroundLoop() {
  bg.running = false;
}

/* ---------------- Stato ---------------- */

let state = null; // partita in corso

function saveState() {
  if (state) localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  else localStorage.removeItem(STORAGE_KEY);
}

function loadState() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

/* ---------------- Schermata iniziale ---------------- */

const playerList = $('#player-list');
const hpInput = $('#opt-hp');

function addPlayerRow(name = '', penalty = 0, focus = false) {
  const li = document.createElement('li');
  li.className = 'player-row';
  li.innerHTML = `
    <input type="text" maxlength="20" autocomplete="off" autocapitalize="words" />
    <div class="stepper penalty">
      <button type="button" class="step" data-pen="-1" aria-label="Meno penalità">−</button>
      <output>0</output>
      <button type="button" class="step" data-pen="1" aria-label="Più penalità">+</button>
    </div>
    <button type="button" class="remove" aria-label="Rimuovi giocatore">✕</button>
  `;
  const input = $('input', li);
  input.value = name;
  setPenalty(li, penalty);
  playerList.appendChild(li);
  renumberPlaceholders();
  if (focus) input.focus();
}

/** Penalità massima: deve restare almeno 1 vita, quindi fino a (vite − 1). */
const maxPenalty = () => clamp(Number(hpInput.value) || 5, 1, 99) - 1;

function setPenalty(li, value) {
  const out = $('output', li);
  const max = maxPenalty();
  const v = clamp(value, 0, max); // mai negativa, mai ≥ vite totali
  li.dataset.penalty = v;
  out.textContent = v;
  out.classList.toggle('nonzero', v !== 0);
  $('[data-pen="-1"]', li).disabled = v <= 0;
  $('[data-pen="1"]', li).disabled = v >= max;
}

/** Riporta in scala tutte le penalità quando cambiano le vite totali. */
function refreshPenalties() {
  [...playerList.children].forEach((li) => setPenalty(li, Number(li.dataset.penalty) || 0));
}

function renumberPlaceholders() {
  const rows = [...playerList.children];
  rows.forEach((li, i) => {
    $('input', li).placeholder = `Giocatore ${i + 1}`;
    // almeno due righe: le prime due non si rimuovono
    $('.remove', li).style.visibility = rows.length > 2 ? 'visible' : 'hidden';
  });
}

playerList.addEventListener('click', (e) => {
  const li = e.target.closest('.player-row');
  if (!li) return;
  const pen = e.target.closest('[data-pen]');
  if (pen) {
    setPenalty(li, Number(li.dataset.penalty) + Number(pen.dataset.pen));
    saveSetup();
  } else if (e.target.closest('.remove')) {
    li.remove();
    renumberPlaceholders();
    saveSetup();
  }
});
playerList.addEventListener('input', saveSetup);

$('#btn-add-player').addEventListener('click', () => {
  addPlayerRow('', 0, true);
  saveSetup();
});

document.querySelectorAll('[data-hp]').forEach((b) =>
  b.addEventListener('click', () => {
    hpInput.value = clamp((Number(hpInput.value) || 0) + Number(b.dataset.hp), 1, 99);
    refreshPenalties();
    saveSetup();
  }),
);
hpInput.addEventListener('change', () => {
  hpInput.value = clamp(Math.round(Number(hpInput.value) || 5), 1, 99);
  refreshPenalties();
  saveSetup();
});

function readSetup() {
  return {
    players: [...playerList.children].map((li, i) => ({
      name: $('input', li).value.trim(),
      placeholder: `Giocatore ${i + 1}`,
      penalty: Number(li.dataset.penalty) || 0,
    })),
    hp: clamp(Number(hpInput.value) || 5, 1, 99),
    die: Number($('#opt-die').value) || 6,
  };
}

function saveSetup() {
  const s = readSetup();
  localStorage.setItem(
    SETUP_KEY,
    JSON.stringify({ players: s.players.map(({ name, penalty }) => ({ name, penalty })), hp: s.hp, die: s.die, v: 2 }),
  );
}

function restoreSetup() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(SETUP_KEY));
  } catch {}
  playerList.innerHTML = '';
  if (saved?.hp && saved.v === 2) hpInput.value = saved.hp; // prima le vite, poi le penalità
  const players = saved?.players?.length >= 2 ? saved.players : [{}, {}];
  players.forEach((p) => addPlayerRow(p.name || '', p.penalty || 0));
}

$('#btn-start').addEventListener('click', () => {
  const s = readSetup();
  saveSetup();
  state = {
    hp: s.hp,
    die: s.die,
    values: [],
    history: [], // ultimi lanci, il più recente per primo
    players: s.players.map((p) => ({
      name: p.name || p.placeholder,
      penalty: p.penalty,
      // la penalità riduce i punti vita di partenza
      life: Math.max(1, s.hp - p.penalty),
    })),
    eliminated: [], // indici dei giocatori in ordine di eliminazione
  };
  saveState();
  showGame();
});

$('#btn-resume').addEventListener('click', () => {
  state = loadState();
  if (!state) return;
  state.eliminated ||= [];
  state.history ||= [];
  showGame();
});

/* ---------------- Navigazione ---------------- */

function showScreen(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
}

function showSetup() {
  setEditing(false);
  $('#btn-resume').classList.toggle('hidden', !loadState());
  showScreen('screen-setup');
  runBackgroundLoop();
}

function showGame() {
  stopBackgroundLoop();
  showScreen('screen-game');
  renderScoreboard();
  buildDiceTray();
  setFog(state.values.length > 0);
}

/* ---------------- Tabellone punteggi ---------------- */

const scoreboard = $('#scoreboard');
const btnScore = $('#btn-score');
let editing = false;

/** Posizione finale: il primo eliminato è ultimo, l'ultimo rimasto vivo è primo. */
function placeOf(i) {
  const n = state.players.length;
  const k = state.eliminated.indexOf(i);
  if (k !== -1) return n - k;
  const alive = state.players.filter((p) => p.life > 0).length;
  return alive === 1 && n > 1 ? 1 : null;
}

function renderScoreboard() {
  scoreboard.innerHTML = '';
  state.players.forEach((p, i) => {
    const place = placeOf(i);
    const out = p.life <= 0;
    const winner = !out && place === 1;
    const atMax = p.life >= state.hp;
    const card = document.createElement('div');
    card.className = 'p-card' + (out ? ' ko' : '') + (winner ? ' winner' : '');
    card.innerHTML = `
      ${place ? `<span class="place">${winner ? '🏆 ' : ''}${place}°</span>` : ''}
      <div class="name"></div>
      <div class="stat life">
        <button type="button" class="adj" data-i="${i}" data-d="-1" aria-label="Meno vita">−</button>
        <span class="val">${out ? 'eliminato' : `❤️ ${p.life}`}</span>
        <button type="button" class="adj" data-i="${i}" data-d="1" aria-label="Più vita" ${atMax ? 'disabled' : ''}>+</button>
      </div>
    `;
    $('.name', card).textContent = p.name;
    scoreboard.appendChild(card);
  });
}

scoreboard.addEventListener('click', (e) => {
  if (!editing) return;
  const b = e.target.closest('.adj');
  if (!b) return;
  const i = Number(b.dataset.i);
  const p = state.players[i];
  const wasOut = p.life <= 0;
  // non si può superare il massimo di vite stabilito all'inizio
  p.life = clamp(p.life + Number(b.dataset.d), 0, state.hp);
  if (!wasOut && p.life <= 0) {
    state.eliminated.push(i); // eliminato ora
    if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
  } else if (wasOut && p.life > 0) {
    state.eliminated = state.eliminated.filter((x) => x !== i); // correzione: torna in gioco
  }
  saveState();
  renderScoreboard();
});

function setEditing(on) {
  editing = on;
  scoreboard.classList.toggle('locked', !on);
  scoreboard.classList.toggle('editing', on);
  btnScore.classList.toggle('active', on);
  btnScore.textContent = on ? 'Fatto' : 'Segna punti';
}

btnScore.addEventListener('click', () => setEditing(!editing));

/* ---------------- Dadi di gioco ---------------- */

const diceArea = $('#dice-area');
const diceTray = $('#dice-tray');
const diceHint = $('#dice-hint');
let gameDice = [];
let rolling = false;
const HINT = 'Doppio tap per lanciare';
const DICE_COUNT = 2; // per ora sempre 2 dadi

function buildDiceTray() {
  diceTray.innerHTML = '';
  gameDice = [];
  for (let i = 0; i < DICE_COUNT; i++) {
    const die = createDie();
    setDieInstant(die, state.values[i] || randInt(1, state.die));
    diceTray.appendChild(die);
    gameDice.push(die);
  }
  diceHint.textContent = HINT;
  showResult(state.values);
}

/** Valore tirato, un numero sotto ogni dado (coperto anche lui dalla nebbia). */
function showResult(values) {
  $('#dice-result').innerHTML = values.map((v) => `<span>${v}</span>`).join('');
}

async function rollDice() {
  if (rolling) return;
  rolling = true;
  diceArea.classList.add('armed');
  diceHint.textContent = 'Pronti…';
  gameDice.forEach((d) => d.classList.add('wobble'));

  await wait(1000); // attesa di 1 secondo prima del lancio

  gameDice.forEach((d) => d.classList.remove('wobble'));
  diceHint.textContent = '';
  setFog(false);
  showResult([]);
  // il dado più alto sempre a sinistra, il più basso a destra
  const values = gameDice.map(() => randInt(1, state.die)).sort((a, b) => b - a);
  await Promise.all(
    gameDice.map((d, i) => wait(i * 60).then(() => spinDie(d, values[i], rand(900, 1300)))),
  );
  state.values = values;
  showResult(values);
  state.history.unshift({ values, at: Date.now() });
  state.history.length = Math.min(state.history.length, HISTORY_SIZE);
  saveState();
  if (navigator.vibrate) navigator.vibrate(30);
  diceArea.classList.remove('armed');
  diceHint.textContent = HINT;
  rolling = false;

  // dopo 2 secondi la nebbia copre il tiro
  const myRoll = ++rollId;
  await wait(2000);
  if (myRoll === rollId && !rolling) setFog(true);
}

/* ---------------- Nebbia ---------------- */

const fog = $('#fog');
const btnReveal = $('#btn-reveal');
let rollId = 0;

const REVEAL_HOLD_MS = 2000; // quanto tenere premuto "Scopri"
const REVEAL_SHOW_MS = 3000; // quanto restano visibili i dadi
let holdTimer = null;
let showTimer = null;

function setFog(on) {
  clearTimeout(holdTimer);
  clearTimeout(showTimer);
  diceArea.classList.toggle('fogged', on);
  diceArea.classList.remove('peek', 'revealed');
}

// "Scopri": tenendo premuto la scritta sparisce e la nebbia si dirada piano.
// Dopo 2 secondi i dadi restano scoperti per 3 secondi, poi la nebbia torna.
function startHold(e) {
  e.preventDefault();
  e.stopPropagation();
  if (!diceArea.classList.contains('fogged') || diceArea.classList.contains('revealed')) return;
  btnReveal.setPointerCapture?.(e.pointerId);
  diceArea.classList.add('peek');
  holdTimer = setTimeout(() => {
    diceArea.classList.add('revealed');
    if (navigator.vibrate) navigator.vibrate(20);
    showTimer = setTimeout(() => setFog(true), REVEAL_SHOW_MS);
  }, REVEAL_HOLD_MS);
}

function endHold(e) {
  e.stopPropagation();
  if (diceArea.classList.contains('revealed')) return; // già scoperti: il timer dei 3 s fa il resto
  clearTimeout(holdTimer);
  diceArea.classList.remove('peek'); // rilasciato troppo presto: la nebbia torna
}

btnReveal.addEventListener('pointerdown', startHold);
['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => btnReveal.addEventListener(ev, endHold));
btnReveal.addEventListener('contextmenu', (e) => e.preventDefault());

/* ---------------- Storico lanci ---------------- */

const HISTORY_SIZE = 5;
const historyModal = $('#history');
const historyList = $('#history-list');

function renderHistory() {
  historyList.innerHTML = '';
  if (!state.history.length) {
    historyList.innerHTML = '<li class="empty">Nessun lancio ancora</li>';
    return;
  }
  state.history.forEach((h, i) => {
    const li = document.createElement('li');
    const time = new Date(h.at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    li.innerHTML = `
      <span class="h-n">${i === 0 ? 'Ultimo' : `${i + 1}°`}</span>
      <span class="h-dice">${h.values.map((v) => `<b>${v}</b>`).join('')}</span>
      <span class="h-time">${time}</span>`;
    historyList.appendChild(li);
  });
}

$('#btn-history').addEventListener('click', () => {
  renderHistory();
  historyModal.classList.remove('hidden');
});
$('#btn-close-history').addEventListener('click', () => historyModal.classList.add('hidden'));
historyModal.addEventListener('click', (e) => {
  if (e.target === historyModal) historyModal.classList.add('hidden');
});

// Rilevamento doppio tap affidabile anche su mobile
let lastTap = { t: 0, x: 0, y: 0 };
diceArea.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (e.target.closest('#btn-reveal')) return;
  const now = performance.now();
  const near = Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40;
  if (now - lastTap.t < 350 && near) {
    lastTap = { t: 0, x: 0, y: 0 };
    rollDice();
  } else {
    lastTap = { t: now, x: e.clientX, y: e.clientY };
  }
});
diceArea.addEventListener('dblclick', (e) => e.preventDefault());

/* ---------------- Menu ---------------- */

const menu = $('#menu');
$('#btn-menu').addEventListener('click', () => menu.classList.remove('hidden'));
$('#btn-close-menu').addEventListener('click', () => menu.classList.add('hidden'));
menu.addEventListener('click', (e) => {
  if (e.target === menu) menu.classList.add('hidden');
});

$('#btn-reset-scores').addEventListener('click', () => {
  if (!confirm('Ricominciare la partita con gli stessi giocatori?')) return;
  state.players.forEach((p) => {
    p.life = Math.max(1, state.hp - p.penalty);
  });
  state.eliminated = [];
  state.values = [];
  state.history = [];
  setFog(false);
  saveState();
  renderScoreboard();
  menu.classList.add('hidden');
});

$('#btn-new-game').addEventListener('click', () => {
  if (!confirm('Terminare la partita e tornare alla schermata iniziale?')) return;
  state = null;
  saveState();
  menu.classList.add('hidden');
  showSetup();
});

/* ---------------- Avvio ---------------- */

initBackgroundDice();
restoreSetup();
showSetup();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
