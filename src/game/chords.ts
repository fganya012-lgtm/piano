import { FIRST_MIDI, KEY_BY_MIDI, LAST_MIDI } from './notes';
import type { SongChart, SongCueEvent, SongNoteEvent } from './songs';

export interface MusicalKeyDef {
  pc: number; // 0 = C, 1 = C#/Db, ..., 11 = B
  name: string; // e.g. 'C', 'Eb', 'F#'
  label: string; // e.g. 'C 调'
  shortLabel: string; // e.g. 'C'
}

export const MUSICAL_KEYS: readonly MusicalKeyDef[] = [
  { pc: 0, name: 'C', label: 'C 调', shortLabel: 'C' },
  { pc: 1, name: 'Db', label: 'Db / C# 调', shortLabel: 'Db' },
  { pc: 2, name: 'D', label: 'D 调', shortLabel: 'D' },
  { pc: 3, name: 'Eb', label: 'Eb / D# 调', shortLabel: 'Eb' },
  { pc: 4, name: 'E', label: 'E 调', shortLabel: 'E' },
  { pc: 5, name: 'F', label: 'F 调', shortLabel: 'F' },
  { pc: 6, name: 'F#', label: 'F# / Gb 调', shortLabel: 'F#' },
  { pc: 7, name: 'G', label: 'G 调', shortLabel: 'G' },
  { pc: 8, name: 'Ab', label: 'Ab / G# 调', shortLabel: 'Ab' },
  { pc: 9, name: 'A', label: 'A 调', shortLabel: 'A' },
  { pc: 10, name: 'Bb', label: 'Bb / A# 调', shortLabel: 'Bb' },
  { pc: 11, name: 'B', label: 'B 调', shortLabel: 'B' },
];

export type ChordDrillId =
  | 'diatonic'
  | 'pop_1645'
  | 'pop_4536'
  | 'triads'
  | 'sevenths'
  | 'inversions';

export interface ChordDrillDef {
  id: ChordDrillId;
  label: string;
  shortLabel: string;
  description: string;
  difficulty: '入门' | '适中' | '进阶';
  defaultBpm: number;
}

export const CHORD_DRILLS: readonly ChordDrillDef[] = [
  {
    id: 'diatonic',
    label: '顺阶七和弦级数',
    shortLabel: '顺阶和弦',
    description: 'I – ii – iii – IV – V – vi – vii° 全级数三和弦',
    difficulty: '入门',
    defaultBpm: 72,
  },
  {
    id: 'pop_1645',
    label: '流行万能 1-6-4-5',
    shortLabel: '流行1-6-4-5',
    description: '经典抒情进行 I – vi – IV – V',
    difficulty: '入门',
    defaultBpm: 76,
  },
  {
    id: 'pop_4536',
    label: '黄金 4-5-3-6-2-5-1',
    shortLabel: '黄金4536251',
    description: '华语与日系流行最常用进行',
    difficulty: '适中',
    defaultBpm: 74,
  },
  {
    id: 'triads',
    label: '大/小/增/减三和弦',
    shortLabel: '三和弦色彩',
    description: '对比大三、小三、增三、减三听感与手型',
    difficulty: '适中',
    defaultBpm: 68,
  },
  {
    id: 'sevenths',
    label: '七和弦色彩练习',
    shortLabel: '七和弦',
    description: 'maj7 / 7 / m7 / m7b5 爵士与 R&B 常用四音和弦',
    difficulty: '进阶',
    defaultBpm: 64,
  },
  {
    id: 'inversions',
    label: '转位和弦练习',
    shortLabel: '转位练习',
    description: '原位 · 第一转位 · 第二转位连续变换',
    difficulty: '进阶',
    defaultBpm: 66,
  },
];

interface ChordSpec {
  rootPc: number;
  intervals: number[]; // semitones from root
  symbolSuffix: string; // '', 'm', 'dim', 'aug', 'maj7', '7', 'm7', 'm7b5'
  degreeLabel: string; // e.g. 'I 级 · 大三和弦'
  inversion: number; // 0 = root, 1 = 1st inv, 2 = 2nd inv
}

const MAJOR_SCALE_OFFSETS = [0, 2, 4, 5, 7, 9, 11] as const;

