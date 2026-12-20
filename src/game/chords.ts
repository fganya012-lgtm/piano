import {
  FIRST_MIDI,
  LAST_MIDI,
  getKeyboardSpec,
  type KeyboardMode,
} from './notes';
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
  | 'inversions'
  | 'extended_9'
  | 'jazz_251';

export interface PopSongReference {
  id: string;
  title: string;
  artist: string;
  bpm: number;
  patternId: ChordPatternId;
  rhythmId: ChordRhythmId;
  feel: string;
}

export interface ChordDrillDef {
  id: ChordDrillId;
  label: string;
  shortLabel: string;
  description: string;
  progressionLabel: string;
  difficulty: '入门' | '适中' | '进阶';
  defaultBpm: number;
  popSongs: readonly PopSongReference[];
}

export type ChordPatternId =
  | 'block'
  | 'arp_up'
  | 'arp_down'
  | 'arp_updown'
  | 'alberti'
  | 'pop_ballad';

export type ChordRhythmId =
  | 'whole'
  | 'half'
  | 'quarter'
  | 'synco'
  | 'eighth'
  | 'waltz'
  | 'custom';

export interface ChordPatternDef {
  id: ChordPatternId;
  label: string;
  shortLabel: string;
  description: string;
}

export const CHORD_PATTERNS: readonly ChordPatternDef[] = [
  { id: 'block', label: '柱式和弦', shortLabel: '柱式', description: '所有音同时按下，训练手型与和声感' },
  { id: 'arp_up', label: '上行分解', shortLabel: '上行分解', description: '从低音到高音逐音上行琶音' },
  { id: 'arp_down', label: '下行分解', shortLabel: '下行分解', description: '从高音到低音逐音下行琶音' },
  { id: 'arp_updown', label: '往返分解', shortLabel: '往返分解', description: '上行再回落的连贯波浪式分解' },
  { id: 'alberti', label: '阿尔贝蒂', shortLabel: '阿尔贝蒂', description: '经典「低-高-中-高」钢琴伴奏型' },
  { id: 'pop_ballad', label: '抒情伴奏', shortLabel: '抒情伴奏', description: '根音分解衔接高音双音，流行弹唱必备' },
];

export interface ChordRhythmDef {
  id: ChordRhythmId;
  label: string;
  shortLabel: string;
  stepsPerBar: number;
  beatsPerBar: number;
  pattern: readonly boolean[];
}

export const DEFAULT_CUSTOM_RHYTHM_STEPS: readonly boolean[] = [
  true, false, true, true, false, true, true, false,
];

export const CHORD_RHYTHMS: readonly ChordRhythmDef[] = [
  {
    id: 'whole',
    label: '全音符',
    shortLabel: '全音符',
    stepsPerBar: 8,
    beatsPerBar: 4,
    pattern: [true, false, false, false, false, false, false, false],
  },
  {
    id: 'half',
    label: '二分节奏',
    shortLabel: '二分',
    stepsPerBar: 8,
    beatsPerBar: 4,
    pattern: [true, false, false, false, true, false, false, false],
  },
  {
    id: 'quarter',
    label: '每拍一击',
    shortLabel: '四分',
    stepsPerBar: 8,
    beatsPerBar: 4,
    pattern: [true, false, true, false, true, false, true, false],
  },
  {
    id: 'synco',
    label: '流行切分',
    shortLabel: '切分',
    stepsPerBar: 8,
    beatsPerBar: 4,
    pattern: [true, false, true, true, false, true, false, true],
  },
  {
    id: 'eighth',
    label: '八分流动',
    shortLabel: '八分',
    stepsPerBar: 8,
    beatsPerBar: 4,
    pattern: [true, true, true, true, true, true, true, true],
  },
  {
    id: 'waltz',
    label: '华尔兹 3/4',
    shortLabel: '华尔兹',
    stepsPerBar: 6,
    beatsPerBar: 3,
    pattern: [true, false, true, false, true, false],
  },
  {
    id: 'custom',
    label: '自定义节奏',
    shortLabel: '自定义',
    stepsPerBar: 8,
    beatsPerBar: 4,
    pattern: DEFAULT_CUSTOM_RHYTHM_STEPS,
  },
];

export interface ChordPracticeOptions {
  patternId?: ChordPatternId;
  rhythmId?: ChordRhythmId;
  customSteps?: readonly boolean[];
  bpm?: number;
  refSongId?: string | null;
  keyboardMode?: KeyboardMode;
}

