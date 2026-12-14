import { PIECE_SVGS } from '/pieces.js';
import { playSoundForMoveState, playMoveSound } from '/sounds.js';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

let lastAnalysisReport = null;
let lastAnalysisProfile = null;

function parseFenBoard(fen) {
  const [placement, turn] = fen.split(' ');
  const grid = Array(64).fill('');
  let rank = 7;
  let file = 0;
  for (const ch of placement) {
    if (ch === '/') {
      rank--;
      file = 0;
    } else if (ch >= '1' && ch <= '8') {
      file += Number(ch);
    } else {
      grid[rank * 8 + file] = ch;
      file++;
    }
  }
  return { grid, turn };
}

function sqName(sq) {
  const f = String.fromCharCode(97 + (sq & 7));
  const r = String((sq >> 3) + 1);
  return f + r;
}

async function api(path, body = null) {
  const opts = body
    ? {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    : { method: 'GET' };
  const res = await fetch(path, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

// ---------- BOARD RENDERER & SLIDE ANIMATION ----------
function animatePieceMove(container, fromAlg, toAlg, pieceChar) {
  if (!fromAlg || !toAlg || !pieceChar || !PIECE_SVGS[pieceChar]) return;
  const fromEl = container.querySelector(`[data-sq="${fromAlg}"]`);
  const toEl = container.querySelector(`[data-sq="${toAlg}"]`);
  if (!fromEl || !toEl) return;

  const fromRect = fromEl.getBoundingClientRect();
  const toRect = toEl.getBoundingClientRect();
  const dx = toRect.left - fromRect.left;
  const dy = toRect.top - fromRect.top;

  const destPiece = toEl.querySelector('.piece');
  if (destPiece) destPiece.style.visibility = 'hidden';

  const ghost = document.createElement('div');
  ghost.className = 'piece-ghost';
  ghost.style.left = `${fromRect.left + fromRect.width * 0.06}px`;
  ghost.style.top = `${fromRect.top + fromRect.height * 0.06}px`;
  ghost.style.width = `${fromRect.width * 0.88}px`;
  ghost.style.height = `${fromRect.height * 0.88}px`;
  ghost.innerHTML = PIECE_SVGS[pieceChar];
  document.body.appendChild(ghost);

  // Force layout then animate with subtle hover lift
  ghost.getBoundingClientRect();
  requestAnimationFrame(() => {
    ghost.style.transform = `translate(${dx}px, ${dy}px) scale(1.1)`;
  });

  setTimeout(() => {
    if (destPiece) destPiece.style.visibility = 'visible';
    ghost.remove();
  }, 240);
}

function renderBoard(container, state, onSquareClick, animateFromTo = null) {
  const { grid, turn } = parseFenBoard(state.fen);
  container.innerHTML = '';

  const ranks = state.flipped ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const files = state.flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  const legalTargets = new Map();
  if (state.selectedSq) {
    for (const m of state.legalMoves || []) {
      if (m.from === state.selectedSq) {
        if (!legalTargets.has(m.to)) legalTargets.set(m.to, []);
        legalTargets.get(m.to).push(m);
      }
    }
  }

  let movedPieceChar = null;

  for (let ri = 0; ri < 8; ri++) {
    for (let fi = 0; fi < 8; fi++) {
      const r = ranks[ri];
      const f = files[fi];
      const sq = r * 8 + f;
      const alg = sqName(sq);
      const isLight = (r + f) % 2 === 1;
      const piece = grid[sq];

      const div = document.createElement('div');
      div.className = `sq ${isLight ? 'light' : 'dark'}`;
      div.dataset.sq = alg;
      if (state.selectedSq === alg) div.classList.add('selected');
      if (state.lastMove && (state.lastMove.from === alg || state.lastMove.to === alg)) {
        div.classList.add('last-move');
      }
      if (state.inCheck && ((turn === 'w' && piece === 'K') || (turn === 'b' && piece === 'k'))) {
        div.classList.add('in-check');
      }

      if (legalTargets.has(alg)) {
        div.classList.add(piece ? 'legal-capture' : 'legal-dot');
      }

      if (fi === 0) {
        const lbl = document.createElement('span');
        lbl.className = 'coord-rank';
        lbl.textContent = String(r + 1);
        div.appendChild(lbl);
      }
      if (ri === 7) {
        const lbl = document.createElement('span');
        lbl.className = 'coord-file';
        lbl.textContent = String.fromCharCode(97 + f);
        div.appendChild(lbl);
      }

      if (piece) {
        const pSpan = document.createElement('span');
        pSpan.className = 'piece';
        pSpan.innerHTML = PIECE_SVGS[piece] || '';
        div.appendChild(pSpan);
        if (animateFromTo && animateFromTo.to === alg) {
          movedPieceChar = piece;
        }
      }

      div.addEventListener('click', () => onSquareClick(alg, piece, legalTargets.get(alg)));
      container.appendChild(div);
    }
  }

  if (animateFromTo && movedPieceChar) {
    animatePieceMove(container, animateFromTo.from, animateFromTo.to, movedPieceChar);
  }
}

// ---------- TABS ----------
function switchTab(tabName) {
  document.querySelectorAll('.tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-panel').forEach((p) => {
    p.classList.toggle('active', p.id === `tab-${tabName}`);
  });
}

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

// ---------- TAB 1: PLAY ENGINE ----------
const playState = {
  fen: START_FEN,
  turn: 'w',
  inCheck: false,
  isCheckmate: false,
  isStalemate: false,
  isRepetition: false,
  isDraw: false,
  legalMoves: [],
  selectedSq: null,
  lastMove: null,
  flipped: false,
  playerColor: 'w',
  history: [], // { fen, san, uci }
  busy: false,
  reportGenerated: false,
};

const playBoardEl = document.getElementById('play-board');
const playStatusEl = document.getElementById('play-status');
const engineStatsEl = document.getElementById('engine-stats');
const moveHistoryEl = document.getElementById('move-history');
const pvLineEl = document.getElementById('pv-line');
const fenInputEl = document.getElementById('fen-input');
const evalFillEl = document.getElementById('eval-bar-fill');
const evalLabelEl = document.getElementById('eval-bar-label');
const promoModalEl = document.getElementById('promo-modal');

function updateEvalBar(whiteCp, mateIn, turn) {
  let pct = 50;
  let label = '0.0';
  if (mateIn !== null && mateIn !== undefined) {
    const whiteWinning = (turn === 'w' && mateIn > 0) || (turn === 'b' && mateIn < 0);
    pct = whiteWinning ? 98 : 2;
    label = `M${Math.abs(mateIn)}`;
  } else {
    const clamped = Math.max(-1000, Math.min(1000, whiteCp));
    pct = 50 + (clamped / 1000) * 46;
    const pawns = (whiteCp / 100).toFixed(1);
    label = whiteCp > 0 ? `+${pawns}` : pawns;
  }
  evalFillEl.style.height = `${pct}%`;
  evalLabelEl.textContent = label;
}

function renderPlayUI(animateFromTo = null) {
  renderBoard(playBoardEl, playState, onPlaySquareClick, animateFromTo);
  fenInputEl.value = playState.fen;

  if (playState.isCheckmate) {
    playStatusEl.textContent = `Checkmate! ${playState.turn === 'w' ? 'Black' : 'White'} wins.`;
  } else if (playState.isDraw) {
    if (playState.isRepetition) {
      playStatusEl.textContent = 'Draw by Repetition!';
    } else if (playState.isStalemate) {
      playStatusEl.textContent = 'Draw by Stalemate.';
    } else {
      playStatusEl.textContent = 'Draw.';
    }
  } else {
    const side = playState.turn === 'w' ? 'White' : 'Black';
    playStatusEl.textContent = `${side} to move${playState.inCheck ? ' (Check!)' : ''}`;
  }

  moveHistoryEl.innerHTML = '';
  playState.history.forEach((item, idx) => {
    if (idx % 2 === 0) {
      const num = document.createElement('span');
      num.className = 'move-num';
      num.textContent = `${Math.floor(idx / 2) + 1}.`;
      moveHistoryEl.appendChild(num);
    }
    const pill = document.createElement('span');
    pill.className = `move-pill${idx === playState.history.length - 1 ? ' active' : ''}`;
    pill.textContent = item.san;
    moveHistoryEl.appendChild(pill);
  });
  moveHistoryEl.scrollTop = moveHistoryEl.scrollHeight;
}

async function refreshPlayLegal(fen = playState.fen) {
  const historyFens = playState.history.map((h) => h.fen);
  const data = await api('/api/engine/legal', { fen, historyFens });
  Object.assign(playState, data);
  renderPlayUI();
}

function askPromotion() {
  return new Promise((resolve) => {
    promoModalEl.classList.remove('hidden');
    const buttons = promoModalEl.querySelectorAll('button');
    const handler = (e) => {
      const promo = e.currentTarget.dataset.promo;
      buttons.forEach((b) => b.removeEventListener('click', handler));
      promoModalEl.classList.add('hidden');
      resolve(promo);
    };
    buttons.forEach((b) => b.addEventListener('click', handler));
  });
}

async function triggerEngineMove() {
  if (playState.isCheckmate || playState.isDraw || playState.busy) return;
  playState.busy = true;
  engineStatsEl.textContent = 'Engine thinking...';
  try {
    const maxDepth = Number(document.getElementById('engine-depth').value || 4);
    const prevFen = playState.fen;
    const historyFens = playState.history.map((h) => h.fen);
    const res = await api('/api/engine/move', {
      fen: playState.fen,
      historyFens,
      maxDepth,
      maxTimeMs: 1500,
      avoidRepetition: true,
    });
    let moveAnim = null;
    if (res.bestMoveUci && res.bestMoveUci !== '0000') {
      playState.history.push({ fen: prevFen, san: res.bestMoveSan, uci: res.bestMoveUci });
      moveAnim = {
        from: res.bestMoveUci.slice(0, 2),
        to: res.bestMoveUci.slice(2, 4),
      };
      playState.lastMove = moveAnim;
    }
    Object.assign(playState, res);
    playState.selectedSq = null;
    updateEvalBar(res.whiteScoreCp, res.mateIn, playState.turn === 'w' ? 'b' : 'w');
    engineStatsEl.textContent = `d${res.depth} • ${res.nodes.toLocaleString()} nodes • ${res.nps.toLocaleString()} nps (${res.timeMs}ms)`;
    pvLineEl.textContent = `PV: ${(res.pvSan || []).join(' ')}`;
    renderPlayUI(moveAnim);
    playSoundForMoveState(res);
    if ((playState.isCheckmate || playState.isDraw) && !playState.reportGenerated) {
      generateMatchReport();
    }
  } catch (err) {
    engineStatsEl.textContent = err.message;
  } finally {
    playState.busy = false;
  }
}

async function onPlaySquareClick(alg, piece, targetMoves) {
  if (playState.busy || playState.isCheckmate || playState.isDraw) return;

  if (targetMoves && targetMoves.length > 0) {
    let chosen = targetMoves[0];
    if (targetMoves.length > 1) {
      const promoChar = await askPromotion();
      chosen = targetMoves.find((m) => m.uci.endsWith(promoChar)) || targetMoves[0];
    }
    playState.busy = true;
    try {
      const prevFen = playState.fen;
      const historyFens = playState.history.map((h) => h.fen);
      const res = await api('/api/engine/apply', {
        fen: playState.fen,
        uci: chosen.uci,
        historyFens,
      });
      playState.history.push({ fen: prevFen, san: res.san, uci: res.uci });
      const moveAnim = { from: chosen.from, to: chosen.to };
      playState.lastMove = moveAnim;
      playState.selectedSq = null;
      Object.assign(playState, res);
      renderPlayUI(moveAnim);
      playSoundForMoveState(res);
      playState.busy = false;
      if (playState.isCheckmate || playState.isDraw) {
        if (!playState.reportGenerated) generateMatchReport();
      } else if (playState.turn !== playState.playerColor) {
        engineStatsEl.textContent = 'Opponent thinking...';
        setTimeout(() => {
          triggerEngineMove();
        }, 500);
      }
    } catch (err) {
      playState.busy = false;
      engineStatsEl.textContent = err.message;
    }
    return;
  }

  if (piece) {
    const isWhitePiece = piece === piece.toUpperCase();
    if ((playState.turn === 'w' && isWhitePiece) || (playState.turn === 'b' && !isWhitePiece)) {
      playState.selectedSq = playState.selectedSq === alg ? null : alg;
      renderPlayUI();
      return;
    }
  }

  playState.selectedSq = null;
  renderPlayUI();
}

async function startNewGame(customFen = START_FEN) {
  playState.fen = customFen;
  playState.selectedSq = null;
  playState.lastMove = null;
  playState.history = [];
  playState.reportGenerated = false;
  playState.playerColor = document.getElementById('player-color').value;
  playState.flipped = playState.playerColor === 'b';
  document.getElementById('match-report-panel').classList.add('hidden');
  updateEvalBar(0, null, 'w');
  engineStatsEl.textContent = 'Engine ready';
  pvLineEl.textContent = 'No search yet';
  await refreshPlayLegal(customFen);
  if (playState.turn !== playState.playerColor) {
    await triggerEngineMove();
  }
}

function getMatchResultString() {
  if (playState.isCheckmate) {
    return playState.turn === 'w' ? '0-1' : '1-0';
  }
  return '1/2-1/2';
}

async function generateMatchReport() {
  const panel = document.getElementById('match-report-panel');
  const statusEl = document.getElementById('match-report-status');
  const bodyEl = document.getElementById('match-report-body');
  const badgeEl = document.getElementById('match-report-badge');

  if (playState.history.length < 2) {
    panel.classList.remove('hidden');
    statusEl.textContent = 'Play at least 2 moves to generate a match report.';
    statusEl.classList.remove('hidden');
    statusEl.classList.add('error');
    bodyEl.innerHTML = '';
    return;
  }

  playState.reportGenerated = true;
  panel.classList.remove('hidden');
  statusEl.textContent = 'Analyzing your match move-by-move...';
  statusEl.classList.remove('hidden', 'error');
  bodyEl.innerHTML = '';

  try {
    const result = getMatchResultString();
    const { report } = await api('/api/engine/match-report', {
      movesSan: playState.history.map((h) => h.san),
      playerColor: playState.playerColor,
      result,
    });

    const outcomeLabel =
      report.record.wins === 1 ? 'Victory' : report.record.draws === 1 ? 'Draw' : 'Defeat';
    badgeEl.textContent = `${outcomeLabel} • ${report.overallAcpl} ACPL • ${report.style.archetype}`;
    statusEl.textContent = 'Match analysis complete! Review your phases and key moments below.';

    bodyEl.innerHTML = `
      <div class="phases-grid">
        <div class="card phase-card">
          <h3>Beginning (Opening)</h3>
          <div class="stat-row"><span>ACPL</span><strong>${report.phases.opening.avgCpLoss} cp</strong></div>
          <div class="stat-row"><span>Inacc / Mist / Blund</span><strong>${report.phases.opening.inaccuracies} / ${report.phases.opening.mistakes} / ${report.phases.opening.blunders}</strong></div>
          <p class="small muted" style="margin-top:0.5rem">${report.commentary.opening}</p>
        </div>
        <div class="card phase-card">
          <h3>Intermediate (Middlegame)</h3>
          <div class="stat-row"><span>ACPL</span><strong>${report.phases.middlegame.avgCpLoss} cp</strong></div>
          <div class="stat-row"><span>Inacc / Mist / Blund</span><strong>${report.phases.middlegame.inaccuracies} / ${report.phases.middlegame.mistakes} / ${report.phases.middlegame.blunders}</strong></div>
          <p class="small muted" style="margin-top:0.5rem">${report.commentary.middlegame}</p>
        </div>
        <div class="card phase-card">
          <h3>Endgame</h3>
          <div class="stat-row"><span>ACPL</span><strong>${report.phases.endgame.avgCpLoss} cp</strong></div>
          <div class="stat-row"><span>Inacc / Mist / Blund</span><strong>${report.phases.endgame.inaccuracies} / ${report.phases.endgame.mistakes} / ${report.phases.endgame.blunders}</strong></div>
          <p class="small muted" style="margin-top:0.5rem">${report.commentary.endgame}</p>
        </div>
      </div>

      <div class="summary-grid">
        <div class="card">
          <h3>How to Overcome Your Shortcomings</h3>
          ${report.recommendedTactics
            .map(
              (t) => `
            <div style="margin-bottom:0.55rem; padding-bottom:0.5rem; border-bottom:1px solid var(--border)">
              <div style="display:flex; justify-content:space-between; align-items:center">
                <strong>${t.title}</strong>
                <span class="badge ${t.priority.toLowerCase()}">${t.priority}</span>
              </div>
              <p class="small muted" style="margin-top:0.2rem">${t.reason}</p>
              <p class="small" style="margin-top:0.15rem"><strong>Drill:</strong> ${t.drillFocus}</p>
            </div>`
            )
            .join('')}
        </div>

        <div class="card">
          <h3>Critical Mistakes &amp; Blunders</h3>
          ${
            report.keyMoments.length === 0
              ? '<p class="small muted">Clean game! No major mistakes (&ge;140 cp) found.</p>'
              : `<table>
                <thead><tr><th>Move</th><th>Phase</th><th>Played</th><th>Best</th><th>Loss</th><th></th></tr></thead>
                <tbody>
                  ${report.keyMoments
                    .map(
                      (m) => `<tr>
                      <td>#${m.moveNumber}</td>
                      <td>${m.phase}</td>
                      <td class="mono">${m.playedSan}</td>
                      <td class="mono" style="color:var(--accent)">${m.bestSan}</td>
                      <td>-${m.cpLoss} cp</td>
                      <td><button class="btn small mr-inspect-btn" data-fen="${m.fen}">Inspect</button></td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>`
          }
        </div>
      </div>
    `;

    bodyEl.querySelectorAll('.mr-inspect-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await startNewGame(btn.dataset.fen);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
  } catch (err) {
    statusEl.textContent = err.message;
    statusEl.classList.add('error');
  }
}

document.getElementById('btn-match-report').addEventListener('click', () => generateMatchReport());

document.getElementById('btn-new-game').addEventListener('click', () => startNewGame(START_FEN));
document.getElementById('player-color').addEventListener('change', () => startNewGame(START_FEN));
document.getElementById('btn-flip').addEventListener('click', () => {
  playState.flipped = !playState.flipped;
  renderPlayUI();
});
document.getElementById('btn-undo').addEventListener('click', async () => {
  if (playState.busy || playState.history.length === 0) return;
  const stepsBack = playState.history.length >= 2 ? 2 : 1;
  let restoredFen = START_FEN;
  for (let i = 0; i < stepsBack; i++) {
    const popped = playState.history.pop();
    if (popped) restoredFen = popped.fen;
  }
  playState.selectedSq = null;
  playState.lastMove = null;
  await refreshPlayLegal(restoredFen);
});
document.getElementById('btn-hint').addEventListener('click', () => triggerEngineMove());

// ---------- TAB 2: CHESS.COM ANALYZER ----------
const analyzeStatusEl = document.getElementById('analyze-status');
const analyzeResultsEl = document.getElementById('analyze-results');

function showAnalyzeStatus(msg, isError = false) {
  analyzeStatusEl.textContent = msg;
  analyzeStatusEl.classList.remove('hidden', 'error');
  if (isError) analyzeStatusEl.classList.add('error');
}

function renderPhaseCard(el, title, stats, comment) {
  el.innerHTML = `
    <h2>${title}</h2>
    <div class="stat-row"><span>Evaluated Moves</span><strong>${stats.moves}</strong></div>
    <div class="stat-row"><span>Avg Centipawn Loss</span><strong>${stats.avgCpLoss} cp</strong></div>
    <div class="stat-row"><span>Top Engine Move %</span><strong>${stats.bestMoveRate}%</strong></div>
    <div class="stat-row"><span>Inaccuracies / Mistakes / Blunders</span><strong>${stats.inaccuracies} / ${stats.mistakes} / ${stats.blunders}</strong></div>
    <p class="small muted" style="margin-top:0.65rem">${comment}</p>
  `;
}

function renderAnalysisReport(profile, report) {
  lastAnalysisProfile = profile;
  lastAnalysisReport = report;
  const planUserEl = document.getElementById('plan-username');
  const planRatingEl = document.getElementById('plan-current-rating');
  if (planUserEl && profile?.username) planUserEl.value = profile.username;
  const inferred = profile?.ratings?.rapid || profile?.ratings?.blitz || profile?.ratings?.bullet;
  if (planRatingEl && inferred) planRatingEl.value = inferred;

  analyzeResultsEl.classList.remove('hidden');

  const ratings = profile.ratings || {};
  document.getElementById('profile-summary-card').innerHTML = `
    <h2>Player Profile: ${profile.username}</h2>
    <div class="stat-row"><span>Games Analyzed</span><strong>${report.gamesAnalyzed}</strong></div>
    <div class="stat-row"><span>Record (W / D / L)</span><strong>${report.record.wins} / ${report.record.draws} / ${report.record.losses} (${report.record.winRate}%)</strong></div>
    <div class="stat-row"><span>Overall ACPL</span><strong>${report.overallAcpl} cp</strong></div>
    <div class="stat-row"><span>Ratings (Rapid / Blitz / Bullet)</span><strong>${ratings.rapid || '—'} / ${ratings.blitz || '—'} / ${ratings.bullet || '—'}</strong></div>
    <div class="stat-row"><span>Endgame Conversion (Ahead)</span><strong>${report.endgameConversion.convertedWins} / ${report.endgameConversion.enteredAhead}</strong></div>
  `;

  const s = report.style.scores;
  document.getElementById('style-profile-card').innerHTML = `
    <h2>Playing Style: <span style="color:var(--primary)">${report.style.archetype}</span></h2>
    <p class="small muted" style="margin-bottom:0.75rem">${report.style.description}</p>
    <div class="small">Tactical Sharpness (${s.tacticalSharpness}/100)</div>
    <div class="bar-track"><div class="bar-fill" style="width:${s.tacticalSharpness}%"></div></div>
    <div class="small">Positional Solidity (${s.positionalSolidity}/100)</div>
    <div class="bar-track"><div class="bar-fill" style="width:${s.positionalSolidity}%"></div></div>
    <div class="small">Opening Discipline (${s.openingDiscipline}/100)</div>
    <div class="bar-track"><div class="bar-fill" style="width:${s.openingDiscipline}%"></div></div>
    <div class="small">Endgame Resilience (${s.endgameResilience}/100)</div>
    <div class="bar-track"><div class="bar-fill" style="width:${s.endgameResilience}%"></div></div>
  `;

  renderPhaseCard(document.getElementById('phase-opening-card'), 'Beginning (Opening)', report.phases.opening, report.commentary.opening);
  renderPhaseCard(document.getElementById('phase-middlegame-card'), 'Intermediate (Middlegame)', report.phases.middlegame, report.commentary.middlegame);
  renderPhaseCard(document.getElementById('phase-endgame-card'), 'Endgame', report.phases.endgame, report.commentary.endgame);

  document.getElementById('tactics-rec-card').innerHTML = `
    <h2>Recommended Tactics to Train</h2>
    ${report.recommendedTactics
      .map(
        (t) => `
      <div style="margin-bottom:0.75rem; padding-bottom:0.65rem; border-bottom:1px solid var(--border)">
        <div style="display:flex; justify-content:space-between; align-items:center">
          <strong>${t.title}</strong>
          <span class="badge ${t.priority.toLowerCase()}">${t.priority}</span>
        </div>
        <p class="small muted" style="margin-top:0.25rem">${t.reason}</p>
        <p class="small" style="margin-top:0.2rem"><strong>Focus:</strong> ${t.drillFocus}</p>
      </div>`
      )
      .join('')}
  `;

  document.getElementById('openings-rec-card').innerHTML = `
    <h2>Recommended Openings for Your Style</h2>
    ${report.recommendedOpenings
      .map(
        (o) => `
      <div style="margin-bottom:0.75rem; padding-bottom:0.65rem; border-bottom:1px solid var(--border)">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem">
          <strong>${o.name} <span class="badge">${o.color.toUpperCase()} • ${o.eco}</span></strong>
          <button class="btn small practice-op-btn" data-op-id="${o.openingId}">Learn</button>
        </div>
        <p class="small muted" style="margin-top:0.25rem">${o.reason}</p>
      </div>`
      )
      .join('')}
  `;

  document.querySelectorAll('.practice-op-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchTab('openings');
      selectOpeningById(btn.dataset.opId);
    });
  });

  document.getElementById('openings-table-card').innerHTML = `
    <h2>Your Most Played Openings</h2>
    <table>
      <thead><tr><th>Opening</th><th>Color</th><th>Games</th><th>W / D / L</th><th>Win %</th><th>Opening ACPL</th></tr></thead>
      <tbody>
        ${report.openings
          .map(
            (o) => `<tr>
            <td>${o.name} <span class="muted">(${o.eco})</span></td>
            <td>${o.color}</td>
            <td>${o.games}</td>
            <td>${o.wins} / ${o.draws} / ${o.losses}</td>
            <td>${o.winRate}%</td>
            <td>${o.avgOpeningCpLoss} cp</td>
          </tr>`
          )
          .join('')}
      </tbody>
    </table>
  `;

  document.getElementById('key-moments-card').innerHTML = `
    <h2>Critical Mistakes &amp; Blunders</h2>
    ${
      report.keyMoments.length === 0
        ? '<p class="muted small">No major blunders (&ge;140 cp) detected!</p>'
        : `<table>
          <thead><tr><th>Move</th><th>Phase</th><th>Played</th><th>Best</th><th>Loss</th><th></th></tr></thead>
          <tbody>
            ${report.keyMoments
              .map(
                (m) => `<tr>
                <td>#${m.moveNumber} vs ${m.opponent} (${m.color})</td>
                <td>${m.phase}</td>
                <td class="mono">${m.playedSan}</td>
                <td class="mono" style="color:var(--accent)">${m.bestSan}</td>
                <td>-${m.cpLoss} cp</td>
                <td><button class="btn load-fen-btn" data-fen="${m.fen}">Inspect</button></td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>`
    }
  `;

  document.querySelectorAll('.load-fen-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      switchTab('play');
      await startNewGame(btn.dataset.fen);
    });
  });
}

document.getElementById('btn-analyze').addEventListener('click', async () => {
  const username = document.getElementById('cc-username').value.trim();
  const timeClass = document.getElementById('cc-timeclass').value;
  const maxGames = Number(document.getElementById('cc-maxgames').value || 20);
  const pgnOverride = document.getElementById('pgn-override').value.trim();

  showAnalyzeStatus('Fetching games and running engine analysis... this may take a few seconds.');
  analyzeResultsEl.classList.add('hidden');
  try {
    const data = await api('/api/chesscom/analyze', {
      username,
      timeClass,
      maxGames,
      pgnOverride,
    });
    showAnalyzeStatus(`Analysis complete for ${data.profile.username} (${data.report.gamesAnalyzed} games).`);
    renderAnalysisReport(data.profile, data.report);
  } catch (err) {
    showAnalyzeStatus(err.message, true);
  }
});

// ---------- TAB 3: OPENINGS & VARIATIONS ----------
const opState = {
  catalog: [],
  filter: 'all',
  currentOpening: null,
  currentVariation: null,
  fens: [START_FEN],
  ucis: [],
  sans: [],
  ply: 0,
  flipped: false,
  selectedSq: null,
  legalMoves: [],
  drillMode: false,
};

const opBoardEl = document.getElementById('opening-board');
const opListEl = document.getElementById('openings-list');
const opTitleEl = document.getElementById('op-title');
const opSummaryEl = document.getElementById('op-summary');
const opIdeaEl = document.getElementById('op-idea');
const opMovesEl = document.getElementById('op-moves');
const opStatusEl = document.getElementById('opening-status');
const drillFeedbackEl = document.getElementById('drill-feedback');
const btnDrillEl = document.getElementById('btn-op-drill');

function renderOpeningSidebar() {
  opListEl.innerHTML = '';
  const items = opState.catalog.filter(
    (o) => opState.filter === 'all' || o.color === opState.filter
  );
  for (const op of items) {
    const group = document.createElement('div');
    group.className = 'op-group';
    group.innerHTML = `<div class="op-group-title"><span>${op.name}</span><span class="badge">${op.color} • ${op.eco}</span></div>`;
    for (const v of op.variations) {
      const btn = document.createElement('button');
      btn.className = `var-btn${
        opState.currentVariation?.id === v.id ? ' active' : ''
      }`;
      btn.textContent = `${v.name} (${v.eco})`;
      btn.addEventListener('click', () => loadOpeningVariation(op, v));
      group.appendChild(btn);
    }
    opListEl.appendChild(group);
  }
}

async function renderOpeningBoard(animateMove = false) {
  const fen = opState.fens[opState.ply] || START_FEN;
  const legalData = await api('/api/engine/legal', { fen });
  opState.legalMoves = legalData.legalMoves;
  const lastUci = opState.ply > 0 ? opState.ucis[opState.ply - 1] : null;
  const moveAnim = lastUci ? { from: lastUci.slice(0, 2), to: lastUci.slice(2, 4) } : null;

  renderBoard(
    opBoardEl,
    {
      fen,
      flipped: opState.flipped,
      selectedSq: opState.selectedSq,
      legalMoves: opState.drillMode ? opState.legalMoves : [],
      lastMove: moveAnim,
      inCheck: legalData.inCheck,
    },
    onOpeningSquareClick,
    animateMove ? moveAnim : null
  );

  opMovesEl.innerHTML = '';
  opState.sans.forEach((san, idx) => {
    if (idx % 2 === 0) {
      const num = document.createElement('span');
      num.className = 'move-num';
      num.textContent = `${Math.floor(idx / 2) + 1}.`;
      opMovesEl.appendChild(num);
    }
    const pill = document.createElement('span');
    pill.className = `move-pill${idx + 1 === opState.ply ? ' active' : ''}`;
    pill.textContent = opState.drillMode && idx >= opState.ply ? '???' : san;
    if (!opState.drillMode) {
      pill.addEventListener('click', () => {
        opState.ply = idx + 1;
        renderOpeningBoard();
      });
    }
    opMovesEl.appendChild(pill);
  });

  if (opState.currentVariation) {
    opStatusEl.textContent = `${opState.currentVariation.name} — Move ${opState.ply}/${opState.sans.length}`;
  }
}

async function loadOpeningVariation(opening, variation) {
  opState.currentOpening = opening;
  opState.currentVariation = variation;
  opState.drillMode = false;
  opState.selectedSq = null;
  drillFeedbackEl.textContent = '';
  btnDrillEl.textContent = 'Start Drill Mode';

  const data = await api('/api/openings/line', {
    openingId: opening.id,
    variationId: variation.id,
  });
  opState.fens = data.fens;
  opState.ucis = data.ucis;
  opState.sans = data.sans;
  opState.ply = data.sans.length;
  opState.flipped = opening.color === 'black';

  opTitleEl.textContent = `${opening.name}: ${variation.name}`;
  opSummaryEl.textContent = opening.summary;
  opIdeaEl.textContent = variation.idea;

  renderOpeningSidebar();
  await renderOpeningBoard();
}

function selectOpeningById(openingId) {
  const op = opState.catalog.find((o) => o.id === openingId);
  if (op && op.variations.length > 0) {
    loadOpeningVariation(op, op.variations[0]);
  }
}

async function advanceOpponentDrillMove() {
  if (!opState.drillMode || opState.ply >= opState.ucis.length) return;
  const userTurn = opState.currentOpening.color === 'white' ? 0 : 1;
  if (opState.ply % 2 !== userTurn) {
    setTimeout(async () => {
      if (!opState.drillMode) return;
      opState.ply++;
      await renderOpeningBoard();
      if (opState.ply >= opState.ucis.length) {
        drillFeedbackEl.textContent = 'Variation Mastered!';
        drillFeedbackEl.style.color = 'var(--accent)';
      }
    }, 350);
  }
}

async function onOpeningSquareClick(alg, piece, targetMoves) {
  if (!opState.drillMode || opState.ply >= opState.ucis.length) return;
  const userTurn = opState.currentOpening.color === 'white' ? 0 : 1;
  if (opState.ply % 2 !== userTurn) return;

  if (targetMoves && targetMoves.length > 0) {
    const expectedUci = opState.ucis[opState.ply];
    const match = targetMoves.find((m) => m.uci === expectedUci);
    if (match) {
      opState.selectedSq = null;
      opState.ply++;
      playMoveSound();
      drillFeedbackEl.textContent = `Correct! (${opState.sans[opState.ply - 1]})`;
      drillFeedbackEl.style.color = 'var(--accent)';
      await renderOpeningBoard();
      if (opState.ply >= opState.ucis.length) {
        drillFeedbackEl.textContent = 'Variation Mastered!';
      } else {
        await advanceOpponentDrillMove();
      }
    } else {
      opState.selectedSq = null;
      drillFeedbackEl.textContent = `Try again! Hint: move ${opState.sans[opState.ply]}`;
      drillFeedbackEl.style.color = 'var(--warn)';
      await renderOpeningBoard();
    }
    return;
  }

  if (piece) {
    const isWhite = piece === piece.toUpperCase();
    const isUserWhite = opState.currentOpening.color === 'white';
    if (isWhite === isUserWhite) {
      opState.selectedSq = opState.selectedSq === alg ? null : alg;
      await renderOpeningBoard();
      return;
    }
  }
  opState.selectedSq = null;
  await renderOpeningBoard();
}

document.querySelectorAll('[data-op-filter]').forEach((chip) => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('[data-op-filter]').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    opState.filter = chip.dataset.opFilter;
    renderOpeningSidebar();
  });
});

