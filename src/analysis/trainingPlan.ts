import type { AnalysisReport } from './analyzer.ts';

export interface TrainingPlanInput {
  username?: string;
  currentRating: number;
  targetRating: number;
  dailyMinutes: number;
  primaryGoal:
    | 'rating'
    | 'reduce-blunders'
    | 'opening-repertoire'
    | 'endgame-mastery'
    | 'tactical-vision';
  report?: AnalysisReport | null;
}

export interface TrainingMilestone {
  phase: string;
  ratingRange: string;
  focus: string;
  targetAcpl: string;
}

export interface TimeAllocation {
  tacticsPct: number;
  openingsPct: number;
  middlegameReviewPct: number;
  endgamePct: number;
}

export interface WeeklyDayPlan {
  day: string;
  title: string;
  minutes: number;
  tasks: string[];
}

export interface TrainingPlan {
  summary: string;
  ratingBand: string;
  ratingGap: number;
  estimatedWeeks: number;
  sparringDepth: number;
  allocation: TimeAllocation;
  milestones: TrainingMilestone[];
  weeklySchedule: WeeklyDayPlan[];
  priorityDrills: string[];
  recommendedOpeningIds: string[];
}

function getRatingBand(rating: number): string {
  if (rating < 800) return 'Foundational (< 800)';
  if (rating < 1200) return 'Developing Club (800–1199)';
  if (rating < 1600) return 'Intermediate (1200–1599)';
  if (rating < 2000) return 'Advanced Club (1600–1999)';
  return 'Master Track (2000+)';
}

