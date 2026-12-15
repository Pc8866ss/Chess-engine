import { Board } from '../engine/board.ts';
import { moveToSan, parseSanMove } from '../engine/movegen.ts';
import { SearchEngine } from '../engine/search.ts';
import {
  Color,
  type ColorType,
  Piece,
  PieceType,
  moveCaptured,
  pieceType,
} from '../engine/types.ts';
import type { FetchedGame } from './chesscom.ts';

export type GamePhase = 'opening' | 'middlegame' | 'endgame';

export interface PhaseStats {
  moves: number;
  avgCpLoss: number;
  inaccuracies: number;
  mistakes: number;
  blunders: number;
  bestMoveRate: number;
}

export interface OpeningStat {
  name: string;
  eco: string;
  color: 'white' | 'black';
  games: number;
  wins: number;
  draws: number;
  losses: number;
  winRate: number;
  avgOpeningCpLoss: number;
}

export interface KeyMoment {
  gameUrl: string;
  opponent: string;
  color: 'white' | 'black';
  moveNumber: number;
  phase: GamePhase;
  fen: string;
  playedSan: string;
  bestSan: string;
  cpLoss: number;
  severity: 'mistake' | 'blunder';
}

export interface StyleProfile {
  archetype: string;
  description: string;
  scores: {
    tacticalSharpness: number;
    positionalSolidity: number;
    openingDiscipline: number;
    endgameResilience: number;
  };
}

export interface TacticRecommendation {
  title: string;
  priority: 'High' | 'Medium';
  reason: string;
  drillFocus: string;
}

export interface OpeningRecommendation {
  openingId: string;
  name: string;
  color: 'white' | 'black';
  eco: string;
  reason: string;
}

export interface AnalysisReport {
  username: string;
  gamesAnalyzed: number;
  record: { wins: number; draws: number; losses: number; winRate: number };
  overallAcpl: number;
  phases: Record<GamePhase, PhaseStats>;
  endgameConversion: {
    enteredAhead: number;
    convertedWins: number;
    droppedOrLost: number;
  };
  openings: OpeningStat[];
  style: StyleProfile;
  commentary: {
    opening: string;
    middlegame: string;
    endgame: string;
  };
  recommendedTactics: TacticRecommendation[];
  recommendedOpenings: OpeningRecommendation[];
  keyMoments: KeyMoment[];
}

const NON_PAWN_VALUES = [0, 0, 3, 3, 5, 9, 0];

function countNonPawnMaterial(board: Board): number {
  let total = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = board.squares[sq];
    if (p !== Piece.EMPTY) {
      total += NON_PAWN_VALUES[pieceType(p)];
    }
  }
  return total;
}

function classifyPhase(board: Board, ply: number): GamePhase {
  const mat = countNonPawnMaterial(board);
  if (mat <= 22) return 'endgame';
  if (ply < 18 && mat >= 44) return 'opening';
  return 'middlegame';
}