document.getElementById('btn-op-start').addEventListener('click', () => {
  opState.drillMode = false;
  opState.ply = 0;
  renderOpeningBoard();
});
document.getElementById('btn-op-prev').addEventListener('click', () => {
  opState.drillMode = false;
  if (opState.ply > 0) opState.ply--;
  renderOpeningBoard();
});
document.getElementById('btn-op-next').addEventListener('click', () => {
  opState.drillMode = false;
  if (opState.ply < opState.sans.length) {
    opState.ply++;
    playMoveSound();
  }
  renderOpeningBoard(true);
});
document.getElementById('btn-op-end').addEventListener('click', () => {
  opState.drillMode = false;
  opState.ply = opState.sans.length;
  renderOpeningBoard();
});
btnDrillEl.addEventListener('click', async () => {
  if (!opState.currentVariation) return;
  opState.drillMode = !opState.drillMode;
  if (opState.drillMode) {
    opState.ply = 0;
    opState.selectedSq = null;
    btnDrillEl.textContent = 'Exit Drill Mode';
    drillFeedbackEl.textContent = 'Your move!';
    drillFeedbackEl.style.color = 'var(--primary)';
    await renderOpeningBoard();
    await advanceOpponentDrillMove();
  } else {
    btnDrillEl.textContent = 'Start Drill Mode';
    drillFeedbackEl.textContent = '';
    await renderOpeningBoard();
  }
});