const DIATONIC_TRIADS: ReadonlyArray<{ degree: number; intervals: number[]; suffix: string; label: string }> = [
  { degree: 1, intervals: [0, 4, 7], suffix: '', label: 'I 级大三' },
  { degree: 2, intervals: [0, 3, 7], suffix: 'm', label: 'ii 级小三' },
  { degree: 3, intervals: [0, 3, 7], suffix: 'm', label: 'iii 级小三' },
  { degree: 4, intervals: [0, 4, 7], suffix: '', label: 'IV 级大三' },
  { degree: 5, intervals: [0, 4, 7], suffix: '', label: 'V 级大三' },
  { degree: 6, intervals: [0, 3, 7], suffix: 'm', label: 'vi 级小三' },
  { degree: 7, intervals: [0, 3, 6], suffix: 'dim', label: 'vii° 级减三' },
];

const DIATONIC_SEVENTHS: ReadonlyArray<{ degree: number; intervals: number[]; suffix: string; label: string }> = [
  { degree: 1, intervals: [0, 4, 7, 11], suffix: 'maj7', label: 'Imaj7 大七' },
  { degree: 2, intervals: [0, 3, 7, 10], suffix: 'm7', label: 'ii7 小七' },
  { degree: 3, intervals: [0, 3, 7, 10], suffix: 'm7', label: 'iii7 小七' },
  { degree: 4, intervals: [0, 4, 7, 11], suffix: 'maj7', label: 'IVmaj7 大七' },
  { degree: 5, intervals: [0, 4, 7, 10], suffix: '7', label: 'V7 属七' },
  { degree: 6, intervals: [0, 3, 7, 10], suffix: 'm7', label: 'vi7 小七' },
  { degree: 7, intervals: [0, 3, 6, 10], suffix: 'm7b5', label: 'viiø7 半减七' },
];

const INVERSION_LABELS = ['原位', '第一转位', '第二转位'] as const;

const PC_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

export function getChordSymbol(rootPc: number, suffix: string, inversion = 0, intervals?: number[]): string {
  const normalizedPc = ((rootPc % 12) + 12) % 12;
  const rootName = PC_NAMES[normalizedPc];
  if (inversion > 0 && intervals && inversion < intervals.length) {
    const bassPc = (normalizedPc + intervals[inversion]) % 12;
    return `${rootName}${suffix}/${PC_NAMES[bassPc]}`;
  }
  return `${rootName}${suffix}`;
}

/**
 * Builds sorted, unique MIDI note numbers strictly inside [FIRST_MIDI, LAST_MIDI] (C4..B5).
 * Respects chord quality and inversion while keeping the voicing compact and playable.
 */
export function buildChordMidiNotes(
  rootPc: number,
  intervals: readonly number[],
  inversion = 0,
): number[] {
  const baseRoot = FIRST_MIDI + (((rootPc % 12) + 12) % 12);
  let notes = intervals.map((semi) => baseRoot + semi);

  // Apply inversion by raising lowest chord tones by an octave
  const invCount = Math.min(Math.max(0, inversion), Math.max(0, notes.length - 1));
  for (let i = 0; i < invCount; i++) {
    notes[i] += 12;
  }
  notes.sort((a, b) => a - b);

  // Shift whole chord down an octave if the top note exceeds B5 and bass remains >= C4
  while (notes[notes.length - 1] > LAST_MIDI && notes[0] - 12 >= FIRST_MIDI) {
    notes = notes.map((m) => m - 12);
  }

  // If any note still exceeds B5 (e.g. wide 7th chord on high roots A/Bb/B), fold it down into [60, 83]
  for (let i = 0; i < notes.length; i++) {
    while (notes[i] > LAST_MIDI) notes[i] -= 12;
    while (notes[i] < FIRST_MIDI) notes[i] += 12;
  }

  // Deduplicate and sort ascending
  const unique = Array.from(new Set(notes)).sort((a, b) => a - b);
  return unique;
}

