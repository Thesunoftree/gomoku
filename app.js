const SIZE = 15;
const EMPTY = 0;
const BLACK = 1;
const WHITE = 2;

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const boardFrame = document.querySelector('.board-frame');
const gameTitle = document.getElementById('gameTitle');
const gameSubtitle = document.getElementById('gameSubtitle');
const turnChip = document.getElementById('turnChip');
const turnLabel = document.getElementById('turnLabel');
const turnDot = turnChip.querySelector('.turn-dot');
const moveCount = document.getElementById('moveCount');
const lastMove = document.getElementById('lastMove');
const historyList = document.getElementById('historyList');
const blackScore = document.getElementById('blackScore');
const whiteScore = document.getElementById('whiteScore');
const streakText = document.getElementById('streakText');
const modeSelect = document.getElementById('modeSelect');
const difficultyControl = document.getElementById('difficultyControl');
const sideNote = document.getElementById('sideNote');
const resultOverlay = document.getElementById('resultOverlay');
const resultTitle = document.getElementById('resultTitle');
const resultCopy = document.getElementById('resultCopy');

const state = {
  board: makeBoard(),
  turn: BLACK,
  moves: [],
  gameOver: false,
  winningLine: [],
  mode: 'bot',
  difficulty: 'normal',
  sound: true,
  scores: loadScores(),
  round: 1,
  aiTimer: null,
  hover: null
};

function makeBoard() { return Array.from({ length: SIZE }, () => Array(SIZE).fill(EMPTY)); }

function loadScores() {
  try { return JSON.parse(localStorage.getItem('gomoku-scores')) || { black: 0, white: 0, draws: 0 }; }
  catch { return { black: 0, white: 0, draws: 0 }; }
}

function saveScores() { localStorage.setItem('gomoku-scores', JSON.stringify(state.scores)); }

function resizeCanvas() {
  const cssSize = Math.max(260, Math.floor(canvas.getBoundingClientRect().width));
  const dpr = window.devicePixelRatio || 1;
  canvas.width = cssSize * dpr;
  canvas.height = cssSize * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawBoard(cssSize);
}

function boardMetrics(size = canvas.getBoundingClientRect().width) {
  const inset = size * 0.058;
  return { size, inset, cell: (size - inset * 2) / (SIZE - 1) };
}

