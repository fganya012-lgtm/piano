export interface SongNoteEvent {
  /** Unique index within chart */
  id: number;
  /** Target MIDI note number (60..83) */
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
}

export type SongDifficulty = '入门' | '适中' | '进阶' | '挑战' | '随机';
export type SongCategory = 'pop' | 'classic' | 'random' | 'chord';
export type SongStyle = '独奏' | '弹唱' | '即兴' | '和弦';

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

// --- POP SING-ALONG & SOLO CHARTS ---

// 1. 晴雨（流行抒情弹唱 · 经典1645和弦织体，附和弦与唱词提示）
const QINGYU_SING_RAW: RawBeat[] = [
  // C chord: broken accompaniment + warm block hits
  { midi: [60, 64, 67], beat: 0, len: 0.9, vel: 0.8 },
  { midi: 72, beat: 1, len: 0.45 }, { midi: 67, beat: 1.5, len: 0.45 },
  { midi: [64, 67], beat: 2, len: 0.9, vel: 0.78 },
  { midi: 72, beat: 3, len: 0.9 },
  // G chord
  { midi: [62, 67, 71], beat: 4, len: 0.9, vel: 0.8 },
  { midi: 74, beat: 5, len: 0.45 }, { midi: 67, beat: 5.5, len: 0.45 },
  { midi: [62, 71], beat: 6, len: 0.9, vel: 0.78 },
  { midi: 74, beat: 7, len: 0.9 },
  // Am chord
  { midi: [60, 64, 69], beat: 8, len: 0.9, vel: 0.8 },
  { midi: 72, beat: 9, len: 0.45 }, { midi: 64, beat: 9.5, len: 0.45 },
  { midi: [60, 69], beat: 10, len: 0.9 },
  { midi: 76, beat: 11, len: 0.9 },
  // Em chord
  { midi: [64, 67, 71], beat: 12, len: 0.9, vel: 0.8 },
  { midi: 76, beat: 13, len: 0.45 }, { midi: 71, beat: 13.5, len: 0.45 },
  { midi: [64, 71], beat: 14, len: 0.9 },
  { midi: 74, beat: 15, len: 0.9 },
  // F chord
  { midi: [60, 65, 69], beat: 16, len: 0.9, vel: 0.84 },
  { midi: 72, beat: 17, len: 0.45 }, { midi: 69, beat: 17.5, len: 0.45 },
  { midi: [65, 72], beat: 18, len: 0.9 },
  { midi: 74, beat: 19, len: 0.9 },
  // C chord
  { midi: [60, 64, 67], beat: 20, len: 0.9, vel: 0.82 },
  { midi: 76, beat: 21, len: 0.45 }, { midi: 72, beat: 21.5, len: 0.45 },
  { midi: [64, 67], beat: 22, len: 0.9 },
  { midi: 72, beat: 23, len: 0.9 },
  // Dm7 -> G7 emotional turnaround
  { midi: [62, 65, 69], beat: 24, len: 0.9, vel: 0.82 },
  { midi: 72, beat: 25, len: 0.45 }, { midi: 69, beat: 25.5, len: 0.45 },
  { midi: [62, 67, 71], beat: 26, len: 0.9, vel: 0.86 },
  { midi: 74, beat: 27, len: 0.9 },
  // Chorus lift
  { midi: [60, 64, 72], beat: 28, len: 1.4, vel: 0.9 },
  { midi: 74, beat: 29.5, len: 0.45 },
  { midi: [67, 71, 76], beat: 30, len: 1.4, vel: 0.9 },
  { midi: 74, beat: 31.5, len: 0.45 },
  { midi: [60, 65, 72], beat: 32, len: 1.4, vel: 0.88 },
  { midi: 76, beat: 33.5, len: 0.45 },
  { midi: [60, 64, 67, 72], beat: 34, len: 2.2, vel: 0.94 },
];

const QINGYU_CUES: RawCue[] = [
  { beat: 0, chord: 'C', lyric: '窗外微雨轻落  琴声慢慢苏醒' },
  { beat: 4, chord: 'G', lyric: '屋檐滴答节拍  陪你数过黄昏' },
  { beat: 8, chord: 'Am', lyric: '指尖穿过黑白  记忆泛起涟漪' },
  { beat: 12, chord: 'Em', lyric: '晚风吹散云层  星光落在肩头' },
  { beat: 16, chord: 'F', lyric: '如果明天放晴  记得微笑同行' },
  { beat: 20, chord: 'C', lyric: '把所有心愿  轻轻弹进旋律' },
  { beat: 24, chord: 'Dm7 · G', lyric: '在这首歌里  慢慢走向天明' },
  { beat: 28, chord: 'C · G · F · C', lyric: '晴雨交替之后  仍有歌声回应你' },
];

