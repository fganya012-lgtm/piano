import type { KeyboardMode } from './notes';

export interface SongNoteEvent {
  /** Unique index within chart */
  id: number;
  /** Target MIDI note number (standard: 60..83, complex: 48..84) */
  midi: number;
  /** Exact hit time in seconds from start of song */
  time: number;
  /** Note duration in seconds */
  duration: number;
  /** Suggested velocity (0.4..1.0) */
  velocity: number;
}

export interface SongCueEvent {
  /** Time in seconds when this chord/lyric cue becomes active */
  time: number;
  /** Chord symbol for accompaniment / sing-along players */
  chord: string;
  /** Optional sing-along phrase */
  lyric?: string;
  /** Optional compact Roman numeral degree token (e.g. 'I', 'vi', 'IV') */
  degreeShort?: string;
  /** Optional original vocal / breath / humming prompt for play-and-sing practice */
  singHint?: string;
  /** Optional zero-based bar index inside a chord progression loop */
  barIndex?: number;
}

export type SongDifficulty = '入门' | '适中' | '进阶' | '挑战' | '随机';
export type SongCategory = 'kids' | 'classic' | 'random' | 'chord' | 'imported';
export type SongStyle = '独奏' | '弹唱' | '即兴' | '和弦';

export const DIFFICULTY_ORDER: Record<SongDifficulty, number> = {
  '入门': 0,
  '适中': 1,
  '进阶': 2,
  '挑战': 3,
  '随机': 4,
};

export function sortSongsByDifficulty(songs: readonly SongChart[]): SongChart[] {
  return [...songs].sort((a, b) => {
    const d = (DIFFICULTY_ORDER[a.difficulty] ?? 9) - (DIFFICULTY_ORDER[b.difficulty] ?? 9);
    if (d !== 0) return d;
    return a.durationSec - b.durationSec;
  });
}

export function formatSongDuration(durationSec: number): string {
  const total = Math.max(1, Math.round(durationSec));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export interface SongChart {
  id: string;
  title: string;
  composer: string;
  category: SongCategory;
  style: SongStyle;
  difficulty: SongDifficulty;
  bpm: number;
  description: string;
  notes: SongNoteEvent[];
  cues: SongCueEvent[];
  durationSec: number;
  isRandom?: boolean;
  isChordPractice?: boolean;
  isImported?: boolean;
  /** True for extended two-hand concert pieces crafted to shine on the 37-key (C3–C6) keyboard */
  isComplexShowcase?: boolean;
  /** Optional pop song reference label for chord-progression sing-along practice */
  refSongLabel?: string;
  /** Optional ordered progression tokens displayed as a live bar tracker */
  progressionTokens?: string[];
}

interface RawBeat {
  midi: number | number[];
  beat: number;
  len: number;
  vel?: number;
}

interface RawCue {
  beat: number;
  chord: string;
  lyric?: string;
}

function compileSong(
  id: string,
  title: string,
  composer: string,
  category: SongCategory,
  style: SongStyle,
  difficulty: SongDifficulty,
  bpm: number,
  description: string,
  leadInSec: number,
  raw: RawBeat[],
  rawCues: RawCue[] = [],
): SongChart {
  const secPerBeat = 60 / bpm;
  const notes: SongNoteEvent[] = [];
  let nextId = 0;
  let maxEnd = leadInSec;

  for (const item of raw) {
    const midis = Array.isArray(item.midi) ? item.midi : [item.midi];
    const time = Number((leadInSec + item.beat * secPerBeat).toFixed(4));
    const duration = Number((item.len * secPerBeat).toFixed(4));
    const velocity = item.vel ?? 0.82;

    for (const midi of midis) {
      notes.push({ id: nextId++, midi, time, duration, velocity });
    }
    if (time + duration > maxEnd) {
      maxEnd = time + duration;
    }
  }

  notes.sort((a, b) => a.time - b.time || a.midi - b.midi);

  const cues: SongCueEvent[] = rawCues
    .map((c) => ({
      time: Number((leadInSec + c.beat * secPerBeat).toFixed(4)),
      chord: c.chord,
      lyric: c.lyric,
    }))
    .sort((a, b) => a.time - b.time);

  return {
    id,
    title,
    composer,
    category,
    style,
    difficulty,
    bpm,
    description,
    notes,
    cues,
    durationSec: Number((maxEnd + 1.5).toFixed(3)),
  };
}

function compileShowcaseSong(
  id: string,
  title: string,
  composer: string,
  difficulty: SongDifficulty,
  bpm: number,
  description: string,
  leadInSec: number,
  raw: RawBeat[],
  rawCues: RawCue[] = [],
): SongChart {
  const chart = compileSong(
    id,
    title,
    composer,
    'classic',
    '独奏',
    difficulty,
    bpm,
    description,
    leadInSec,
    raw,
    rawCues,
  );
  const finalized = finalizeNotes(chart.notes, leadInSec);
  return {
    ...chart,
    notes: finalized.notes,
    durationSec: finalized.durationSec,
    isComplexShowcase: true,
  };
}

const CHORD_NAME_TO_PC: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
};