// ---------- TAB 4: TRAINING PLAN ----------
const planStatusEl = document.getElementById('plan-status');
const planResultsEl = document.getElementById('plan-results');
let ratingManuallyEdited = false;

document.getElementById('plan-current-rating').addEventListener('input', () => {
  ratingManuallyEdited = true;
});

function renderTrainingPlan(plan) {
  planResultsEl.classList.remove('hidden');

  document.getElementById('plan-overview-card').innerHTML = `
    <h2>Training Roadmap</h2>
    <p class="small muted" style="margin-bottom:0.75rem">${plan.summary}</p>
    <div class="stat-row"><span>Current Band</span><strong>${plan.ratingBand}</strong></div>
    <div class="stat-row"><span>Rating Gap</span><strong>+${plan.ratingGap} pts</strong></div>
    <div class="stat-row"><span>Estimated Timeline</span><strong>~${plan.estimatedWeeks} weeks</strong></div>
    <div class="stat-row"><span>Recommended Engine Sparring</span><strong>Depth ${plan.sparringDepth}</strong></div>
  `;

  const a = plan.allocation;
  document.getElementById('plan-allocation-card').innerHTML = `
    <h2>Daily Time Allocation</h2>
    <div class="small">Tactics &amp; Blunder Check (${a.tacticsPct}%)</div>
    <div class="bar-track"><div class="bar-fill" style="width:${a.tacticsPct}%"></div></div>
    <div class="small">Opening Repertoire (${a.openingsPct}%)</div>
    <div class="bar-track"><div class="bar-fill" style="width:${a.openingsPct}%"></div></div>
    <div class="small">Middlegame &amp; Game Review (${a.middlegameReviewPct}%)</div>
    <div class="bar-track"><div class="bar-fill" style="width:${a.middlegameReviewPct}%"></div></div>
    <div class="small">Endgame Technique (${a.endgamePct}%)</div>
    <div class="bar-track"><div class="bar-fill" style="width:${a.endgamePct}%"></div></div>
  `;

  document.getElementById('plan-milestones-card').innerHTML = `
    <h2>Rating Milestones</h2>
    <div class="plan-roadmap">
      ${plan.milestones
        .map(
          (m) => `
        <div class="milestone-card">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.35rem">
            <strong>${m.phase}</strong>
            <span class="badge">${m.ratingRange}</span>
          </div>
          <p class="small muted">${m.focus}</p>
          <p class="small" style="margin-top:0.4rem"><strong>Target ACPL:</strong> ${m.targetAcpl}</p>
        </div>`
        )
        .join('')}
    </div>
  `;

  document.getElementById('plan-drills-card').innerHTML = `
    <h2>Priority Focus Areas</h2>
    <ul style="padding-left:1.1rem; display:flex; flex-direction:column; gap:0.45rem; font-size:0.88rem">
      ${plan.priorityDrills.map((d) => `<li>${d}</li>`).join('')}
    </ul>
    <div class="btn-row" style="margin-top:0.85rem">
      <button id="btn-plan-spar" class="btn primary">Spar Engine (Depth ${plan.sparringDepth})</button>
      <button id="btn-plan-openings" class="btn accent">Practice Recommended Opening</button>
    </div>
  `;

  document.getElementById('btn-plan-spar').addEventListener('click', async () => {
    document.getElementById('engine-depth').value = String(plan.sparringDepth);
    switchTab('play');
    await startNewGame(START_FEN);
  });

  document.getElementById('btn-plan-openings').addEventListener('click', () => {
    switchTab('openings');
    if (plan.recommendedOpeningIds.length > 0) {
      selectOpeningById(plan.recommendedOpeningIds[0]);
    }
  });

  document.getElementById('plan-schedule-card').innerHTML = `
    <h2>7-Day Weekly Routine</h2>
    <div>
      ${plan.weeklySchedule
        .map(
          (d) => `
        <div class="schedule-day">
          <div style="min-width:130px">
            <strong>${d.day}</strong>
            <div class="small muted">${d.minutes} min</div>
          </div>
          <div style="flex:1">
            <strong>${d.title}</strong>
            <ul style="padding-left:1rem; margin-top:0.2rem; color:var(--muted); font-size:0.84rem">
              ${d.tasks.map((t) => `<li>${t}</li>`).join('')}
            </ul>
          </div>
        </div>`
        )
        .join('')}
    </div>
  `;
}