// 2. 夏夜告白（现代流行五声音阶独奏 · 清新明快）
const XIAYE_SOLO_RAW: RawBeat[] = [
  // Intro arpeggio hook
  { midi: 67, beat: 0, len: 0.45 }, { midi: 72, beat: 0.5, len: 0.45 },
  { midi: 74, beat: 1, len: 0.45 }, { midi: 76, beat: 1.5, len: 0.9 },
  { midi: 79, beat: 2.5, len: 0.45 }, { midi: 76, beat: 3, len: 0.9 },
  { midi: [60, 74], beat: 4, len: 1.4, vel: 0.86 },
  { midi: 72, beat: 5.5, len: 0.45 },
  { midi: 69, beat: 6, len: 0.45 }, { midi: 72, beat: 6.5, len: 0.45 },
  { midi: [65, 74], beat: 7, len: 1.4 },
  // Verse groove
  { midi: 76, beat: 8.5, len: 0.45 }, { midi: 76, beat: 9, len: 0.45 },
  { midi: 79, beat: 9.5, len: 0.45 }, { midi: 81, beat: 10, len: 0.9 },
  { midi: 79, beat: 11, len: 0.45 }, { midi: 76, beat: 11.5, len: 0.45 },
  { midi: [67, 74], beat: 12, len: 1.4 },
  { midi: 72, beat: 13.5, len: 0.45 }, { midi: 74, beat: 14, len: 0.45 },
  { midi: [64, 76], beat: 14.5, len: 1.4 },
  // Chorus bright pentatonic melody
  { midi: [60, 79], beat: 16, len: 0.7 }, { midi: 79, beat: 16.75, len: 0.45 },
  { midi: 81, beat: 17.25, len: 0.6 }, { midi: 79, beat: 18, len: 0.8 },
  { midi: 76, beat: 18.85, len: 0.5 }, { midi: 74, beat: 19.4, len: 0.6 },
  { midi: [67, 76], beat: 20, len: 0.9 }, { midi: 79, beat: 21, len: 0.45 },
  { midi: 76, beat: 21.5, len: 0.45 }, { midi: [69, 72], beat: 22, len: 1.6 },
  // Repeat uplift
  { midi: [65, 74], beat: 24, len: 0.8 }, { midi: 76, beat: 24.85, len: 0.5 },
  { midi: 79, beat: 25.4, len: 0.8 }, { midi: 81, beat: 26.25, len: 0.75 },
  { midi: [67, 79], beat: 27, len: 1.2 }, { midi: 76, beat: 28.25, len: 0.5 },
  { midi: 74, beat: 28.85, len: 0.8 }, { midi: [60, 64, 72], beat: 29.8, len: 2.0, vel: 0.94 },
];

const XIAYE_CUES: RawCue[] = [
  { beat: 0, chord: 'C', lyric: '前奏 · 轻快五声音阶琶音' },
  { beat: 8, chord: 'Am7 · G', lyric: '主歌 · 保持右手连贯颗粒感' },
  { beat: 16, chord: 'C · G · Am', lyric: '副歌 · 明亮推进主旋律' },
  { beat: 24, chord: 'F · G · C', lyric: '尾声 · 温暖收束和弦' },
];

// 3. 城市微光（流行 4536251 弹唱伴奏 · R&B / 抒情流行）
const CHENGSHI_SING_RAW: RawBeat[] = [
  // Fmaj7
  { midi: [60, 65, 69], beat: 0, len: 1.2, vel: 0.82 },
  { midi: 64, beat: 1.5, len: 0.45 }, { midi: 69, beat: 2, len: 0.9 },
  { midi: 72, beat: 3, len: 0.8 },
  // G6
  { midi: [62, 67, 71], beat: 4, len: 1.2, vel: 0.82 },
  { midi: 64, beat: 5.5, len: 0.45 }, { midi: 71, beat: 6, len: 0.9 },
  { midi: 74, beat: 7, len: 0.8 },
  // Em7
  { midi: [64, 67, 71], beat: 8, len: 1.2, vel: 0.82 },
  { midi: 74, beat: 9.5, len: 0.45 }, { midi: 71, beat: 10, len: 0.9 },
  { midi: 76, beat: 11, len: 0.8 },
  // Am7
  { midi: [60, 64, 69], beat: 12, len: 1.2, vel: 0.84 },
  { midi: 67, beat: 13.5, len: 0.45 }, { midi: 72, beat: 14, len: 0.9 },
  { midi: 76, beat: 15, len: 0.8 },
  // Dm7
  { midi: [62, 65, 69], beat: 16, len: 1.2, vel: 0.8 },
  { midi: 72, beat: 17.5, len: 0.45 }, { midi: 69, beat: 18, len: 0.9 },
  { midi: 74, beat: 19, len: 0.8 },
  // G7
  { midi: [62, 65, 71], beat: 20, len: 1.2, vel: 0.84 },
  { midi: 67, beat: 21.5, len: 0.45 }, { midi: 71, beat: 22, len: 0.9 },
  { midi: 74, beat: 23, len: 0.8 },
  // Cmaj7 resolution
  { midi: [60, 64, 67], beat: 24, len: 1.4, vel: 0.86 },
  { midi: 71, beat: 25.5, len: 0.45 }, { midi: 72, beat: 26, len: 0.9 },
  { midi: [64, 71, 76], beat: 27, len: 1.4, vel: 0.9 },
  { midi: [60, 64, 67, 72], beat: 29, len: 2.2, vel: 0.95 },
];