function parseChordRootPcFromLabel(label: string): number | null {
  const firstToken = label.split(/[·/\s]+/).find(Boolean);
  if (!firstToken) return null;
  const match = /^([A-G][#b]?)/.exec(firstToken);
  if (!match) return null;
  const pc = CHORD_NAME_TO_PC[match[1]];
  return pc !== undefined ? pc : null;
}

function pcToBassMidi(pc: number): number {
  return 48 + (((pc % 12) + 12) % 12); // Strictly C3..B3 (48..59)
}

function finalizeNotes(notes: SongNoteEvent[], leadInSec: number): {
  notes: SongNoteEvent[];
  durationSec: number;
} {
  const seen = new Set<string>();
  const deduped: SongNoteEvent[] = [];
  for (const n of notes) {
    const midi = Math.max(48, Math.min(84, Math.round(n.midi)));
    const key = `${Math.round(n.time * 1000)}:${midi}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push({ ...n, midi });
  }
  deduped.sort((a, b) => a.time - b.time || a.midi - b.midi);
  let maxEnd = leadInSec;
  for (let i = 0; i < deduped.length; i++) {
    deduped[i].id = i;
    const end = deduped[i].time + deduped[i].duration;
    if (end > maxEnd) maxEnd = end;
  }
  return { notes: deduped, durationSec: Number((maxEnd + 1.5).toFixed(3)) };
}

/**
 * Folds any out-of-range notes into the 24-key standard range (C4–B5, MIDI 60..83)
 * by octave transposition so complex pieces remain cleanly playable in standard mode.
 */
export function foldSongForStandardKeyboard(song: SongChart): SongChart {
  const outOfRange = song.notes.some((n) => n.midi < 60 || n.midi > 83);
  if (!outOfRange) return song;
  const seen = new Set<string>();
  const folded: SongNoteEvent[] = [];
  let maxEnd = 1.5;
  for (const n of song.notes) {
    let midi = n.midi;
    while (midi < 60) midi += 12;
    while (midi > 83) midi -= 12;
    const key = `${Math.round(n.time * 1000)}:${midi}`;
    if (seen.has(key)) continue;
    seen.add(key);
    folded.push({ ...n, midi });
    const end = n.time + n.duration;
    if (end > maxEnd) maxEnd = end;
  }
  folded.sort((a, b) => a.time - b.time || a.midi - b.midi);
  for (let i = 0; i < folded.length; i++) folded[i].id = i;
  return {
    ...song,
    notes: folded,
    durationSec: Number((maxEnd + 1.5).toFixed(3)),
  };
}

/**
 * Expands a standard 24-key (C4–B5) song into a richer two-hand 37-key (C3–C6)
 * grand piano arrangement with genuine bass-octave roots/fifths in C3–B3 (48..59)
 * and sparkling high-octave cadence resolution up to C6 (84).
 */
export function expandSongForComplexKeyboard(song: SongChart): SongChart {
  // Showcase pieces are already hand-arranged specifically for 37 keys
  if (song.isComplexShowcase || song.notes.some((n) => n.midi < 60)) {
    return song;
  }
  if (song.notes.length === 0) return song;

  const secPerBeat = 60 / Math.max(40, song.bpm);
  const firstTime = song.notes[0].time;
  const isClassic = song.category === 'classic';
  const expanded: SongNoteEvent[] = [];

  // Group simultaneous notes by rounded timestamp (~40ms bucket)
  const groups: Array<{ time: number; notes: SongNoteEvent[] }> = [];
  for (const n of song.notes) {
    const last = groups[groups.length - 1];
    if (last && Math.abs(n.time - last.time) <= 0.04) {
      last.notes.push(n);
    } else {
      groups.push({ time: n.time, notes: [n] });
    }
  }

  let lastBassBeatBucket = -999;

  for (let gIdx = 0; gIdx < groups.length; gIdx++) {
    const group = groups[gIdx];
    const sorted = [...group.notes].sort((a, b) => a.midi - b.midi);
    const minNote = sorted[0];
    const maxNote = sorted[sorted.length - 1];
    const isFinalGroup = gIdx === groups.length - 1;
    const beatIndex = Math.round((group.time - firstTime) / secPerBeat);
    const bassBeatBucket = Math.floor((group.time - firstTime) / (secPerBeat * 2));

    // Determine musical bass root from active chord cue or lowest harmony note
    const activeCue = getActiveSongCue(song.cues, group.time);
    const cuePc = activeCue ? parseChordRootPcFromLabel(activeCue.chord) : null;

    if (isFinalGroup && sorted.length >= 2) {
      // Rich closing cadence: deep bass root in C3–B3 + full original chord + C6 sparkle when C root
      const rootPc = cuePc ?? minNote.midi % 12;
      const bassMidi = pcToBassMidi(rootPc);
      expanded.push({
        id: 0,
        midi: bassMidi,
        time: group.time,
        duration: Math.max(minNote.duration, secPerBeat * 2.4),
        velocity: Math.min(0.95, minNote.velocity * 0.92),
      });
      for (const n of sorted) {
        expanded.push({ ...n });
      }
      const sparkleTop = maxNote.midi + 12;
      if (sparkleTop <= 84 && rootPc === 0 && maxNote.midi >= 72) {
        expanded.push({
          id: 0,
          midi: sparkleTop,
          time: group.time,
          duration: Math.max(maxNote.duration, secPerBeat * 2.4),
          velocity: Math.min(0.92, maxNote.velocity * 0.88),
        });
      }
      continue;
    }

    // Move true left-hand anchor note down an octave into C3–B3 when separated from melody
    const hasLeftHandAnchor = sorted.length >= 2 && maxNote.midi - minNote.midi >= 4 && minNote.midi <= 71;
    if (hasLeftHandAnchor) {
      const bassMidi = minNote.midi - 12;
      if (bassMidi >= 48 && bassMidi <= 59) {
        expanded.push({
          ...minNote,
          midi: bassMidi,
          duration: Math.max(minNote.duration, secPerBeat * (isClassic ? 1.2 : 1.0)),
          velocity: Math.max(0.58, minNote.velocity * 0.82),
        });
        // Keep mid-octave root resonance for classical climax chords
        if (sorted.length >= 3 || (isClassic && beatIndex % 4 === 0)) {
          const fifthMidi = bassMidi + 7;
          if (fifthMidi < maxNote.midi - 3 && fifthMidi >= 52 && fifthMidi <= 67) {
            expanded.push({
              id: 0,
              midi: fifthMidi,
              time: group.time,
              duration: Math.max(minNote.duration, secPerBeat * 0.9),
              velocity: 0.62,
            });
          }
        }
        for (let k = 1; k < sorted.length; k++) {
          expanded.push({ ...sorted[k] });
        }
        lastBassBeatBucket = bassBeatBucket;
        continue;
      }
    }

    // Preserve all original notes untouched
    for (const n of sorted) {
      expanded.push({ ...n });
    }

    // Weave a tasteful left-hand bass root in C3–B3 every 2 beats when missing
    if (bassBeatBucket !== lastBassBeatBucket && (beatIndex % 2 === 0 || gIdx === 0)) {
      const fallbackPc = minNote.midi % 12;
      const bassMidi = pcToBassMidi(cuePc ?? fallbackPc);
      if (bassMidi <= minNote.midi - 5) {
        expanded.push({
          id: 0,
          midi: bassMidi,
          time: group.time,
          duration: Number((secPerBeat * 1.45).toFixed(4)),
          velocity: isClassic ? 0.68 : 0.64,
        });
        lastBassBeatBucket = bassBeatBucket;
      }
    }
  }

  const { notes, durationSec } = finalizeNotes(expanded, firstTime);
  return {
    ...song,
    notes,
    durationSec,
    description: `${song.description} · 37键双手低音扩展版`,
  };
}

// Helper for finding active cue at songTimeSec (pure, used by engine/UI)
export function getActiveSongCue(cues: SongCueEvent[], songTimeSec: number): SongCueEvent | null {
  if (!cues || cues.length === 0) return null;
  let active: SongCueEvent | null = null;
  for (let i = 0; i < cues.length; i++) {
    if (cues[i].time <= songTimeSec + 0.12) {
      active = cues[i];
    } else {
      break;
    }
  }
  return active;
}

// --- PUBLIC DOMAIN CHILDREN'S SONGS (儿歌) & TRADITIONAL SING-ALONGS ---

// 1. 两只老虎 (Frère Jacques · 经典公版儿歌)
const TWO_TIGERS_RAW: RawBeat[] = [
  // C5 D5 E5 C5 x2
  { midi: [60, 72], beat: 0, len: 0.85 }, { midi: 74, beat: 1, len: 0.85 },
  { midi: 76, beat: 2, len: 0.85 }, { midi: 72, beat: 3, len: 0.85 },
  { midi: [60, 72], beat: 4, len: 0.85 }, { midi: 74, beat: 5, len: 0.85 },
  { midi: 76, beat: 6, len: 0.85 }, { midi: 72, beat: 7, len: 0.85 },
  // E5 F5 G5 x2
  { midi: [60, 76], beat: 8, len: 0.85 }, { midi: 77, beat: 9, len: 0.85 },
  { midi: [67, 79], beat: 10, len: 1.75 },
  { midi: [60, 76], beat: 12, len: 0.85 }, { midi: 77, beat: 13, len: 0.85 },
  { midi: [67, 79], beat: 14, len: 1.75 },
  // G5 A5 G5 F5 E5 C5 x2
  { midi: 79, beat: 16, len: 0.45 }, { midi: 81, beat: 16.5, len: 0.45 },
  { midi: 79, beat: 17, len: 0.45 }, { midi: 77, beat: 17.5, len: 0.45 },
  { midi: [60, 76], beat: 18, len: 0.85 }, { midi: 72, beat: 19, len: 0.85 },
  { midi: 79, beat: 20, len: 0.45 }, { midi: 81, beat: 20.5, len: 0.45 },
  { midi: 79, beat: 21, len: 0.45 }, { midi: 77, beat: 21.5, len: 0.45 },
  { midi: [60, 76], beat: 22, len: 0.85 }, { midi: 72, beat: 23, len: 0.85 },
  // C5 G4 C5 x2
  { midi: 72, beat: 24, len: 0.85 }, { midi: 67, beat: 25, len: 0.85 },
  { midi: [60, 72], beat: 26, len: 1.75 },
  { midi: 72, beat: 28, len: 0.85 }, { midi: 67, beat: 29, len: 0.85 },
  { midi: [60, 64, 72], beat: 30, len: 2.1, vel: 0.9 },
];

const TWO_TIGERS_CUES: RawCue[] = [
  { beat: 0, chord: 'C', lyric: '两只老虎，两只老虎' },
  { beat: 8, chord: 'C · G', lyric: '跑得快，跑得快' },
  { beat: 16, chord: 'G · C', lyric: '一只没有耳朵，一只没有尾巴' },
  { beat: 24, chord: 'C · G · C', lyric: '真奇怪，真奇怪' },
];

// 2. 小星星变奏曲 (Twinkle Twinkle Little Star · 莫扎特/公版儿歌)
const TWINKLE_RAW: RawBeat[] = [
  { midi: 60, beat: 0, len: 0.9 }, { midi: 60, beat: 1, len: 0.9 },
  { midi: 67, beat: 2, len: 0.9 }, { midi: 67, beat: 3, len: 0.9 },
  { midi: 69, beat: 4, len: 0.9 }, { midi: 69, beat: 5, len: 0.9 },
  { midi: [60, 67], beat: 6, len: 1.8 },
  { midi: 65, beat: 8, len: 0.9 }, { midi: 65, beat: 9, len: 0.9 },
  { midi: 64, beat: 10, len: 0.9 }, { midi: 64, beat: 11, len: 0.9 },
  { midi: 62, beat: 12, len: 0.9 }, { midi: 62, beat: 13, len: 0.9 },
  { midi: [60, 64], beat: 14, len: 1.8 },
  { midi: 67, beat: 16, len: 0.9 }, { midi: 67, beat: 17, len: 0.9 },
  { midi: 65, beat: 18, len: 0.9 }, { midi: 65, beat: 19, len: 0.9 },
  { midi: 64, beat: 20, len: 0.9 }, { midi: 64, beat: 21, len: 0.9 },
  { midi: 62, beat: 22, len: 1.8 },
  { midi: 72, beat: 24, len: 0.9 }, { midi: 72, beat: 25, len: 0.9 },
  { midi: 79, beat: 26, len: 0.9 }, { midi: 79, beat: 27, len: 0.9 },
  { midi: 81, beat: 28, len: 0.9 }, { midi: 81, beat: 29, len: 0.9 },
  { midi: 79, beat: 30, len: 1.8 },
  { midi: 77, beat: 32, len: 0.9 }, { midi: 77, beat: 33, len: 0.9 },
  { midi: 76, beat: 34, len: 0.9 }, { midi: 76, beat: 35, len: 0.9 },
  { midi: 74, beat: 36, len: 0.9 }, { midi: 74, beat: 37, len: 0.9 },
  { midi: [60, 64, 72], beat: 38, len: 2.2, vel: 0.9 },
];

const TWINKLE_CUES: RawCue[] = [
  { beat: 0, chord: 'C · F · C', lyric: '一闪一闪亮晶晶' },
  { beat: 8, chord: 'F · C · G · C', lyric: '满天都是小星星' },
  { beat: 16, chord: 'C · F · C · G', lyric: '挂在天上放光明' },
  { beat: 24, chord: 'C · F · G · C', lyric: '好像许多小眼睛' },
];

// 3. 玛丽有只小羊羔 (Mary Had a Little Lamb · 经典公版儿歌)
const MARY_LAMB_RAW: RawBeat[] = [
  { midi: [60, 64], beat: 0, len: 0.85 }, { midi: 62, beat: 1, len: 0.85 },
  { midi: 60, beat: 2, len: 0.85 }, { midi: 62, beat: 3, len: 0.85 },
  { midi: [60, 64], beat: 4, len: 0.85 }, { midi: 64, beat: 5, len: 0.85 },
  { midi: 64, beat: 6, len: 1.7 },
  { midi: [62, 67], beat: 8, len: 0.85 }, { midi: 62, beat: 9, len: 0.85 },
  { midi: 62, beat: 10, len: 1.7 },
  { midi: [60, 64], beat: 12, len: 0.85 }, { midi: 67, beat: 13, len: 0.85 },
  { midi: 67, beat: 14, len: 1.7 },
  // Second phrase
  { midi: [60, 76], beat: 16, len: 0.85 }, { midi: 74, beat: 17, len: 0.85 },
  { midi: 72, beat: 18, len: 0.85 }, { midi: 74, beat: 19, len: 0.85 },
  { midi: [60, 76], beat: 20, len: 0.85 }, { midi: 76, beat: 21, len: 0.85 },
  { midi: 76, beat: 22, len: 0.85 }, { midi: 76, beat: 23, len: 0.85 },
  { midi: [67, 74], beat: 24, len: 0.85 }, { midi: 74, beat: 25, len: 0.85 },
  { midi: 76, beat: 26, len: 0.85 }, { midi: 74, beat: 27, len: 0.85 },
  { midi: [60, 64, 72], beat: 28, len: 2.2, vel: 0.9 },
];

const MARY_LAMB_CUES: RawCue[] = [
  { beat: 0, chord: 'C', lyric: '玛丽有只小羊羔，小羊羔' },
  { beat: 8, chord: 'G · C', lyric: '雪白羊毛软绵绵' },
  { beat: 16, chord: 'C · G · C', lyric: '高音区明亮重奏，欢快收尾' },
];

// 4. 铃儿响叮当 (Jingle Bells · James Lord Pierpont 1857 公版经典)
const JINGLE_BELLS_RAW: RawBeat[] = [
  // E E E | E E E | E G C D | E
  { midi: [60, 64], beat: 0, len: 0.85 }, { midi: 64, beat: 1, len: 0.85 },
  { midi: 64, beat: 2, len: 1.7 },
  { midi: [60, 64], beat: 4, len: 0.85 }, { midi: 64, beat: 5, len: 0.85 },
  { midi: 64, beat: 6, len: 1.7 },
  { midi: [60, 64], beat: 8, len: 0.85 }, { midi: 67, beat: 9, len: 0.85 },
  { midi: 60, beat: 10, len: 1.2 }, { midi: 62, beat: 11.4, len: 0.45 },
  { midi: [60, 64], beat: 12, len: 2.8 },
  // F F F F | F E E E | E D D E | D G
  { midi: [65, 69], beat: 16, len: 0.85 }, { midi: 65, beat: 17, len: 0.85 },
  { midi: 65, beat: 18, len: 1.1 }, { midi: 65, beat: 19.2, len: 0.55 },
  { midi: [60, 65], beat: 20, len: 0.85 }, { midi: 64, beat: 21, len: 0.85 },
  { midi: 64, beat: 22, len: 0.45 }, { midi: 64, beat: 22.5, len: 0.45 },
  { midi: 64, beat: 23, len: 0.45 }, { midi: 62, beat: 23.5, len: 0.45 },
  { midi: [62, 67], beat: 24, len: 0.85 }, { midi: 62, beat: 25, len: 0.85 },
  { midi: 64, beat: 26, len: 0.85 }, { midi: [62, 67], beat: 27, len: 1.5 },
  // Ending chorus line
  { midi: [60, 76], beat: 29, len: 0.85 }, { midi: 76, beat: 30, len: 0.85 },
  { midi: 76, beat: 31, len: 1.4 },
  { midi: [65, 79], beat: 33, len: 0.85 }, { midi: 79, beat: 34, len: 0.85 },
  { midi: 77, beat: 35, len: 0.85 }, { midi: 74, beat: 36, len: 0.85 },
  { midi: [60, 64, 72], beat: 37, len: 2.4, vel: 0.94 },
];

const JINGLE_BELLS_CUES: RawCue[] = [
  { beat: 0, chord: 'C', lyric: '叮叮当，叮叮当，铃儿响叮当' },
  { beat: 16, chord: 'F · C · G', lyric: '我们滑雪多快乐，把歌唱' },
  { beat: 29, chord: 'C · G7 · C', lyric: '叮叮当，叮叮当，欢快收尾' },
];

// 4b. 祝你圣诞快乐 (We Wish You a Merry Christmas · 传统公版圣诞歌曲 · C 大调)
const WE_WISH_RAW: RawBeat[] = [
  // Pickup G4
  { midi: 67, beat: 0, len: 0.9 },
  // C5 | C5 D5 C5 B4 | A4 A4 A4
  { midi: [60, 72], beat: 1, len: 0.9 },
  { midi: 72, beat: 2, len: 0.45 }, { midi: 74, beat: 2.5, len: 0.45 },
  { midi: 72, beat: 3, len: 0.45 }, { midi: 71, beat: 3.5, len: 0.45 },
  { midi: [65, 69], beat: 4, len: 0.9 }, { midi: 69, beat: 5, len: 0.9 }, { midi: 69, beat: 6, len: 0.9 },
  // D5 | D5 E5 D5 C5 | B4 G4 G4
  { midi: [62, 74], beat: 7, len: 0.9 },
  { midi: 74, beat: 8, len: 0.45 }, { midi: 76, beat: 8.5, len: 0.45 },
  { midi: 74, beat: 9, len: 0.45 }, { midi: 72, beat: 9.5, len: 0.45 },
  { midi: [67, 71], beat: 10, len: 0.9 }, { midi: 67, beat: 11, len: 0.9 }, { midi: 67, beat: 12, len: 0.9 },
  // E5 | E5 F5 E5 D5 | C5 A4 G4 G4
  { midi: [64, 76], beat: 13, len: 0.9 },
  { midi: 76, beat: 14, len: 0.45 }, { midi: 77, beat: 14.5, len: 0.45 },
  { midi: 76, beat: 15, len: 0.45 }, { midi: 74, beat: 15.5, len: 0.45 },
  { midi: [60, 72], beat: 16, len: 0.9 }, { midi: 69, beat: 17, len: 0.9 },
  { midi: 67, beat: 18, len: 0.45 }, { midi: 67, beat: 18.5, len: 0.45 },
  // A4 D5 B4 | C5 (and pickup G4)
  { midi: [65, 69], beat: 19, len: 0.9 },
  { midi: [62, 74], beat: 20, len: 0.9 },
  { midi: [67, 71], beat: 21, len: 0.9 },
  { midi: [60, 72], beat: 22, len: 1.85 },
  // Bridge: Good tidings we bring, to you and your kin
  { midi: 67, beat: 24, len: 0.9 },
  { midi: [60, 72], beat: 25, len: 0.9 }, { midi: 72, beat: 26, len: 0.9 }, { midi: 72, beat: 27, len: 0.9 },
  { midi: [67, 71], beat: 28, len: 1.75 }, { midi: 71, beat: 30, len: 0.9 },
  { midi: [65, 72], beat: 31, len: 0.9 }, { midi: 71, beat: 32, len: 0.9 }, { midi: 69, beat: 33, len: 0.9 },
  { midi: [60, 67], beat: 34, len: 1.75 }, { midi: 74, beat: 36, len: 0.9 },
  // Good tidings for Christmas and a Happy New Year!
  { midi: [60, 76], beat: 37, len: 0.9 }, { midi: 74, beat: 38, len: 0.9 }, { midi: 72, beat: 39, len: 0.9 },
  { midi: [67, 79], beat: 40, len: 0.9 }, { midi: 67, beat: 41, len: 0.9 },
  { midi: 67, beat: 42, len: 0.45 }, { midi: 67, beat: 42.5, len: 0.45 },
  { midi: [65, 69], beat: 43, len: 0.9 },
  { midi: [62, 74], beat: 44, len: 0.9 },
  { midi: [67, 71], beat: 45, len: 0.9 },
  { midi: [60, 64, 72], beat: 46, len: 2.5, vel: 0.92 },
];

const WE_WISH_CUES: RawCue[] = [
  { beat: 0, chord: 'C · F', lyric: '祝你圣诞快乐，祝你圣诞快乐' },
  { beat: 7, chord: 'Dm · G', lyric: '祝你圣诞快乐' },
  { beat: 13, chord: 'Em · Am · F · G · C', lyric: '并祝你新年快乐' },
  { beat: 24, chord: 'C · G · F · C', lyric: '我们带来好消息，送给你和亲友' },
  { beat: 37, chord: 'C · G · F · G · C', lyric: '圣诞好消息，新年快乐' },
];

// 5. 伦敦大桥垮下来 (London Bridge Is Falling Down · 公版儿歌)
const LONDON_BRIDGE_RAW: RawBeat[] = [
  // G A G F | E F G
  { midi: [60, 67], beat: 0, len: 1.2 }, { midi: 69, beat: 1.35, len: 0.45 },
  { midi: 67, beat: 2, len: 0.85 }, { midi: 65, beat: 3, len: 0.85 },
  { midi: [60, 64], beat: 4, len: 0.85 }, { midi: 65, beat: 5, len: 0.85 },
  { midi: 67, beat: 6, len: 1.7 },
  // D E F | E F G
  { midi: [62, 67], beat: 8, len: 0.85 }, { midi: 64, beat: 9, len: 0.85 },
  { midi: 65, beat: 10, len: 1.7 },
  { midi: [60, 64], beat: 12, len: 0.85 }, { midi: 65, beat: 13, len: 0.85 },
  { midi: 67, beat: 14, len: 1.7 },
  // Repeat G A G F | E F G | D G | E C
  { midi: [60, 67], beat: 16, len: 1.2 }, { midi: 69, beat: 17.35, len: 0.45 },
  { midi: 67, beat: 18, len: 0.85 }, { midi: 65, beat: 19, len: 0.85 },
  { midi: [60, 64], beat: 20, len: 0.85 }, { midi: 65, beat: 21, len: 0.85 },
  { midi: 67, beat: 22, len: 1.7 },
  { midi: [62, 67], beat: 24, len: 1.6 }, { midi: 67, beat: 26, len: 1.6 },
  { midi: 64, beat: 28, len: 0.9 }, { midi: [60, 64, 67], beat: 29, len: 2.2, vel: 0.9 },
];

const LONDON_BRIDGE_CUES: RawCue[] = [
  { beat: 0, chord: 'C', lyric: '伦敦大桥垮下来，垮下来' },
  { beat: 8, chord: 'G · C', lyric: '垮下来，垮下来' },
  { beat: 16, chord: 'C · G · C', lyric: '快用积木重新搭起来' },
];

// 6. 划小船 (Row, Row, Row Your Boat · 经典公版儿歌)
const ROW_BOAT_RAW: RawBeat[] = [
  { midi: [60, 64], beat: 0, len: 1.2 }, { midi: 60, beat: 1.3, len: 1.2 },
  { midi: 60, beat: 2.6, len: 0.85 }, { midi: 62, beat: 3.5, len: 0.45 },
  { midi: [60, 64], beat: 4, len: 1.2 },
  { midi: 64, beat: 5.3, len: 0.85 }, { midi: 62, beat: 6.2, len: 0.45 },
  { midi: 64, beat: 6.7, len: 0.85 }, { midi: 65, beat: 7.6, len: 0.45 },
  { midi: [60, 67], beat: 8.2, len: 2.2 },
  // Merrily merrily merrily merrily
  { midi: 72, beat: 10.6, len: 0.4 }, { midi: 72, beat: 11.05, len: 0.4 }, { midi: 72, beat: 11.5, len: 0.4 },
  { midi: 67, beat: 12, len: 0.4 }, { midi: 67, beat: 12.45, len: 0.4 }, { midi: 67, beat: 12.9, len: 0.4 },
  { midi: 64, beat: 13.4, len: 0.4 }, { midi: 64, beat: 13.85, len: 0.4 }, { midi: 64, beat: 14.3, len: 0.4 },
  { midi: 60, beat: 14.8, len: 0.4 }, { midi: 60, beat: 15.25, len: 0.4 }, { midi: 60, beat: 15.7, len: 0.4 },
  // Life is but a dream
  { midi: [62, 67], beat: 16.2, len: 0.85 }, { midi: 65, beat: 17.1, len: 0.45 },
  { midi: 64, beat: 17.6, len: 0.85 }, { midi: 62, beat: 18.5, len: 0.45 },
  { midi: [60, 64, 72], beat: 19, len: 2.3, vel: 0.9 },
];

const ROW_BOAT_CUES: RawCue[] = [
  { beat: 0, chord: 'C', lyric: '划呀划呀划小船，轻轻顺水流' },
  { beat: 10.6, chord: 'C · G', lyric: '开开心心摇啊摇' },
  { beat: 16.2, chord: 'G7 · C', lyric: '生活就像美梦一场' },
];

// 7. 生日快乐 (Happy Birthday · 经典欢唱曲目)
const BIRTHDAY_SING_RAW: RawBeat[] = [
  { midi: 67, beat: 0, len: 0.65 }, { midi: 67, beat: 0.7, len: 0.3 },
  { midi: [60, 69], beat: 1, len: 0.9 }, { midi: 67, beat: 2, len: 0.9 },
  { midi: [60, 72], beat: 3, len: 0.9 }, { midi: [67, 71], beat: 4, len: 1.6 },
  { midi: 67, beat: 6, len: 0.65 }, { midi: 67, beat: 6.7, len: 0.3 },
  { midi: [67, 69], beat: 7, len: 0.9 }, { midi: 67, beat: 8, len: 0.9 },
  { midi: [62, 74], beat: 9, len: 0.9 }, { midi: [60, 72], beat: 10, len: 1.6 },
  { midi: 67, beat: 12, len: 0.65 }, { midi: 67, beat: 12.7, len: 0.3 },
  { midi: [60, 79], beat: 13, len: 0.9 }, { midi: 76, beat: 14, len: 0.9 },
  { midi: [65, 72], beat: 15, len: 0.9 }, { midi: 71, beat: 16, len: 0.9 },
  { midi: [65, 69], beat: 17, len: 1.4 },
  { midi: 77, beat: 19, len: 0.65 }, { midi: 77, beat: 19.7, len: 0.3 },
  { midi: [60, 76], beat: 20, len: 0.9 }, { midi: 72, beat: 21, len: 0.9 },
  { midi: [67, 74], beat: 22, len: 0.9 }, { midi: [60, 64, 72], beat: 23, len: 2.2, vel: 0.92 },
];

const BIRTHDAY_CUES: RawCue[] = [
  { beat: 0, chord: 'C · G', lyric: '祝你生日快乐' },
  { beat: 6, chord: 'G7 · C', lyric: '祝你生日快乐' },
  { beat: 12, chord: 'C · F', lyric: '祝你永远开心快乐' },
  { beat: 19, chord: 'F · C · G7 · C', lyric: '祝你生日快乐' },
];

// --- PUBLIC DOMAIN CLASSICAL & FOLK MASTERPIECES ---

// 8. 送别 (Dreaming of Home and Mother · 1868 John P. Ordway / 李叔同词 · 公版经典)
const FAREWELL_RAW: RawBeat[] = [
  // 5 3 5 1' | 6 1' 5
  { midi: [60, 67], beat: 0, len: 1.6 }, { midi: 64, beat: 1.7, len: 0.45 },
  { midi: 67, beat: 2.2, len: 0.85 }, { midi: [60, 72], beat: 3.1, len: 1.8 },
  { midi: [65, 69], beat: 5, len: 0.9 }, { midi: 72, beat: 6, len: 0.9 },
  { midi: [60, 67], beat: 7, len: 2.1 },
  // 5 1 2 3 2 1 2
  { midi: 67, beat: 9.2, len: 0.9 }, { midi: 60, beat: 10.2, len: 0.45 },
  { midi: 62, beat: 10.7, len: 0.45 }, { midi: [60, 64], beat: 11.2, len: 0.9 },
  { midi: 62, beat: 12.2, len: 0.9 }, { midi: 60, beat: 13.2, len: 0.9 },
  { midi: [62, 67], beat: 14.2, len: 2.2 },
  // 5 3 5 1' 7 | 6 1' 5
  { midi: [60, 67], beat: 16.6, len: 1.5 }, { midi: 64, beat: 18.2, len: 0.45 },
  { midi: 67, beat: 18.7, len: 0.85 }, { midi: [60, 72], beat: 19.6, len: 1.2 },
  { midi: 71, beat: 20.9, len: 0.45 }, { midi: [65, 69], beat: 21.5, len: 0.9 },
  { midi: 72, beat: 22.5, len: 0.9 }, { midi: [60, 67], beat: 23.5, len: 2.0 },
  // 5 2 3 4 7 1'
  { midi: 67, beat: 25.6, len: 0.9 }, { midi: 62, beat: 26.6, len: 0.45 },
  { midi: 64, beat: 27.1, len: 0.45 }, { midi: [65, 69], beat: 27.6, len: 1.0 },
  { midi: [67, 71], beat: 28.7, len: 1.0 }, { midi: [60, 64, 72], beat: 29.8, len: 2.5, vel: 0.92 },
];

const FAREWELL_CUES: RawCue[] = [
  { beat: 0, chord: 'C · F · C', lyric: '长亭外，古道边，芳草碧连天' },
  { beat: 9.2, chord: 'C · G', lyric: '晚风拂柳笛声残' },
  { beat: 16.6, chord: 'C · F · C', lyric: '夕阳山外山' },
  { beat: 25.6, chord: 'G · F · G · C', lyric: '天之涯，地之角，知交半零落' },
];

// 9. 茉莉花 (Traditional Chinese Folk Song · 经典公版民歌)
const JASMINE_RAW: RawBeat[] = [
  { midi: 64, beat: 0, len: 0.9 }, { midi: 64, beat: 1, len: 0.45 },
  { midi: 67, beat: 1.5, len: 0.45 }, { midi: 69, beat: 2, len: 0.45 },
  { midi: 72, beat: 2.5, len: 0.45 }, { midi: 72, beat: 3, len: 0.45 },
  { midi: 69, beat: 3.5, len: 0.45 }, { midi: [60, 67], beat: 4, len: 1.4 },
  { midi: 67, beat: 5.5, len: 0.45 }, { midi: 69, beat: 6, len: 0.45 },
  { midi: [60, 67], beat: 6.5, len: 1.4 },
  { midi: 64, beat: 8, len: 0.9 }, { midi: 64, beat: 9, len: 0.45 },
  { midi: 67, beat: 9.5, len: 0.45 }, { midi: 69, beat: 10, len: 0.45 },
  { midi: 72, beat: 10.5, len: 0.45 }, { midi: 72, beat: 11, len: 0.45 },
  { midi: 69, beat: 11.5, len: 0.45 }, { midi: [65, 67], beat: 12, len: 1.4 },
  { midi: 67, beat: 13.5, len: 0.45 }, { midi: 69, beat: 14, len: 0.45 },
  { midi: [60, 67], beat: 14.5, len: 1.4 },
  { midi: [67, 79], beat: 16, len: 0.9 }, { midi: 79, beat: 17, len: 0.45 },
  { midi: 81, beat: 17.5, len: 0.45 }, { midi: 79, beat: 18, len: 0.9 },
  { midi: 76, beat: 19, len: 0.9 }, { midi: [60, 74], beat: 20, len: 0.9 },
  { midi: 76, beat: 21, len: 0.45 }, { midi: 79, beat: 21.5, len: 0.45 },
  { midi: [60, 76], beat: 22, len: 1.6 },
  { midi: 74, beat: 24, len: 0.9 }, { midi: 72, beat: 25, len: 0.9 },
  { midi: 69, beat: 26, len: 0.9 }, { midi: 67, beat: 27, len: 0.9 },
  { midi: [60, 64, 72], beat: 28, len: 2.2, vel: 0.9 },
];

const JASMINE_CUES: RawCue[] = [
  { beat: 0, chord: 'C · Am · C', lyric: '好一朵美丽的茉莉花' },
  { beat: 8, chord: 'C · F · C', lyric: '芬芳美丽满枝桠' },
  { beat: 16, chord: 'G · C · F', lyric: '又香又白人人夸' },
  { beat: 24, chord: 'Dm · G · C', lyric: '轻柔收尾余韵' },
];

// 10. 欢乐颂 (Ode to Joy · 贝多芬 · 完整双段加强版)
const ODE_TO_JOY_RAW: RawBeat[] = [
  // Verse 1: A section (single melody + light bass anchors)
  { midi: 64, beat: 0, len: 0.9 }, { midi: 64, beat: 1, len: 0.9 },
  { midi: 65, beat: 2, len: 0.9 }, { midi: 67, beat: 3, len: 0.9 },
  { midi: 67, beat: 4, len: 0.9 }, { midi: 65, beat: 5, len: 0.9 },
  { midi: 64, beat: 6, len: 0.9 }, { midi: 62, beat: 7, len: 0.9 },
  { midi: 60, beat: 8, len: 0.9 }, { midi: 60, beat: 9, len: 0.9 },
  { midi: 62, beat: 10, len: 0.9 }, { midi: 64, beat: 11, len: 0.9 },
  { midi: 64, beat: 12, len: 1.35 }, { midi: 62, beat: 13.5, len: 0.45 },
  { midi: 62, beat: 14, len: 1.8 },
  // A' section with warm accompaniment
  { midi: [60, 64], beat: 16, len: 0.9 }, { midi: 64, beat: 17, len: 0.9 },
  { midi: 65, beat: 18, len: 0.9 }, { midi: [60, 67], beat: 19, len: 0.9 },
  { midi: [67, 71], beat: 20, len: 0.9 }, { midi: 65, beat: 21, len: 0.9 },
  { midi: 64, beat: 22, len: 0.9 }, { midi: 62, beat: 23, len: 0.9 },
  { midi: [60, 67], beat: 24, len: 0.9 }, { midi: 60, beat: 25, len: 0.9 },
  { midi: 62, beat: 26, len: 0.9 }, { midi: 64, beat: 27, len: 0.9 },
  { midi: 62, beat: 28, len: 1.35 }, { midi: 60, beat: 29.5, len: 0.45 },
  { midi: [60, 67], beat: 30, len: 1.8 },
  // B section (bridge: D D E C | D E F E C | D E F E D | C D G)
  { midi: [67, 74], beat: 32, len: 0.9 }, { midi: 74, beat: 33, len: 0.9 },
  { midi: 76, beat: 34, len: 0.9 }, { midi: [60, 72], beat: 35, len: 0.9 },
  { midi: 74, beat: 36, len: 0.9 }, { midi: 76, beat: 37, len: 0.45 }, { midi: 77, beat: 37.5, len: 0.45 },
  { midi: 76, beat: 38, len: 0.9 }, { midi: [60, 72], beat: 39, len: 0.9 },
  { midi: 74, beat: 40, len: 0.9 }, { midi: 76, beat: 41, len: 0.45 }, { midi: 77, beat: 41.5, len: 0.45 },
  { midi: 76, beat: 42, len: 0.9 }, { midi: 74, beat: 43, len: 0.9 },
  { midi: [60, 72], beat: 44, len: 0.9 }, { midi: 74, beat: 45, len: 0.9 },
  { midi: [67, 71], beat: 46, len: 1.8 },
  // Grand finale: high octave with full chord cadence
  { midi: [60, 76], beat: 48, len: 0.9 }, { midi: 76, beat: 49, len: 0.9 },
  { midi: 77, beat: 50, len: 0.9 }, { midi: [60, 79], beat: 51, len: 0.9 },
  { midi: [67, 79], beat: 52, len: 0.9 }, { midi: 77, beat: 53, len: 0.9 },
  { midi: 76, beat: 54, len: 0.9 }, { midi: 74, beat: 55, len: 0.9 },
  { midi: [60, 72], beat: 56, len: 0.9 }, { midi: 72, beat: 57, len: 0.9 },
  { midi: [65, 74], beat: 58, len: 0.9 }, { midi: 76, beat: 59, len: 0.9 },
  { midi: [67, 74], beat: 60, len: 1.35 }, { midi: 72, beat: 61.5, len: 0.45 },
  { midi: [60, 64, 67, 72], beat: 62, len: 2.6, vel: 0.94 },
];

// 11. 致爱丽丝 (Für Elise · 贝多芬 · 完整 A-B-A 抒情段落)
const FUR_ELISE_RAW: RawBeat[] = [
  // A1: iconic motif
  { midi: 76, beat: 0, len: 0.48 }, { midi: 75, beat: 0.5, len: 0.48 },
  { midi: 76, beat: 1, len: 0.48 }, { midi: 75, beat: 1.5, len: 0.48 },
  { midi: 76, beat: 2, len: 0.48 }, { midi: 71, beat: 2.5, len: 0.48 },
  { midi: 74, beat: 3, len: 0.48 }, { midi: 72, beat: 3.5, len: 0.48 },
  { midi: [60, 69], beat: 4, len: 1.35 },
  { midi: 60, beat: 5.5, len: 0.48 }, { midi: 64, beat: 6, len: 0.48 },
  { midi: 69, beat: 6.5, len: 0.48 }, { midi: [64, 71], beat: 7, len: 1.35 },
  { midi: 64, beat: 8.5, len: 0.48 }, { midi: 68, beat: 9, len: 0.48 },
  { midi: 71, beat: 9.5, len: 0.48 }, { midi: [60, 72], beat: 10, len: 1.35 },
  { midi: 64, beat: 11.5, len: 0.48 },
  // A2
  { midi: 76, beat: 12, len: 0.48 }, { midi: 75, beat: 12.5, len: 0.48 },
  { midi: 76, beat: 13, len: 0.48 }, { midi: 75, beat: 13.5, len: 0.48 },
  { midi: 76, beat: 14, len: 0.48 }, { midi: 71, beat: 14.5, len: 0.48 },
  { midi: 74, beat: 15, len: 0.48 }, { midi: 72, beat: 15.5, len: 0.48 },
  { midi: [60, 69], beat: 16, len: 1.35 },
  { midi: 60, beat: 17.5, len: 0.48 }, { midi: 64, beat: 18, len: 0.48 },
  { midi: 69, beat: 18.5, len: 0.48 }, { midi: [64, 71], beat: 19, len: 1.35 },
  { midi: 64, beat: 20.5, len: 0.48 }, { midi: 72, beat: 21, len: 0.48 },
  { midi: 71, beat: 21.5, len: 0.48 }, { midi: [60, 69], beat: 22, len: 1.4 },
  // B1: bright C-major / G-major lyrical section
  { midi: 71, beat: 23.5, len: 0.48 }, { midi: 72, beat: 24, len: 0.48 }, { midi: 74, beat: 24.5, len: 0.48 },
  { midi: [60, 76], beat: 25, len: 1.25 },
  { midi: 67, beat: 26.5, len: 0.48 }, { midi: 77, beat: 27, len: 0.48 }, { midi: 76, beat: 27.5, len: 0.48 },
  { midi: [62, 74], beat: 28, len: 1.25 },
  { midi: 65, beat: 29.5, len: 0.48 }, { midi: 76, beat: 30, len: 0.48 }, { midi: 74, beat: 30.5, len: 0.48 },
  { midi: [60, 72], beat: 31, len: 1.25 },
  { midi: 64, beat: 32.5, len: 0.48 }, { midi: 74, beat: 33, len: 0.48 }, { midi: 72, beat: 33.5, len: 0.48 },
  { midi: [64, 71], beat: 34, len: 1.35 },
  // Echo transition back to A motif
  { midi: 76, beat: 35.5, len: 0.48 }, { midi: 75, beat: 36, len: 0.48 },
  { midi: 76, beat: 36.5, len: 0.48 }, { midi: 71, beat: 37, len: 0.48 },
  { midi: 76, beat: 37.5, len: 0.48 }, { midi: 75, beat: 38, len: 0.48 },
  // A3 reprise
  { midi: 76, beat: 38.5, len: 0.48 }, { midi: 75, beat: 39, len: 0.48 },
  { midi: 76, beat: 39.5, len: 0.48 }, { midi: 71, beat: 40, len: 0.48 },
  { midi: 74, beat: 40.5, len: 0.48 }, { midi: 72, beat: 41, len: 0.48 },
  { midi: [60, 69], beat: 41.5, len: 1.35 },
  { midi: 60, beat: 43, len: 0.48 }, { midi: 64, beat: 43.5, len: 0.48 },
  { midi: 69, beat: 44, len: 0.48 }, { midi: [64, 71], beat: 44.5, len: 1.35 },
  { midi: 64, beat: 46, len: 0.48 }, { midi: 68, beat: 46.5, len: 0.48 },
  { midi: 71, beat: 47, len: 0.48 }, { midi: [60, 72], beat: 47.5, len: 1.35 },
  { midi: 64, beat: 49, len: 0.48 },
  { midi: 76, beat: 49.5, len: 0.48 }, { midi: 75, beat: 50, len: 0.48 },
  { midi: 76, beat: 50.5, len: 0.48 }, { midi: 75, beat: 51, len: 0.48 },
  { midi: 76, beat: 51.5, len: 0.48 }, { midi: 71, beat: 52, len: 0.48 },
  { midi: 74, beat: 52.5, len: 0.48 }, { midi: 72, beat: 53, len: 0.48 },
  { midi: [60, 69], beat: 53.5, len: 1.2 },
  { midi: 60, beat: 54.8, len: 0.48 }, { midi: 64, beat: 55.3, len: 0.48 },
  { midi: 69, beat: 55.8, len: 0.48 }, { midi: [64, 71], beat: 56.3, len: 1.2 },
  { midi: 64, beat: 57.6, len: 0.48 }, { midi: 72, beat: 58.1, len: 0.48 },
  { midi: 71, beat: 58.6, len: 0.48 },
  { midi: [60, 64, 69], beat: 59.2, len: 2.8, vel: 0.92 },
];

// 12. 卡农 (Canon in C · 帕赫贝尔 · 完整三段变奏)
const CANON_RAW: RawBeat[] = [
  // Variation 1: serene half-note chords + bell tones
  { midi: [60, 76], beat: 0, len: 1.8 }, { midi: 79, beat: 1, len: 0.9 },
  { midi: [67, 74], beat: 2, len: 1.8 }, { midi: 79, beat: 3, len: 0.9 },
  { midi: [69, 72], beat: 4, len: 1.8 }, { midi: 76, beat: 5, len: 0.9 },
  { midi: [64, 71], beat: 6, len: 1.8 }, { midi: 76, beat: 7, len: 0.9 },
  { midi: [65, 69], beat: 8, len: 1.8 }, { midi: 72, beat: 9, len: 0.9 },
  { midi: [60, 67], beat: 10, len: 1.8 }, { midi: 72, beat: 11, len: 0.9 },
  { midi: [65, 69], beat: 12, len: 1.8 }, { midi: 77, beat: 13, len: 0.9 },
  { midi: [67, 71], beat: 14, len: 1.8 }, { midi: 79, beat: 15, len: 0.9 },
  // Variation 2: flowing eighth-note broken chords
  { midi: [60, 76], beat: 16, len: 0.5 }, { midi: 72, beat: 16.5, len: 0.5 },
  { midi: 79, beat: 17, len: 0.5 }, { midi: 76, beat: 17.5, len: 0.5 },
  { midi: [67, 74], beat: 18, len: 0.5 }, { midi: 71, beat: 18.5, len: 0.5 },
  { midi: 79, beat: 19, len: 0.5 }, { midi: 74, beat: 19.5, len: 0.5 },
  { midi: [69, 72], beat: 20, len: 0.5 }, { midi: 69, beat: 20.5, len: 0.5 },
  { midi: 76, beat: 21, len: 0.5 }, { midi: 72, beat: 21.5, len: 0.5 },
  { midi: [64, 71], beat: 22, len: 0.5 }, { midi: 67, beat: 22.5, len: 0.5 },
  { midi: 76, beat: 23, len: 0.5 }, { midi: 71, beat: 23.5, len: 0.5 },
  { midi: [65, 69], beat: 24, len: 0.5 }, { midi: 65, beat: 24.5, len: 0.5 },
  { midi: 72, beat: 25, len: 0.5 }, { midi: 69, beat: 25.5, len: 0.5 },
  { midi: [60, 67], beat: 26, len: 0.5 }, { midi: 64, beat: 26.5, len: 0.5 },
  { midi: 72, beat: 27, len: 0.5 }, { midi: 67, beat: 27.5, len: 0.5 },
  { midi: [65, 69], beat: 28, len: 0.5 }, { midi: 72, beat: 28.5, len: 0.5 },
  { midi: 77, beat: 29, len: 0.5 }, { midi: 72, beat: 29.5, len: 0.5 },
  { midi: [67, 71], beat: 30, len: 0.5 }, { midi: 74, beat: 30.5, len: 0.5 },
  { midi: 79, beat: 31, len: 0.5 }, { midi: 74, beat: 31.5, len: 0.5 },
  // Variation 3: soaring scalar melody over bass chords
  { midi: [60, 81], beat: 32, len: 0.45 }, { midi: 79, beat: 32.5, len: 0.45 },
  { midi: 76, beat: 33, len: 0.45 }, { midi: 72, beat: 33.5, len: 0.45 },
  { midi: [67, 79], beat: 34, len: 0.45 }, { midi: 74, beat: 34.5, len: 0.45 },
  { midi: 71, beat: 35, len: 0.45 }, { midi: 74, beat: 35.5, len: 0.45 },
  { midi: [69, 76], beat: 36, len: 0.45 }, { midi: 72, beat: 36.5, len: 0.45 },
  { midi: 69, beat: 37, len: 0.45 }, { midi: 72, beat: 37.5, len: 0.45 },
  { midi: [64, 71], beat: 38, len: 0.45 }, { midi: 76, beat: 38.5, len: 0.45 },
  { midi: 79, beat: 39, len: 0.45 }, { midi: 76, beat: 39.5, len: 0.45 },
  { midi: [65, 81], beat: 40, len: 0.45 }, { midi: 77, beat: 40.5, len: 0.45 },
  { midi: 72, beat: 41, len: 0.45 }, { midi: 77, beat: 41.5, len: 0.45 },
  { midi: [60, 79], beat: 42, len: 0.45 }, { midi: 76, beat: 42.5, len: 0.45 },
  { midi: 72, beat: 43, len: 0.45 }, { midi: 76, beat: 43.5, len: 0.45 },
  { midi: [65, 77], beat: 44, len: 0.45 }, { midi: 74, beat: 44.5, len: 0.45 },
  { midi: 69, beat: 45, len: 0.45 }, { midi: 74, beat: 45.5, len: 0.45 },
  { midi: [67, 79], beat: 46, len: 0.45 }, { midi: 76, beat: 46.5, len: 0.45 },
  { midi: 74, beat: 47, len: 0.45 }, { midi: 71, beat: 47.5, len: 0.45 },
  // Grand descending resolution + full C major chord
  { midi: [60, 76], beat: 48, len: 0.9 }, { midi: [67, 74], beat: 49, len: 0.9 },
  { midi: [69, 72], beat: 50, len: 0.9 }, { midi: [64, 71], beat: 51, len: 0.9 },
  { midi: [65, 69], beat: 52, len: 0.9 }, { midi: [60, 67], beat: 53, len: 0.9 },
  { midi: [65, 69], beat: 54, len: 0.9 }, { midi: [67, 71], beat: 55, len: 0.9 },
  { midi: [60, 64, 67, 72], beat: 56, len: 3.0, vel: 0.95 },
];

// 13. 小步舞曲 (Minuet in G/C · 巴赫 BWV Anh.114 · 完整双声部 A-B 段)
const MINUET_RAW: RawBeat[] = [
  // A section (transposed cleanly to C major, authentic counterpoint)
  { midi: [60, 79], beat: 0, len: 0.9 }, { midi: 72, beat: 1, len: 0.48 }, { midi: 74, beat: 1.5, len: 0.48 },
  { midi: 76, beat: 2, len: 0.48 }, { midi: 77, beat: 2.5, len: 0.48 },
  { midi: [64, 79], beat: 3, len: 0.9 }, { midi: 72, beat: 4, len: 0.9 }, { midi: 72, beat: 5, len: 0.9 },
  { midi: [65, 81], beat: 6, len: 0.9 }, { midi: 77, beat: 7, len: 0.48 }, { midi: 79, beat: 7.5, len: 0.48 },
  { midi: 81, beat: 8, len: 0.48 }, { midi: 83, beat: 8.5, len: 0.48 },
  { midi: [60, 72], beat: 9, len: 0.9 }, { midi: 72, beat: 10, len: 0.9 }, { midi: 72, beat: 11, len: 0.9 },
  { midi: [65, 77], beat: 12, len: 0.9 }, { midi: 76, beat: 13, len: 0.48 }, { midi: 74, beat: 13.5, len: 0.48 },
  { midi: 72, beat: 14, len: 0.48 }, { midi: 71, beat: 14.5, len: 0.48 },
  { midi: [64, 76], beat: 15, len: 0.9 }, { midi: 74, beat: 16, len: 0.48 }, { midi: 72, beat: 16.5, len: 0.48 },
  { midi: 71, beat: 17, len: 0.48 }, { midi: 69, beat: 17.5, len: 0.48 },
  { midi: [62, 74], beat: 18, len: 0.9 }, { midi: 72, beat: 19, len: 0.48 }, { midi: 71, beat: 19.5, len: 0.48 },
  { midi: 69, beat: 20, len: 0.48 }, { midi: 71, beat: 20.5, len: 0.48 },
  { midi: [67, 74], beat: 21, len: 2.5 },
  // B section (lyrical variation)
  { midi: [67, 79], beat: 24, len: 0.9 }, { midi: 77, beat: 25, len: 0.48 }, { midi: 76, beat: 25.5, len: 0.48 },
  { midi: 74, beat: 26, len: 0.9 },
  { midi: [65, 76], beat: 27, len: 0.9 }, { midi: 74, beat: 28, len: 0.48 }, { midi: 72, beat: 28.5, len: 0.48 },
  { midi: 71, beat: 29, len: 0.9 },
  { midi: [64, 72], beat: 30, len: 0.9 }, { midi: 74, beat: 31, len: 0.48 }, { midi: 72, beat: 31.5, len: 0.48 },
  { midi: 71, beat: 32, len: 0.48 }, { midi: 69, beat: 32.5, len: 0.48 },
  { midi: [67, 74], beat: 33, len: 0.9 }, { midi: 72, beat: 34, len: 0.48 }, { midi: 71, beat: 34.5, len: 0.48 },
  { midi: 69, beat: 35, len: 0.9 },
  // Return phrase & crisp cadence
  { midi: [60, 79], beat: 36, len: 0.9 }, { midi: 72, beat: 37, len: 0.48 }, { midi: 74, beat: 37.5, len: 0.48 },
  { midi: 76, beat: 38, len: 0.48 }, { midi: 77, beat: 38.5, len: 0.48 },
  { midi: [64, 79], beat: 39, len: 0.9 }, { midi: 74, beat: 40, len: 0.9 }, { midi: 72, beat: 41, len: 0.9 },
  { midi: [65, 77], beat: 42, len: 0.9 }, { midi: 76, beat: 43, len: 0.48 }, { midi: 74, beat: 43.5, len: 0.48 },
  { midi: [67, 74], beat: 44, len: 0.9 }, { midi: 71, beat: 45, len: 0.9 },
  { midi: [60, 64, 72], beat: 46, len: 2.6, vel: 0.92 },
];

// 14. 月光奏鸣曲 (Moonlight Sonata 1st Mov. · 贝多芬 · 流动三连音分解和弦与旋律)
const MOONLIGHT_RAW: RawBeat[] = (() => {
  // Authentic harmonic progression transposed to A minor inside MIDI 60..83
  const bars: Array<{ arp: [number, number, number]; mel?: Array<{ beatOff: number; midi: number; len: number }> }> = [
    { arp: [60, 64, 69] }, // Am
    { arp: [60, 64, 67] }, // Am/G
    { arp: [62, 65, 69] }, // F/D
    { arp: [62, 65, 68] }, // Dm/Fdim color
    { arp: [60, 64, 69], mel: [{ beatOff: 2.0, midi: 76, len: 0.9 }, { beatOff: 2.7, midi: 76, len: 0.35 }] }, // Theme enters!
    { arp: [60, 64, 67], mel: [{ beatOff: 0, midi: 76, len: 1.9 }, { beatOff: 2.0, midi: 76, len: 0.8 }, { beatOff: 2.7, midi: 76, len: 0.35 }] },
    { arp: [60, 64, 69], mel: [{ beatOff: 0, midi: 76, len: 1.8 }, { beatOff: 2.0, midi: 77, len: 1.0 }] },
    { arp: [62, 65, 69], mel: [{ beatOff: 0, midi: 76, len: 1.8 }, { beatOff: 2.0, midi: 74, len: 1.0 }] },
    { arp: [60, 64, 69], mel: [{ beatOff: 0, midi: 72, len: 1.8 }, { beatOff: 2.0, midi: 74, len: 0.8 }, { beatOff: 2.7, midi: 76, len: 0.35 }] },
    { arp: [64, 68, 71], mel: [{ beatOff: 0, midi: 76, len: 1.8 }, { beatOff: 2.0, midi: 74, len: 1.0 }] }, // E7 color
    { arp: [60, 64, 69], mel: [{ beatOff: 0, midi: 72, len: 2.4 }] },
    { arp: [60, 64, 67], mel: [{ beatOff: 0, midi: 79, len: 1.8 }, { beatOff: 2.0, midi: 79, len: 0.8 }, { beatOff: 2.7, midi: 79, len: 0.35 }] },
    { arp: [60, 64, 69], mel: [{ beatOff: 0, midi: 79, len: 1.5 }, { beatOff: 1.7, midi: 81, len: 1.2 }] },
    { arp: [62, 65, 69], mel: [{ beatOff: 0, midi: 77, len: 1.5 }, { beatOff: 1.7, midi: 76, len: 1.2 }] },
    { arp: [64, 68, 71], mel: [{ beatOff: 0, midi: 74, len: 1.8 }, { beatOff: 2.0, midi: 71, len: 1.0 }] },
    { arp: [60, 64, 69], mel: [{ beatOff: 0, midi: 72, len: 2.8 }] },
  ];

  const out: RawBeat[] = [];
  bars.forEach((bar, bIdx) => {
    const base = bIdx * 3.0;
    // 3 beats x 3 triplet notes? Use flowing 6 eighth notes per bar for clean crisp playability
    const seq = [bar.arp[0], bar.arp[1], bar.arp[2], bar.arp[0], bar.arp[1], bar.arp[2]];
    seq.forEach((m, sIdx) => {
      out.push({ midi: m, beat: Number((base + sIdx * 0.5).toFixed(3)), len: 0.62, vel: sIdx === 0 ? 0.7 : 0.58 });
    });
    if (bar.mel) {
      bar.mel.forEach((mn) => {
        out.push({ midi: mn.midi, beat: Number((base + mn.beatOff).toFixed(3)), len: mn.len, vel: 0.9 });
      });
    }
  });
  // Closing serene A minor chord
  out.push({ midi: [60, 64, 69, 72], beat: bars.length * 3.0, len: 3.2, vel: 0.88 });
  return out;
})();

// 15. 土耳其进行曲 (Turkish March · 莫扎特 K.331 · 挑战级快速动机与和弦)
const TURKISH_MARCH_RAW: RawBeat[] = [
  // A1: B-A-G#-A C!
  { midi: 71, beat: 0, len: 0.35 }, { midi: 69, beat: 0.35, len: 0.35 },
  { midi: 68, beat: 0.7, len: 0.35 }, { midi: 69, beat: 1.05, len: 0.35 },
  { midi: [60, 72], beat: 1.5, len: 0.95 },
  // D-C-B-C E!
  { midi: 74, beat: 2.5, len: 0.35 }, { midi: 72, beat: 2.85, len: 0.35 },
  { midi: 71, beat: 3.2, len: 0.35 }, { midi: 72, beat: 3.55, len: 0.35 },
  { midi: [64, 76], beat: 4.0, len: 0.95 },
  // F-E-D#-E | B-A-G#-A | B-A-G#-A | C-A-C
  { midi: 77, beat: 5.0, len: 0.35 }, { midi: 76, beat: 5.35, len: 0.35 },
  { midi: 75, beat: 5.7, len: 0.35 }, { midi: 76, beat: 6.05, len: 0.35 },
  { midi: 83, beat: 6.45, len: 0.35 }, { midi: 81, beat: 6.8, len: 0.35 },
  { midi: 80, beat: 7.15, len: 0.35 }, { midi: 81, beat: 7.5, len: 0.35 },
  { midi: 83, beat: 7.85, len: 0.35 }, { midi: 81, beat: 8.2, len: 0.35 },
  { midi: 80, beat: 8.55, len: 0.35 }, { midi: 81, beat: 8.9, len: 0.35 },
  { midi: [60, 81], beat: 9.35, len: 0.9 },
  // Descending crisp runs
  { midi: [60, 79], beat: 10.4, len: 0.45 }, { midi: 77, beat: 10.9, len: 0.45 },
  { midi: [64, 76], beat: 11.4, len: 0.45 }, { midi: 74, beat: 11.9, len: 0.45 },
  { midi: [60, 72], beat: 12.4, len: 0.9 },
  { midi: 74, beat: 13.4, len: 0.45 }, { midi: 72, beat: 13.9, len: 0.45 },
  { midi: 71, beat: 14.4, len: 0.45 }, { midi: 69, beat: 14.9, len: 0.45 },
  { midi: [64, 71], beat: 15.4, len: 0.95 },
  // Heroic C-major / A-minor refrain
  { midi: [60, 72, 76], beat: 16.5, len: 0.55 }, { midi: [60, 72, 76], beat: 17.15, len: 0.55 },
  { midi: [62, 74, 77], beat: 17.8, len: 0.55 }, { midi: [64, 76, 79], beat: 18.45, len: 0.55 },
  { midi: 81, beat: 19.1, len: 0.4 }, { midi: 79, beat: 19.55, len: 0.4 },
  { midi: 77, beat: 20.0, len: 0.4 }, { midi: 76, beat: 20.45, len: 0.4 },
  { midi: [60, 74], beat: 20.9, len: 0.85 },
  // A2 reprise faster & bolder
  { midi: 71, beat: 22.0, len: 0.35 }, { midi: 69, beat: 22.35, len: 0.35 },
  { midi: 68, beat: 22.7, len: 0.35 }, { midi: 69, beat: 23.05, len: 0.35 },
  { midi: [60, 72], beat: 23.5, len: 0.85 },
  { midi: 74, beat: 24.45, len: 0.35 }, { midi: 72, beat: 24.8, len: 0.35 },
  { midi: 71, beat: 25.15, len: 0.35 }, { midi: 72, beat: 25.5, len: 0.35 },
  { midi: [64, 76], beat: 25.95, len: 0.85 },
  { midi: 77, beat: 26.9, len: 0.35 }, { midi: 76, beat: 27.25, len: 0.35 },
  { midi: 75, beat: 27.6, len: 0.35 }, { midi: 76, beat: 27.95, len: 0.35 },
  { midi: 83, beat: 28.35, len: 0.35 }, { midi: 81, beat: 28.7, len: 0.35 },
  { midi: 80, beat: 29.05, len: 0.35 }, { midi: 81, beat: 29.4, len: 0.35 },
  // Grand finale chords
  { midi: [60, 76], beat: 29.9, len: 0.5 }, { midi: [64, 79], beat: 30.5, len: 0.5 },
  { midi: [65, 81], beat: 31.1, len: 0.5 }, { midi: [67, 79], beat: 31.7, len: 0.5 },
  { midi: [60, 76], beat: 32.3, len: 0.5 }, { midi: [62, 74], beat: 32.9, len: 0.5 },
  { midi: [64, 72], beat: 33.5, len: 0.5 }, { midi: [67, 71], beat: 34.1, len: 0.5 },
  { midi: [60, 64, 69, 72], beat: 34.7, len: 2.8, vel: 0.96 },
];

// --- 37-KEY COMPLEX CONCERT SHOWCASE PIECES (C3–C6, public-domain classics) ---

// 16. C大调前奏曲 (Bach · BWV 846 · 完整流动琶音版, C3–C6)
const BACH_PRELUDE_C_RAW: RawBeat[] = (() => {
  // Authentic Well-Tempered Clavier Book I chord progression in C major
  const bars: Array<{ chord: [number, number, number, number, number]; label: string }> = [
    { label: 'C', chord: [48, 52, 55, 60, 64] },
    { label: 'Dm7/C', chord: [48, 57, 62, 65, 69] },
    { label: 'G7/B', chord: [55, 59, 62, 65, 71] },
    { label: 'C', chord: [48, 55, 60, 64, 72] },
    { label: 'Am/C', chord: [48, 57, 64, 69, 72] },
    { label: 'D7/C', chord: [48, 57, 62, 66, 74] },
    { label: 'G/B', chord: [55, 59, 62, 67, 74] },
    { label: 'Cmaj7/B', chord: [59, 64, 67, 71, 76] },
    { label: 'Am7', chord: [57, 60, 64, 67, 76] },
    { label: 'D7', chord: [50, 57, 62, 66, 72] },
    { label: 'G', chord: [55, 59, 62, 67, 79] },
    { label: 'C#dim7/G', chord: [55, 61, 64, 67, 73] },
    { label: 'Dm', chord: [50, 57, 62, 65, 74] },
    { label: 'Fm6/D', chord: [50, 56, 60, 65, 72] },
    { label: 'C/G', chord: [55, 60, 64, 67, 76] },
    { label: 'G7sus4', chord: [55, 60, 62, 65, 74] },
    { label: 'G7', chord: [55, 59, 62, 65, 77] },
    { label: 'C', chord: [48, 55, 60, 64, 76] },
  ];

  const out: RawBeat[] = [];
  bars.forEach((bar, bIdx) => {
    const [b0, a, b, c, d] = bar.chord;
    const base = bIdx * 4.0;
    // Iconic BWV 846 broken-chord pattern (8 eighth notes per bar)
    const seq = [b0, a, b, c, d, b, c, d];
    seq.forEach((midi, sIdx) => {
      out.push({
        midi,
        beat: Number((base + sIdx * 0.5).toFixed(3)),
        len: sIdx === 0 ? 1.8 : sIdx === 1 ? 1.4 : 0.65,
        vel: sIdx === 0 ? 0.88 : sIdx === 4 ? 0.82 : 0.68,
      });
    });
  });

  // Grand sweeping final arpeggio from C3 (48) up to C6 (84)
  const finaleBase = bars.length * 4.0;
  const finaleRun = [48, 52, 55, 60, 64, 67, 72, 76, 79, 84];
  finaleRun.forEach((midi, idx) => {
    out.push({
      midi,
      beat: Number((finaleBase + idx * 0.35).toFixed(3)),
      len: 2.8 - idx * 0.08,
      vel: idx === finaleRun.length - 1 ? 0.94 : 0.72 + idx * 0.02,
    });
  });
  out.push({
    midi: [48, 60, 64, 67, 72, 84],
    beat: Number((finaleBase + 4.0).toFixed(3)),
    len: 3.4,
    vel: 0.92,
  });
  return out;
})();

const BACH_PRELUDE_C_CUES: RawCue[] = [
  { beat: 0, chord: 'C · Dm7/C · G7/B · C', lyric: '巴洛克分解琶音 · 左手稳住 C3–G3 低音' },
  { beat: 16, chord: 'Am · D7 · G · Cmaj7', lyric: '色彩转调 · 声部逐渐抬升' },
  { beat: 36, chord: 'D7 · G · C#dim7 · Dm', lyric: '属七半音张力 · 推向高潮' },
  { beat: 56, chord: 'C/G · G7 · C', lyric: '横跨 C3–C6 的宏大琶音收束' },
];

// 17. 裸体歌舞 No.1 (Erik Satie · Gymnopédie No. 1 · C大调/F利底亚抒情版, C3–A5)
const GYMNOPEDIE_RAW: RawBeat[] = (() => {
  const out: RawBeat[] = [];
  const fMaj7 = { bass: 53, chord: [57, 60, 64] }; // F3 | A3-C4-E4
  const cMaj7 = { bass: 48, chord: [55, 59, 64] }; // C3 | G3-B3-E4
  const barAccomp = (barIdx: number, harm: { bass: number; chord: number[] }) => {
    const base = barIdx * 3;
    out.push({ midi: harm.bass, beat: base, len: 2.8, vel: 0.72 });
    out.push({ midi: harm.chord, beat: base + 1, len: 1.85, vel: 0.56 });
  };

  // 4-bar hypnotic introduction
  [fMaj7, cMaj7, fMaj7, cMaj7].forEach((h, i) => barAccomp(i, h));

  // Expressive A section (authentic Satie intervals transposed to C major)
  const melodyBars: Array<{
    harm: { bass: number; chord: number[] };
    mel?: Array<{ off: number; midi: number; len: number }>;
  }> = [
    { harm: fMaj7, mel: [{ off: 1, midi: 76, len: 0.95 }, { off: 2, midi: 79, len: 0.95 }] },
    { harm: cMaj7, mel: [{ off: 0, midi: 77, len: 0.95 }, { off: 1, midi: 76, len: 0.95 }, { off: 2, midi: 71, len: 0.95 }] },
    { harm: fMaj7, mel: [{ off: 0, midi: 69, len: 0.95 }, { off: 1, midi: 71, len: 0.95 }, { off: 2, midi: 72, len: 0.95 }] },
    { harm: cMaj7, mel: [{ off: 0, midi: 67, len: 2.7 }] },
    { harm: fMaj7, mel: [{ off: 0, midi: 69, len: 2.7 }] },
    { harm: cMaj7, mel: [{ off: 0, midi: 67, len: 2.6 }] },
    { harm: { bass: 50, chord: [57, 60, 65] }, mel: [{ off: 0, midi: 74, len: 2.7 }] }, // Dm7
    { harm: { bass: 55, chord: [59, 62, 65] }, mel: [{ off: 0, midi: 76, len: 1.8 }, { off: 2, midi: 74, len: 0.95 }] }, // G7
    // Phrase 2 soaring higher
    { harm: fMaj7, mel: [{ off: 1, midi: 76, len: 0.95 }, { off: 2, midi: 81, len: 0.95 }] },
    { harm: cMaj7, mel: [{ off: 0, midi: 79, len: 0.95 }, { off: 1, midi: 76, len: 0.95 }, { off: 2, midi: 74, len: 0.95 }] },
    { harm: fMaj7, mel: [{ off: 0, midi: 72, len: 0.95 }, { off: 1, midi: 74, len: 0.95 }, { off: 2, midi: 76, len: 0.95 }] },
    { harm: { bass: 57, chord: [60, 64, 67] }, mel: [{ off: 0, midi: 72, len: 2.6 }] }, // Am7
    { harm: { bass: 50, chord: [57, 62, 65] }, mel: [{ off: 0, midi: 77, len: 1.8 }, { off: 2, midi: 76, len: 0.95 }] },
    { harm: { bass: 55, chord: [59, 62, 67] }, mel: [{ off: 0, midi: 74, len: 1.8 }, { off: 2, midi: 71, len: 0.95 }] },
    { harm: { bass: 48, chord: [55, 59, 64, 67] }, mel: [{ off: 0, midi: 72, len: 3.4 }] },
  ];

  melodyBars.forEach((b, idx) => {
    const barNum = idx + 4;
    barAccomp(barNum, b.harm);
    if (b.mel) {
      b.mel.forEach((m) => {
        out.push({ midi: m.midi, beat: barNum * 3 + m.off, len: m.len, vel: 0.86 });
      });
    }
  });
  return out;
})();

const GYMNOPEDIE_CUES: RawCue[] = [
  { beat: 0, chord: 'Fmaj7 · Cmaj7', lyric: '缓慢摇摆的三拍子 · 低音轻触延音踏板' },
  { beat: 12, chord: 'Fmaj7 · Cmaj7 · Dm7 · G7', lyric: '悬浮大七和弦 · 右手如轻声吟唱' },
  { beat: 36, chord: 'Fmaj7 · Am7 · Dm · G7 · Cmaj7', lyric: '渐入高音 A5 · 轻柔淡出' },
];

// 18. 夜曲 Op.9 No.2 (Chopin · C大调抒情音乐会版, C3–C6)
const CHOPIN_NOCTURNE_RAW: RawBeat[] = (() => {
  const out: RawBeat[] = [];
  // Pickup G4
  out.push({ midi: 67, beat: 0, len: 0.58, vel: 0.75 });
  const bars: Array<{
    bass: number;
    ch1: number[];
    ch2?: number[];
    mel: Array<{ off: number; midi: number; len: number; vel?: number }>;
  }> = [
    { bass: 48, ch1: [55, 60, 64], mel: [{ off: 0, midi: 76, len: 1.9 }, { off: 2.0, midi: 74, len: 0.45 }, { off: 2.5, midi: 76, len: 0.45 }] },
    { bass: 55, ch1: [59, 62, 65], mel: [{ off: 0, midi: 74, len: 1.1 }, { off: 1.2, midi: 72, len: 0.7 }, { off: 2.0, midi: 71, len: 0.9 }] },
    { bass: 57, ch1: [60, 64, 67], mel: [{ off: 0, midi: 72, len: 1.8 }, { off: 2.0, midi: 67, len: 0.95 }] },
    { bass: 52, ch1: [59, 62, 67], mel: [{ off: 0, midi: 72, len: 0.9 }, { off: 1.0, midi: 79, len: 1.25 }, { off: 2.4, midi: 77, len: 0.55 }] },
    { bass: 53, ch1: [57, 60, 65], ch2: [57, 60, 64], mel: [{ off: 0, midi: 76, len: 1.4 }, { off: 1.5, midi: 74, len: 0.45 }, { off: 2.0, midi: 72, len: 0.9 }] },
    { bass: 50, ch1: [57, 62, 65], mel: [{ off: 0, midi: 74, len: 1.1 }, { off: 1.2, midi: 76, len: 0.45 }, { off: 1.7, midi: 77, len: 0.45 }, { off: 2.2, midi: 76, len: 0.75 }] },
    { bass: 55, ch1: [59, 62, 65], ch2: [59, 62, 67], mel: [{ off: 0, midi: 74, len: 1.8 }, { off: 2.0, midi: 71, len: 0.95 }] },
    { bass: 48, ch1: [55, 60, 64], mel: [{ off: 0, midi: 72, len: 2.3 }, { off: 2.4, midi: 67, len: 0.55 }] },
    // Expressive B section rising to C6
    { bass: 48, ch1: [55, 60, 64], mel: [{ off: 0, midi: 76, len: 1.1 }, { off: 1.2, midi: 79, len: 0.8 }, { off: 2.1, midi: 81, len: 0.85 }] },
    { bass: 57, ch1: [60, 64, 67], mel: [{ off: 0, midi: 79, len: 1.3 }, { off: 1.4, midi: 76, len: 0.55 }, { off: 2.0, midi: 84, len: 0.95, vel: 0.94 }] },
    { bass: 53, ch1: [57, 60, 65], mel: [{ off: 0, midi: 83, len: 0.5 }, { off: 0.5, midi: 81, len: 0.5 }, { off: 1.0, midi: 79, len: 0.8 }, { off: 2.0, midi: 77, len: 0.9 }] },
    { bass: 55, ch1: [59, 62, 65], mel: [{ off: 0, midi: 76, len: 0.95 }, { off: 1.0, midi: 74, len: 0.95 }, { off: 2.0, midi: 71, len: 0.9 }] },
    { bass: 52, ch1: [59, 62, 68], mel: [{ off: 0, midi: 76, len: 1.1 }, { off: 1.2, midi: 74, len: 0.7 }, { off: 2.0, midi: 72, len: 0.9 }] },
    { bass: 57, ch1: [60, 64, 69], mel: [{ off: 0, midi: 71, len: 0.65 }, { off: 0.7, midi: 72, len: 0.65 }, { off: 1.4, midi: 76, len: 0.65 }, { off: 2.1, midi: 81, len: 0.85 }] },
    { bass: 50, ch1: [57, 62, 65], mel: [{ off: 0, midi: 79, len: 0.9 }, { off: 1.0, midi: 77, len: 0.9 }, { off: 2.0, midi: 74, len: 0.9 }] },
    { bass: 55, ch1: [59, 62, 65], mel: [{ off: 0, midi: 72, len: 0.6 }, { off: 0.65, midi: 74, len: 0.6 }, { off: 1.3, midi: 76, len: 0.6 }, { off: 2.0, midi: 79, len: 0.9 }] },
  ];

  const offset = 1.0;
  bars.forEach((b, i) => {
    const base = offset + i * 3;
    out.push({ midi: b.bass, beat: base, len: 1.45, vel: 0.76 });
    out.push({ midi: b.ch1, beat: base + 1, len: 0.88, vel: 0.56 });
    out.push({ midi: b.ch2 ?? b.ch1, beat: base + 2, len: 0.88, vel: 0.54 });
    b.mel.forEach((m) => {
      out.push({ midi: m.midi, beat: Number((base + m.off).toFixed(3)), len: m.len, vel: m.vel ?? 0.9 });
    });
  });

  // Lush rolled Cmaj9 closing chord spanning C3..C6
  const endBeat = offset + bars.length * 3;
  [48, 55, 64, 71, 74, 84].forEach((midi, idx) => {
    out.push({
      midi,
      beat: Number((endBeat + idx * 0.16).toFixed(3)),
      len: 3.2 - idx * 0.1,
      vel: idx === 5 ? 0.92 : 0.74 + idx * 0.02,
    });
  });
  return out;
})();

const CHOPIN_NOCTURNE_CUES: RawCue[] = [
  { beat: 1, chord: 'C · G7 · Am · E7', lyric: '浪漫三拍子华尔兹伴奏 · 右手歌唱线条' },
  { beat: 13, chord: 'F · Dm7 · G7 · C', lyric: '绵延的属七解决 · 呼吸自然衔接' },
  { beat: 25, chord: 'C · Am7 · F · G7', lyric: '高音推升至 C6 · 华丽落回 Cmaj9' },
];

// 19. 悲怆奏鸣曲 (Beethoven · Op.13 第三乐章主题 · 挑战级 C3–C6 双手协奏版)
const PATHETIQUE_RAW: RawBeat[] = (() => {
  const out: RawBeat[] = [];
  // Iconic A-minor / C-major stormy Rondo theme (transposed cleanly to A minor inside 48..84)
  const alberti = (base: number, seq: [number, number, number, number], count = 2) => {
    for (let rep = 0; rep < count; rep++) {
      seq.forEach((m, i) => {
        out.push({ midi: m, beat: Number((base + rep * 2 + i * 0.5).toFixed(3)), len: 0.48, vel: i === 0 ? 0.74 : 0.6 });
      });
    }
  };

  // Dramatic pickup motif: E5 -> A5 -> B5 -> C6!
  out.push({ midi: 76, beat: 0, len: 0.42, vel: 0.88 });
  out.push({ midi: 81, beat: 0.45, len: 0.42, vel: 0.9 });
  out.push({ midi: 83, beat: 0.9, len: 0.42, vel: 0.92 });
  // Bar 1: Am dramatic octave & motif
  alberti(1.4, [57, 64, 60, 64], 1);
  out.push({ midi: 45 + 12, beat: 1.4, len: 1.2, vel: 0.82 }); // A3
  out.push({ midi: 84, beat: 1.4, len: 0.88, vel: 0.96 }); // C6!
  out.push({ midi: 83, beat: 2.35, len: 0.42, vel: 0.88 });
  out.push({ midi: 81, beat: 2.8, len: 0.42, vel: 0.86 });
  // Bar 2: G#dim / E7 tension
  alberti(3.4, [52, 59, 56, 59], 1);
  out.push({ midi: 80, beat: 3.4, len: 0.45, vel: 0.88 });
  out.push({ midi: 81, beat: 3.9, len: 0.45, vel: 0.9 });
  out.push({ midi: 76, beat: 4.4, len: 0.85, vel: 0.9 });
  // Bar 3: Dm cascading run
  out.push({ midi: [50, 57], beat: 5.4, len: 1.6, vel: 0.8 });
  [77, 76, 74, 72, 71, 69, 71, 72].forEach((m, i) => {
    out.push({ midi: m, beat: Number((5.4 + i * 0.25).toFixed(3)), len: 0.24, vel: 0.86 });
  });
  // Bar 4: E7 thunderous cadence
  out.push({ midi: [52, 56, 59], beat: 7.5, len: 0.9, vel: 0.88 });
  out.push({ midi: 71, beat: 7.5, len: 0.9, vel: 0.9 });
  out.push({ midi: [52, 56, 59], beat: 8.6, len: 0.9, vel: 0.9 });
  out.push({ midi: 76, beat: 8.6, len: 0.9, vel: 0.92 });
  // Bar 5–8: Heroic C major episode (left-hand C3–G3 Alberti)
  alberti(9.8, [48, 55, 52, 55], 1);
  out.push({ midi: [64, 72], beat: 9.8, len: 0.48, vel: 0.86 });
  out.push({ midi: [67, 76], beat: 10.35, len: 0.48, vel: 0.88 });
  out.push({ midi: [72, 79], beat: 10.9, len: 0.88, vel: 0.92 });
  alberti(11.9, [55, 62, 59, 62], 1);
  out.push({ midi: 77, beat: 11.9, len: 0.42, vel: 0.88 });
  out.push({ midi: 76, beat: 12.35, len: 0.42, vel: 0.86 });
  out.push({ midi: 74, beat: 12.8, len: 0.42, vel: 0.86 });
  out.push({ midi: 72, beat: 13.25, len: 0.42, vel: 0.86 });
  // Bar 7: F major swell
  alberti(13.8, [53, 60, 57, 60], 1);
  out.push({ midi: 77, beat: 13.8, len: 0.45, vel: 0.9 });
  out.push({ midi: 81, beat: 14.3, len: 0.45, vel: 0.92 });
  out.push({ midi: 79, beat: 14.8, len: 0.45, vel: 0.9 });
  out.push({ midi: 77, beat: 15.3, len: 0.45, vel: 0.88 });
  // Bar 8: G7 rushing ascending scale to C6
  out.push({ midi: [55, 59], beat: 15.9, len: 1.8, vel: 0.84 });
  [67, 69, 71, 72, 74, 76, 77, 79].forEach((m, i) => {
    out.push({ midi: m, beat: Number((15.9 + i * 0.25).toFixed(3)), len: 0.24, vel: 0.84 + i * 0.015 });
  });
  // Bar 9–12: Stormy reprise with booming low bass & chords
  const repBase = 18.2;
  alberti(repBase, [48, 55, 52, 55], 1);
  out.push({ midi: [72, 76, 84], beat: repBase, len: 0.85, vel: 0.95 });
  out.push({ midi: [71, 74, 79], beat: repBase + 1.0, len: 0.85, vel: 0.92 });
  alberti(repBase + 2.0, [57, 64, 60, 64], 1);
  out.push({ midi: [69, 72, 81], beat: repBase + 2.0, len: 0.85, vel: 0.94 });
  out.push({ midi: [68, 71, 76], beat: repBase + 3.0, len: 0.85, vel: 0.92 });
  // Descending virtuoso arpeggios
  alberti(repBase + 4.0, [53, 60, 57, 60], 1);
  [84, 81, 77, 72, 83, 79, 74, 71].forEach((m, i) => {
    out.push({ midi: m, beat: Number((repBase + 4.0 + i * 0.25).toFixed(3)), len: 0.24, vel: 0.88 });
  });
  alberti(repBase + 6.0, [52, 59, 56, 59], 1);
  [80, 76, 71, 68, 81, 76, 72, 69].forEach((m, i) => {
    out.push({ midi: m, beat: Number((repBase + 6.0 + i * 0.25).toFixed(3)), len: 0.24, vel: 0.9 });
  });
  // Bar 13–14: Thunderous finale alternating low bass and soaring chords
  const fin = repBase + 8.3;
  [
    { b: [48, 55], c: [64, 72, 76, 84], off: 0 },
    { b: [50, 57], c: [65, 74, 77], off: 0.9 },
    { b: [52, 56, 59], c: [68, 71, 76], off: 1.8 },
    { b: [48, 52, 55], c: [64, 67, 72, 84], off: 2.7 },
  ].forEach((step) => {
    out.push({ midi: step.b, beat: Number((fin + step.off).toFixed(3)), len: 0.42, vel: 0.88 });
    out.push({ midi: step.c, beat: Number((fin + step.off + 0.45).toFixed(3)), len: 0.42, vel: 0.95 });
  });
  // Final grand A-minor / C-major resolution chord (A3-E4-A4-C5-E5-A5 -> C3-G3-C4-E4-G4-C6? End in heroic A minor!)
  out.push({ midi: [57, 64, 69, 72, 76, 81], beat: Number((fin + 3.8).toFixed(3)), len: 3.0, vel: 0.98 });
  return out;
})();

const PATHETIQUE_CUES: RawCue[] = [
  { beat: 0, chord: 'Am · E7 · Dm · E7', lyric: '急促回旋曲主题 · 直抵高音 C6' },
  { beat: 9.8, chord: 'C · G7 · F · G7', lyric: '左手阿尔贝蒂低音 · 双手高速跑动' },
  { beat: 18.2, chord: 'C · Am · F · E7 · Am', lyric: '双手分解琶音与震撼终章' },
];

// 20. 友谊地久天长 (Auld Lang Syne · 苏格兰传统民歌 / 罗伯特·彭斯 · 公版经典)
const AULD_LANG_SYNE_RAW: RawBeat[] = [
  // Should auld acquaintance be forgot
  { midi: 67, beat: 0, len: 0.9 },
  { midi: [60, 72], beat: 1, len: 1.4 }, { midi: 72, beat: 2.5, len: 0.45 },
  { midi: 72, beat: 3, len: 0.9 }, { midi: 76, beat: 4, len: 0.9 },
  { midi: [67, 74], beat: 5, len: 1.4 }, { midi: 72, beat: 6.5, len: 0.45 },
  { midi: 74, beat: 7, len: 0.9 }, { midi: 76, beat: 8, len: 0.9 },
  { midi: [60, 72], beat: 9, len: 1.4 }, { midi: 72, beat: 10.5, len: 0.45 },
  { midi: 76, beat: 11, len: 0.9 }, { midi: 79, beat: 12, len: 0.9 },
  { midi: [65, 81], beat: 13, len: 2.7 },
  // And never brought to mind
  { midi: 81, beat: 16, len: 0.9 },
  { midi: [60, 79], beat: 17, len: 1.4 }, { midi: 76, beat: 18.5, len: 0.45 },
  { midi: 76, beat: 19, len: 0.9 }, { midi: 72, beat: 20, len: 0.9 },
  { midi: [67, 74], beat: 21, len: 1.4 }, { midi: 72, beat: 22.5, len: 0.45 },
  { midi: 74, beat: 23, len: 0.9 }, { midi: 76, beat: 24, len: 0.9 },
  { midi: [69, 72], beat: 25, len: 1.4 }, { midi: 69, beat: 26.5, len: 0.45 },
  { midi: 69, beat: 27, len: 0.9 }, { midi: 67, beat: 28, len: 0.9 },
  { midi: [60, 72], beat: 29, len: 2.6 },
  // Chorus: For auld lang syne, my dear
  { midi: 81, beat: 32, len: 0.9 },
  { midi: [60, 79], beat: 33, len: 1.4 }, { midi: 76, beat: 34.5, len: 0.45 },
  { midi: 76, beat: 35, len: 0.9 }, { midi: 72, beat: 36, len: 0.9 },
  { midi: [67, 74], beat: 37, len: 1.4 }, { midi: 72, beat: 38.5, len: 0.45 },
  { midi: 74, beat: 39, len: 0.9 }, { midi: 81, beat: 40, len: 0.9 },
  { midi: [60, 79], beat: 41, len: 1.4 }, { midi: 76, beat: 42.5, len: 0.45 },
  { midi: 76, beat: 43, len: 0.9 }, { midi: 79, beat: 44, len: 0.9 },
  { midi: [65, 81], beat: 45, len: 2.7 },
  // We'll take a cup of kindness yet
  { midi: 81, beat: 48, len: 0.9 },
  { midi: [60, 79], beat: 49, len: 1.4 }, { midi: 76, beat: 50.5, len: 0.45 },
  { midi: 76, beat: 51, len: 0.9 }, { midi: 72, beat: 52, len: 0.9 },
  { midi: [67, 74], beat: 53, len: 1.4 }, { midi: 72, beat: 54.5, len: 0.45 },
  { midi: 74, beat: 55, len: 0.9 }, { midi: 76, beat: 56, len: 0.9 },
  { midi: [69, 72], beat: 57, len: 1.4 }, { midi: 69, beat: 58.5, len: 0.45 },
  { midi: 69, beat: 59, len: 0.9 }, { midi: [67, 71], beat: 60, len: 0.9 },
  { midi: [60, 64, 72], beat: 61, len: 2.8, vel: 0.92 },
];

const AULD_LANG_SYNE_CUES: RawCue[] = [
  { beat: 0, chord: 'C · G · C · F', lyric: '怎能忘记旧日朋友，心中能不怀想' },
  { beat: 16, chord: 'C · G · Am · C', lyric: '旧日朋友岂能相忘，友谊地久天长' },
  { beat: 32, chord: 'C · G · C · F', lyric: '我们往日情意相投，让我们干杯' },
  { beat: 48, chord: 'C · G · Am · G · C', lyric: '举杯同饮欢歌笑语，友谊地久天长' },
];

// 21. 奇异恩典 (Amazing Grace · 传统赞美诗 · 3/4 抒情弹唱)
const AMAZING_GRACE_RAW: RawBeat[] = [
  { midi: 67, beat: 0, len: 0.9 },
  { midi: [60, 72], beat: 1, len: 1.85 }, { midi: 76, beat: 3, len: 0.45 }, { midi: 72, beat: 3.5, len: 0.45 },
  { midi: [60, 76], beat: 4, len: 1.85 }, { midi: 74, beat: 6, len: 0.9 },
  { midi: [65, 72], beat: 7, len: 1.85 }, { midi: 69, beat: 9, len: 0.9 },
  { midi: [60, 67], beat: 10, len: 1.85 }, { midi: 67, beat: 12, len: 0.9 },
  { midi: [60, 72], beat: 13, len: 1.85 }, { midi: 76, beat: 15, len: 0.45 }, { midi: 72, beat: 15.5, len: 0.45 },
  { midi: [60, 76], beat: 16, len: 1.85 }, { midi: 74, beat: 18, len: 0.9 },
  { midi: [67, 79], beat: 19, len: 2.7 },
  // Second half soaring to high G5
  { midi: 76, beat: 22, len: 0.9 },
  { midi: [60, 79], beat: 23, len: 1.4 }, { midi: 76, beat: 24.5, len: 0.45 }, { midi: 79, beat: 25, len: 0.45 }, { midi: 76, beat: 25.5, len: 0.45 },
  { midi: [60, 72], beat: 26, len: 1.85 }, { midi: 67, beat: 28, len: 0.9 },
  { midi: [65, 69], beat: 29, len: 1.4 }, { midi: 72, beat: 30.5, len: 0.45 }, { midi: 72, beat: 31, len: 0.45 }, { midi: 69, beat: 31.5, len: 0.45 },
  { midi: [60, 67], beat: 32, len: 1.85 }, { midi: 67, beat: 34, len: 0.9 },
  { midi: [60, 72], beat: 35, len: 1.85 }, { midi: 76, beat: 37, len: 0.45 }, { midi: 72, beat: 37.5, len: 0.45 },
  { midi: [65, 76], beat: 38, len: 1.85 }, { midi: [67, 74], beat: 40, len: 0.9 },
  { midi: [60, 64, 72], beat: 41, len: 3.1, vel: 0.9 },
];

const AMAZING_GRACE_CUES: RawCue[] = [
  { beat: 0, chord: 'C · F · C', lyric: '缓慢呼吸的三拍子 · 柔美温暖的五声音阶' },
  { beat: 13, chord: 'C · G', lyric: '旋律渐次上扬 · 舒展乐句' },
  { beat: 22, chord: 'C · F · C', lyric: '明亮高音 G5 · 柔和托起长音' },
  { beat: 35, chord: 'C · F · G · C', lyric: '平稳归于 C 大调主和弦' },
];

// 22. 绿袖子 (Greensleeves · 英格兰传统民歌 · 1580 · A 小调)
const GREENSLEEVES_RAW: RawBeat[] = [
  // A section
  { midi: 69, beat: 0, len: 0.9 },
  { midi: [60, 72], beat: 1, len: 1.85 }, { midi: 74, beat: 3, len: 0.9 },
  { midi: [60, 76], beat: 4, len: 1.4 }, { midi: 77, beat: 5.5, len: 0.45 }, { midi: 76, beat: 6, len: 0.9 },
  { midi: [67, 74], beat: 7, len: 1.85 }, { midi: 71, beat: 9, len: 0.9 },
  { midi: [67, 67], beat: 10, len: 1.4 }, { midi: 69, beat: 11.5, len: 0.45 }, { midi: 71, beat: 12, len: 0.9 },
  { midi: [60, 72], beat: 13, len: 1.85 }, { midi: 69, beat: 15, len: 0.9 },
  { midi: [65, 69], beat: 16, len: 1.4 }, { midi: 68, beat: 17.5, len: 0.45 }, { midi: 69, beat: 18, len: 0.9 },
  { midi: [64, 71], beat: 19, len: 1.85 }, { midi: 68, beat: 21, len: 0.9 },
  { midi: [64, 64], beat: 22, len: 2.2 },
  // A2 reprise with authentic leading tone cadence
  { midi: 69, beat: 25, len: 0.9 },
  { midi: [60, 72], beat: 26, len: 1.85 }, { midi: 74, beat: 28, len: 0.9 },
  { midi: [60, 76], beat: 29, len: 1.4 }, { midi: 77, beat: 30.5, len: 0.45 }, { midi: 76, beat: 31, len: 0.9 },
  { midi: [67, 74], beat: 32, len: 1.85 }, { midi: 71, beat: 34, len: 0.9 },
  { midi: [67, 67], beat: 35, len: 1.4 }, { midi: 69, beat: 36.5, len: 0.45 }, { midi: 71, beat: 37, len: 0.9 },
  { midi: [60, 72], beat: 38, len: 1.4 }, { midi: 71, beat: 39.5, len: 0.45 }, { midi: 69, beat: 40, len: 0.9 },
  { midi: [64, 68], beat: 41, len: 1.4 }, { midi: 66, beat: 42.5, len: 0.45 }, { midi: 68, beat: 43, len: 0.9 },
  { midi: [60, 64, 69], beat: 44, len: 2.6 },
  // B chorus (soaring high G5)
  { midi: [60, 79], beat: 47, len: 2.4 },
  { midi: [67, 79], beat: 49.5, len: 1.4 }, { midi: 78, beat: 51, len: 0.45 }, { midi: 76, beat: 51.5, len: 0.9 },
  { midi: [67, 74], beat: 52.5, len: 1.85 }, { midi: 71, beat: 54.5, len: 0.9 },
  { midi: [67, 67], beat: 55.5, len: 1.4 }, { midi: 69, beat: 57, len: 0.45 }, { midi: 71, beat: 57.5, len: 0.9 },
  { midi: [60, 72], beat: 58.5, len: 1.85 }, { midi: 69, beat: 60.5, len: 0.9 },
  { midi: [65, 69], beat: 61.5, len: 1.4 }, { midi: 68, beat: 63, len: 0.45 }, { midi: 69, beat: 63.5, len: 0.9 },
  { midi: [64, 71], beat: 64.5, len: 1.85 }, { midi: 68, beat: 66.5, len: 0.9 },
  { midi: [64, 64], beat: 67.5, len: 2.0 },
  // Closing high phrase
  { midi: [60, 79], beat: 70, len: 2.2 },
  { midi: [67, 79], beat: 72.3, len: 1.35 }, { midi: 78, beat: 73.8, len: 0.45 }, { midi: 76, beat: 74.3, len: 0.9 },
  { midi: [67, 74], beat: 75.3, len: 1.8 }, { midi: 71, beat: 77.2, len: 0.9 },
  { midi: [67, 67], beat: 78.2, len: 1.35 }, { midi: 69, beat: 79.7, len: 0.45 }, { midi: 71, beat: 80.2, len: 0.9 },
  { midi: [60, 72], beat: 81.2, len: 1.35 }, { midi: 71, beat: 82.7, len: 0.45 }, { midi: 69, beat: 83.2, len: 0.9 },
  { midi: [64, 68], beat: 84.2, len: 1.35 }, { midi: 66, beat: 85.7, len: 0.45 }, { midi: 68, beat: 86.2, len: 0.9 },
  { midi: [60, 64, 69], beat: 87.2, len: 2.9, vel: 0.92 },
];

const GREENSLEEVES_CUES: RawCue[] = [
  { beat: 0, chord: 'Am · G · Am · E7', lyric: '文艺复兴哀婉小调 · 三拍子轻盈摇曳' },
  { beat: 25, chord: 'Am · G · F · E7 · Am', lyric: '导音 G# 带来古典终止感' },
  { beat: 47, chord: 'C · G · F · E7', lyric: '高音 G5 展开副歌 · 典雅而抒情' },
  { beat: 70, chord: 'C · G · Am · E7 · Am', lyric: '渐弱收束于温暖的 A 小调' },
];

// 23. 天鹅湖 (Swan Lake · 柴可夫斯基 Op.20 · A 小调, C3–C6 双手交响版)
const SWAN_LAKE_RAW: RawBeat[] = (() => {
  const out: RawBeat[] = [];
  const pulse = (base: number, bass: number, chord: number[], beats = 4) => {
    for (let i = 0; i < beats * 2; i++) {
      out.push({
        midi: i % 2 === 0 ? bass : chord,
        beat: Number((base + i * 0.5).toFixed(3)),
        len: 0.46,
        vel: i === 0 ? 0.78 : i % 2 === 0 ? 0.68 : 0.56,
      });
    }
  };

  // Dramatic 1-bar orchestral opening hush
  pulse(0, 57, [60, 64], 2);

  // Iconic main theme A1
  pulse(2, 57, [60, 64], 2);
  out.push({ midi: 76, beat: 2, len: 1.9, vel: 0.92 });
  pulse(4, 57, [60, 64], 2);
  out.push({ midi: 69, beat: 4, len: 0.45, vel: 0.86 });
  out.push({ midi: 71, beat: 4.5, len: 0.45, vel: 0.86 });
  out.push({ midi: 72, beat: 5, len: 0.45, vel: 0.88 });
  out.push({ midi: 74, beat: 5.5, len: 0.45, vel: 0.9 });

  pulse(6, 57, [60, 64], 2);
  out.push({ midi: 76, beat: 6, len: 1.4, vel: 0.94 });
  out.push({ midi: 72, beat: 7.5, len: 0.45, vel: 0.86 });

  pulse(8, 53, [57, 60], 2);
  out.push({ midi: 76, beat: 8, len: 1.4, vel: 0.94 });
  out.push({ midi: 72, beat: 9.5, len: 0.45, vel: 0.86 });

  pulse(10, 52, [56, 59], 2);
  out.push({ midi: 76, beat: 10, len: 1.4, vel: 0.94 });
  out.push({ midi: 69, beat: 11.5, len: 0.45, vel: 0.86 });

  pulse(12, 57, [60, 64], 2);
  out.push({ midi: 72, beat: 12, len: 0.45, vel: 0.9 });
  out.push({ midi: 69, beat: 12.5, len: 0.45, vel: 0.86 });
  out.push({ midi: 65, beat: 13, len: 0.45, vel: 0.86 });
  out.push({ midi: 72, beat: 13.5, len: 0.45, vel: 0.9 });

  pulse(14, 57, [60, 64], 2);
  out.push({ midi: 69, beat: 14, len: 1.85, vel: 0.9 });

  // Expressive B climax rising to high C6 (84)
  pulse(16, 50, [57, 62], 2);
  out.push({ midi: 74, beat: 16, len: 0.9, vel: 0.9 });
  out.push({ midi: 76, beat: 17, len: 0.9, vel: 0.92 });
  pulse(18, 55, [59, 62], 2);
  out.push({ midi: 79, beat: 18, len: 1.4, vel: 0.94 });
  out.push({ midi: 77, beat: 19.5, len: 0.45, vel: 0.88 });

  pulse(20, 48, [55, 60], 2);
  out.push({ midi: 76, beat: 20, len: 1.4, vel: 0.94 });
  out.push({ midi: 79, beat: 21.5, len: 0.45, vel: 0.92 });

  pulse(22, 57, [60, 64], 2);
  out.push({ midi: 81, beat: 22, len: 0.9, vel: 0.94 });
  out.push({ midi: 83, beat: 23, len: 0.9, vel: 0.95 });

  pulse(24, 53, [57, 60], 2);
  out.push({ midi: [72, 84], beat: 24, len: 1.9, vel: 0.96 }); // C6 climax!

  pulse(26, 52, [56, 59], 2);
  out.push({ midi: 83, beat: 26, len: 0.45, vel: 0.92 });
  out.push({ midi: 81, beat: 26.5, len: 0.45, vel: 0.9 });
  out.push({ midi: 80, beat: 27, len: 0.45, vel: 0.9 });
  out.push({ midi: 76, beat: 27.5, len: 0.45, vel: 0.88 });

  // Return & grand dramatic cadence
  pulse(28, 57, [60, 64], 2);
  out.push({ midi: 76, beat: 28, len: 1.4, vel: 0.94 });
  out.push({ midi: 72, beat: 29.5, len: 0.45, vel: 0.88 });
  pulse(30, 52, [56, 59], 2);
  out.push({ midi: 71, beat: 30, len: 0.9, vel: 0.9 });
  out.push({ midi: 74, beat: 31, len: 0.9, vel: 0.92 });

  out.push({ midi: [45 + 12, 64, 69, 72, 76, 81], beat: 32.2, len: 3.2, vel: 0.96 });
  return out;
})();

const SWAN_LAKE_CUES: RawCue[] = [
  { beat: 0, chord: 'Am · F · E7 · Am', lyric: '湖畔悲歌主题 · 左手稳定交响律动' },
  { beat: 16, chord: 'Dm · G7 · C · Am', lyric: '情感推升 · 直冲高音 C6 顶点' },
  { beat: 26, chord: 'E7 · Am · E7 · Am', lyric: '戏剧性回落与宏大终止' },
];

// 24. 康康舞曲 (Can-Can · 奥芬巴赫 · 挑战级 C3–C6 欢腾炫技版)
const CANCAN_RAW: RawBeat[] = (() => {
  const out: RawBeat[] = [];
  const oompah = (beat: number, bass: number, ch: number[]) => {
    out.push({ midi: bass, beat, len: 0.42, vel: 0.84 });
    out.push({ midi: ch, beat: beat + 0.5, len: 0.42, vel: 0.68 });
  };

  // Classic upbeat Can-Can opening melody in C major
  const barBases = [0, 2, 4, 6, 8, 10, 12, 14];
  const barChords: Array<[number, number[]]> = [
    [48, [55, 60]], [53, [57, 60]], [55, [59, 62]], [48, [55, 60]],
    [48, [55, 60]], [53, [57, 60]], [55, [59, 62]], [48, [55, 60]],
  ];
  barBases.forEach((b, i) => {
    oompah(b, barChords[i][0], barChords[i][1]);
    oompah(b + 1, barChords[i][0] + 7 <= 59 ? barChords[i][0] + 7 : barChords[i][0], barChords[i][1]);
  });

  const mel1: RawBeat[] = [
    { midi: 72, beat: 0, len: 1.8, vel: 0.92 },
    { midi: 74, beat: 2, len: 0.45, vel: 0.9 }, { midi: 77, beat: 2.5, len: 0.45, vel: 0.9 },
    { midi: 76, beat: 3, len: 0.45, vel: 0.9 }, { midi: 74, beat: 3.5, len: 0.45, vel: 0.9 },
    { midi: 79, beat: 4, len: 0.85, vel: 0.94 }, { midi: 79, beat: 5, len: 0.85, vel: 0.94 },
    { midi: 79, beat: 6, len: 0.45, vel: 0.94 }, { midi: 81, beat: 6.5, len: 0.45, vel: 0.95 },
    { midi: 76, beat: 7, len: 0.45, vel: 0.92 }, { midi: 77, beat: 7.5, len: 0.45, vel: 0.92 },
    { midi: 74, beat: 8, len: 0.85, vel: 0.9 }, { midi: 74, beat: 9, len: 0.85, vel: 0.9 },
    { midi: 74, beat: 10, len: 0.45, vel: 0.9 }, { midi: 77, beat: 10.5, len: 0.45, vel: 0.92 },
    { midi: 76, beat: 11, len: 0.45, vel: 0.92 }, { midi: 74, beat: 11.5, len: 0.45, vel: 0.9 },
    { midi: 72, beat: 12, len: 0.45, vel: 0.92 }, { midi: 84, beat: 12.5, len: 0.45, vel: 0.96 },
    { midi: 83, beat: 13, len: 0.45, vel: 0.95 }, { midi: 81, beat: 13.5, len: 0.45, vel: 0.94 },
    { midi: 79, beat: 14, len: 0.45, vel: 0.94 }, { midi: 77, beat: 14.5, len: 0.45, vel: 0.92 },
    { midi: 76, beat: 15, len: 0.45, vel: 0.92 }, { midi: 74, beat: 15.5, len: 0.45, vel: 0.9 },
  ];
  out.push(...mel1);

  // Turbo reprise + dazzling gala finale hitting C6!
  const b2 = 16;
  barBases.forEach((b, i) => {
    oompah(b2 + b, barChords[i][0], barChords[i][1]);
    oompah(b2 + b + 1, barChords[i][0], barChords[i][1]);
  });
  out.push(
    { midi: 72, beat: b2 + 0, len: 0.85, vel: 0.94 }, { midi: [72, 84], beat: b2 + 1, len: 0.85, vel: 0.96 },
    { midi: 74, beat: b2 + 2, len: 0.42, vel: 0.92 }, { midi: 77, beat: b2 + 2.5, len: 0.42, vel: 0.92 },
    { midi: 76, beat: b2 + 3, len: 0.42, vel: 0.92 }, { midi: 74, beat: b2 + 3.5, len: 0.42, vel: 0.92 },
    { midi: [71, 79], beat: b2 + 4, len: 0.82, vel: 0.95 }, { midi: [71, 79], beat: b2 + 5, len: 0.82, vel: 0.95 },
    { midi: 79, beat: b2 + 6, len: 0.42, vel: 0.94 }, { midi: 81, beat: b2 + 6.5, len: 0.42, vel: 0.96 },
    { midi: 76, beat: b2 + 7, len: 0.42, vel: 0.92 }, { midi: 77, beat: b2 + 7.5, len: 0.42, vel: 0.92 },
    { midi: [74, 77], beat: b2 + 8, len: 0.82, vel: 0.94 }, { midi: [74, 77], beat: b2 + 9, len: 0.82, vel: 0.94 },
    { midi: 74, beat: b2 + 10, len: 0.42, vel: 0.92 }, { midi: 77, beat: b2 + 10.5, len: 0.42, vel: 0.94 },
    { midi: 76, beat: b2 + 11, len: 0.42, vel: 0.92 }, { midi: 74, beat: b2 + 11.5, len: 0.42, vel: 0.92 },
    { midi: [48, 60, 72, 84], beat: b2 + 12.2, len: 0.8, vel: 0.96 },
    { midi: [55, 67, 74, 79], beat: b2 + 13.2, len: 0.8, vel: 0.96 },
    { midi: [48, 55, 64, 72, 76, 84], beat: b2 + 14.3, len: 2.6, vel: 0.98 },
  );
  return out;
})();

const CANCAN_CUES: RawCue[] = [
  { beat: 0, chord: 'C · F · G · C', lyric: '欢快奔放的康康舞曲 · 左手弹性低音伴奏' },
  { beat: 12, chord: 'C · G7 · C', lyric: '急速高音下行跑动 · 直冲 C6' },
  { beat: 16, chord: 'C · F · G · C', lyric: '盛大双音变奏 · 礼花般收尾' },
];

// 25. 月光（德彪西） (Clair de Lune · Debussy · 贝加莫组曲, C3–C6 印象派版)
const CLAIR_DE_LUNE_RAW: RawBeat[] = (() => {
  const out: RawBeat[] = [];
  // Serene C-major Impressionist opening (descending parallel thirds / sixths)
  const addDriftBar = (base: number, bass: number, pad: number[], mel: Array<{ off: number; m: number | number[]; len: number }>) => {
    out.push({ midi: bass, beat: base, len: 2.8, vel: 0.66 });
    pad.forEach((p, idx) => {
      out.push({ midi: p, beat: Number((base + 0.45 + idx * 0.35).toFixed(3)), len: 2.1, vel: 0.56 });
    });
    mel.forEach((item) => {
      out.push({ midi: item.m, beat: Number((base + item.off).toFixed(3)), len: item.len, vel: 0.82 });
    });
  };

  addDriftBar(0, 48, [55, 64], [{ off: 0, m: 79, len: 2.2 }, { off: 2.2, m: 76, len: 0.9 }]);
  addDriftBar(3.2, 57, [60, 64], [{ off: 0, m: 74, len: 1.9 }, { off: 2.0, m: 72, len: 1.1 }]);
  addDriftBar(6.4, 53, [57, 64], [{ off: 0, m: 76, len: 1.1 }, { off: 1.2, m: 74, len: 1.0 }, { off: 2.3, m: 72, len: 0.9 }]);
  addDriftBar(9.6, 55, [59, 64], [{ off: 0, m: 71, len: 2.8 }]);

  addDriftBar(12.8, 48, [55, 60], [{ off: 0, m: 76, len: 1.8 }, { off: 1.9, m: 74, len: 0.6 }, { off: 2.5, m: 72, len: 0.7 }]);
  addDriftBar(16.0, 50, [57, 62], [{ off: 0, m: 74, len: 1.2 }, { off: 1.3, m: 72, len: 1.0 }, { off: 2.3, m: 69, len: 0.9 }]);
  addDriftBar(19.2, 55, [59, 65], [{ off: 0, m: 74, len: 2.6 }]);

  // Shimmering rippling arpeggio section (Un poco mosso feel across C3–C6)
  const arpBars: Array<{ notes: number[]; top: number }> = [
    { notes: [48, 55, 60, 64, 71, 74], top: 79 }, // Cmaj9
    { notes: [53, 57, 60, 64, 67, 72], top: 81 }, // Fmaj9
    { notes: [50, 57, 60, 64, 65, 69], top: 76 }, // Dm11
    { notes: [55, 59, 62, 65, 69, 76], top: 83 }, // G13
    { notes: [48, 55, 60, 64, 72, 76], top: 84 }, // C high sparkle!
    { notes: [57, 60, 64, 67, 71, 76], top: 81 }, // Am9
    { notes: [53, 57, 60, 64, 69, 72], top: 79 }, // Fmaj7
    { notes: [55, 59, 62, 64, 69, 74], top: 76 }, // G13sus4
  ];

  let cursor = 22.6;
  arpBars.forEach((ab) => {
    ab.notes.forEach((m, i) => {
      out.push({
        midi: m,
        beat: Number((cursor + i * 0.4).toFixed(3)),
        len: 1.65 - i * 0.08,
        vel: i === 0 ? 0.72 : 0.58 + i * 0.02,
      });
    });
    out.push({
      midi: ab.top,
      beat: Number((cursor + 2.4).toFixed(3)),
      len: 1.5,
      vel: 0.86,
    });
    cursor += 3.6;
  });

  // Dreamy rolled Cmaj9 closing chord from C3 to C6
  [48, 55, 64, 67, 71, 74, 84].forEach((m, i) => {
    out.push({
      midi: m,
      beat: Number((cursor + i * 0.22).toFixed(3)),
      len: 3.4 - i * 0.1,
      vel: i === 6 ? 0.88 : 0.66 + i * 0.02,
    });
  });
  return out;
})();

const CLAIR_DE_LUNE_CUES: RawCue[] = [
  { beat: 0, chord: 'Cmaj7 · Am · Fmaj7 · G', lyric: '静谧如水波泛光 · 放慢呼吸倾听延音' },
  { beat: 12.8, chord: 'C · Dm7 · G7', lyric: '柔和下行乐句 · 轻触黑白琴键' },
  { beat: 22.6, chord: 'Cmaj9 · Fmaj9 · Dm11 · G13', lyric: '印象派波光琶音 · 轻轻荡向高音 C6' },
];

export const DEFAULT_SONG_ID = 'wish-merry-xmas';

const RAW_BUILTIN_SONGS: readonly SongChart[] = [
  // Public-domain Children's Songs (儿歌)
  compileSong(
    'two-tigers',
    '两只老虎',
    '经典儿歌 · 公版',
    'kids',
    '弹唱',
    '入门',
    108,
    '耳熟能详的经典儿歌，含简单双音伴奏与唱词提示',
    1.5,
    TWO_TIGERS_RAW,
    TWO_TIGERS_CUES,
  ),
  compileSong(
    'twinkle',
    '小星星变奏曲',
    '莫扎特 · 经典儿歌',
    'kids',
    '独奏',
    '入门',
    92,
    '轻快明亮的入门经典，熟悉键位与双音和弦',
    1.5,
    TWINKLE_RAW,
    TWINKLE_CUES,
  ),
  compileSong(
    'jingle-bells',
    '铃儿响叮当',
    'J.L. Pierpont · 1857',
    'kids',
    '弹唱',
    '适中',
    114,
    '轻快欢腾的节日经典，适合练双音与节奏',
    1.5,
    JINGLE_BELLS_RAW,
    JINGLE_BELLS_CUES,
  ),
  compileSong(
    'wish-merry-xmas',
    '祝你圣诞快乐',
    '传统圣诞歌 · 公版',
    'kids',
    '弹唱',
    '入门',
    126,
    '经典三拍子圣诞祝歌，欢快温暖适合节日跟弹',
    1.5,
    WE_WISH_RAW,
    WE_WISH_CUES,
  ),
  compileSong(
    'mary-lamb',
    '玛丽有只小羊羔',
    '经典儿歌 · 公版',
    'kids',
    '独奏',
    '入门',
    104,
    '简单好上手的儿歌旋律，适合零基础跟弹',
    1.5,
    MARY_LAMB_RAW,
    MARY_LAMB_CUES,
  ),
  compileSong(
    'london-bridge',
    '伦敦大桥垮下来',
    '经典儿歌 · 公版',
    'kids',
    '弹唱',
    '入门',
    104,
    '节奏活泼的传统儿歌，加入基础和弦练习',
    1.5,
    LONDON_BRIDGE_RAW,
    LONDON_BRIDGE_CUES,
  ),
  compileSong(
    'row-boat',
    '划小船',
    '经典儿歌 · 公版',
    'kids',
    '独奏',
    '入门',
    98,
    '轻柔摇摆的三拍子儿歌，锻炼连贯手感',
    1.5,
    ROW_BOAT_RAW,
    ROW_BOAT_CUES,
  ),
  compileSong(
    'birthday-sing',
    '生日快乐',
    '经典欢唱 · 伴奏版',
    'kids',
    '弹唱',
    '入门',
    100,
    '聚会必备的欢快和弦弹唱谱，轻松上手',
    1.4,
    BIRTHDAY_SING_RAW,
    BIRTHDAY_CUES,
  ),
  // Public-domain Folk & Classical Repertoire
  compileSong(
    'farewell',
    '送别',
    'J.P. Ordway / 李叔同',
    'classic',
    '弹唱',
    '适中',
    82,
    '经典抒情公版名曲，长亭外古道边的温暖旋律',
    1.5,
    FAREWELL_RAW,
    FAREWELL_CUES,
  ),
  compileSong(
    'jasmine',
    '茉莉花',
    '传统民歌 · 公版',
    'classic',
    '独奏',
    '入门',
    92,
    '优美婉转的中国传统民歌，融入轻柔双音和声',
    1.5,
    JASMINE_RAW,
    JASMINE_CUES,
  ),
  compileSong(
    'ode-to-joy',
    '欢乐颂',
    '贝多芬',
    'classic',
    '独奏',
    '适中',
    108,
    '完整双段主题与宏大终曲，练习左右手双音配合',
    1.5,
    ODE_TO_JOY_RAW,
  ),
  compileSong(
    'fur-elise',
    '致爱丽丝',
    '贝多芬',
    'classic',
    '独奏',
    '进阶',
    116,
    '完整 A–B–A 回旋曲乐段，黑白键交替与抒情转调',
    1.4,
    FUR_ELISE_RAW,
  ),
  compileSong(
    'minuet',
    '小步舞曲',
    '巴赫 · BWV Anh.114',
    'classic',
    '独奏',
    '进阶',
    106,
    '典雅巴洛克双声部 A–B 段，锻炼独立手指与织体层次',
    1.5,
    MINUET_RAW,
  ),
  compileSong(
    'moonlight',
    '月光奏鸣曲',
    '贝多芬 · Op.27 No.2',
    'classic',
    '独奏',
    '进阶',
    76,
    '绵长深沉的分解和弦织体与长音旋律，极具沉浸感',
    1.5,
    MOONLIGHT_RAW,
  ),
  compileSong(
    'canon',
    '卡农',
    '帕赫贝尔',
    'classic',
    '独奏',
    '挑战',
    112,
    '三段完整变奏（长音和声 · 流动琶音 · 华彩收束）',
    1.4,
    CANON_RAW,
  ),
  compileSong(
    'turkish-march',
    '土耳其进行曲',
    '莫扎特 · K.331',
    'classic',
    '独奏',
    '挑战',
    118,
    '急促利落的半音跑动与跳跃柱式和弦，考验速度与爆发力',
    1.4,
    TURKISH_MARCH_RAW,
  ),
  // Extended 37-key Concert Showcase Masterpieces (C3–C6)
  compileShowcaseSong(
    'gymnopedie-1',
    '裸体歌舞 No.1',
    '萨蒂 · 1888',
    '适中',
    72,
    '空灵悬浮的三拍子大七和弦与低音五度，横跨 C3–A5 的静谧名作',
    1.5,
    GYMNOPEDIE_RAW,
    GYMNOPEDIE_CUES,
  ),
  compileShowcaseSong(
    'bach-prelude-c',
    'C大调前奏曲',
    '巴赫 · BWV 846',
    '进阶',
    92,
    '平均律经典流动琶音与 18 组转调和声，压轴直抵 C3–C6 全键域',
    1.5,
    BACH_PRELUDE_C_RAW,
    BACH_PRELUDE_C_CUES,
  ),
  compileShowcaseSong(
    'chopin-nocturne',
    '夜曲 Op.9 No.2',
    '肖邦 · 抒情版',
    '进阶',
    68,
    '华尔兹低音伴奏与歌唱性右手长线条，高潮直达 C6 并以 Cmaj9 琶音收尾',
    1.5,
    CHOPIN_NOCTURNE_RAW,
    CHOPIN_NOCTURNE_CUES,
  ),
  compileShowcaseSong(
    'pathetique',
    '悲怆奏鸣曲',
    '贝多芬 · Op.13',
    '挑战',
    122,
    '阿尔贝蒂低音、急速音阶跑动与双手八度和弦，37 键高燃终极挑战',
    1.4,
    PATHETIQUE_RAW,
    PATHETIQUE_CUES,
  ),
  // Additional beloved public-domain classics
  compileSong(
    'auld-lang-syne',
    '友谊地久天长',
    '苏格兰民歌 · 罗伯特·彭斯',
    'classic',
    '弹唱',
    '入门',
    88,
    '温暖动人的经典告别民歌，含和弦与唱词提示',
    1.5,
    AULD_LANG_SYNE_RAW,
    AULD_LANG_SYNE_CUES,
  ),
  compileSong(
    'amazing-grace',
    '奇异恩典',
    '传统赞美诗 · 公版',
    'classic',
    '弹唱',
    '入门',
    76,
    '深情舒缓的三拍子五声音阶经典，适合入门练习连贯乐句',
    1.5,
    AMAZING_GRACE_RAW,
    AMAZING_GRACE_CUES,
  ),
  compileSong(
    'greensleeves',
    '绿袖子',
    '英格兰民歌 · 1580',
    'classic',
    '独奏',
    '适中',
    96,
    '文艺复兴时期的典雅小调名曲，韵味绵长适合双音跟弹',
    1.5,
    GREENSLEEVES_RAW,
    GREENSLEEVES_CUES,
  ),
  compileShowcaseSong(
    'swan-lake',
    '天鹅湖',
    '柴可夫斯基 · Op.20',
    '进阶',
    92,
    '如泣如诉的芭蕾经典主题，左手交响律动配合高音 C6 情感高潮',
    1.5,
    SWAN_LAKE_RAW,
    SWAN_LAKE_CUES,
  ),
  compileShowcaseSong(
    'clair-de-lune',
    '月光（德彪西）',
    '德彪西 · 贝加莫组曲',
    '进阶',
    66,
    '柔和泛光的印象派大九/十三和弦琶音，横跨 C3–C6 如水波荡漾',
    1.5,
    CLAIR_DE_LUNE_RAW,
    CLAIR_DE_LUNE_CUES,
  ),
  compileShowcaseSong(
    'cancan',
    '康康舞曲',
    '奥芬巴赫 · 公版经典',
    '挑战',
    132,
    '活力四射的弹性伴奏与急速高音跑动，37 键庆典终极飙速',
    1.4,
    CANCAN_RAW,
    CANCAN_CUES,
  ),
];

/** Standard 24-key (C4–B5, MIDI 60..83) built-in repertoire (all 26 songs safely playable). */
export const BUILTIN_SONGS: readonly SongChart[] = RAW_BUILTIN_SONGS.map(foldSongForStandardKeyboard);

/** Complex 37-key (C3–C6, MIDI 48..84) built-in repertoire with bass octave expansion on every song. */
export const COMPLEX_BUILTIN_SONGS: readonly SongChart[] = RAW_BUILTIN_SONGS.map(
  expandSongForComplexKeyboard,
);

export function getBuiltinSongs(keyboardMode: KeyboardMode): readonly SongChart[] {
  return keyboardMode === 'complex' ? COMPLEX_BUILTIN_SONGS : BUILTIN_SONGS;
}

const C_MAJOR_SCALE = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83];
const COMPLEX_C_MAJOR_BASS = [48, 50, 52, 53, 55, 57, 59];

export function generateRandomChart(
  seedNoteCount = 36,
  bpm = 104,
  rng: () => number = Math.random,
  keyboardMode: KeyboardMode = 'standard',
): SongChart {
  const secPerBeat = 60 / bpm;
  const leadInSec = 1.4;
  const notes: SongNoteEvent[] = [];
  let nextId = 0;
  let beat = 0;
  let scaleIdx = 4;

  for (let i = 0; i < seedNoteCount; i++) {
    const stepRoll = rng();
    let delta = 0;
    if (stepRoll < 0.35) delta = 1;
    else if (stepRoll < 0.7) delta = -1;
    else if (stepRoll < 0.85) delta = 2;
    else if (stepRoll < 0.95) delta = -2;
    else delta = rng() < 0.5 ? 3 : -3;

    scaleIdx = Math.max(0, Math.min(C_MAJOR_SCALE.length - 1, scaleIdx + delta));
    const midi = C_MAJOR_SCALE[scaleIdx];
    const isChord = i > 6 && i % 4 === 0 && rng() < 0.45 && scaleIdx + 2 < C_MAJOR_SCALE.length;
    const lenBeats = i % 8 === 7 ? 1.5 : rng() < 0.3 ? 0.5 : 1.0;
    const time = Number((leadInSec + beat * secPerBeat).toFixed(4));
    const duration = Number((lenBeats * secPerBeat * 0.9).toFixed(4));

    notes.push({
      id: nextId++,
      midi,
      time,
      duration,
      velocity: 0.78 + rng() * 0.16,
    });

    if (isChord) {
      notes.push({
        id: nextId++,
        midi: C_MAJOR_SCALE[scaleIdx + 2],
        time,
        duration,
        velocity: 0.74,
      });
    }

    if (keyboardMode === 'complex' && i % 4 === 0) {
      const bassMidi = COMPLEX_C_MAJOR_BASS[scaleIdx % COMPLEX_C_MAJOR_BASS.length];
      notes.push({
        id: nextId++,
        midi: bassMidi,
        time,
        duration: Number((Math.max(lenBeats, 1.4) * secPerBeat * 0.9).toFixed(4)),
        velocity: 0.7,
      });
    }

    beat += lenBeats;
  }

  notes.sort((a, b) => a.time - b.time || a.midi - b.midi);
  const lastEnd = notes.length > 0 ? Math.max(...notes.map((n) => n.time + n.duration)) : leadInSec;

  return {
    id: 'random',
    title: '随机即兴练习',
    composer: keyboardMode === 'complex' ? 'C 大调 37 键即兴' : 'C 大调旋律生成',
    category: 'random',
    style: '即兴',
    difficulty: '随机',
    bpm,
    description:
      keyboardMode === 'complex'
        ? '随机下落的调内旋律与低音伴奏，横跨 C3–C6 自由练习'
        : '随机下落的调内音符与和弦，每次开局都是全新乐段',
    notes,
    cues: [
      {
        time: leadInSec,
        chord: keyboardMode === 'complex' ? 'C 调 37 键即兴' : 'C 调即兴',
        lyric: '跟随下落音符自由练习',
      },
    ],
    durationSec: Number((lastEnd + 1.5).toFixed(3)),
    isRandom: true,
  };
}
