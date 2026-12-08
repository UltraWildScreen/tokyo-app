/* =========================================================
   Tokyo – quando dimentichi i dadi a casa
   ========================================================= */

import { DiceScene, formatValue } from './dice3d.js';
import { sound } from './sound.js';
import { fireworks } from './fireworks.js';

const STORAGE_KEY = 'tokyo-state-v1';
const SETUP_KEY = 'tokyo-setup-v1';
const DICE_COUNT = 2; // per ora sempre 2 dadi
const HISTORY_SIZE = 5;
const FOG_DELAY_MS = 1000; // dopo il lancio, la nebbia arriva dopo 1 s
const REVEAL_HOLD_MS = 1000; // quanto tenere premuto "Scopri" (barra di caricamento)
const REVEAL_SHOW_MS = 3000; // quanto restano visibili i dadi
const PLAYER_COLORS = ['#ff3b5c', '#4d9fff', '#ffb547', '#2fd59a', '#a78bfa', '#f472b6', '#22d3ee', '#fb923c', '#a3e635', '#e879f9'];

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const rand = (min, max) => Math.random() * (max - min) + min;
const randInt = (min, max) => Math.floor(rand(min, max + 1));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const colorOf = (i) => PLAYER_COLORS[i % PLAYER_COLORS.length];
const icon = (id) => `<svg><use href="#i-${id}"/></svg>`;
const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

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

/* ---------------- Fogli dal basso ---------------- */

function openSheet(el) {
  el.classList.remove('hidden');
}
function closeSheet(el) {
  el.classList.add('hidden');
}
$$('.sheet-backdrop').forEach((bd) => {
  bd.addEventListener('click', (e) => {
    if (e.target === bd || e.target.closest('[data-close]')) closeSheet(bd);
  });
});

/** Conferma con un foglio dal basso al posto di confirm(). */
function confirmSheet(title, text, yesLabel = 'Conferma') {
  const el = $('#confirm');
  $('#confirm-title').textContent = title;
  $('#confirm-text').textContent = text;
  $('#confirm-yes').textContent = yesLabel;
  openSheet(el);
  return new Promise((resolve) => {
    const done = (v) => {
      closeSheet(el);
      $('#confirm-yes').onclick = $('#confirm-no').onclick = el.onclick = null;
      resolve(v);
    };
    $('#confirm-yes').onclick = () => done(true);
    $('#confirm-no').onclick = () => done(false);
    el.onclick = (e) => e.target === el && done(false);
  });
}

/* =========================================================
   SCHERMATA INIZIALE
   ========================================================= */

const playerList = $('#player-list');
const hpInput = $('#opt-hp');
const dieGroup = $('#opt-die');

/** Penalità massima: deve restare almeno 1 vita, quindi fino a (vite − 1). */
const currentHp = () => clamp(Number(hpInput.value) || 5, 1, 99);
const maxPenalty = () => currentHp() - 1;

function addPlayerRow(name = '', penalty = 0, focus = false) {
  const li = document.createElement('li');
  li.className = 'player-row';
  li.innerHTML = `
    <span class="avatar"></span>
    <input type="text" maxlength="18" autocomplete="off" autocapitalize="words" enterkeyhint="done" />
    <div class="stepper penalty">
      <button type="button" class="step" data-pen="-1" aria-label="Meno penalità">${icon('minus')}</button>
      <output>0</output>
      <button type="button" class="step" data-pen="1" aria-label="Più penalità">${icon('plus')}</button>
    </div>
    <button type="button" class="remove" aria-label="Rimuovi giocatore">${icon('x')}</button>
  `;
  $('input', li).value = name;
  playerList.appendChild(li);
  setPenalty(li, penalty);
  refreshRows();
  if (focus) $('input', li).focus();
}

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

/** Colori, iniziali, segnaposto e tasti "rimuovi" delle righe. */
function refreshRows() {
  const rows = [...playerList.children];
  rows.forEach((li, i) => {
    const input = $('input', li);
    input.placeholder = `Giocatore ${i + 1}`;
    const av = $('.avatar', li);
    av.style.setProperty('--pc', colorOf(i));
    av.textContent = (input.value.trim() || `G${i + 1}`).slice(0, input.value.trim() ? 1 : 2);
    $('.remove', li).style.visibility = rows.length > 2 ? 'visible' : 'hidden'; // minimo 2 giocatori
  });
}