function extractOpeningName(game: FetchedGame): { name: string; eco: string } {
  const eco = game.pgn.headers.ECO || '—';
  if (game.pgn.headers.Opening) {
    return { name: game.pgn.headers.Opening, eco };
  }
  if (game.eco && game.eco.includes('/openings/')) {
    const slug = game.eco.split('/openings/').pop() || 'Unknown Opening';
    const clean = slug
      .replace(/-\d+\.\.\..*$/, '')
      .replace(/-/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
    return { name: clean, eco };
  }
  return { name: `ECO ${eco}`, eco };
}

function getPlayerOutcome(
  game: FetchedGame,
  playerColor: ColorType
): 'win' | 'draw' | 'loss' {
  const res =
    playerColor === Color.WHITE ? game.whiteResult : game.blackResult;
  if (res === 'win') return 'win';
  if (
    res === 'agreed' ||
    res === 'stalemate' ||
    res === 'repetition' ||
    res === 'insufficient' ||
    res === '50move' ||
    res === 'timevsinsufficient'
  ) {
    return 'draw';
  }
  const pgnRes = game.pgn.headers.Result;
  if (pgnRes === '1/2-1/2') return 'draw';
  if (pgnRes === '1-0') return playerColor === Color.WHITE ? 'win' : 'loss';
  if (pgnRes === '0-1') return playerColor === Color.BLACK ? 'win' : 'loss';
  return 'loss';
}

export function analyzeGames(
  username: string,
  games: FetchedGame[],
  searchDepth: number = 3
): AnalysisReport {
  const engine = new SearchEngine();
  const targetUser = username.trim().toLowerCase();

  let wins = 0;
  let draws = 0;
  let losses = 0;

  const phaseAcc: Record<
    GamePhase,
    {
      moves: number;
      totalCpLoss: number;
      inaccuracies: number;
      mistakes: number;
      blunders: number;
      bestMoves: number;
    }
  > = {
    opening: { moves: 0, totalCpLoss: 0, inaccuracies: 0, mistakes: 0, blunders: 0, bestMoves: 0 },
    middlegame: { moves: 0, totalCpLoss: 0, inaccuracies: 0, mistakes: 0, blunders: 0, bestMoves: 0 },
    endgame: { moves: 0, totalCpLoss: 0, inaccuracies: 0, mistakes: 0, blunders: 0, bestMoves: 0 },
  };

  let capturesPlayed = 0;
  let checksPlayed = 0;
  let totalPlayerMoves = 0;
  let castledGames = 0;
  let enteredEndgameAhead = 0;
  let convertedEndgameWins = 0;
  let droppedEndgame = 0;

  const openingMap = new Map<string, OpeningStat & { cpLossSum: number; cpMoves: number }>();
  const keyMoments: KeyMoment[] = [];

  for (const game of games) {
    const isWhite = game.whiteUsername.toLowerCase() === targetUser;
    const isBlack = game.blackUsername.toLowerCase() === targetUser;
    const playerColor: ColorType = isBlack && !isWhite ? Color.BLACK : Color.WHITE;
    const opponent =
      playerColor === Color.WHITE ? game.blackUsername : game.whiteUsername;

    const outcome = getPlayerOutcome(game, playerColor);
    if (outcome === 'win') wins++;
    else if (outcome === 'draw') draws++;
    else losses++;

    const { name: opName, eco } = extractOpeningName(game);
    const colorKey = playerColor === Color.WHITE ? 'white' : 'black';
    const opKey = `${colorKey}:${opName}`;
    if (!openingMap.has(opKey)) {
      openingMap.set(opKey, {
        name: opName,
        eco,
        color: colorKey,
        games: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        winRate: 0,
        avgOpeningCpLoss: 0,
        cpLossSum: 0,
        cpMoves: 0,
      });
    }
    const opStat = openingMap.get(opKey)!;
    opStat.games++;
    if (outcome === 'win') opStat.wins++;
    else if (outcome === 'draw') opStat.draws++;
    else opStat.losses++;

    const board = new Board();
    let playerCastled = false;
    let checkedEndgameEntry = false;

    const moves = game.pgn.moves;
    for (let ply = 0; ply < moves.length; ply++) {
      const san = moves[ply];
      const move = parseSanMove(board, san);
      if (!move) break;

      const phase = classifyPhase(board, ply);

      if (board.sideToMove === playerColor) {
        totalPlayerMoves++;
        if (moveCaptured(move) !== Piece.EMPTY) capturesPlayed++;
        if (san === 'O-O' || san === 'O-O-O') playerCastled = true;

        // Evaluate from ply >= 4 (skip standard move 1-2 book)
        if (ply >= 4) {
          const fenBefore = board.toFen();
          const beforeSearch = engine.search(board, {
            maxDepth: searchDepth,
            maxTimeMs: 40,
          });
          const bestSan = beforeSearch.bestMoveSan;
          const bestScore = beforeSearch.scoreCp;

          if (phase === 'endgame' && !checkedEndgameEntry) {
            checkedEndgameEntry = true;
            if (bestScore >= 150) {
              enteredEndgameAhead++;
              if (outcome === 'win') convertedEndgameWins++;
              else droppedEndgame++;
            }
          }

          board.makeMove(move);
          if (board.inCheck()) checksPlayed++;

          let cpLoss = 0;
          if (move !== beforeSearch.bestMove) {
            const afterSearch = engine.search(board, {
              maxDepth: Math.max(2, searchDepth - 1),
              maxTimeMs: 30,
            });
            const playedScore = -afterSearch.scoreCp;
            cpLoss = Math.max(0, Math.min(1200, bestScore - playedScore));
          }

          const acc = phaseAcc[phase];
          acc.moves++;
          acc.totalCpLoss += cpLoss;
          if (cpLoss <= 15) acc.bestMoves++;
          else if (cpLoss >= 250) acc.blunders++;
          else if (cpLoss >= 120) acc.mistakes++;
          else if (cpLoss >= 50) acc.inaccuracies++;

          if (phase === 'opening') {
            opStat.cpLossSum += cpLoss;
            opStat.cpMoves++;
          }

          if (cpLoss >= 140 && keyMoments.length < 30) {
            keyMoments.push({
              gameUrl: game.url,
              opponent,
              color: colorKey,
              moveNumber: Math.floor(ply / 2) + 1,
              phase,
              fen: fenBefore,
              playedSan: moveToSan(new Board(fenBefore), move),
              bestSan,
              cpLoss,
              severity: cpLoss >= 250 ? 'blunder' : 'mistake',
            });
          }
        } else {
          board.makeMove(move);
          if (board.inCheck()) checksPlayed++;
        }
      } else {
        board.makeMove(move);
      }
    }

    if (playerCastled) castledGames++;
  }

  const buildPhase = (p: GamePhase): PhaseStats => {
    const a = phaseAcc[p];
    return {
      moves: a.moves,
      avgCpLoss: a.moves > 0 ? Math.round(a.totalCpLoss / a.moves) : 0,
      inaccuracies: a.inaccuracies,
      mistakes: a.mistakes,
      blunders: a.blunders,
      bestMoveRate: a.moves > 0 ? Math.round((a.bestMoves / a.moves) * 100) : 0,
    };
  };

  const phases: Record<GamePhase, PhaseStats> = {
    opening: buildPhase('opening'),
    middlegame: buildPhase('middlegame'),
    endgame: buildPhase('endgame'),
  };

  const totalEvalMoves =
    phaseAcc.opening.moves + phaseAcc.middlegame.moves + phaseAcc.endgame.moves;
  const totalCpLoss =
    phaseAcc.opening.totalCpLoss +
    phaseAcc.middlegame.totalCpLoss +
    phaseAcc.endgame.totalCpLoss;
  const overallAcpl =
    totalEvalMoves > 0 ? Math.round(totalCpLoss / totalEvalMoves) : 0;

  const openings: OpeningStat[] = Array.from(openingMap.values())
    .map((o) => ({
      name: o.name,
      eco: o.eco,
      color: o.color,
      games: o.games,
      wins: o.wins,
      draws: o.draws,
      losses: o.losses,
      winRate: Math.round((o.wins / Math.max(1, o.games)) * 100),
      avgOpeningCpLoss: o.cpMoves > 0 ? Math.round(o.cpLossSum / o.cpMoves) : 0,
    }))
    .sort((a, b) => b.games - a.games)
    .slice(0, 12);

  // Style profiling
  const captureRate = totalPlayerMoves > 0 ? capturesPlayed / totalPlayerMoves : 0.15;
  const checkRate = totalPlayerMoves > 0 ? checksPlayed / totalPlayerMoves : 0.05;
  const tacticalSharpness = Math.min(
    98,
    Math.max(25, Math.round(captureRate * 220 + checkRate * 320))
  );
  const positionalSolidity = Math.min(
    98,
    Math.max(20, Math.round(100 - overallAcpl * 0.75))
  );
  const openingDiscipline = Math.min(
    98,
    Math.max(20, Math.round(100 - phases.opening.avgCpLoss * 0.85))
  );
  const endgameResilience = Math.min(
    98,
    Math.max(
      20,
      Math.round(
        100 -
          phases.endgame.avgCpLoss * 0.65 +
          (enteredEndgameAhead > 0
            ? (convertedEndgameWins / enteredEndgameAhead) * 15
            : 0)
      )
    )
  );

  let archetype = 'Dynamic All-Rounder';
  let description =
    'You balance active piece play with practical decision-making across phases.';
  if (tacticalSharpness >= 68 && phases.middlegame.blunders >= 2) {
    archetype = 'Sharp Tactical Attacker';
    description =
      'You thrive in chaotic, tactical positions with high capture/check rates, though double-checking opponent counterplay will cut down tactical swings.';
  } else if (positionalSolidity >= 65 && tacticalSharpness < 60) {
    archetype = 'Solid Positional Strategist';
    description =
      'You prefer structured, low-error games and steady maneuvering over speculative sacrifices.';
  } else if (endgameResilience >= 70 && endgameResilience > openingDiscipline) {
    archetype = 'Endgame Grinder';
    description =
      'You are most dangerous when pieces come off the board, outplaying opponents in technical endgames.';
  } else if (openingDiscipline >= 72) {
    archetype = 'Prepared Theorist';
    description =
      'You exit the opening cleanly with low centipawn loss and strong early structure.';
  }

  const castlePct = Math.round((castledGames / Math.max(1, games.length)) * 100);

  // Coaching commentary
  const openingComment =
    `Across ${games.length} games, your Opening ACPL is ${phases.opening.avgCpLoss} cp (${phases.opening.bestMoveRate}% top-engine moves, ${phases.opening.blunders} early blunders). ` +
    `You castled in ${castlePct}% of games. ` +
    (phases.opening.avgCpLoss > 45
      ? 'You are conceding too much advantage before move 10—focus on rapid development, central control, and early king safety rather than premature flank attacks.'
      : 'Your opening foundation is solid, consistently reaching playable middlegames without falling into early traps.');

  const middlegameComment =
    `In the Middlegame, your ACPL is ${phases.middlegame.avgCpLoss} cp with ${phases.middlegame.mistakes} mistakes and ${phases.middlegame.blunders} blunders across ${phases.middlegame.moves} evaluated moves. ` +
    (phases.middlegame.blunders > phases.opening.blunders
      ? 'Most of your rating points are won or lost in complex middlegame tactics—pausing for a 3-second blunder check (checks, captures, threats) before moving will yield the biggest Elo jump.'
      : 'Your middlegame calculation is steady; look for proactive pawn breaks and weak-square outposts to press small advantages.');

  const endgameComment =
    phases.endgame.moves === 0
      ? 'Very few of your recent games reached a true endgame—most were decided in tactical middlegames.'
      : `In the Endgame (${phases.endgame.moves} moves), your ACPL is ${phases.endgame.avgCpLoss} cp (${phases.endgame.blunders} blunders). ` +
        (enteredEndgameAhead > 0
          ? `When entering the endgame ahead, you converted ${convertedEndgameWins}/${enteredEndgameAhead} wins. `
          : '') +
        (phases.endgame.avgCpLoss > 55
          ? 'Brushing up on king activity, opposition, and rook-behind-passed-pawn principles will turn draws and losses into clean wins.'
          : 'Your endgame technique is reliable—keep activating your king early once queens leave the board.');

  // Tactics recommendations
  const recommendedTactics: TacticRecommendation[] = [];
  if (phases.middlegame.blunders >= 2 || tacticalSharpness >= 60) {
    recommendedTactics.push({
      title: 'Checks, Captures & Threats (Blunder Check)',
      priority: 'High',
      reason: `Detected ${phases.middlegame.blunders} middlegame blunders (${phases.middlegame.avgCpLoss} ACPL).`,
      drillFocus: 'Double attacks, knight forks, and defending loose pieces before committing.',
    });
  }
  if (castlePct < 70) {
    recommendedTactics.push({
      title: 'King Safety & Back-Rank Awareness',
      priority: 'High',
      reason: `You castled in only ${castlePct}% of analyzed games.`,
      drillFocus: 'Back-rank mates, pins on the e-file/f7-f2, and timely castling.',
    });
  }
  recommendedTactics.push({
    title: 'Pins, Skewers & Discovered Attacks',
    priority: 'Medium',
    reason: 'Essential motifs for converting active piece play in open middlegames.',
    drillFocus: 'Line-up tactics along open files and diagonals.',
  });
  if (phases.endgame.avgCpLoss > 45 || droppedEndgame > 0) {
    recommendedTactics.push({
      title: 'Endgame Opposition & Lucena/Philidor',
      priority: 'High',
      reason: `Endgame ACPL is ${phases.endgame.avgCpLoss} cp with ${droppedEndgame} unconverted winning endgames.`,
      drillFocus: 'King + Pawn opposition, passed pawn races, and Rook endgame activity.',
    });
  }

  // Opening recommendations based on style
  const recommendedOpenings: OpeningRecommendation[] = [];
  if (tacticalSharpness >= 62) {
    recommendedOpenings.push(
      {
        openingId: 'italian-game',
        name: 'Italian Game (Giuoco Piano / Fried Liver)',
        color: 'white',
        eco: 'C50',
        reason: 'Matches your tactical appetite with rapid piece development and direct pressure on f7.',
      },
      {
        openingId: 'sicilian-najdorf',
        name: 'Sicilian Defense (Najdorf / Dragon)',
        color: 'black',
        eco: 'B90',
        reason: 'Creates asymmetrical, sharp counterattacking positions against 1.e4.',
      }
    );
  } else {
    recommendedOpenings.push(
      {
        openingId: 'london-system',
        name: 'London System',
        color: 'white',
        eco: 'D02',
        reason: 'Fits a solid positional style with low-theory, harmonious piece placement.',
      },
      {
        openingId: 'caro-kann',
        name: 'Caro-Kann Defense',
        color: 'black',
        eco: 'B10',
        reason: 'Gives you a rock-solid pawn structure and strong endgame prospects against 1.e4.',
      }
    );
  }
  recommendedOpenings.push({
    openingId: 'queens-gambit',
    name: "Queen's Gambit (1.d4 d5 2.c4)",
    color: 'white',
    eco: 'D06',
    reason: 'Teaches classical central control, minority attacks, and clean middlegame plans.',
  });
  recommendedOpenings.push({
    openingId: 'kings-indian',
    name: "King's Indian Defense (vs 1.d4)",
    color: 'black',
    eco: 'E60',
    reason: 'Offers dynamic kingside attacking chances against closed d4 setups.',
  });

  keyMoments.sort((a, b) => b.cpLoss - a.cpLoss);

  return {
    username,
    gamesAnalyzed: games.length,
    record: {
      wins,
      draws,
      losses,
      winRate: Math.round((wins / Math.max(1, games.length)) * 100),
    },
    overallAcpl,
    phases,
    endgameConversion: {
      enteredAhead: enteredEndgameAhead,
      convertedWins: convertedEndgameWins,
      droppedOrLost: droppedEndgame,
    },
    openings,
    style: {
      archetype,
      description,
      scores: {
        tacticalSharpness,
        positionalSolidity,
        openingDiscipline,
        endgameResilience,
      },
    },
    commentary: {
      opening: openingComment,
      middlegame: middlegameComment,
      endgame: endgameComment,
    },
    recommendedTactics,
    recommendedOpenings,
    keyMoments: keyMoments.slice(0, 10),
  };
}
