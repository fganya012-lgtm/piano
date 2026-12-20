export type JudgmentGrade = 'perfect' | 'great' | 'good' | 'miss';
export type PlayMode = 'rhythm' | 'wait' | 'free' | 'auto';
export type ScoreRank = 'S' | 'A' | 'B' | 'C';

export const JUDGMENT_WINDOWS = {
  perfect: 0.095,
  great: 0.185,
  good: 0.28,
} as const;

export const JUDGMENT_POINTS: Record<JudgmentGrade, number> = {
  perfect: 300,
  great: 200,
  good: 100,
  miss: 0,
};

export const JUDGMENT_LABELS: Record<JudgmentGrade, string> = {
  perfect: '完美',
  great: '良好',
  good: '一般',
  miss: '失误',
};

export interface ScoreState {
  score: number;
  combo: number;
  maxCombo: number;
  perfect: number;
  great: number;
  good: number;
  miss: number;
  totalNotes: number;
  judgedCount: number;
  lastJudgment: JudgmentGrade | null;
  lastJudgmentSeq: number;
}

export interface SongResultSnapshot {
  songId: string;
  songTitle: string;
  score: number;
  bestScore: number;
  accuracy: number;
  rank: ScoreRank;
  maxCombo: number;
  perfect: number;
  great: number;
  good: number;
  miss: number;
  totalNotes: number;
  isDemo?: boolean;
}

export function createInitialScoreState(totalNotes: number): ScoreState {
  return {
    score: 0,
    combo: 0,
    maxCombo: 0,
    perfect: 0,
    great: 0,
    good: 0,
    miss: 0,
    totalNotes,
    judgedCount: 0,
    lastJudgment: null,
    lastJudgmentSeq: 0,
  };
}

export function getComboMultiplier(combo: number): number {
  if (combo >= 30) return 4;
  if (combo >= 20) return 3;
  if (combo >= 10) return 2;
  return 1;
}

/**
 * Evaluates absolute timing delta (in seconds) against judgment windows.
 * Returns null if the note is still outside the catch window.
 */
export function judgeTimingOffset(absOffsetSec: number): JudgmentGrade | null {
  if (absOffsetSec <= JUDGMENT_WINDOWS.perfect) return 'perfect';
  if (absOffsetSec <= JUDGMENT_WINDOWS.great) return 'great';
  if (absOffsetSec <= JUDGMENT_WINDOWS.good) return 'good';
  return null;
}

export function applyJudgment(state: ScoreState, grade: JudgmentGrade): ScoreState {
  const nextCombo = grade === 'miss' ? 0 : state.combo + 1;
  const multiplier = grade === 'miss' ? 0 : getComboMultiplier(nextCombo);
  const points = JUDGMENT_POINTS[grade] * multiplier;

  return {
    ...state,
    score: state.score + points,
    combo: nextCombo,
    maxCombo: Math.max(state.maxCombo, nextCombo),
    perfect: state.perfect + (grade === 'perfect' ? 1 : 0),
    great: state.great + (grade === 'great' ? 1 : 0),
    good: state.good + (grade === 'good' ? 1 : 0),
    miss: state.miss + (grade === 'miss' ? 1 : 0),
    judgedCount: state.judgedCount + 1,
    lastJudgment: grade,
    lastJudgmentSeq: state.lastJudgmentSeq + 1,
  };
}

export function calculateAccuracy(state: Pick<ScoreState, 'perfect' | 'great' | 'good' | 'miss' | 'judgedCount'>): number {
  if (state.judgedCount <= 0) return 100;
  const weighted = state.perfect * 1.0 + state.great * 0.72 + state.good * 0.4;
  return Math.round((weighted / state.judgedCount) * 1000) / 10;
}

export function calculateRank(accuracy: number): ScoreRank {
  if (accuracy >= 94) return 'S';
  if (accuracy >= 84) return 'A';
  if (accuracy >= 70) return 'B';
  return 'C';
}

export interface RuntimeNote {
  id: number;
  midi: number;
  time: number;
  duration: number;
  velocity: number;
  state: 'pending' | 'hit' | 'missed';
}

/**
 * Finds the closest pending note matching the pressed MIDI key within the hit window.
 * Returns the index in `notes`, or -1 if none qualifies.
 */