function buildDrillSequence(rootPc: number, drillId: ChordDrillId): ChordSpec[] {
  const scaleRoot = (degree: number) => (rootPc + MAJOR_SCALE_OFFSETS[degree - 1]) % 12;

  const fromDiatonic = (degree: number, inversion = 0): ChordSpec => {
    const def = DIATONIC_TRIADS[degree - 1];
    return {
      rootPc: scaleRoot(degree),
      intervals: [...def.intervals],
      symbolSuffix: def.suffix,
      degreeLabel: def.label,
      inversion,
    };
  };

  if (drillId === 'diatonic') {
    return [1, 2, 3, 4, 5, 6, 7, 1].map((d) => fromDiatonic(d));
  }

  if (drillId === 'pop_1645') {
    return [1, 6, 4, 5, 1, 6, 4, 5].map((d) => fromDiatonic(d));
  }

  if (drillId === 'pop_4536') {
    return [4, 5, 3, 6, 2, 5, 1, 1].map((d) => fromDiatonic(d));
  }

  if (drillId === 'triads') {
    return [
      { rootPc: rootPc % 12, intervals: [0, 4, 7], symbolSuffix: '', degreeLabel: '主音 · 大三和弦', inversion: 0 },
      { rootPc: rootPc % 12, intervals: [0, 3, 7], symbolSuffix: 'm', degreeLabel: '同主音 · 小三和弦', inversion: 0 },
      { rootPc: rootPc % 12, intervals: [0, 4, 8], symbolSuffix: 'aug', degreeLabel: '同主音 · 增三和弦', inversion: 0 },
      { rootPc: rootPc % 12, intervals: [0, 3, 6], symbolSuffix: 'dim', degreeLabel: '同主音 · 减三和弦', inversion: 0 },
      { rootPc: scaleRoot(4), intervals: [0, 4, 7], symbolSuffix: '', degreeLabel: '下属 · 大三和弦', inversion: 0 },
      { rootPc: scaleRoot(4), intervals: [0, 3, 7], symbolSuffix: 'm', degreeLabel: '下属 · 小三和弦', inversion: 0 },
      { rootPc: scaleRoot(5), intervals: [0, 4, 7], symbolSuffix: '', degreeLabel: '属音 · 大三和弦', inversion: 0 },
      { rootPc: scaleRoot(1), intervals: [0, 4, 7], symbolSuffix: '', degreeLabel: '回归 · 主大三', inversion: 0 },
    ];
  }

  if (drillId === 'sevenths') {
    return [1, 2, 3, 4, 5, 6, 7, 1].map((degree) => {
      const def = DIATONIC_SEVENTHS[degree - 1];
      return {
        rootPc: scaleRoot(degree),
        intervals: [...def.intervals],
        symbolSuffix: def.suffix,
        degreeLabel: def.label,
        inversion: 0,
      };
    });
  }

  // 'inversions': root -> 1st inv -> 2nd inv for I, IV, V, vi
  const invSeq: ChordSpec[] = [];
  for (const deg of [1, 4, 5, 6]) {
    for (const inv of [0, 1, 2]) {
      invSeq.push(fromDiatonic(deg, inv));
    }
  }
  return invSeq;
}

export function generateChordPracticeChart(
  rootPc: number,
  drillId: ChordDrillId,
  bpm?: number,
): SongChart {
  const keyDef = MUSICAL_KEYS.find((k) => k.pc === ((rootPc % 12) + 12) % 12) ?? MUSICAL_KEYS[0];
  const drillDef = CHORD_DRILLS.find((d) => d.id === drillId) ?? CHORD_DRILLS[0];
  const resolvedBpm = bpm ?? drillDef.defaultBpm;
  const secPerBeat = 60 / resolvedBpm;
  const leadInSec = 1.6;
  const chordBeats = drillId === 'inversions' ? 2.5 : 3.0;

  const sequence = buildDrillSequence(keyDef.pc, drillId);
  const notes: SongNoteEvent[] = [];
  const cues: SongCueEvent[] = [];
  let nextId = 0;

  sequence.forEach((spec, idx) => {
    const time = Number((leadInSec + idx * chordBeats * secPerBeat).toFixed(4));
    const duration = Number(((chordBeats - 0.45) * secPerBeat).toFixed(4));
    const midis = buildChordMidiNotes(spec.rootPc, spec.intervals, spec.inversion);

    for (const midi of midis) {
      notes.push({
        id: nextId++,
        midi,
        time,
        duration,
        velocity: 0.84,
      });
    }

    const symbol = getChordSymbol(spec.rootPc, spec.symbolSuffix, spec.inversion, spec.intervals);
    const noteNames = midis
      .map((m) => KEY_BY_MIDI.get(m)?.name ?? '')
      .filter(Boolean)
      .join(' · ');
    const invTag = spec.inversion > 0 ? ` · ${INVERSION_LABELS[spec.inversion]}` : '';

    cues.push({
      time,
      chord: `${symbol}  (${spec.degreeLabel}${invTag})`,
      lyric: `组成音：${noteNames}`,
    });
  });

  notes.sort((a, b) => a.time - b.time || a.midi - b.midi);
  const lastEnd =
    notes.length > 0 ? Math.max(...notes.map((n) => n.time + n.duration)) : leadInSec;

  return {
    id: `chord-${keyDef.name}-${drillId}`,
    title: `${keyDef.label} · ${drillDef.shortLabel}`,
    composer: drillDef.label,
    category: 'chord',
    style: '和弦',
    difficulty: drillDef.difficulty,
    bpm: resolvedBpm,
    description: drillDef.description,
    notes,
    cues,
    durationSec: Number((lastEnd + 1.5).toFixed(3)),
    isChordPractice: true,
  };
}
