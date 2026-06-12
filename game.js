'use strict';

/* ============ Pelusa · lógica del juego ============
 * 60 cartas (1-10, 6 copias). En tu turno sacas cartas del mazo,
 * las que quieras. Si la carta sacada coincide con un número que un
 * rival tiene en la mesa, puedes robarle esas cartas, pero solo
 * antes de sacar la siguiente. Si sacas un número que YA TIENES TÚ,
 * haces "pelusa": pierdes todas tus cartas y acaba tu turno.
 * Cada jugador tiene UN turno por ronda: cuando todos han sacado,
 * se recuentan los puntos y empieza la siguiente mano. 3 rondas;
 * gana quien acumule más puntos. De 2 a 6 jugadores (o contra la máquina).
 * =================================================== */

const TOTAL_ROUNDS = 3;
const COPIES = 6;
const MAX_NUM = 10;
const MAX_PLAYERS = 6;

const state = {
  mode: null,          // 'cpu' | 'multi'
  round: 0,
  deck: [],
  discard: [],         // cartas retiradas por pelusa
  players: [],
  current: 0,          // índice del jugador que juega
  turnsTaken: 0,       // turnos jugados en la ronda (1 por jugador)
  drawn: 0,            // cartas sacadas en el turno actual
  pendingSteal: null,  // número robable ahora mismo (o null)
  lastCard: null,
  busy: false,         // bloquea la entrada durante animaciones / turno CPU
};

let setupNames = []; // nombres en la pantalla de configuración multijugador

const $ = (id) => document.getElementById(id);

/* ---------- utilidades ---------- */