export function findClosestHittableNote(
  notes: RuntimeNote[],
  midi: number,
  songTimeSec: number,
  maxWindowSec: number = JUDGMENT_WINDOWS.good,
): number {
  let bestIdx = -1;
  let bestAbs = Infinity;

  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    if (n.state !== 'pending' || n.midi !== midi) continue;
    const abs = Math.abs(n.time - songTimeSec);
    if (abs <= maxWindowSec && abs < bestAbs) {
      bestAbs = abs;
      bestIdx = i;
    }
    // Notes are sorted by time; once we pass songTimeSec + maxWindowSec, stop scanning
    if (n.time > songTimeSec + maxWindowSec) break;
  }

  return bestIdx;
}

/**
 * Marks pending notes that have fallen past the late miss cutoff.
 * Returns the number of newly missed notes.
 */
export function sweepMissedNotes(
  notes: RuntimeNote[],
  songTimeSec: number,
  missAfterSec: number = JUDGMENT_WINDOWS.good,
): number {
  let missed = 0;
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    if (n.state === 'pending' && songTimeSec - n.time > missAfterSec) {
      n.state = 'missed';
      missed++;
    }
  }
  return missed;
}

/**
 * Returns indices of all pending notes whose scheduled time has been reached
 * so auto-play demo mode can trigger them in order without user input.
 */
export function collectAutoPlayNoteIndices(
  notes: RuntimeNote[],
  songTimeSec: number,
): number[] {
  const due: number[] = [];
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    if (n.state === 'pending' && n.time <= songTimeSec) {
      due.push(i);
    } else if (n.time > songTimeSec) {
      break;
    }
  }
  return due;
}

export interface UpcomingChordGroup {
  notes: RuntimeNote[];
  timeUntilSec: number;
  isReady: boolean;
}

/**
 * Groups the earliest pending note together with all simultaneous notes
 * falling within `chordToleranceSec` (e.g. 2-note intervals, triads, 4-note chords).
 */
export function getUpcomingChordGroup(
  notes: RuntimeNote[],
  songTimeSec: number,
  lookaheadSec = 0.9,
  chordToleranceSec = 0.06,
): UpcomingChordGroup | null {
  let firstPending: RuntimeNote | null = null;
  let firstIdx = -1;

  for (let i = 0; i < notes.length; i++) {
    if (notes[i].state === 'pending') {
      firstPending = notes[i];
      firstIdx = i;
      break;
    }
  }

  if (!firstPending) return null;
  const timeUntilSec = firstPending.time - songTimeSec;
  if (timeUntilSec > lookaheadSec) return null;

  const group: RuntimeNote[] = [firstPending];
  for (let i = firstIdx + 1; i < notes.length; i++) {
    const n = notes[i];
    if (n.state !== 'pending') continue;
    if (n.time - firstPending.time <= chordToleranceSec) {
      if (!group.some((existing) => existing.midi === n.midi)) {
        group.push(n);
      }
    } else {
      break;
    }
  }

  group.sort((a, b) => a.midi - b.midi);
  return {
    notes: group,
    timeUntilSec,
    isReady: timeUntilSec <= 0.22,
  };
}

const BEST_SCORE_STORAGE_KEY = 'qinjing_piano_best_scores_v1';
const PLAY_MODE_STORAGE_KEY = 'qinjing_piano_play_mode_v1';
const VALID_PLAY_MODES: readonly PlayMode[] = ['wait', 'rhythm', 'free', 'auto'];

export function isPlayMode(value: unknown): value is PlayMode {
  return typeof value === 'string' && VALID_PLAY_MODES.includes(value as PlayMode);
}

/**
 * Resolves the initial play mode: defaults to 'auto' on a user's first visit
 * (no stored preference), and restores the user's last chosen mode thereafter.
 */
export function resolveInitialPlayMode(storedValue: string | null | undefined): PlayMode {
  return isPlayMode(storedValue) ? storedValue : 'auto';
}

export function loadPreferredPlayMode(): PlayMode {
  try {
    return resolveInitialPlayMode(window.localStorage.getItem(PLAY_MODE_STORAGE_KEY));
  } catch {
    return 'auto';
  }
}

export function savePreferredPlayMode(mode: PlayMode): void {
  try {
    window.localStorage.setItem(PLAY_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors in private mode
  }
}

export function loadBestScores(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(BEST_SCORE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, number>;
    }
  } catch {
    // Ignore storage errors in private mode
  }
  return {};
}

export function saveBestScore(songId: string, score: number): number {
  const map = loadBestScores();
  const prev = map[songId] ?? 0;
  const best = Math.max(prev, score);
  map[songId] = best;
  try {
    window.localStorage.setItem(BEST_SCORE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
  return best;
}