export const CHORD_DRILLS: readonly ChordDrillDef[] = [
  {
    id: 'diatonic',
    label: '顺阶七和弦级数',
    shortLabel: '顺阶和弦',
    description: 'I – ii – iii – IV – V – vi – vii° 全级数三和弦',
    progressionLabel: 'I – ii – iii – IV – V – vi – vii° – I',
    difficulty: '入门',
    defaultBpm: 72,
    popSongs: [
      {
        id: 'let_it_be',
        title: 'Let It Be',
        artist: 'The Beatles',
        bpm: 72,
        patternId: 'block',
        rhythmId: 'half',
        feel: '沉稳温暖 · 大三和弦推进',
      },
      {
        id: 'childhood',
        title: '童年',
        artist: '罗大佑',
        bpm: 108,
        patternId: 'block',
        rhythmId: 'quarter',
        feel: '明快校园 · 顺阶弹唱入门',
      },
      {
        id: 'little_lucky',
        title: '小幸运',
        artist: '田馥甄',
        bpm: 78,
        patternId: 'pop_ballad',
        rhythmId: 'eighth',
        feel: '青春抒情 · 平滑级数爬升',
      },
    ],
  },
  {
    id: 'pop_1645',
    label: '流行万能 1-6-4-5',
    shortLabel: '流行1-6-4-5',
    description: '经典抒情进行 I – vi – IV – V',
    progressionLabel: 'I – vi – IV – V',
    difficulty: '入门',
    defaultBpm: 76,
    popSongs: [
      {
        id: 'moon_heart',
        title: '月亮代表我的心',
        artist: '邓丽君',
        bpm: 72,
        patternId: 'pop_ballad',
        rhythmId: 'eighth',
        feel: '温柔经典 · 最适合开口哼唱',
      },
      {
        id: 'stand_by_me',
        title: 'Stand By Me',
        artist: 'Ben E. King',
        bpm: 116,
        patternId: 'block',
        rhythmId: 'synco',
        feel: '轻快切分 · 经典律动伴奏',
      },
      {
        id: 'perfect_ed',
        title: 'Perfect',
        artist: 'Ed Sheeran',
        bpm: 64,
        patternId: 'arp_updown',
        rhythmId: 'waltz',
        feel: '三拍摇曳 · 浪漫分解琵音',
      },
      {
        id: 'baby_jb',
        title: 'Baby',
        artist: 'Justin Bieber',
        bpm: 104,
        patternId: 'alberti',
        rhythmId: 'eighth',
        feel: '俏皮轻盈 · 流动伴奏练习',
      },
    ],
  },
  {
    id: 'pop_4536',
    label: '黄金 4-5-3-6-2-5-1',
    shortLabel: '黄金4536251',
    description: '华语与日系流行最常用进行',
    progressionLabel: 'IV – V – iii – vi – ii – V – I',
    difficulty: '适中',
    defaultBpm: 74,
    popSongs: [
      {
        id: 'love_confession',
        title: '告白气球',
        artist: '周杰伦',
        bpm: 90,
        patternId: 'pop_ballad',
        rhythmId: 'synco',
        feel: '甜美轻快 · 切分流行律动',
      },
      {
        id: 'suddenly_miss_you',
        title: '突然好想你',
        artist: '五月天',
        bpm: 74,
        patternId: 'pop_ballad',
        rhythmId: 'eighth',
        feel: '情绪层层推进 · 抒情弹唱',
      },
      {
        id: 'first_love',
        title: 'First Love',
        artist: '宇多田光',
        bpm: 68,
        patternId: 'arp_up',
        rhythmId: 'eighth',
        feel: '清澈晶莹 · 上行分解伴奏',
      },
      {
        id: 'promised_happiness',
        title: '说好的幸福呢',
        artist: '周杰伦',
        bpm: 72,
        patternId: 'arp_updown',
        rhythmId: 'eighth',
        feel: '细腻婉转 · 往返琶音铺底',
      },
    ],
  },
  {
    id: 'triads',
    label: '大/小/增/减三和弦',
    shortLabel: '三和弦色彩',
    description: '对比大三、小三、增三、减三听感与手型',
    progressionLabel: 'I – i – I+ – i° – IV – iv – V – I',
    difficulty: '适中',
    defaultBpm: 68,
    popSongs: [
      {
        id: 'creep',
        title: 'Creep',
        artist: 'Radiohead',
        bpm: 92,
        patternId: 'block',
        rhythmId: 'quarter',
        feel: '大转小反差 · 情绪张力十足',
      },
      {
        id: 'hotel_california',
        title: 'Hotel California',
        artist: 'Eagles',
        bpm: 76,
        patternId: 'arp_up',
        rhythmId: 'eighth',
        feel: '叙事色彩 · 层次分明分解音',
      },
      {
        id: 'black_humor',
        title: '黑色幽默',
        artist: '周杰伦',
        bpm: 70,
        patternId: 'pop_ballad',
        rhythmId: 'half',
        feel: '增减和弦过渡 · 细腻伤感',
      },
    ],
  },
  {
    id: 'sevenths',
    label: '七和弦色彩练习',
    shortLabel: '七和弦',
    description: 'maj7 / 7 / m7 / m7b5 爵士与 R&B 常用四音和弦',
    progressionLabel: 'Imaj7 – ii7 – iii7 – IVmaj7 – V7 – vi7 – viiø7',
    difficulty: '进阶',
    defaultBpm: 64,
    popSongs: [
      {
        id: 'simple_love',
        title: '简单爱',
        artist: '周杰伦',
        bpm: 92,
        patternId: 'block',
        rhythmId: 'synco',
        feel: '慵懒清新 · 轻爵士切分感',
      },
      {
        id: 'just_two_of_us',
        title: 'Just the Two of Us',
        artist: 'Bill Withers',
        bpm: 96,
        patternId: 'pop_ballad',
        rhythmId: 'synco',
        feel: '城市灵魂乐 · 醇厚七和弦',
      },
      {
        id: 'ordinary_friend',
        title: '普通朋友',
        artist: '陶喆',
        bpm: 82,
        patternId: 'arp_updown',
        rhythmId: 'eighth',
        feel: '丝滑 R&B · 都市转音氛围',
      },
    ],
  },
  {
    id: 'inversions',
    label: '转位和弦练习',
    shortLabel: '转位练习',
    description: '原位 · 第一转位 · 第二转位连续变换',
    progressionLabel: 'I / IV / V / vi 原位 → 一转 → 二转',
    difficulty: '进阶',
    defaultBpm: 66,
    popSongs: [
      {
        id: 'later',
        title: '后来',
        artist: '刘若英',
        bpm: 74,
        patternId: 'alberti',
        rhythmId: 'eighth',
        feel: '低音顺阶连接 · 温柔叙事',
      },
      {
        id: 'my_heart_go_on',
        title: 'My Heart Will Go On',
        artist: 'Céline Dion',
        bpm: 96,
        patternId: 'arp_updown',
        rhythmId: 'half',
        feel: '宏大抒情 · 转位托举主旋律',
      },
      {
        id: 'hey_jude',
        title: 'Hey Jude',
        artist: 'The Beatles',
        bpm: 74,
        patternId: 'block',
        rhythmId: 'quarter',
        feel: '合唱推进 · 平滑换把伴奏',
      },
    ],
  },
  {
    id: 'extended_9',
    label: '扩展九/十一和弦',
    shortLabel: '九/十一和弦',
    description: 'maj9 / m9 / 9 / add9 都市与抒情高级五音和弦',
    progressionLabel: 'Imaj9 – vi9 – ii11 – V13',
    difficulty: '进阶',
    defaultBpm: 72,
    popSongs: [
      {
        id: 'isnt_she_lovely',
        title: "Isn't She Lovely",
        artist: 'Stevie Wonder',
        bpm: 112,
        patternId: 'block',
        rhythmId: 'synco',
        feel: '明亮律动 · 灵魂乐九和弦色彩',
      },
      {
        id: 'autumn_leaves_ext',
        title: 'Autumn Leaves',
        artist: 'Joseph Kosma',
        bpm: 84,
        patternId: 'pop_ballad',
        rhythmId: 'eighth',
        feel: '秋日微醺 · 细腻扩展和弦流动',
      },
      {
        id: 'ordinary_friend_ext',
        title: '普通朋友',
        artist: '陶喆',
        bpm: 80,
        patternId: 'arp_updown',
        rhythmId: 'eighth',
        feel: '丝滑 R&B · 建议切至 37 键弹奏',
      },
    ],
  },
  {
    id: 'jazz_251',
    label: '爵士 2-5-1 高级连接',
    shortLabel: '爵士2-5-1',
    description: 'ii9 – V13 – Imaj9 双手宽排列爵士进行',
    progressionLabel: 'ii9 – V13 – Imaj9 – VI7alt',
    difficulty: '进阶',
    defaultBpm: 82,
    popSongs: [
      {
        id: 'fly_me_moon',
        title: 'Fly Me to the Moon',
        artist: 'Frank Sinatra',
        bpm: 116,
        patternId: 'pop_ballad',
        rhythmId: 'synco',
        feel: '摇摆经典 · 爵士 2-5-1 教科书',
      },
      {
        id: 'sunday_morning',
        title: 'Sunday Morning',
        artist: 'Maroon 5',
        bpm: 88,
        patternId: 'block',
        rhythmId: 'synco',
        feel: '慵懒周末 · 轻爵士切分弹唱',
      },
      {
        id: 'la_vie_en_rose',
        title: 'La Vie en Rose',
        artist: 'Édith Piaf',
        bpm: 76,
        patternId: 'arp_up',
        rhythmId: 'half',
        feel: '复古浪漫 · 宽音域柔和铺陈',
      },
    ],
  },
];