function drawBoard(size = canvas.getBoundingClientRect().width) {
  const { inset, cell } = boardMetrics(size);
  ctx.clearRect(0, 0, size, size);
  const gradient = ctx.createLinearGradient(0, 0, size, size);
  gradient.addColorStop(0, '#e5ba77');
  gradient.addColorStop(.55, '#dcaa63');
  gradient.addColorStop(1, '#d09a55');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.strokeStyle = 'rgba(90, 58, 25, .64)';
  ctx.lineWidth = Math.max(1, size / 530);
  for (let i = 0; i < SIZE; i += 1) {
    const p = inset + i * cell;
    ctx.beginPath(); ctx.moveTo(inset, p); ctx.lineTo(size - inset, p); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(p, inset); ctx.lineTo(p, size - inset); ctx.stroke();
  }
  ctx.restore();

  const starPoints = [3, 7, 11];
  ctx.fillStyle = 'rgba(79, 48, 18, .82)';
  starPoints.forEach((x) => starPoints.forEach((y) => {
    ctx.beginPath(); ctx.arc(inset + x * cell, inset + y * cell, Math.max(2.5, cell * .085), 0, Math.PI * 2); ctx.fill();
  }));

  state.board.forEach((row, y) => row.forEach((piece, x) => {
    if (piece) drawPiece(x, y, piece, size, state.winningLine.some(([wx, wy]) => wx === x && wy === y));
  }));
  if (!state.gameOver && state.hover && (state.mode === 'local' || state.turn === BLACK)) {
    const [x, y] = state.hover;
    if (state.board[y][x] === EMPTY) {
      ctx.save(); ctx.globalAlpha = .42; ctx.fillStyle = state.turn === BLACK ? '#19212d' : '#fffdf7';
      ctx.beginPath(); ctx.arc(inset + x * cell, inset + y * cell, cell * .38, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
  }
}

function drawPiece(x, y, piece, size, winning = false) {
  const { inset, cell } = boardMetrics(size);
  const cx = inset + x * cell, cy = inset + y * cell, radius = cell * .43;
  ctx.save();
  ctx.shadowColor = 'rgba(28, 20, 10, .32)'; ctx.shadowBlur = cell * .12; ctx.shadowOffsetY = cell * .07;
  const gradient = ctx.createRadialGradient(cx - radius * .34, cy - radius * .4, radius * .1, cx, cy, radius);
  if (piece === BLACK) { gradient.addColorStop(0, '#4a5668'); gradient.addColorStop(.35, '#202a3a'); gradient.addColorStop(1, '#0e141e'); }
  else { gradient.addColorStop(0, '#ffffff'); gradient.addColorStop(.7, '#f0eee7'); gradient.addColorStop(1, '#c5c5c0'); }
  ctx.fillStyle = gradient; ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.fill();
  ctx.shadowColor = 'transparent'; ctx.lineWidth = Math.max(1, size / 700); ctx.strokeStyle = piece === BLACK ? 'rgba(255,255,255,.14)' : 'rgba(48,54,55,.22)'; ctx.stroke();
  if (winning) { ctx.lineWidth = Math.max(2, cell * .08); ctx.strokeStyle = '#e96f58'; ctx.beginPath(); ctx.arc(cx, cy, radius * .86, 0, Math.PI * 2); ctx.stroke(); }
  ctx.restore();
}

function getCellFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const { inset, cell } = boardMetrics(rect.width);
  const x = Math.round((event.clientX - rect.left - inset) / cell);
  const y = Math.round((event.clientY - rect.top - inset) / cell);
  return x >= 0 && x < SIZE && y >= 0 && y < SIZE && Math.abs(event.clientX - rect.left - (inset + x * cell)) < cell * .48 && Math.abs(event.clientY - rect.top - (inset + y * cell)) < cell * .48 ? [x, y] : null;
}

function placeMove(x, y, piece, isAi = false) {
  if (state.gameOver || state.board[y][x] !== EMPTY) return false;
  state.board[y][x] = piece;
  state.moves.push({ x, y, piece, isAi });
  state.hover = null;
  playTone(piece === BLACK ? 420 : 335);
  const winLine = findWinLine(x, y, piece);
  if (winLine.length >= 5) {
    state.winningLine = winLine;
    state.gameOver = true;
    state.scores[piece === BLACK ? 'black' : 'white'] += 1;
    saveScores();
    updateUI(); drawBoard();
    setTimeout(() => showResult(piece), 320);
    return true;
  }
  if (state.moves.length === SIZE * SIZE) {
    state.gameOver = true; state.scores.draws += 1; saveScores(); updateUI(); drawBoard(); setTimeout(() => showResult(0), 320); return true;
  }
  state.turn = piece === BLACK ? WHITE : BLACK;
  updateUI(); drawBoard();
  if (state.mode === 'bot' && state.turn === WHITE) scheduleAi();
  return true;
}

function findWinLine(x, y, piece) {
  const directions = [[1, 0], [0, 1], [1, 1], [1, -1]];
  for (const [dx, dy] of directions) {
    const line = [[x, y]];
    for (const sign of [-1, 1]) {
      let nx = x + dx * sign, ny = y + dy * sign;
      while (nx >= 0 && nx < SIZE && ny >= 0 && ny < SIZE && state.board[ny][nx] === piece) { line.push([nx, ny]); nx += dx * sign; ny += dy * sign; }
    }
    if (line.length >= 5) return line;
  }
  return [];
}

function scheduleAi() {
  clearTimeout(state.aiTimer);
  gameTitle.textContent = '白方思考中'; gameSubtitle.textContent = '观察棋势，下一步即将落定。';
  state.aiTimer = setTimeout(() => {
    if (!state.gameOver && state.turn === WHITE) {
      const move = chooseAiMove(); placeMove(move[0], move[1], WHITE, true);
    }
  }, state.difficulty === 'easy' ? 350 : 620);
}

function chooseAiMove() {
  const open = []; for (let y = 0; y < SIZE; y += 1) for (let x = 0; x < SIZE; x += 1) if (state.board[y][x] === EMPTY) open.push([x, y]);
  if (!state.moves.length) return [7, 7];
  const candidates = open.filter(([x, y]) => hasNeighbor(x, y, 2));
  const pool = candidates.length ? candidates : open;
  if (state.difficulty === 'easy') return pool[Math.floor(Math.random() * pool.length)];
  let bestScore = -Infinity, best = pool[0];
  for (const [x, y] of pool) {
    const attack = scorePoint(x, y, WHITE), defense = scorePoint(x, y, BLACK);
    const center = 14 - (Math.abs(7 - x) + Math.abs(7 - y));
    const jitter = state.difficulty === 'normal' ? Math.random() * 4 : 0;
    const total = attack * 1.08 + defense * .94 + center * 1.5 + jitter;
    if (total > bestScore) { bestScore = total; best = [x, y]; }
  }
  return best;
}

function hasNeighbor(x, y, distance) {
  for (let dy = -distance; dy <= distance; dy += 1) for (let dx = -distance; dx <= distance; dx += 1) {
    if (!dx && !dy) continue; const nx = x + dx, ny = y + dy;
    if (nx >= 0 && nx < SIZE && ny >= 0 && ny < SIZE && state.board[ny][nx]) return true;
  }
  return false;
}

function scorePoint(x, y, piece) {
  const directions = [[1,0],[0,1],[1,1],[1,-1]]; let total = 0;
  for (const [dx, dy] of directions) {
    let count = 1, open = 0;
    for (const sign of [-1, 1]) { let nx = x + dx * sign, ny = y + dy * sign;
      while (nx >= 0 && nx < SIZE && ny >= 0 && ny < SIZE && state.board[ny][nx] === piece) { count++; nx += dx * sign; ny += dy * sign; }
      if (nx >= 0 && nx < SIZE && ny >= 0 && ny < SIZE && state.board[ny][nx] === EMPTY) open++;
    }
    if (count >= 5) total += 100000; else if (count === 4 && open === 2) total += 8000; else if (count === 4) total += 1600; else if (count === 3 && open === 2) total += 500; else if (count === 3) total += 110; else if (count === 2 && open === 2) total += 35; else total += count * 3;
  }
  return total;
}

function undoMove() {
  if (!state.moves.length || state.gameOver) return;
  clearTimeout(state.aiTimer);
  const count = state.mode === 'bot' && state.moves[state.moves.length - 1]?.piece === WHITE ? 2 : 1;
  for (let i = 0; i < count && state.moves.length; i += 1) { const move = state.moves.pop(); state.board[move.y][move.x] = EMPTY; }
  state.turn = BLACK; state.winningLine = []; state.hover = null; updateUI(); drawBoard();
}

function newGame() {
  clearTimeout(state.aiTimer); state.board = makeBoard(); state.turn = BLACK; state.moves = []; state.gameOver = false; state.winningLine = []; state.hover = null; state.round += 1; hideResult(); updateUI(); drawBoard();
}

function updateUI() {
  moveCount.textContent = state.moves.length;
  blackScore.textContent = state.scores.black;
  whiteScore.textContent = state.scores.white;
  document.getElementById('roundNumber').textContent = String(state.round).padStart(2, '0');
  if (!state.moves.length) { gameTitle.textContent = '黑方先行'; gameSubtitle.textContent = '沉着布局，寻找连续五子。'; lastMove.innerHTML = '<span class="last-move-dot"></span><span>等待第一步落子</span>'; streakText.textContent = '准备开局'; }
  else if (!state.gameOver) { const player = state.turn === BLACK ? '黑方' : '白方'; gameTitle.textContent = `${player}回合`; gameSubtitle.textContent = state.mode === 'bot' && state.turn === WHITE ? '观察棋势，下一步即将落定。' : '每一步，都在改变棋局。'; const last = state.moves[state.moves.length - 1]; lastMove.innerHTML = `<span class="last-move-dot"></span><span>最近落子 · ${formatCoord(last.x, last.y)}</span>`; streakText.textContent = `${state.moves.length} 手 · 局势展开中`; }
  const isBlack = state.turn === BLACK; turnDot.className = `turn-dot ${isBlack ? 'black' : 'white'}`; turnLabel.textContent = `${isBlack ? '黑方' : '白方'}回合`;
  if (state.gameOver) turnLabel.textContent = '本局结束';
  renderHistory();
}

function renderHistory() {
  if (!state.moves.length) { historyList.innerHTML = '<div class="empty-history">对局开始后，记录会显示在这里</div>'; return; }
  historyList.innerHTML = state.moves.slice().reverse().map((move, index) => `<div class="history-row"><span class="move-no">${state.moves.length - index}.</span><span class="player-swatch ${move.piece === BLACK ? 'black' : 'white'}"></span><span class="move-name">${move.piece === BLACK ? '黑方' : '白方'}${move.isAi ? ' · AI' : ''}</span><span class="move-coord">${formatCoord(move.x, move.y)}</span></div>`).join('');
}

function formatCoord(x, y) { return `${String.fromCharCode(65 + x)}${y + 1}`; }

function showResult(winner) {
  resultTitle.textContent = winner === 0 ? '和棋' : `${winner === BLACK ? '黑方' : '白方'}胜出`;
  resultCopy.textContent = winner === 0 ? '棋盘已满，势均力敌。' : winner === BLACK ? '五子相连，漂亮的一局。' : state.mode === 'bot' ? '白方完成连线，再来一次？' : '白方完成连线，漂亮的一局。';
  resultOverlay.classList.add('visible'); resultOverlay.setAttribute('aria-hidden', 'false');
}
function hideResult() { resultOverlay.classList.remove('visible'); resultOverlay.setAttribute('aria-hidden', 'true'); }
function playTone(frequency) { if (!state.sound) return; try { const audio = new AudioContext(); const oscillator = audio.createOscillator(); const gain = audio.createGain(); oscillator.frequency.value = frequency; oscillator.type = 'sine'; gain.gain.setValueAtTime(.035, audio.currentTime); gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .08); oscillator.connect(gain).connect(audio.destination); oscillator.start(); oscillator.stop(audio.currentTime + .08); } catch { /* AudioContext may be unavailable in embedded browsers. */ } }