function newDeck() {
  const deck = [];
  for (let n = 1; n <= MAX_NUM; n++) {
    for (let i = 0; i < COPIES; i++) deck.push(n);
  }
  // Fisher-Yates
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function sum(cards) {
  return cards.reduce((a, b) => a + b, 0);
}

function totalScore(player) {
  return player.scores.reduce((a, b) => a + b, 0);
}

function currentPlayer() {
  return state.players[state.current];
}

// rivales en orden de asiento a partir del jugador actual
function rivals() {
  const out = [];
  for (let i = 1; i < state.players.length; i++) {
    out.push(state.players[(state.current + i) % state.players.length]);
  }
  return out;
}

function rivalsWith(n) {
  return rivals().filter((p) => p.cards.includes(n));
}

function vibrate(ms) {
  if (navigator.vibrate) navigator.vibrate(ms);
}

/* ---------- sonidos (Web Audio, sin archivos) ---------- */

let audioCtx = null;

// los navegadores móviles exigen crear el audio en un gesto del usuario
function ensureAudio() {
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
}

function tone(freq, start, dur, type = 'triangle', vol = 0.22) {
  if (!audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const t0 = audioCtx.currentTime + start;
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

// aviso de que hay robo disponible: dos notas rápidas hacia arriba
function playSteal() {
  tone(880, 0, 0.12);
  tone(1318, 0.12, 0.2);
}

// pelusa: bajada triste
function playBust() {
  tone(330, 0, 0.22, 'sawtooth', 0.14);
  tone(247, 0.2, 0.22, 'sawtooth', 0.14);
  tone(165, 0.4, 0.5, 'sawtooth', 0.16);
}

// cambio de ronda: tres notas ascendentes
function playRound() {
  tone(523, 0, 0.15);
  tone(659, 0.15, 0.15);
  tone(784, 0.3, 0.3);
}

// final de partida: fanfarria con acorde
function playWin() {
  tone(523, 0, 0.18);
  tone(659, 0.16, 0.18);
  tone(784, 0.32, 0.18);
  tone(1047, 0.48, 0.55);
  tone(659, 0.48, 0.55, 'triangle', 0.12);
  tone(784, 0.48, 0.55, 'triangle', 0.12);
}

/* ---------- ciclo del juego ---------- */

function startGame(mode, names) {
  ensureAudio();
  state.mode = mode;
  if (mode === 'cpu') {
    state.players = [
      { name: 'Tú', cpu: false, cards: [], scores: [] },
      { name: 'Máquina', cpu: true, cards: [], scores: [] },
    ];
  } else {
    state.players = names.map((name) => ({ name, cpu: false, cards: [], scores: [] }));
  }
  state.round = 0;
  hideOverlay();
  nextRound();
}

function nextRound() {
  state.round++;
  state.deck = newDeck();
  state.discard = [];
  state.players.forEach((p) => { p.cards = []; });
  state.current = (state.round - 1) % state.players.length; // rota quién empieza
  state.turnsTaken = 0;
  state.drawn = 0;
  state.pendingSteal = null;
  state.lastCard = null;
  state.busy = false;
  hideOverlay();
  render();
  maybeCpuTurn();
}

// Devuelve 'bust' si la carta sale duplicada, si no la añade a la mesa
function drawCard() {
  const n = state.deck.pop();
  const p = currentPlayer();
  state.lastCard = n;
  state.drawn++;
  animateLastCard();
  if (p.cards.includes(n)) {
    state.pendingSteal = null;
    return 'bust';
  }
  p.cards.push(n);
  // sacar otra carta anula el robo anterior pendiente
  state.pendingSteal = rivalsWith(n).length ? n : null;
  return 'ok';
}

// Pelusa: se retiran todas las cartas del jugador (y la carta sacada)
function applyBust() {
  const p = currentPlayer();
  state.discard.push(state.lastCard, ...p.cards);
  p.cards = [];
}

function handleBust() {
  state.busy = true;
  render();
  showBustBanner();
  playBust();
  vibrate([80, 60, 120]);
  setTimeout(() => {
    applyBust();
    hideBustBanner();
    state.busy = false;
    endTurn();
  }, 1800);
}

// Roba el número pendiente a TODOS los rivales que lo tengan
function doSteal() {
  const n = state.pendingSteal;
  if (n === null) return;
  const me = currentPlayer();
  rivalsWith(n).forEach((rival) => {
    const stolen = rival.cards.filter((c) => c === n);
    rival.cards = rival.cards.filter((c) => c !== n);
    me.cards.push(...stolen);
  });
  state.pendingSteal = null;
  vibrate(60);
}

function endTurn() {
  state.pendingSteal = null;
  state.drawn = 0;
  state.turnsTaken++;
  // la mano acaba cuando todos los jugadores han sacado (o no hay mazo)
  if (state.turnsTaken >= state.players.length || state.deck.length === 0) {
    endRound();
    return;
  }
  state.current = (state.current + 1) % state.players.length;
  render();
  maybeCpuTurn();
}

function endRound() {
  state.players.forEach((p) => p.scores.push(sum(p.cards)));
  render();
  if (state.round >= TOTAL_ROUNDS) {
    setTimeout(showFinal, 700);
  } else {
    setTimeout(showRoundEnd, 700);
  }
}

/* ---------- entrada del jugador humano ---------- */

function onDeckTap() {
  if (state.busy || currentPlayer().cpu || state.deck.length === 0) return;
  ensureAudio();
  if (drawCard() === 'bust') {
    handleBust();
    return;
  }
  if (state.pendingSteal !== null) playSteal();
  render();
  // mazo agotado y nada que robar: la ronda acaba sola
  if (state.deck.length === 0 && state.pendingSteal === null) {
    state.busy = true;
    setTimeout(() => { state.busy = false; endTurn(); }, 900);
  }
}

function onSteal() {
  if (state.busy || currentPlayer().cpu || state.pendingSteal === null) return;
  ensureAudio();
  doSteal();
  render();
  if (state.deck.length === 0) {
    state.busy = true;
    setTimeout(() => { state.busy = false; endTurn(); }, 900);
  }
}

function onStand() {
  if (state.busy || currentPlayer().cpu || state.drawn < 1) return;
  endTurn();
}

/* ---------- turno de la máquina ---------- */

// copias de un número que quedan en el mazo (las visibles y retiradas no cuentan)
function copiesLeftInDeck(n) {
  let seen = state.discard.filter((c) => c === n).length;
  state.players.forEach((p) => { seen += p.cards.filter((c) => c === n).length; });
  return COPIES - seen;
}

// probabilidad de hacer pelusa en la siguiente carta
function bustChance(player) {
  if (state.deck.length === 0) return 0;
  const distinct = [...new Set(player.cards)];
  const dangerous = distinct.reduce((acc, n) => acc + copiesLeftInDeck(n), 0);
  return dangerous / state.deck.length;
}

function cpuShouldContinue(drawnByCpu) {
  if (state.deck.length === 0) return false;
  if (drawnByCpu >= 5) return false;
  const risk = bustChance(currentPlayer());
  // al principio del turno arriesga más; con botín acumulado se planta antes
  const threshold = drawnByCpu < 2 ? 0.4 : 0.22;
  return risk < threshold;
}

function maybeCpuTurn() {
  if (!currentPlayer().cpu || state.deck.length === 0) return;
  state.busy = true;
  let drawnByCpu = 0;

  const step = () => {
    if (drawCard() === 'bust') {
      drawnByCpu++;
      render();
      showBustBanner();
      playBust();
      setTimeout(() => {
        applyBust();
        hideBustBanner();
        finish();
      }, 1800);
      return;
    }
    drawnByCpu++;
    render();
    setTimeout(() => {
      if (state.pendingSteal !== null) {
        doSteal();
        render();
      }
      if (cpuShouldContinue(drawnByCpu)) {
        setTimeout(step, 650);
      } else {
        setTimeout(finish, 500);
      }
    }, 650);
  };

  const finish = () => {
    state.busy = false;
    endTurn();
  };

  setTimeout(step, 800);
}

/* ---------- renderizado ---------- */

// En modo CPU el humano siempre va abajo; en multijugador, el que juega
function bottomPlayerIndex() {
  return state.mode === 'cpu' ? 0 : state.current;
}

function render() {
  const isHumanTurn = !currentPlayer().cpu && !state.busy;

  // barra superior
  $('round-label').textContent = `Ronda ${state.round}/${TOTAL_ROUNDS}`;
  document.querySelectorAll('#round-dots .dot').forEach((dot, i) => {
    dot.classList.toggle('done', i < state.round - 1);
    dot.classList.toggle('active', i === state.round - 1);
  });

  // panel inferior
  const me = state.players[bottomPlayerIndex()];
  $('me-name').textContent = me.name;
  $('me-pts').textContent = sum(me.cards);
  $('me-total').textContent = totalScore(me);
  $('me-stacks').innerHTML = stacksHtml(me, bottomPlayerIndex());
  $('panel-me').classList.toggle('active', state.current === bottomPlayerIndex());

  // rivales (todos los demás, en orden de asiento)
  const bottom = bottomPlayerIndex();
  let rivalsHtml = '';
  for (let i = 1; i < state.players.length; i++) {
    const idx = (bottom + i) % state.players.length;
    const p = state.players[idx];
    rivalsHtml += `
      <div class="rival ${idx === state.current ? 'active' : ''}">
        <div class="rival-head">
          <span class="rn">${esc(p.name)}</span>
          <span><b>${sum(p.cards)}</b> pts · Total <b>${totalScore(p)}</b></span>
        </div>
        <div class="rival-stacks">${stacksHtml(p, idx) || '<span class="no-cards">sin cartas</span>'}</div>
      </div>`;
  }
  $('rivals').innerHTML = rivalsHtml;

  // mazo
  $('deck-count').textContent = state.deck.length;
  const deck = $('deck');
  deck.classList.toggle('tappable', isHumanTurn && state.deck.length > 0);
  deck.classList.toggle('disabled', !isHumanTurn || state.deck.length === 0);

  // última carta
  const last = $('last-card');
  if (state.lastCard !== null) {
    last.classList.remove('empty');
    last.style.setProperty('--h', state.lastCard * 33);
    $('last-num').textContent = state.lastCard;
  } else {
    last.classList.add('empty');
    $('last-num').textContent = '';
  }

  // mensaje de turno
  const cp = currentPlayer();
  let msg;
  if (cp.cpu) {
    msg = '🤖 La máquina está jugando…';
  } else if (state.pendingSteal !== null) {
    msg = `¡Hay ${state.pendingSteal} sobre la mesa! Roba o sigue sacando`;
  } else if (state.drawn === 0) {
    msg = `${cp.name === 'Tú' ? 'Tu turno' : 'Turno de ' + cp.name} — toca el mazo`;
  } else {
    msg = 'Sigue sacando o plántate';
  }
  $('turn-msg').textContent = msg;

  // botones
  const stealBtn = $('btn-steal');
  const standBtn = $('btn-stand');
  if (isHumanTurn && state.pendingSteal !== null) {
    const n = state.pendingSteal;
    let count = 0;
    rivalsWith(n).forEach((p) => { count += p.cards.filter((c) => c === n).length; });
    stealBtn.textContent = `🫳 Robar ${count}×${n} (+${count * n})`;
    stealBtn.classList.remove('hidden');
  } else {
    stealBtn.classList.add('hidden');
  }
  if (isHumanTurn && state.drawn >= 1) {
    standBtn.textContent = state.deck.length === 0 ? 'Terminar ronda' : '✋ Plantarse';
    standBtn.classList.remove('hidden');
  } else {
    standBtn.classList.add('hidden');
  }
}

function stacksHtml(player, playerIndex) {
  const counts = {};
  player.cards.forEach((c) => { counts[c] = (counts[c] || 0) + 1; });

  // resaltar las pilas robables de los rivales
  const isRival = playerIndex !== state.current;
  let html = '';
  for (let n = 1; n <= MAX_NUM; n++) {
    if (!counts[n]) continue;
    const stealable = isRival && state.pendingSteal === n;
    html += `<div class="stack ${stealable ? 'stealable' : ''}" style="--h:${n * 33}">${n}<span class="cnt">×${counts[n]}</span></div>`;
  }
  return html;
}

function animateLastCard() {
  const last = $('last-card');
  last.classList.remove('flip');
  void last.offsetWidth; // reinicia la animación
  last.classList.add('flip');
}

function showBustBanner() {
  const cp = currentPlayer();
  $('bust-msg').textContent = `${cp.name === 'Tú' ? 'Pierdes' : cp.name + ' pierde'} todas sus cartas (${sum(cp.cards)} pts)`;
  $('bust-banner').classList.remove('hidden');
}

function hideBustBanner() {
  $('bust-banner').classList.add('hidden');
}

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/* ---------- configuración multijugador ---------- */

function showSetup() {
  setupNames = ['Jugador 1', 'Jugador 2'];
  showOverlay(`
    <h2 class="subtitle">👥 Multijugador</h2>
    <p class="rules">De 2 a ${MAX_PLAYERS} jugadores en el mismo móvil, por turnos.</p>
    <div id="setup-list"></div>
    <button class="btn btn-secondary" id="btn-add-player" onclick="addPlayerRow()">➕ Añadir jugador</button>
    <button class="btn btn-primary" onclick="startMultiplayer()">🎲 Empezar partida</button>
  `);
  renderSetupList();
}

function renderSetupList() {
  $('setup-list').innerHTML = setupNames.map((name, i) => `
    <div class="setup-row">
      <input type="text" maxlength="14" value="${esc(name)}" placeholder="Jugador ${i + 1}"
             oninput="setupNames[${i}] = this.value">
      ${setupNames.length > 2 ? `<button class="rm" onclick="removePlayerRow(${i})">✖</button>` : ''}
    </div>
  `).join('');
  const addBtn = $('btn-add-player');
  if (addBtn) addBtn.classList.toggle('hidden', setupNames.length >= MAX_PLAYERS);
}

function addPlayerRow() {
  if (setupNames.length >= MAX_PLAYERS) return;
  setupNames.push(`Jugador ${setupNames.length + 1}`);
  renderSetupList();
}

function removePlayerRow(i) {
  if (setupNames.length <= 2) return;
  setupNames.splice(i, 1);
  renderSetupList();
}

function startMultiplayer() {
  const names = setupNames.map((n, i) => n.trim() || `Jugador ${i + 1}`);
  startGame('multi', names);
}

/* ---------- pantallas superpuestas ---------- */

function showOverlay(html) {
  $('overlay-content').innerHTML = html;
  $('overlay').classList.remove('hidden-fade');
}

function hideOverlay() {
  $('overlay').classList.add('hidden-fade');
}

function scoreTableHtml(highlightWinner) {
  const totals = state.players.map(totalScore);
  const best = Math.max(...totals);
  const roundsPlayed = Math.max(...state.players.map((p) => p.scores.length));

  let head = '<tr><th>Jugador</th>';
  for (let r = 1; r <= roundsPlayed; r++) head += `<th>R${r}</th>`;
  head += '<th>Total</th></tr>';

  let body = '';
  state.players.forEach((p, i) => {
    const winner = highlightWinner && totals[i] === best;
    body += `<tr class="${winner ? 'winner' : ''}"><td>${esc(p.name)}</td>`;
    p.scores.forEach((s) => { body += `<td>${s}</td>`; });
    body += `<td class="total-col">${totals[i]}</td></tr>`;
  });

  return `<table class="score-table">${head}${body}</table>`;
}

function showRoundEnd() {
  const lastScores = state.players.map((p) => p.scores[p.scores.length - 1]);
  const best = Math.max(...lastScores);
  const winners = state.players.filter((_, i) => lastScores[i] === best);
  let verdict;
  if (winners.length > 1) {
    verdict = `🤝 Empate entre ${winners.map((p) => p.name).join(' y ')}`;
  } else {
    verdict = `🏅 ${winners[0].name} gana${winners[0].name === 'Tú' ? 's' : ''} la ronda`;
  }

  playRound();
  showOverlay(`
    <h2 class="subtitle">Fin de la ronda ${state.round}</h2>
    <p class="big-result">${verdict}</p>
    ${scoreTableHtml(false)}
    <button class="btn btn-primary" onclick="nextRound()">▶️ Ronda ${state.round + 1}</button>
  `);
}

function showFinal() {
  const totals = state.players.map(totalScore);
  const best = Math.max(...totals);
  const winners = state.players.filter((_, i) => totals[i] === best);
  let verdict;
  if (winners.length > 1) {
    verdict = `🤝 ¡Empate entre ${winners.map((p) => p.name).join(' y ')}!`;
  } else if (winners[0].name === 'Tú') {
    verdict = '🏆 ¡Has ganado!';
  } else {
    verdict = winners[0].cpu ? '😅 Gana la máquina…' : `🏆 ¡Gana ${esc(winners[0].name)}!`;
  }

  playWin();
  showOverlay(`
    <h1 class="title">🧶 Pelusa</h1>
    <p class="big-result">${verdict}</p>
    ${scoreTableHtml(true)}
    <button class="btn btn-primary" onclick="replay()">🔄 Jugar otra vez</button>
    <button class="btn btn-secondary" onclick="location.reload()">🏠 Menú principal</button>
  `);
}

function replay() {
  if (state.mode === 'cpu') startGame('cpu');
  else startGame('multi', state.players.map((p) => p.name));
}

/* ---------- arranque ---------- */

$('deck').addEventListener('click', onDeckTap);
$('btn-steal').addEventListener('click', onSteal);
$('btn-stand').addEventListener('click', onStand);