const CHENGSHI_CUES: RawCue[] = [
  { beat: 0, chord: 'Fmaj7', lyric: '霓虹洒在长街  行人匆匆而过' },
  { beat: 4, chord: 'G6', lyric: '末班车灯渐远  留下一段沉默' },
  { beat: 8, chord: 'Em7', lyric: '还好有这旋律  点亮微弱星火' },
  { beat: 12, chord: 'Am7', lyric: '每个未眠夜晚  都值得被倾听' },
  { beat: 16, chord: 'Dm7', lyric: '轻轻按下琴键  让节奏带你呼吸' },
  { beat: 20, chord: 'G7', lyric: '当微光穿过云层  世界再次温柔' },
  { beat: 24, chord: 'Cmaj7', lyric: '这一刻的歌声  献给夜色里的你' },
];

// 4. 风起时（抒情流行钢琴独奏 · 流动琶音与副歌爆发）
const FENGQI_SOLO_RAW: RawBeat[] = [
  // Gentle flowing arpeggio intro
  { midi: 69, beat: 0, len: 0.45 }, { midi: 72, beat: 0.5, len: 0.45 },
  { midi: 76, beat: 1, len: 0.45 }, { midi: 81, beat: 1.5, len: 0.9 },
  { midi: 76, beat: 2.5, len: 0.45 }, { midi: 72, beat: 3, len: 0.45 },
  { midi: 65, beat: 3.5, len: 0.45 }, { midi: 69, beat: 4, len: 0.45 },
  { midi: 72, beat: 4.5, len: 0.45 }, { midi: 77, beat: 5, len: 0.9 },
  { midi: 74, beat: 6, len: 0.45 }, { midi: 72, beat: 6.5, len: 0.45 },
  { midi: 60, beat: 7, len: 0.45 }, { midi: 67, beat: 7.5, len: 0.45 },
  { midi: 72, beat: 8, len: 0.45 }, { midi: 76, beat: 8.5, len: 0.9 },
  { midi: 67, beat: 9.5, len: 0.45 }, { midi: 71, beat: 10, len: 0.45 },
  { midi: 74, beat: 10.5, len: 0.9 },
  // Soaring melody section
  { midi: [69, 76], beat: 12, len: 0.9, vel: 0.88 },
  { midi: 79, beat: 13, len: 0.45 }, { midi: 81, beat: 13.5, len: 0.9 },
  { midi: 79, beat: 14.5, len: 0.45 }, { midi: 76, beat: 15, len: 0.45 },
  { midi: [65, 74], beat: 15.5, len: 1.2, vel: 0.88 },
  { midi: 72, beat: 17, len: 0.45 }, { midi: 74, beat: 17.5, len: 0.45 },
  { midi: [60, 76], beat: 18, len: 1.2, vel: 0.9 },
  { midi: 79, beat: 19.5, len: 0.45 }, { midi: 76, beat: 20, len: 0.45 },
  { midi: [67, 74], beat: 20.5, len: 1.3, vel: 0.9 },
  // Delicate climax
  { midi: [69, 81], beat: 22, len: 0.9, vel: 0.92 },
  { midi: 79, beat: 23, len: 0.45 }, { midi: 76, beat: 23.5, len: 0.45 },
  { midi: [65, 77], beat: 24, len: 0.9, vel: 0.9 },
  { midi: 76, beat: 25, len: 0.45 }, { midi: 72, beat: 25.5, len: 0.45 },
  { midi: [64, 74], beat: 26, len: 0.9, vel: 0.88 },
  { midi: 72, beat: 27, len: 0.45 }, { midi: 71, beat: 27.5, len: 0.45 },
  { midi: [60, 69, 76], beat: 28, len: 2.4, vel: 0.94 },
];

const FENGQI_CUES: RawCue[] = [
  { beat: 0, chord: 'Am · F · C · G', lyric: '前奏 · 轻柔流动琶音' },
  { beat: 12, chord: 'Am · F · C · G', lyric: '副歌 · 舒展拉宽旋律线条' },
  { beat: 22, chord: 'Am · F · Em · Am', lyric: '尾声 · 渐慢收束余韵' },
];

