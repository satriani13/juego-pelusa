'use strict';

/* ============ Pelusa · lógica del juego ============
 * 60 cartas (1-10, 6 copias). En tu turno sacas cartas del mazo,
 * las que quieras. Si la carta sacada coincide con un número que el
 * rival tiene en la mesa, puedes robarle esas cartas, pero solo
 * antes de sacar la siguiente. La ronda acaba al agotarse el mazo.
 * 3 rondas; gana quien acumule más puntos.
 * =================================================== */

const TOTAL_ROUNDS = 3;
const COPIES = 6;
const MAX_NUM = 10;

const state = {
  mode: null,          // 'cpu' | '2p'
  round: 0,
  deck: [],
  players: [],
  current: 0,          // índice del jugador que juega
  drawn: 0,            // cartas sacadas en el turno actual
  pendingSteal: null,  // número robable ahora mismo (o null)
  lastCard: null,
  busy: false,         // bloquea la entrada durante animaciones / turno CPU
};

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

function opponent() {
  return state.players[1 - state.current];
}

function currentPlayer() {
  return state.players[state.current];
}

function vibrate(ms) {
  if (navigator.vibrate) navigator.vibrate(ms);
}

/* ---------- ciclo del juego ---------- */

function startGame(mode) {
  state.mode = mode;
  state.players = [
    { name: mode === 'cpu' ? 'Tú' : 'Jugador 1', cpu: false, cards: [], scores: [] },
    { name: mode === 'cpu' ? 'Máquina' : 'Jugador 2', cpu: mode === 'cpu', cards: [], scores: [] },
  ];
  state.round = 0;
  hideOverlay();
  nextRound();
}

function nextRound() {
  state.round++;
  state.deck = newDeck();
  state.players.forEach((p) => { p.cards = []; });
  state.current = (state.round - 1) % 2; // alterna quién empieza cada ronda
  state.drawn = 0;
  state.pendingSteal = null;
  state.lastCard = null;
  state.busy = false;
  hideOverlay();
  render();
  maybeCpuTurn();
}

function drawCard() {
  const n = state.deck.pop();
  currentPlayer().cards.push(n);
  state.lastCard = n;
  state.drawn++;
  // sacar otra carta anula el robo anterior pendiente
  state.pendingSteal = opponent().cards.includes(n) ? n : null;
  animateLastCard();
}

function doSteal() {
  const n = state.pendingSteal;
  if (n === null) return;
  const rival = opponent();
  const stolen = rival.cards.filter((c) => c === n);
  rival.cards = rival.cards.filter((c) => c !== n);
  currentPlayer().cards.push(...stolen);
  state.pendingSteal = null;
  vibrate(60);
}

function endTurn() {
  state.pendingSteal = null;
  state.drawn = 0;
  if (state.deck.length === 0) {
    endRound();
    return;
  }
  state.current = 1 - state.current;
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
  drawCard();
  render();
  // mazo agotado y nada que robar: la ronda acaba sola
  if (state.deck.length === 0 && state.pendingSteal === null) {
    state.busy = true;
    setTimeout(() => { state.busy = false; endTurn(); }, 900);
  }
}