canvas.addEventListener('pointermove', (event) => { state.hover = getCellFromEvent(event); drawBoard(); });
canvas.addEventListener('pointerleave', () => { state.hover = null; drawBoard(); });
canvas.addEventListener('pointerdown', (event) => { const cell = getCellFromEvent(event); if (!cell || state.gameOver || (state.mode === 'bot' && state.turn === WHITE)) return; placeMove(cell[0], cell[1], state.turn); });
canvas.addEventListener('keydown', (event) => { if (event.key === 'Escape') hideResult(); });
document.getElementById('newGame').addEventListener('click', newGame);
document.getElementById('resultNewGame').addEventListener('click', newGame);
document.getElementById('closeResult').addEventListener('click', hideResult);
document.getElementById('undoMove').addEventListener('click', undoMove);
document.getElementById('soundToggle').addEventListener('click', (event) => { state.sound = !state.sound; event.currentTarget.textContent = state.sound ? '◖' : '◗'; event.currentTarget.setAttribute('aria-label', state.sound ? '关闭音效' : '开启音效'); });
modeSelect.addEventListener('change', () => { state.mode = modeSelect.value; sideNote.innerHTML = state.mode === 'bot' ? '<span class="mini-ring"></span> 你执黑 · 先手' : '<span class="mini-ring"></span> 黑方先手 · 轮流落子'; newGame(); });
difficultyControl.addEventListener('click', (event) => { const button = event.target.closest('button'); if (!button) return; state.difficulty = button.dataset.difficulty; difficultyControl.querySelectorAll('button').forEach((item) => item.classList.toggle('active', item === button)); });
window.addEventListener('resize', resizeCanvas);
document.addEventListener('keydown', (event) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); undoMove(); } if (event.key === 'Escape') hideResult(); });

updateUI(); requestAnimationFrame(resizeCanvas);