document.getElementById('btn-generate-plan').addEventListener('click', async () => {
  const username = document.getElementById('plan-username').value.trim();
  const currentRating = Number(document.getElementById('plan-current-rating').value || 1100);
  const targetRating = Number(document.getElementById('plan-target-rating').value || 1500);
  const dailyMinutes = Number(document.getElementById('plan-daily-minutes').value || 45);
  const primaryGoal = document.getElementById('plan-goal').value;

  planStatusEl.textContent = username
    ? `Building your customized plan and checking ${username}'s Chess.com data...`
    : 'Generating your customized training plan...';
  planStatusEl.classList.remove('hidden', 'error');

  try {
    const useCachedReport =
      lastAnalysisReport &&
      (!username || lastAnalysisReport.username.toLowerCase() === username.toLowerCase())
        ? lastAnalysisReport
        : null;

    const data = await api('/api/training-plan', {
      username,
      currentRating,
      targetRating,
      dailyMinutes,
      primaryGoal,
      ratingManuallySet: ratingManuallyEdited,
      report: useCachedReport,
    });

    if (data.profile && !ratingManuallyEdited) {
      const inferred =
        data.profile.ratings?.rapid ||
        data.profile.ratings?.blitz ||
        data.profile.ratings?.bullet;
      if (inferred) {
        document.getElementById('plan-current-rating').value = inferred;
      }
    }

    planStatusEl.textContent = 'Your personalized training plan is ready!';
    renderTrainingPlan(data.plan);
  } catch (err) {
    planStatusEl.textContent = err.message;
    planStatusEl.classList.add('error');
  }
});

// ---------- INIT ----------
async function init() {
  await startNewGame(START_FEN);
  const data = await api('/api/openings');
  opState.catalog = data.openings || [];
  renderOpeningSidebar();
  if (opState.catalog.length > 0) {
    await loadOpeningVariation(opState.catalog[0], opState.catalog[0].variations[0]);
  }
}

init().catch((err) => {
  console.error(err);
});