// 5. 茉莉花（流行改编独奏 · 经典民歌清新编曲）
const JASMINE_POP_RAW: RawBeat[] = [
  // E E G A C6 C6 A G
  { midi: 64, beat: 0, len: 0.9 }, { midi: 64, beat: 1, len: 0.45 },
  { midi: 67, beat: 1.5, len: 0.45 }, { midi: 69, beat: 2, len: 0.45 },
  { midi: 72, beat: 2.5, len: 0.45 }, { midi: 72, beat: 3, len: 0.45 },
  { midi: 69, beat: 3.5, len: 0.45 }, { midi: [60, 67], beat: 4, len: 1.4 },
  { midi: 67, beat: 5.5, len: 0.45 }, { midi: 69, beat: 6, len: 0.45 },
  { midi: [60, 67], beat: 6.5, len: 1.4 },
  // Phrase 2
  { midi: 64, beat: 8, len: 0.9 }, { midi: 64, beat: 9, len: 0.45 },
  { midi: 67, beat: 9.5, len: 0.45 }, { midi: 69, beat: 10, len: 0.45 },
  { midi: 72, beat: 10.5, len: 0.45 }, { midi: 72, beat: 11, len: 0.45 },
  { midi: 69, beat: 11.5, len: 0.45 }, { midi: [65, 67], beat: 12, len: 1.4 },
  { midi: 67, beat: 13.5, len: 0.45 }, { midi: 69, beat: 14, len: 0.45 },
  { midi: [60, 67], beat: 14.5, len: 1.4 },
  // Chorus in brighter upper register
  { midi: [67, 79], beat: 16, len: 0.9 }, { midi: 79, beat: 17, len: 0.45 },
  { midi: 81, beat: 17.5, len: 0.45 }, { midi: 79, beat: 18, len: 0.9 },
  { midi: 76, beat: 19, len: 0.9 }, { midi: [60, 74], beat: 20, len: 0.9 },
  { midi: 76, beat: 21, len: 0.45 }, { midi: 79, beat: 21.5, len: 0.45 },
  { midi: [60, 76], beat: 22, len: 1.6 },
  // Closing lyrical echo
  { midi: 74, beat: 24, len: 0.9 }, { midi: 72, beat: 25, len: 0.9 },
  { midi: 69, beat: 26, len: 0.9 }, { midi: 67, beat: 27, len: 0.9 },
  { midi: [60, 64, 72], beat: 28, len: 2.2, vel: 0.9 },
];

const JASMINE_CUES: RawCue[] = [
  { beat: 0, chord: 'C · Am · C', lyric: '好一朵美丽的茉莉花' },
  { beat: 8, chord: 'C · F · C', lyric: '芬芳美丽满枝桠' },
  { beat: 16, chord: 'G · C · F', lyric: '高音区清亮流行变奏' },
  { beat: 24, chord: 'Dm · G · C', lyric: '温暖尾奏轻落收音' },
];

// 6. 生日快乐（流行和弦弹唱 · 欢快伴奏）
const BIRTHDAY_SING_RAW: RawBeat[] = [
  // G G A G | C B
  { midi: 67, beat: 0, len: 0.65 }, { midi: 67, beat: 0.7, len: 0.3 },
  { midi: [60, 69], beat: 1, len: 0.9 }, { midi: 67, beat: 2, len: 0.9 },
  { midi: [60, 72], beat: 3, len: 0.9 }, { midi: [67, 71], beat: 4, len: 1.6 },
  // G G A G | D C
  { midi: 67, beat: 6, len: 0.65 }, { midi: 67, beat: 6.7, len: 0.3 },
  { midi: [67, 69], beat: 7, len: 0.9 }, { midi: 67, beat: 8, len: 0.9 },
  { midi: [62, 74], beat: 9, len: 0.9 }, { midi: [60, 72], beat: 10, len: 1.6 },
  // G G G5 E5 | C5 B A
  { midi: 67, beat: 12, len: 0.65 }, { midi: 67, beat: 12.7, len: 0.3 },
  { midi: [60, 79], beat: 13, len: 0.9 }, { midi: 76, beat: 14, len: 0.9 },
  { midi: [65, 72], beat: 15, len: 0.9 }, { midi: 71, beat: 16, len: 0.9 },
  { midi: [65, 69], beat: 17, len: 1.4 },
  // F5 F5 E5 C5 | D5 C5
  { midi: 77, beat: 19, len: 0.65 }, { midi: 77, beat: 19.7, len: 0.3 },
  { midi: [60, 76], beat: 20, len: 0.9 }, { midi: 72, beat: 21, len: 0.9 },
  { midi: [67, 74], beat: 22, len: 0.9 }, { midi: [60, 64, 72], beat: 23, len: 2.2, vel: 0.92 },
];

const BIRTHDAY_CUES: RawCue[] = [
  { beat: 0, chord: 'C · G', lyric: '祝你生日快乐 · 轻快弹唱' },
  { beat: 6, chord: 'G7 · C', lyric: '祝你生日快乐 · 加入左手和弦' },
  { beat: 12, chord: 'C · F', lyric: '祝你永远开心快乐' },
  { beat: 19, chord: 'F · C · G7 · C', lyric: '祝你生日快乐 · 欢呼收尾' },
];

// --- CLASSICAL CHARTS ---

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