export function findPopSongRef(
  drillId: ChordDrillId,
  refSongId?: string | null,
): PopSongReference | null {
  if (!refSongId) return null;
  const drill = CHORD_DRILLS.find((d) => d.id === drillId);
  if (!drill) return null;
  return drill.popSongs.find((s) => s.id === refSongId) ?? null;
}

const SHORT_DEGREES: Record<ChordDrillId, readonly string[]> = {
  diatonic: ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°', 'I'],
  pop_1645: ['I', 'vi', 'IV', 'V', 'I', 'vi', 'IV', 'V'],
  pop_4536: ['IV', 'V', 'iii', 'vi', 'ii', 'V', 'I', 'I'],
  triads: ['I', 'i', 'I+', 'i°', 'IV', 'iv', 'V', 'I'],
  sevenths: ['Imaj7', 'ii7', 'iii7', 'IVmaj7', 'V7', 'vi7', 'viiø7', 'Imaj7'],
  inversions: ['I', 'I/3', 'I/5', 'IV', 'IV/3', 'IV/5', 'V', 'V/3', 'V/5', 'vi', 'vi/3', 'vi/5'],
  extended_9: ['Imaj9', 'vi9', 'ii11', 'V13', 'Imaj9', 'IVmaj9', 'ii9', 'V9'],
  jazz_251: ['ii9', 'V13', 'Imaj9', 'VI7alt', 'ii9', 'V9', 'Imaj9', 'Imaj9'],
};