export function generateTrainingPlan(input: TrainingPlanInput): TrainingPlan {
  const current = Math.max(100, Math.min(3000, Math.round(input.currentRating || 1000)));
  const target = Math.max(current + 50, Math.min(3200, Math.round(input.targetRating || current + 200)));
  const dailyMin = Math.max(15, Math.min(240, Math.round(input.dailyMinutes || 45)));
  const gap = target - current;
  const report = input.report || null;

  // Base allocation by rating band
  let tacticsPct = current < 1200 ? 40 : current < 1600 ? 35 : 30;
  let openingsPct = current < 1200 ? 15 : current < 1600 ? 20 : 25;
  let middlegameReviewPct = 30;
  let endgamePct = 15;

  // Adjust based on primary goal
  if (input.primaryGoal === 'reduce-blunders' || input.primaryGoal === 'tactical-vision') {
    tacticsPct += 10;
    openingsPct = Math.max(10, openingsPct - 5);
    middlegameReviewPct = Math.max(20, middlegameReviewPct - 5);
  } else if (input.primaryGoal === 'opening-repertoire') {
    openingsPct += 12;
    tacticsPct = Math.max(20, tacticsPct - 7);
    endgamePct = Math.max(10, endgamePct - 5);
  } else if (input.primaryGoal === 'endgame-mastery') {
    endgamePct += 15;
    openingsPct = Math.max(10, openingsPct - 10);
    tacticsPct = Math.max(20, tacticsPct - 5);
  }

  // Personalize from Chess.com AnalysisReport if available
  const priorityDrills: string[] = [];
  if (report) {
    if (report.phases.opening.avgCpLoss > 45) {
      openingsPct += 5;
      tacticsPct = Math.max(20, tacticsPct - 5);
      priorityDrills.push(
        `Opening Discipline: Your opening ACPL is ${report.phases.opening.avgCpLoss} cp—drill your top 2 White & Black lines in Drill Mode until move 8.`
      );
    }
    if (report.phases.middlegame.blunders >= 2) {
      tacticsPct += 5;
      middlegameReviewPct = Math.max(20, middlegameReviewPct - 5);
      priorityDrills.push(
        `Blunder Prevention: ${report.phases.middlegame.blunders} middlegame blunders detected. Use the 3-second Checks/Captures/Threats scan before every move.`
      );
    }
    if (report.phases.endgame.avgCpLoss > 50 || report.endgameConversion.droppedOrLost > 0) {
      endgamePct += 5;
      middlegameReviewPct = Math.max(20, middlegameReviewPct - 5);
      priorityDrills.push(
        `Endgame Conversion: Endgame ACPL is ${report.phases.endgame.avgCpLoss} cp—practice King+Pawn opposition and Rook-behind-passed-pawn endgames.`
      );
    }
  }

  // Normalize to 100%
  const sum = tacticsPct + openingsPct + middlegameReviewPct + endgamePct;
  tacticsPct = Math.round((tacticsPct / sum) * 100);
  openingsPct = Math.round((openingsPct / sum) * 100);
  endgamePct = Math.round((endgamePct / sum) * 100);
  middlegameReviewPct = 100 - tacticsPct - openingsPct - endgamePct;

  // Estimate weeks based on gap & daily minutes
  const weeklyHours = (dailyMin * 7) / 60;
  const estimatedWeeks = Math.max(
    4,
    Math.min(52, Math.round((gap / 25) * (5 / Math.max(2, weeklyHours))))
  );

  const sparringDepth = current < 1000 ? 2 : current < 1400 ? 3 : current < 1800 ? 4 : 5;

  const step1 = Math.round(current + gap * 0.35);
  const step2 = Math.round(current + gap * 0.7);
  const milestones: TrainingMilestone[] = [
    {
      phase: 'Phase 1: Foundation & Blunder Cut',
      ratingRange: `${current} → ${step1}`,
      focus:
        current < 1200
          ? 'Eliminate 1-move hanging pieces, master basic forks/pins, and castle within 10 moves.'
          : 'Cut middlegame tactical blunders by 50% and standardize your main responses to 1.e4 and 1.d4.',
      targetAcpl: current < 1200 ? '< 65 cp' : '< 45 cp',
    },
    {
      phase: 'Phase 2: Repertoire & Calculation',
      ratingRange: `${step1} → ${step2}`,
      focus:
        'Deepen 2–3 core opening variations to move 10–12 and practice 3-ply candidate move calculation.',
      targetAcpl: current < 1400 ? '< 48 cp' : '< 32 cp',
    },
    {
      phase: 'Phase 3: Peak Conversion',
      ratingRange: `${step2} → ${target}`,
      focus:
        'Convert winning endgames cleanly, defend slightly worse positions, and review every loss with the engine.',
      targetAcpl: current < 1600 ? '< 35 cp' : '< 25 cp',
    },
  ];

  if (priorityDrills.length === 0) {
    priorityDrills.push(
      `Play Rapid games (10+0 or 15+10) instead of Blitz so you have time for blunder checks.`,
      `Spar against Grandmaster Lab Engine at Depth ${sparringDepth} and review every move with >120 cp loss.`,
      `Master at least 1 White system and 2 Black defenses (vs 1.e4 & 1.d4) in the Openings & Variations tab.`
    );
  }

  const tacMin = Math.max(5, Math.round((dailyMin * tacticsPct) / 100));
  const opMin = Math.max(5, Math.round((dailyMin * openingsPct) / 100));
  const endMin = Math.max(5, Math.round((dailyMin * endgamePct) / 100));
  const playMin = Math.max(10, dailyMin - tacMin);

  const weeklySchedule: WeeklyDayPlan[] = [
    {
      day: 'Monday',
      title: 'Tactical Vision & Blunder Check',
      minutes: dailyMin,
      tasks: [
        `${tacMin} min: Solve forks, pins, and back-rank tactics.`,
        `${dailyMin - tacMin} min: Play 1 slow game vs Engine (Depth ${sparringDepth}) focusing on zero hanging pieces.`,
      ],
    },
    {
      day: 'Tuesday',
      title: 'Opening Repertoire Drill',
      minutes: dailyMin,
      tasks: [
        `${opMin} min: Use Openings & Variations Drill Mode on your White & Black lines.`,
        `${dailyMin - opMin} min: Play 1–2 Rapid games testing those exact openings.`,
      ],
    },
    {
      day: 'Wednesday',
      title: 'Game Analysis & Mistake Review',
      minutes: dailyMin,
      tasks: [
        `${dailyMin} min: Run Chess.com Coach on your latest games and inspect every Key Moment on the board.`,
      ],
    },
    {
      day: 'Thursday',
      title: 'Middlegame Plans & Calculation',
      minutes: dailyMin,
      tasks: [
        `${tacMin} min: Calculation drills (find 2 candidate moves and check opponent replies).`,
        `${playMin} min: Spar from a sharp middlegame position vs Engine.`,
      ],
    },
    {
      day: 'Friday',
      title: 'Endgame Technique',
      minutes: dailyMin,
      tasks: [
        `${endMin} min: Practice King & Pawn opposition and Rook endgames.`,
        `${dailyMin - endMin} min: Play 1 Rapid game aiming to trade into a favorable endgame.`,
      ],
    },
    {
      day: 'Saturday',
      title: 'Tournament / Rapid Session',
      minutes: Math.round(dailyMin * 1.25),
      tasks: [
        `Play 2–3 focused Rapid games (10+0 or 15+10) with full pre-move blunder checks.`,
        `Log your toughest game into Chess.com Coach.`,
      ],
    },
    {
      day: 'Sunday',
      title: 'Light Review & Repertoire Polish',
      minutes: Math.max(15, Math.round(dailyMin * 0.75)),
      tasks: [
        `Review 1–2 new opening variations in Drill Mode and rest your calculation.`,
      ],
    },
  ];

  const recommendedOpeningIds = report?.recommendedOpenings.map((o) => o.openingId) || [
    'italian-game',
    'caro-kann',
    'queens-gambit',
  ];

  const userLabel = report?.username || input.username || 'Your';
  const summary =
    `${userLabel === 'Your' ? 'Your' : `${userLabel}'s`} personalized ${estimatedWeeks}-week roadmap from ${current} to ${target} (${dailyMin} min/day). ` +
    (report
      ? `Calibrated from ${report.gamesAnalyzed} analyzed games (${report.style.archetype}, ${report.overallAcpl} overall ACPL).`
      : `Tip: Run Chess.com Coach first to calibrate this plan with your live game data!`);

  return {
    summary,
    ratingBand: getRatingBand(current),
    ratingGap: gap,
    estimatedWeeks,
    sparringDepth,
    allocation: {
      tacticsPct,
      openingsPct,
      middlegameReviewPct,
      endgamePct,
    },
    milestones,
    weeklySchedule,
    priorityDrills,
    recommendedOpeningIds,
  };
}