const ODE_TO_JOY_RAW: RawBeat[] = [
  { midi: 64, beat: 0, len: 0.9 }, { midi: 64, beat: 1, len: 0.9 },
  { midi: 65, beat: 2, len: 0.9 }, { midi: 67, beat: 3, len: 0.9 },
  { midi: 67, beat: 4, len: 0.9 }, { midi: 65, beat: 5, len: 0.9 },
  { midi: 64, beat: 6, len: 0.9 }, { midi: 62, beat: 7, len: 0.9 },
  { midi: 60, beat: 8, len: 0.9 }, { midi: 60, beat: 9, len: 0.9 },
  { midi: 62, beat: 10, len: 0.9 }, { midi: 64, beat: 11, len: 0.9 },
  { midi: 64, beat: 12, len: 1.35 }, { midi: 62, beat: 13.5, len: 0.45 },
  { midi: 62, beat: 14, len: 1.8 },
  { midi: [60, 64], beat: 16, len: 0.9 }, { midi: 64, beat: 17, len: 0.9 },
  { midi: 65, beat: 18, len: 0.9 }, { midi: 67, beat: 19, len: 0.9 },
  { midi: [67, 71], beat: 20, len: 0.9 }, { midi: 65, beat: 21, len: 0.9 },
  { midi: 64, beat: 22, len: 0.9 }, { midi: 62, beat: 23, len: 0.9 },
  { midi: [60, 67], beat: 24, len: 0.9 }, { midi: 60, beat: 25, len: 0.9 },
  { midi: 62, beat: 26, len: 0.9 }, { midi: 64, beat: 27, len: 0.9 },
  { midi: 62, beat: 28, len: 1.35 }, { midi: 60, beat: 29.5, len: 0.45 },
  { midi: [60, 67], beat: 30, len: 1.8 },
  { midi: 76, beat: 32, len: 0.9 }, { midi: 76, beat: 33, len: 0.9 },
  { midi: 77, beat: 34, len: 0.9 }, { midi: 79, beat: 35, len: 0.9 },
  { midi: 79, beat: 36, len: 0.9 }, { midi: 77, beat: 37, len: 0.9 },
  { midi: 76, beat: 38, len: 0.9 }, { midi: 74, beat: 39, len: 0.9 },
  { midi: 72, beat: 40, len: 0.9 }, { midi: 72, beat: 41, len: 0.9 },
  { midi: 74, beat: 42, len: 0.9 }, { midi: 76, beat: 43, len: 0.9 },
  { midi: 74, beat: 44, len: 1.35 }, { midi: 72, beat: 45.5, len: 0.45 },
  { midi: [60, 64, 72], beat: 46, len: 2.2, vel: 0.92 },
];

const FUR_ELISE_RAW: RawBeat[] = [
  { midi: 76, beat: 0, len: 0.5 }, { midi: 75, beat: 0.5, len: 0.5 },
  { midi: 76, beat: 1, len: 0.5 }, { midi: 75, beat: 1.5, len: 0.5 },
  { midi: 76, beat: 2, len: 0.5 }, { midi: 71, beat: 2.5, len: 0.5 },
  { midi: 74, beat: 3, len: 0.5 }, { midi: 72, beat: 3.5, len: 0.5 },
  { midi: [60, 69], beat: 4, len: 1.4 },
  { midi: 60, beat: 5.5, len: 0.5 }, { midi: 64, beat: 6, len: 0.5 },
  { midi: 69, beat: 6.5, len: 0.5 }, { midi: [64, 71], beat: 7, len: 1.4 },
  { midi: 64, beat: 8.5, len: 0.5 }, { midi: 68, beat: 9, len: 0.5 },
  { midi: 71, beat: 9.5, len: 0.5 }, { midi: [60, 72], beat: 10, len: 1.4 },
  { midi: 64, beat: 11.5, len: 0.5 },
  { midi: 76, beat: 12, len: 0.5 }, { midi: 75, beat: 12.5, len: 0.5 },
  { midi: 76, beat: 13, len: 0.5 }, { midi: 75, beat: 13.5, len: 0.5 },
  { midi: 76, beat: 14, len: 0.5 }, { midi: 71, beat: 14.5, len: 0.5 },
  { midi: 74, beat: 15, len: 0.5 }, { midi: 72, beat: 15.5, len: 0.5 },
  { midi: [60, 69], beat: 16, len: 1.4 },
  { midi: 60, beat: 17.5, len: 0.5 }, { midi: 64, beat: 18, len: 0.5 },
  { midi: 69, beat: 18.5, len: 0.5 }, { midi: [64, 71], beat: 19, len: 1.4 },
  { midi: 64, beat: 20.5, len: 0.5 }, { midi: 72, beat: 21, len: 0.5 },
  { midi: 71, beat: 21.5, len: 0.5 }, { midi: [60, 69], beat: 22, len: 1.6 },
  { midi: 76, beat: 24, len: 0.5 }, { midi: 75, beat: 24.5, len: 0.5 },
  { midi: 76, beat: 25, len: 0.5 }, { midi: 75, beat: 25.5, len: 0.5 },
  { midi: 76, beat: 26, len: 0.5 }, { midi: 71, beat: 26.5, len: 0.5 },
  { midi: 74, beat: 27, len: 0.5 }, { midi: 72, beat: 27.5, len: 0.5 },
  { midi: [60, 64, 69], beat: 28, len: 2.2, vel: 0.9 },
];