const SING_HINTS: Record<ChordDrillId, readonly string[]> = {
  diatonic: [
    '稳稳落在主音 · 跟着「啦」轻声起句',
    '略微抬起情绪 · 衔接自然上行',
    '柔和过渡音色 · 放慢呼吸',
    '视野打开 · 适合托起副歌第一句',
    '蓄力上扬 · 准备推向情绪高点',
    '转入温柔内敛 · 放轻音量哼唱',
    '略带悬念感 · 不要急着落音',
    '回到主场 · 长音收束放松',
  ],
  pop_1645: [
    '起句稳稳进入 · 跟着第一拍轻唱「啦」',
    '转入深情小调 · 声音放软带点画面感',
    '副歌温暖铺开 · 像把旋律托在云上',
    '情绪轻轻推高 · 留出呼吸衔接下一遍',
    '第二遍更投入 · 试着加一点旋律起伏',
    '轻轻低声回应 · 营造倾诉感',
    '打开胸腔托住长音 · 渐强进入结尾',
    '属音留白蓄力 · 最后自然落回主音',
  ],
  pop_4536: [
    '王道起手 · 从四级明亮张开',
    '迅速上扬 · 情绪往高处推进',
    '转到三级微凉 · 轻轻收住气口',
    '落进六级抒情 · 最适合拉长尾音',
    '稳稳承接过渡 · 放缓语速唱清楚',
    '蓄力准备解决 · 气息往前送',
    '舒展回到一级 · 副歌圆满落地',
    '保持余韵停留 · 准备重新循环',
  ],
  triads: [
    '明亮稳定 · 听听大三和弦的阳光感',
    '瞬间微暗 · 感受小三和弦的柔和感',
    '张力拉满 · 增三和弦像悬在半空',
    '紧凑收缩 · 减三和弦带着神秘感',
    '回到温暖开阔 · 放开呼吸哼唱',
    '经典催泪小四级 · 声音轻柔落下',
    '提振蓄力 · 准备回到明亮主音',
    '圆满解决 · 对比刚才所有色彩',
  ],
  sevenths: [
    '都市松弛感 · 大七和弦温柔包裹',
    '微酸柔和 · 小七和弦带出爵士味',
    '慵懒漫步 · 轻点节拍跟着律动',
    '宽广通透 · 像傍晚微风吹过',
    '经典属七推动 · 制造强烈解决欲望',
    '温润内敛 · 放慢转音细细品味',
    '微醺悬念 · 半减七铺垫转折',
    '柔光收尾 · 留着余音轻松呼吸',
  ],
  inversions: [
    '根音落地 · 稳稳建立调性',
    '低音抬高 · 手腕平移保持连贯',
    '二转位飘浮感 · 准备滑向下个和弦',
    '明亮展开 · 试着哼出高音线条',
    '平滑连接 · 少跳动多歌唱',
    '柔和过渡 · 保持手型松弛',
    '蓄力推进 · 声音渐渐打开',
    '精致衔接 · 听低音线往上走',
    '情绪高点 · 长音轻轻托住',
    '温柔小调 · 倾诉感起句',
    '呼吸延续 · 不要断开乐句',
    '稳稳收束 · 完成一轮平滑低音线',
  ],
  extended_9: [
    '大九铺开 · 像夜空一样宽广晶莹',
    '小九微醺 · 放慢语速轻轻哼出转音',
    '十一悬空 · 留一点空灵呼吸感',
    '十三属音 · 爵士色彩温暖推动',
    '回到大九 · 保持高音轻柔发亮',
    '下属大九 · 色彩柔和如黄昏微风',
    '小九过渡 · 低音稳住上声部飘逸',
    '九音属和弦 · 轻松收束到下一轮',
  ],
  jazz_251: [
    '小九起手 · 踩着摇摆律动轻轻点拍',
    '十三属和弦 · 带出经典爵士张力',
    '大九解决 · 舒展吐气稳稳落座',
    '变化属七 · 制造下一轮华丽转身',
    '再次进入二九 · 声音松弛像聊天一样',
    '九音属推进 · 轻挑尾音准备回归',
    '大九绽放 · 听低音与高音的宽广间距',
    '温柔余韵 · 慢慢淡出结束本段',
  ],
};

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
 * Builds sorted, unique MIDI note numbers strictly inside the active keyboard range.
 * Standard mode (24 keys, C4..B5) keeps compact playable voicings.
 * Complex mode (37 keys, C3..C6) adds a bass root in C3..B3 and unfolds upper extensions!
 */