function onSteal() {
  if (state.busy || currentPlayer().cpu || state.pendingSteal === null) return;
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

function maybeCpuTurn() {
  if (!currentPlayer().cpu || state.deck.length === 0) return;
  state.busy = true;
  const target = 2 + Math.floor(Math.random() * 3); // sacará 2-4 cartas
  let drawnByCpu = 0;

  const step = () => {
    drawCard();
    drawnByCpu++;
    render();
    setTimeout(() => {
      if (state.pendingSteal !== null) {
        doSteal();
        render();
      }
      if (state.deck.length === 0 || drawnByCpu >= target) {
        setTimeout(finish, 500);
      } else {
        setTimeout(step, 650);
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

function render() {
  const isHumanTurn = !currentPlayer().cpu && !state.busy;

  // barra superior
  $('round-label').textContent = `Ronda ${state.round}/${TOTAL_ROUNDS}`;
  document.querySelectorAll('#round-dots .dot').forEach((dot, i) => {
    dot.classList.toggle('done', i < state.round - 1);
    dot.classList.toggle('active', i === state.round - 1);
  });

  // paneles de jugador
  state.players.forEach((p, i) => {
    $(`name-${i}`).textContent = p.name;
    $(`pts-${i}`).textContent = sum(p.cards);
    $(`total-${i}`).textContent = totalScore(p);
    renderStacks(i);
  });
  $('panel-bottom').classList.toggle('active', state.current === 0);
  $('panel-top').classList.toggle('active', state.current === 1);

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
    msg = `¡El rival tiene ${state.pendingSteal === 1 ? 'unos' : ''} ${state.pendingSteal}! Roba o sigue sacando`;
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
    const count = opponent().cards.filter((c) => c === n).length;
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

function renderStacks(playerIndex) {
  const p = state.players[playerIndex];
  const counts = {};
  p.cards.forEach((c) => { counts[c] = (counts[c] || 0) + 1; });

  // resaltar las pilas robables del rival
  const stealableHere =
    state.pendingSteal !== null && playerIndex === 1 - state.current;

  let html = '';
  for (let n = 1; n <= MAX_NUM; n++) {
    if (!counts[n]) continue;
    const cls = stealableHere && n === state.pendingSteal ? 'stack stealable' : 'stack';
    html += `<div class="${cls}" style="--h:${n * 33}">${n}<span class="cnt">×${counts[n]}</span></div>`;
  }
  $(`stacks-${playerIndex}`).innerHTML = html;
}

function animateLastCard() {
  const last = $('last-card');
  last.classList.remove('flip');
  void last.offsetWidth; // reinicia la animación
  last.classList.add('flip');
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
  const roundsPlayed = state.players[0].scores.length;

  let head = '<tr><th>Jugador</th>';
  for (let r = 1; r <= roundsPlayed; r++) head += `<th>R${r}</th>`;
  head += '<th>Total</th></tr>';

  let body = '';
  state.players.forEach((p, i) => {
    const winner = highlightWinner && totals[i] === best;
    body += `<tr class="${winner ? 'winner' : ''}"><td>${p.name}</td>`;
    p.scores.forEach((s) => { body += `<td>${s}</td>`; });
    body += `<td class="total-col">${totals[i]}</td></tr>`;
  });

  return `<table class="score-table">${head}${body}</table>`;
}

function showRoundEnd() {
  const [a, b] = state.players;
  const lastA = a.scores[a.scores.length - 1];
  const lastB = b.scores[b.scores.length - 1];
  let verdict;
  if (lastA > lastB) verdict = `🏅 ${a.name} gana${a.name === 'Tú' ? 's' : ''} la ronda`;
  else if (lastB > lastA) verdict = `🏅 ${b.name} gana la ronda`;
  else verdict = '🤝 Ronda empatada';

  showOverlay(`
    <h2 class="subtitle">Fin de la ronda ${state.round}</h2>
    <p class="big-result">${verdict}</p>
    ${scoreTableHtml(false)}
    <button class="btn btn-primary" onclick="nextRound()">▶️ Ronda ${state.round + 1}</button>
  `);
}

function showFinal() {
  const totals = state.players.map(totalScore);
  let verdict;
  if (totals[0] > totals[1]) {
    verdict = state.mode === 'cpu' ? '🏆 ¡Has ganado!' : `🏆 ¡Gana ${state.players[0].name}!`;
  } else if (totals[1] > totals[0]) {
    verdict = state.mode === 'cpu' ? '😅 Gana la máquina…' : `🏆 ¡Gana ${state.players[1].name}!`;
  } else {
    verdict = '🤝 ¡Empate!';
  }

  showOverlay(`
    <h1 class="title">🧶 Pelusa</h1>
    <p class="big-result">${verdict}</p>
    ${scoreTableHtml(true)}
    <button class="btn btn-primary" onclick="startGame(state.mode)">🔄 Jugar otra vez</button>
    <button class="btn btn-secondary" onclick="location.reload()">🏠 Menú principal</button>
  `);
}

/* ---------- arranque ---------- */

$('deck').addEventListener('click', onDeckTap);
$('btn-steal').addEventListener('click', onSteal);
$('btn-stand').addEventListener('click', onStand);