const CANON_RAW: RawBeat[] = [
  { midi: [60, 76], beat: 0, len: 1.8 }, { midi: 79, beat: 1, len: 0.9 },
  { midi: [67, 74], beat: 2, len: 1.8 }, { midi: 79, beat: 3, len: 0.9 },
  { midi: [69, 72], beat: 4, len: 1.8 }, { midi: 76, beat: 5, len: 0.9 },
  { midi: [64, 71], beat: 6, len: 1.8 }, { midi: 76, beat: 7, len: 0.9 },
  { midi: [65, 69], beat: 8, len: 1.8 }, { midi: 72, beat: 9, len: 0.9 },
  { midi: [60, 67], beat: 10, len: 1.8 }, { midi: 72, beat: 11, len: 0.9 },
  { midi: [65, 69], beat: 12, len: 1.8 }, { midi: 77, beat: 13, len: 0.9 },
  { midi: [67, 71], beat: 14, len: 1.8 }, { midi: 79, beat: 15, len: 0.9 },
  { midi: 76, beat: 16, len: 0.5 }, { midi: 72, beat: 16.5, len: 0.5 },
  { midi: 79, beat: 17, len: 0.5 }, { midi: 76, beat: 17.5, len: 0.5 },
  { midi: 74, beat: 18, len: 0.5 }, { midi: 71, beat: 18.5, len: 0.5 },
  { midi: 79, beat: 19, len: 0.5 }, { midi: 74, beat: 19.5, len: 0.5 },
  { midi: 72, beat: 20, len: 0.5 }, { midi: 69, beat: 20.5, len: 0.5 },
  { midi: 76, beat: 21, len: 0.5 }, { midi: 72, beat: 21.5, len: 0.5 },
  { midi: 71, beat: 22, len: 0.5 }, { midi: 67, beat: 22.5, len: 0.5 },
  { midi: 76, beat: 23, len: 0.5 }, { midi: 71, beat: 23.5, len: 0.5 },
  { midi: 81, beat: 24, len: 0.45 }, { midi: 79, beat: 24.5, len: 0.45 },
  { midi: 76, beat: 25, len: 0.45 }, { midi: 72, beat: 25.5, len: 0.45 },
  { midi: 74, beat: 26, len: 0.45 }, { midi: 77, beat: 26.5, len: 0.45 },
  { midi: 79, beat: 27, len: 0.45 }, { midi: 76, beat: 27.5, len: 0.45 },
  { midi: [60, 64, 67, 72], beat: 28, len: 2.5, vel: 0.95 },
];

// 7. 青烟墨雨（中国风流行独奏 · 原创五声音阶致敬）
const QINGYAN_RAW: RawBeat[] = [
  // Pentatonic ink-brush intro: A4 C5 D5 E5 G5 E5 D5 C5
  { midi: 69, beat: 0, len: 0.45 }, { midi: 72, beat: 0.5, len: 0.45 },
  { midi: 74, beat: 1, len: 0.45 }, { midi: 76, beat: 1.5, len: 0.9 },
  { midi: 79, beat: 2.5, len: 0.45 }, { midi: 76, beat: 3, len: 0.45 },
  { midi: 74, beat: 3.5, len: 0.45 },
  { midi: [60, 72], beat: 4, len: 1.35, vel: 0.86 },
  { midi: 74, beat: 5.5, len: 0.45 }, { midi: 76, beat: 6, len: 0.9 },
  { midi: [67, 74], beat: 7, len: 1.4 },
  // Flowing Chinoiserie chorus phrase
  { midi: [69, 76], beat: 8.5, len: 0.45 }, { midi: 79, beat: 9, len: 0.45 },
  { midi: 81, beat: 9.5, len: 0.9 }, { midi: 79, beat: 10.5, len: 0.45 },
  { midi: 76, beat: 11, len: 0.45 }, { midi: [65, 74], beat: 11.5, len: 1.3 },
  { midi: 72, beat: 13, len: 0.45 }, { midi: 74, beat: 13.5, len: 0.45 },
  { midi: [60, 76], beat: 14, len: 1.4, vel: 0.9 },
  { midi: 72, beat: 15.5, len: 0.45 }, { midi: [67, 74], beat: 16, len: 1.4 },
  // Guzheng-like descending cascade ending
  { midi: 81, beat: 17.5, len: 0.45 }, { midi: 79, beat: 18, len: 0.45 },
  { midi: 76, beat: 18.5, len: 0.45 }, { midi: 74, beat: 19, len: 0.45 },
  { midi: 72, beat: 19.5, len: 0.45 }, { midi: 69, beat: 20, len: 0.45 },
  { midi: 67, beat: 20.5, len: 0.45 }, { midi: 64, beat: 21, len: 0.45 },
  { midi: [60, 64, 69], beat: 21.5, len: 2.2, vel: 0.92 },
];