function refreshPenalties() {
  [...playerList.children].forEach((li) => setPenalty(li, Number(li.dataset.penalty) || 0));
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
    refreshRows();
    saveSetup();
  }
});
playerList.addEventListener('input', () => {
  refreshRows();
  saveSetup();
});
playerList.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') e.target.blur();
});

$('#btn-add-player').addEventListener('click', () => {
  addPlayerRow('', 0, true);
  saveSetup();
});

function selectDie(sides) {
  $$('button', dieGroup).forEach((b) => b.setAttribute('aria-checked', String(Number(b.dataset.die) === sides)));
  dieGroup.dataset.value = sides;
  // lo sfondo usa lo stesso tipo di dado scelto
  if (bgScene && bgScene.model?.sides !== sides) bgScene.setDice(sides, 2, { keepPositions: true });
}
dieGroup.addEventListener('click', (e) => {
  const b = e.target.closest('[data-die]');
  if (!b) return;
  selectDie(Number(b.dataset.die));
  saveSetup();
});

$$('[data-hp]').forEach((b) =>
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
    hp: currentHp(),
    die: Number(dieGroup.dataset.value) || 6,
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
  selectDie([6, 8, 10, 12, 20].includes(saved?.die) ? saved.die : 6);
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
      life: Math.max(1, s.hp - p.penalty), // la penalità riduce le vite di partenza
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

/* ---------------- Dadi sullo sfondo ---------------- */

let bgScene = null;
let bgRunning = false;

function initBackground() {
  if (bgScene) return;
  bgScene = new DiceScene($('#bg-dice'), { viewHeight: 10, minViewWidth: 5.6, tilt: 6 });
  const sides = Number(dieGroup.dataset.value) || 6;
  bgScene.setDice(sides, 2);
  const v = bgScene.view;
  bgScene.show([randInt(1, sides), randInt(1, sides)]);
  bgScene.dice[0].mesh.position.set(-v.w / 4, bgScene.model.rest, v.h * 0.28);
  bgScene.dice[1].mesh.position.set(v.w / 4, bgScene.model.rest, v.h * 0.18);
  bgScene.dice.forEach((d) => d.pos.copy(d.mesh.position));
  bgScene.render();
}

async function runBackground() {
  if (bgRunning) return;
  bgRunning = true;
  await wait(500);
  while (bgRunning && bgScene) {
    const v = bgScene.view;
    // i dadi restano lontani dal titolo (fascia alta dello schermo)
    const targets = [bgScene.randomPoint(-v.w / 2, -0.6, 1, 0.26), bgScene.randomPoint(0.6, v.w / 2, 1, 0.26)];
    const from = bgScene.dice.map((d) => d.pos.clone());
    const sides = bgScene.model.sides;
    await bgScene.roll([randInt(1, sides), randInt(1, sides)], { targets, from, hop: true, height: rand(1.6, 2.4), duration: rand(1300, 1600) });
    await wait(2000); // restano fermi 2 secondi, poi si rilanciano
  }
}

/* ---------------- Navigazione ---------------- */

function showScreen(id) {
  $$('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
}

function showSetup() {
  setEditing(false);
  $('#btn-resume').classList.toggle('hidden', !loadState());
  showScreen('screen-setup');
  initBackground();
  bgScene.resize();
  runBackground();
}

function showGame() {
  bgRunning = false;
  showScreen('screen-game');
  setEditing(false);
  renderScoreboard();
  initGameDice();
  setFog(state.values.length > 0);
}

/* =========================================================
   TABELLONE
   ========================================================= */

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
  scoreboard.classList.toggle('list', state.players.length > 4); // oltre 4: elenco
  state.players.forEach((p, i) => {
    const place = placeOf(i);
    const out = p.life <= 0;
    const winner = !out && place === 1;
    const card = document.createElement('div');
    card.className = 'p-card' + (out ? ' ko' : '') + (winner ? ' winner' : '');
    card.style.setProperty('--pc', colorOf(i));
    const placeHtml = place ? (winner ? `${icon('trophy')}${place}°` : `${place}°`) : '';
    card.innerHTML = `
      <div class="p-head">
        <span class="avatar" style="--pc:${colorOf(i)}">${escapeHtml(p.name.slice(0, 1))}</span>
        <span class="p-name">${escapeHtml(p.name)}</span>
        <span class="place">${placeHtml}</span>
      </div>
      <div class="p-life">
        <button type="button" class="adj" data-i="${i}" data-d="-1" aria-label="Togli una vita" ${out ? 'disabled' : ''}>${icon('minus')}</button>
        <span class="val">${out ? 'Eliminato' : `${icon('heart')}${p.life}<small>/${state.hp}</small>`}</span>
        <button type="button" class="adj" data-i="${i}" data-d="1" aria-label="Aggiungi una vita" ${p.life >= state.hp ? 'disabled' : ''}>${icon('plus')}</button>
      </div>
      <div class="lifebar"><i style="--pct:${(p.life / state.hp) * 100}%"></i></div>
    `;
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
  const before = p.life;
  p.life = clamp(p.life + Number(b.dataset.d), 0, state.hp); // mai oltre il massimo
  if (p.life < before) p.life === 0 ? sound.death() : sound.hit(); // eliminato o colpito
  if (!wasOut && p.life <= 0) {
    state.eliminated.push(i);
    navigator.vibrate?.([60, 40, 60]);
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
  btnScore.innerHTML = on ? `${icon('check')}<span>Fatto</span>` : `${icon('edit')}<span>Segna punti</span>`;
}
btnScore.addEventListener('click', () => setEditing(!editing));

/* =========================================================
   DADI DI GIOCO
   ========================================================= */

const table = $('#table');
const diceArea = $('#dice-area');
const labels = $('#dice-labels');
const status = $('#dice-status');
let gameScene = null;
let rolling = false;
let rollId = 0;

function initGameDice() {
  if (!gameScene) {
    gameScene = new DiceScene($('#dice-3d'), { viewHeight: 2.75, minViewWidth: 4.4, tilt: 16, slotZ: 0.06 });
    gameScene.onImpact = (s) => {
      sound.clack(s);
      if (s === 1) navigator.vibrate?.(12);
    };
    new ResizeObserver(() => placeLabels()).observe($('#dice-3d'));
  }
  gameScene.resize();
  gameScene.setDice(state.die, DICE_COUNT);
  const vals = state.values.length ? state.values : Array.from({ length: DICE_COUNT }, () => randInt(1, state.die)).sort((a, b) => b - a);
  gameScene.show(vals);
  showLabels(state.values);
}

/** Valori scritti sotto ogni dado. */
function showLabels(values) {
  labels.innerHTML = values.map((v) => `<span>${formatValue(v, state.die)}</span>`).join('');
  labels.classList.toggle('hide', !values.length);
  placeLabels();
}
function placeLabels() {
  if (!gameScene) return;
  const pos = gameScene.labelPositions();
  $$('span', labels).forEach((s, i) => {
    if (!pos[i]) return;
    s.style.left = `${pos[i].x}px`;
    s.style.top = `${Math.min(pos[i].y + 2, diceArea.clientHeight - 34)}px`;
  });
}

async function rollDice() {
  if (rolling) return;
  rolling = true;
  rollId++;
  sound.unlock();
  labels.classList.add('hide');
  status.textContent = 'Pronti…';
  // i dadi vengono "raccolti" (volano via girando) mentre la nebbia si apre:
  // il tiro precedente non si rivede
  // la nebbia si apre solo quando i dadi sono già fuori dal tavolo
  const gathered = gameScene.gather(500).then(() => setFog(false));

  await Promise.all([gathered, wait(1000)]); // 1 secondo prima del lancio

  status.textContent = '';
  // il dado più alto sempre a sinistra, il più basso a destra
  const values = Array.from({ length: DICE_COUNT }, () => randInt(1, state.die)).sort((a, b) => b - a);
  await gameScene.roll(values);

  state.values = values;
  state.history.unshift({ values, die: state.die, at: Date.now() });
  state.history.length = Math.min(state.history.length, HISTORY_SIZE);
  saveState();
  showLabels(values);
  rolling = false;

  // dopo poco la nebbia copre il tiro
  const myRoll = rollId;
  await wait(FOG_DELAY_MS);
  if (myRoll === rollId && !rolling) setFog(true);
}

// Doppio tap sul tavolo → lancio
let lastTap = { t: 0, x: 0, y: 0 };
diceArea.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const now = performance.now();
  const near = Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 50;
  if (now - lastTap.t < 380 && near) {
    lastTap = { t: 0, x: 0, y: 0 };
    rollDice();
  } else {
    lastTap = { t: now, x: e.clientX, y: e.clientY };
  }
});
diceArea.addEventListener('dblclick', (e) => e.preventDefault());

/* ---------------- Nebbia e "Scopri" ---------------- */

const btnReveal = $('#btn-reveal');
let holdTimer = null;
let showTimer = null;

function setFog(on) {
  clearTimeout(holdTimer);
  clearTimeout(showTimer);
  table.classList.toggle('fogged', on);
  table.classList.remove('peek', 'revealed');
}

// Tenendo premuto la scritta sparisce e la barra si riempie in 1 secondo.
// Solo a barra piena la nebbia si dirada: i dadi restano scoperti 3 secondi, poi torna.
function startHold(e) {
  e.preventDefault();
  if (!table.classList.contains('fogged') || table.classList.contains('revealed')) return;
  btnReveal.setPointerCapture?.(e.pointerId);
  table.classList.add('peek');
  holdTimer = setTimeout(() => {
    table.classList.add('revealed');
    navigator.vibrate?.(20);
    // 2 e 1: fuochi d'artificio!
    const [hi, lo] = state.values;
    if (state.values.length === 2 && hi === 2 && lo === 1) {
      sound.unlock();
      fireworks(4500, { onBurst: () => sound.pop() });
    }
    showTimer = setTimeout(() => setFog(true), REVEAL_SHOW_MS);
  }, REVEAL_HOLD_MS);
}
function endHold() {
  if (table.classList.contains('revealed')) return; // già scoperti: ci pensa il timer
  clearTimeout(holdTimer);
  table.classList.remove('peek'); // rilasciato troppo presto: la nebbia torna
}
btnReveal.addEventListener('pointerdown', startHold);
['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => btnReveal.addEventListener(ev, endHold));
// niente menu "Copia / Cerca", selezione o lente d'ingrandimento tenendo premuto
btnReveal.addEventListener('contextmenu', (e) => e.preventDefault());
btnReveal.addEventListener('selectstart', (e) => e.preventDefault());
btnReveal.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
document.addEventListener('contextmenu', (e) => {
  if (!e.target.closest('input, textarea')) e.preventDefault();
});

/* ---------------- Storico lanci ---------------- */

$('#btn-history').addEventListener('click', () => {
  const list = $('#history-list');
  list.innerHTML = '';
  if (!state.history.length) {
    list.innerHTML = '<li class="empty">Nessun lancio ancora</li>';
  } else {
    state.history.forEach((h, i) => {
      const die = h.die || state.die;
      const time = new Date(h.at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const li = document.createElement('li');
      li.innerHTML = `
        <span class="h-n">${i === 0 ? 'Ultimo' : `${i + 1}°`}</span>
        <span class="h-dice">${h.values.map((v) => `<b>${formatValue(v, die)}</b>`).join('')}<span class="h-type">D${die}</span></span>
        <span class="h-time">${time}</span>`;
      list.appendChild(li);
    });
  }
  openSheet($('#history'));
});

/* ---------------- Menu ---------------- */

function renderSoundToggle() {
  $('#sound-toggle').classList.toggle('on', sound.enabled);
}
$('#btn-menu').addEventListener('click', () => {
  renderSoundToggle();
  openSheet($('#menu'));
});
$('#btn-sound').addEventListener('click', () => {
  sound.enabled = !sound.enabled;
  if (sound.enabled) sound.unlock();
  renderSoundToggle();
});

$('#btn-reset-scores').addEventListener('click', async () => {
  closeSheet($('#menu'));
  if (!(await confirmSheet('Ricominciare?', 'Le vite tornano al valore iniziale e lo storico dei lanci viene azzerato. I giocatori restano gli stessi.', 'Ricomincia'))) return;
  state.players.forEach((p) => (p.life = Math.max(1, state.hp - p.penalty)));
  state.eliminated = [];
  state.values = [];
  state.history = [];
  saveState();
  setFog(false);
  showLabels([]);
  renderScoreboard();
});

$('#btn-new-game').addEventListener('click', async () => {
  closeSheet($('#menu'));
  if (!(await confirmSheet('Nuova partita?', 'La partita in corso verrà chiusa e tornerai alla schermata iniziale.', 'Nuova partita'))) return;
  state = null;
  saveState();
  setFog(false);
  showSetup();
});

/* ---------------- Avvio ---------------- */

(async () => {
  restoreSetup();
  // i numeri sui dadi usano il font dell'app: aspettiamo che sia pronto
  try {
    await document.fonts.load('800 100px Outfit');
  } catch {}
  showSetup();
})();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