export function buildChordMidiNotes(
  rootPc: number,
  intervals: readonly number[],
  inversion = 0,
  keyboardMode: KeyboardMode = 'standard',
): number[] {
  const normRoot = ((rootPc % 12) + 12) % 12;

  if (keyboardMode === 'complex') {
    const spec = getKeyboardSpec('complex'); // C3 (48) .. C6 (84)
    const invIdx = Math.min(Math.max(0, inversion), Math.max(0, intervals.length - 1));
    const bassInterval = intervals[invIdx] ?? 0;
    const bassMidi = spec.firstMidi + ((normRoot + bassInterval) % 12); // Always C3..B3

    // Build upper voicing cleanly above C4 (60) without collapsing 9ths/11ths/13ths
    let upper = intervals.map((semi) => 60 + normRoot + semi);
    // Keep wide extensions comfortably below C6 (84)
    while (upper.length > 0 && upper[upper.length - 1] > spec.lastMidi && upper[0] - 12 >= 60) {
      upper = upper.map((m) => m - 12);
    }
    for (let i = 0; i < upper.length; i++) {
      while (upper[i] > spec.lastMidi) upper[i] -= 12;
      while (upper[i] < 60) upper[i] += 12;
    }

    // For inversions, omit duplicated upper bass tone only if chord stays >= 3 notes
    const combined = Array.from(new Set([bassMidi, ...upper])).sort((a, b) => a - b);
    // Cap at 6 simultaneous notes so lane beams & polyphony remain super readable
    return combined.length > 6 ? combined.slice(0, 6) : combined;
  }

  const baseRoot = FIRST_MIDI + normRoot;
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

  // If any note still exceeds B5 (e.g. wide 7th/9th chord on high roots), fold it down into [60, 83]
  for (let i = 0; i < notes.length; i++) {
    while (notes[i] > LAST_MIDI) notes[i] -= 12;
    while (notes[i] < FIRST_MIDI) notes[i] += 12;
  }

  // Deduplicate and sort ascending
  return Array.from(new Set(notes)).sort((a, b) => a - b);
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

  if (drillId === 'extended_9') {
    return [
      { rootPc: scaleRoot(1), intervals: [0, 4, 7, 11, 14], symbolSuffix: 'maj9', degreeLabel: 'Imaj9 大九', inversion: 0 },
      { rootPc: scaleRoot(6), intervals: [0, 3, 7, 10, 14], symbolSuffix: 'm9', degreeLabel: 'vi9 小九', inversion: 0 },
      { rootPc: scaleRoot(2), intervals: [0, 3, 7, 10, 17], symbolSuffix: 'm11', degreeLabel: 'ii11 小十一', inversion: 0 },
      { rootPc: scaleRoot(5), intervals: [0, 4, 10, 14, 21], symbolSuffix: '13', degreeLabel: 'V13 属十三', inversion: 0 },
      { rootPc: scaleRoot(1), intervals: [0, 4, 7, 11, 14], symbolSuffix: 'maj9', degreeLabel: 'Imaj9 大九', inversion: 0 },
      { rootPc: scaleRoot(4), intervals: [0, 4, 7, 11, 14], symbolSuffix: 'maj9', degreeLabel: 'IVmaj9 大九', inversion: 0 },
      { rootPc: scaleRoot(2), intervals: [0, 3, 7, 10, 14], symbolSuffix: 'm9', degreeLabel: 'ii9 小九', inversion: 0 },
      { rootPc: scaleRoot(5), intervals: [0, 4, 7, 10, 14], symbolSuffix: '9', degreeLabel: 'V9 属九', inversion: 0 },
    ];
  }

  if (drillId === 'jazz_251') {
    return [
      { rootPc: scaleRoot(2), intervals: [0, 3, 7, 10, 14], symbolSuffix: 'm9', degreeLabel: 'ii9 小九', inversion: 0 },
      { rootPc: scaleRoot(5), intervals: [0, 4, 10, 14, 21], symbolSuffix: '13', degreeLabel: 'V13 属十三', inversion: 0 },
      { rootPc: scaleRoot(1), intervals: [0, 4, 7, 11, 14], symbolSuffix: 'maj9', degreeLabel: 'Imaj9 大九', inversion: 0 },
      { rootPc: scaleRoot(6), intervals: [0, 4, 7, 10, 15], symbolSuffix: '7#9', degreeLabel: 'VI7alt 变化属七', inversion: 0 },
      { rootPc: scaleRoot(2), intervals: [0, 3, 7, 10, 14], symbolSuffix: 'm9', degreeLabel: 'ii9 小九', inversion: 0 },
      { rootPc: scaleRoot(5), intervals: [0, 4, 7, 10, 14], symbolSuffix: '9', degreeLabel: 'V9 属九', inversion: 0 },
      { rootPc: scaleRoot(1), intervals: [0, 4, 7, 11, 14], symbolSuffix: 'maj9', degreeLabel: 'Imaj9 大九', inversion: 0 },
      { rootPc: scaleRoot(1), intervals: [0, 4, 7, 11, 14], symbolSuffix: 'maj9', degreeLabel: 'Imaj9 余韵收束', inversion: 0 },
    ];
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

export function resolveRhythmSteps(
  rhythmId: ChordRhythmId,
  customSteps?: readonly boolean[],
): { steps: boolean[]; beatsPerBar: number } {
  const def = CHORD_RHYTHMS.find((r) => r.id === rhythmId) ?? CHORD_RHYTHMS[0];
  if (rhythmId === 'custom') {
    const raw =
      customSteps && customSteps.length === 8
        ? [...customSteps]
        : [...DEFAULT_CUSTOM_RHYTHM_STEPS];
    // Guarantee at least one active step so a chart is never silently empty
    if (!raw.some(Boolean)) {
      raw[0] = true;
    }
    return { steps: raw, beatsPerBar: 4 };
  }
  return { steps: [...def.pattern], beatsPerBar: def.beatsPerBar };
}

/**
 * Picks the exact MIDI note(s) to strike on a given rhythmic hit index
 * inside a chord measure, based on the selected accompaniment texture.
 */
export function getChordPatternHitNotes(
  midis: readonly number[],
  patternId: ChordPatternId,
  hitIdx: number,
): number[] {
  const len = midis.length;
  if (len === 0) return [];
  if (patternId === 'block' || len === 1) {
    return [...midis];
  }

  if (patternId === 'arp_up') {
    return [midis[hitIdx % len]];
  }

  if (patternId === 'arp_down') {
    return [midis[len - 1 - (hitIdx % len)]];
  }

  if (patternId === 'arp_updown') {
    const cycle: number[] = [];
    for (let i = 0; i < len; i++) cycle.push(i);
    for (let i = len - 2; i >= 1; i--) cycle.push(i);
    return [midis[cycle[hitIdx % cycle.length]]];
  }

  if (patternId === 'alberti') {
    const order =
      len === 2
        ? [0, 1]
        : len === 3
          ? [0, 2, 1, 2]
          : [0, 3, 1, 2];
    return [midis[order[hitIdx % order.length]]];
  }

  // 'pop_ballad': lush half-broken accompaniment blending single tones & upper double-stops
  const triadPattern: number[][] = [
    [0],
    [1],
    [2],
    [1],
    [0, 2],
    [1],
    [2],
    [1],
  ];
  const seventhPattern: number[][] = [
    [0],
    [1],
    [2],
    [3],
    [0, 2],
    [1, 3],
    [2],
    [1],
  ];
  const fifthPattern: number[][] = [
    [0],
    [1],
    [2],
    [3, 4],
    [0, 2],
    [1, 3],
    [2, 4],
    [1],
  ];
  const table = len >= 5 ? fifthPattern : len >= 4 ? seventhPattern : triadPattern;
  const indices = table[hitIdx % table.length];
  return Array.from(new Set(indices.map((idx) => midis[Math.min(idx, len - 1)]))).sort((a, b) => a - b);
}

export function generateChordPracticeChart(
  rootPc: number,
  drillId: ChordDrillId,
  bpmOrOptions?: number | ChordPracticeOptions,
): SongChart {
  const opts: ChordPracticeOptions =
    typeof bpmOrOptions === 'number'
      ? { bpm: bpmOrOptions }
      : (bpmOrOptions ?? {});

  const keyDef = MUSICAL_KEYS.find((k) => k.pc === ((rootPc % 12) + 12) % 12) ?? MUSICAL_KEYS[0];
  const drillDef = CHORD_DRILLS.find((d) => d.id === drillId) ?? CHORD_DRILLS[0];
  const patternId: ChordPatternId = opts.patternId ?? 'block';
  const rhythmId: ChordRhythmId = opts.rhythmId ?? 'whole';
  const patternDef = CHORD_PATTERNS.find((p) => p.id === patternId) ?? CHORD_PATTERNS[0];
  const rhythmDef = CHORD_RHYTHMS.find((r) => r.id === rhythmId) ?? CHORD_RHYTHMS[0];
  const { steps, beatsPerBar } = resolveRhythmSteps(rhythmId, opts.customSteps);

  const resolvedBpm = Math.max(48, Math.min(160, Math.round(opts.bpm ?? drillDef.defaultBpm)));
  const secPerBeat = 60 / resolvedBpm;
  const secPerStep = secPerBeat * 0.5; // eighth-note grid
  const leadInSec = 1.6;
  const barDurationBeats =
    patternId === 'block' && rhythmId === 'whole' && opts.bpm === undefined && typeof bpmOrOptions !== 'object'
      ? drillId === 'inversions'
        ? 2.5
        : 3.0
      : beatsPerBar;
  const barDurationSec = barDurationBeats * secPerBeat;

  const activeStepIndices: number[] = [];
  for (let s = 0; s < steps.length; s++) {
    if (steps[s]) activeStepIndices.push(s);
  }

  const keyboardMode: KeyboardMode = opts.keyboardMode ?? 'standard';
  const kbSpec = getKeyboardSpec(keyboardMode);
  const sequence = buildDrillSequence(keyDef.pc, drillId);
  const degreeTokens = [...(SHORT_DEGREES[drillId] ?? [])];
  const singHints = SING_HINTS[drillId] ?? [];
  const refSong = findPopSongRef(drillId, opts.refSongId);
  const refSongLabel = refSong ? `《${refSong.title}》· ${refSong.artist}` : undefined;
  const notes: SongNoteEvent[] = [];
  const cues: SongCueEvent[] = [];
  let nextId = 0;

  sequence.forEach((spec, idx) => {
    const barStart = leadInSec + idx * barDurationSec;
    const midis = buildChordMidiNotes(spec.rootPc, spec.intervals, spec.inversion, keyboardMode);

    if (activeStepIndices.length === 1 && patternId !== 'block') {
      // Single-hit bar with a broken pattern -> expressive rolled arpeggio across chord tones
      const rollMidis = patternId === 'arp_down' ? [...midis].reverse() : [...midis];
      const stepOffset = Math.min(0.16, Math.max(0.085, barDurationSec * 0.085));
      const hitStart = barStart + activeStepIndices[0] * secPerStep;
      rollMidis.forEach((midi, toneIdx) => {
        const time = Number((hitStart + toneIdx * stepOffset).toFixed(4));
        const remain = Math.max(0.28, barStart + barDurationSec - time - 0.12);
        notes.push({
          id: nextId++,
          midi,
          time,
          duration: Number(remain.toFixed(4)),
          velocity: toneIdx === 0 ? 0.88 : 0.76,
        });
      });
    } else {
      activeStepIndices.forEach((stepIdx, hitIdx) => {
        const nextActiveStep =
          hitIdx + 1 < activeStepIndices.length ? activeStepIndices[hitIdx + 1] : steps.length;
        const stepSpan = Math.max(1, nextActiveStep - stepIdx);
        const time = Number((barStart + stepIdx * secPerStep).toFixed(4));
        const rawDur =
          patternId === 'block' && activeStepIndices.length === 1
            ? Math.max(0.35, barDurationSec - 0.45 * secPerBeat)
            : Math.max(0.16, stepSpan * secPerStep * (patternId === 'block' ? 0.86 : 1.08));
        const duration = Number(Math.min(rawDur, barDurationSec).toFixed(4));
        const hitMidis = getChordPatternHitNotes(midis, patternId, hitIdx);
        const velocity = stepIdx === 0 ? 0.88 : stepIdx % 2 === 0 ? 0.78 : 0.66;

        for (const midi of hitMidis) {
          notes.push({
            id: nextId++,
            midi,
            time,
            duration,
            velocity,
          });
        }
      });
    }

    const symbol = getChordSymbol(spec.rootPc, spec.symbolSuffix, spec.inversion, spec.intervals);
    const noteNames = midis
      .map((m) => kbSpec.keyByMidi.get(m)?.name ?? '')
      .filter(Boolean)
      .join(' · ');
    const invTag = spec.inversion > 0 ? ` · ${INVERSION_LABELS[spec.inversion]}` : '';
    const styleTag =
      patternId === 'block' && rhythmId === 'whole'
        ? ''
        : `${patternDef.shortLabel}·${rhythmDef.shortLabel} | `;
    const degreeShort = degreeTokens[idx] ?? '';
    const singHint = singHints[idx] ?? '稳稳踩拍 · 跟着和声轻声哼唱';

    cues.push({
      time: Number(barStart.toFixed(4)),
      chord: `${symbol}  (${spec.degreeLabel}${invTag})`,
      lyric: `${styleTag}组成音：${noteNames}`,
      degreeShort,
      singHint,
      barIndex: idx,
    });
  });

  notes.sort((a, b) => a.time - b.time || a.midi - b.midi);
  const lastEnd =
    notes.length > 0 ? Math.max(...notes.map((n) => n.time + n.duration)) : leadInSec;

  return {
    id: `chord-${keyDef.name}-${drillId}`,
    title: refSong
      ? `${keyDef.label} · ${drillDef.shortLabel}（${refSong.title}风）`
      : `${keyDef.label} · ${drillDef.shortLabel}`,
    composer: `${drillDef.label} · ${patternDef.shortLabel}`,
    category: 'chord',
    style: '和弦',
    difficulty: drillDef.difficulty,
    bpm: resolvedBpm,
    description: `${drillDef.description} · ${patternDef.label}（${rhythmDef.shortLabel}）`,
    notes,
    cues,
    durationSec: Number((lastEnd + 1.4).toFixed(3)),
    isChordPractice: true,
    refSongLabel,
    progressionTokens: degreeTokens,
  };
}