const QINGYAN_CUES: RawCue[] = [
  { beat: 0, chord: 'Am · C · G', lyric: '五声音阶水墨意境（原创中国风）' },
  { beat: 8.5, chord: 'Am · F · C · G', lyric: '副歌 · 舒展右手古筝式起伏' },
  { beat: 17.5, chord: 'Am · Em · Am', lyric: '尾声 · 下行五声轻柔落幕' },
];

// 8. 操场晴风（校园抒情弹唱 · 原创华语流行致敬）
const CAOCHANG_RAW: RawBeat[] = [
  { midi: [60, 64, 67], beat: 0, len: 0.9, vel: 0.8 },
  { midi: 72, beat: 1, len: 0.45 }, { midi: 76, beat: 1.5, len: 0.45 },
  { midi: [62, 67, 71], beat: 2, len: 0.9, vel: 0.8 },
  { midi: 74, beat: 3, len: 0.9 },
  { midi: [60, 64, 69], beat: 4, len: 0.9, vel: 0.82 },
  { midi: 72, beat: 5, len: 0.45 }, { midi: 76, beat: 5.5, len: 0.45 },
  { midi: [64, 67, 71], beat: 6, len: 0.9, vel: 0.82 },
  { midi: 74, beat: 7, len: 0.9 },
  { midi: [60, 65, 69], beat: 8, len: 0.9, vel: 0.84 },
  { midi: 72, beat: 9, len: 0.45 }, { midi: 74, beat: 9.5, len: 0.45 },
  { midi: [60, 64, 67], beat: 10, len: 0.9 },
  { midi: 76, beat: 11, len: 0.9 },
  { midi: [62, 65, 69], beat: 12, len: 0.9 },
  { midi: 74, beat: 13, len: 0.45 }, { midi: 72, beat: 13.5, len: 0.45 },
  { midi: [62, 67, 71], beat: 14, len: 1.2, vel: 0.88 },
  { midi: [60, 64, 67, 72], beat: 15.5, len: 2.0, vel: 0.94 },
];

const CAOCHANG_CUES: RawCue[] = [
  { beat: 0, chord: 'C · G', lyric: '微风吹过操场  白衬衫扬起青春' },
  { beat: 4, chord: 'Am · Em', lyric: '下课钟声响起  把心事写进和弦' },
  { beat: 8, chord: 'F · C', lyric: '晴朗蓝天之下  哼着夏天的旋律' },
  { beat: 12, chord: 'Dm · G · C', lyric: '愿这段歌声  陪你走过每个晴天' },
];

// 9. 旧巷夜曲（复古R&B流行独奏 · 原创新古典流行致敬）
const JIUXIANG_RAW: RawBeat[] = [
  // Expressive minor broken arpeggio with subtle chromatic neighbor
  { midi: 69, beat: 0, len: 0.45 }, { midi: 72, beat: 0.5, len: 0.45 },
  { midi: 76, beat: 1, len: 0.45 }, { midi: 75, beat: 1.5, len: 0.45 },
  { midi: 76, beat: 2, len: 0.9 }, { midi: 81, beat: 3, len: 0.45 },
  { midi: 79, beat: 3.5, len: 0.45 },
  { midi: [65, 76], beat: 4, len: 0.9, vel: 0.86 },
  { midi: 74, beat: 5, len: 0.45 }, { midi: 72, beat: 5.5, len: 0.45 },
  { midi: [62, 71], beat: 6, len: 0.9, vel: 0.86 },
  { midi: 72, beat: 7, len: 0.45 }, { midi: 74, beat: 7.5, len: 0.45 },
  { midi: [64, 76], beat: 8, len: 0.9, vel: 0.9 },
  { midi: 79, beat: 9, len: 0.45 }, { midi: 81, beat: 9.5, len: 0.45 },
  { midi: 80, beat: 10, len: 0.45 }, { midi: 81, beat: 10.5, len: 0.9 },
  // Neo-classical sweeping run
  { midi: 79, beat: 11.5, len: 0.4 }, { midi: 76, beat: 11.9, len: 0.4 },
  { midi: 74, beat: 12.3, len: 0.4 }, { midi: 72, beat: 12.7, len: 0.4 },
  { midi: [60, 71], beat: 13.2, len: 1.2 }, { midi: 74, beat: 14.5, len: 0.45 },
  { midi: [60, 64, 69], beat: 15.2, len: 2.2, vel: 0.94 },
];

const JIUXIANG_CUES: RawCue[] = [
  { beat: 0, chord: 'Am · F · Dm', lyric: '新古典流行前奏（原创 R&B 风格）' },
  { beat: 8, chord: 'E7 · Am · G', lyric: '半音经过音点缀夜曲张力' },
  { beat: 11.5, chord: 'F · Em · Am', lyric: '快速分解跑动优雅收音' },
];

export const BUILTIN_SONGS: readonly SongChart[] = [
  // Pop Sing-Along & Solo First (including original Chinoiserie & Mandopop-style tributes!)
  compileSong(
    'qingyan-chinoiserie',
    '青烟墨雨（中国风原创）',
    '国风流行 · 致敬经典',
    'pop',
    '独奏',
    '进阶',
    88,
    '原创五声音阶中国风流行独奏，融入古筝式起伏琶音',
    1.5,
    QINGYAN_RAW,
    QINGYAN_CUES,
  ),
  compileSong(
    'caochang-sing',
    '操场晴风（校园原创）',
    '华语弹唱 · 致敬青春',
    'pop',
    '弹唱',
    '适中',
    94,
    '轻快温暖的校园抒情弹唱进行，附实时和弦与原创唱词',
    1.5,
    CAOCHANG_RAW,
    CAOCHANG_CUES,
  ),
  compileSong(
    'jiuxiang-rnb',
    '旧巷夜曲（复古R&B原创）',
    '新古典流行 · 独奏',
    'pop',
    '独奏',
    '挑战',
    106,
    '带半音修饰的复古小调 R&B 独奏，兼顾浪漫与律动',
    1.4,
    JIUXIANG_RAW,
    JIUXIANG_CUES,
  ),
  compileSong(
    'qingyu-sing',
    '晴雨（抒情流行）',
    '流行弹唱 · 1645',
    'pop',
    '弹唱',
    '适中',
    86,
    '经典抒情流行和弦织体，配实时和弦与唱词提示',
    1.5,
    QINGYU_SING_RAW,
    QINGYU_CUES,
  ),
  compileSong(
    'xiaye-solo',
    '夏夜告白',
    '流行钢琴独奏',
    'pop',
    '独奏',
    '进阶',
    102,
    '明亮清爽的五声音阶流行独奏，旋律动听上口',
    1.4,
    XIAYE_SOLO_RAW,
    XIAYE_CUES,
  ),
  compileSong(
    'chengshi-sing',
    '城市微光（抒情流行）',
    '流行弹唱 · 4536',
    'pop',
    '弹唱',
    '适中',
    82,
    '温暖都市流行七和弦伴奏，适合自弹自唱练习',
    1.5,
    CHENGSHI_SING_RAW,
    CHENGSHI_CUES,
  ),
  compileSong(
    'fengqi-solo',
    '风起时',
    '抒情流行独奏',
    'pop',
    '独奏',
    '挑战',
    96,
    '流动性琶音前奏与层层递进的副歌独奏',
    1.4,
    FENGQI_SOLO_RAW,
    FENGQI_CUES,
  ),
  compileSong(
    'jasmine-pop',
    '茉莉花（流行改编）',
    '国风流行独奏',
    'pop',
    '独奏',
    '入门',
    94,
    '经典民歌重新编配流行钢琴和声，温柔好弹',
    1.5,
    JASMINE_POP_RAW,
    JASMINE_CUES,
  ),
  compileSong(
    'birthday-sing',
    '生日快乐（流行和弦）',
    '欢快弹唱谱',
    'pop',
    '弹唱',
    '入门',
    100,
    '聚会必备的欢快流行和弦弹唱谱，轻松上手',
    1.4,
    BIRTHDAY_SING_RAW,
    BIRTHDAY_CUES,
  ),
  // Classical Repertoire
  compileSong(
    'twinkle',
    '小星星变奏曲',
    '莫扎特 · 改编',
    'classic',
    '独奏',
    '入门',
    92,
    '轻快明亮的入门旋律，熟悉键位与节奏判定',
    1.5,
    TWINKLE_RAW,
  ),
  compileSong(
    'ode-to-joy',
    '欢乐颂',
    '贝多芬',
    'classic',
    '独奏',
    '适中',
    108,
    '庄严悠扬的古典主题，加入简单和弦伴奏',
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
    118,
    '黑白键交替的经典回旋曲动机，考验灵巧度',
    1.4,
    FUR_ELISE_RAW,
  ),
  compileSong(
    'canon',
    '卡农',
    '帕赫贝尔',
    'classic',
    '独奏',
    '挑战',
    112,
    '流动的琶音织体与双音和弦，层次丰富',
    1.4,
    CANON_RAW,
  ),
];

const C_MAJOR_SCALE = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83];

export function generateRandomChart(
  seedNoteCount = 36,
  bpm = 104,
  rng: () => number = Math.random,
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

    beat += lenBeats;
  }

  notes.sort((a, b) => a.time - b.time || a.midi - b.midi);
  const lastEnd = notes.length > 0 ? Math.max(...notes.map((n) => n.time + n.duration)) : leadInSec;

  return {
    id: 'random',
    title: '随机即兴练习',
    composer: 'C 大调旋律生成',
    category: 'random',
    style: '即兴',
    difficulty: '随机',
    bpm,
    description: '随机下落的调内音符与和弦，每次开局都是全新乐段',
    notes,
    cues: [{ time: leadInSec, chord: 'C 调即兴', lyric: '跟随下落音符自由练习' }],
    durationSec: Number((lastEnd + 1.5).toFixed(3)),
    isRandom: true,
  };
}
