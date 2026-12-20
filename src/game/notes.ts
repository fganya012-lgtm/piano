export interface PianoKeySpec {
  /** MIDI note number (60 = C4, 83 = B5) */
  midi: number;
  /** Note name including octave, e.g. 'C4', 'F#4' */
  name: string;
  /** Pitch class without octave, e.g. 'C', 'F#' */
  pitchClass: string;
  /** Solfège label (Do..Si) for Chinese learners */
  solfege: string;
  /** True for sharps/flats */
  isBlack: boolean;
  /** Equal-temperament frequency in Hz (A4 = 440) */
  frequency: number;
  /** Index among white keys (0..13) or floor white index for black keys */
  whiteIndex: number;
  /** World X center coordinate on the 3D keyboard */
  x: number;
  /** Physical width in world units */
  width: number;
  /** Keyboard event.code binding (e.g. 'KeyA') */
  keyCode: string;
  /** Short readable keyboard legend (e.g. 'A') */
  keyLabel: string;
  /** Color accent for falling notes */
  accentHex: number;
  /** CSS hex color for falling notes */
  accentCss: string;
}

export const WHITE_KEY_WIDTH = 0.24;
export const WHITE_KEY_GAP = 0.012;
export const WHITE_KEY_PITCH = WHITE_KEY_WIDTH + WHITE_KEY_GAP;
export const WHITE_KEY_LENGTH = 1.42;
export const WHITE_KEY_HEIGHT = 0.13;

export const BLACK_KEY_WIDTH = 0.145;
export const BLACK_KEY_LENGTH = 0.88;
export const BLACK_KEY_HEIGHT = 0.175;

const PITCH_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const SOLFEGE_MAP: Record<string, string> = {
  C: '1',
  'C#': '#1',
  D: '2',
  'D#': '#2',
  E: '3',
  F: '4',
  'F#': '#4',
  G: '5',
  'G#': '#5',
  A: '6',
  'A#': '#6',
  B: '7',
};

const BLACK_KEY_OFFSETS: Record<string, number> = {
  'C#': 0.52,
  'D#': 0.56,
  'F#': 0.48,
  'G#': 0.5,
  'A#': 0.55,
};

export type KeyboardMode = 'standard' | 'complex';

export interface KeyboardSpec {
  mode: KeyboardMode;
  label: string;
  firstMidi: number;
  lastMidi: number;
  whiteKeyCount: number;
  totalWidth: number;
  keys: readonly PianoKeySpec[];
  keyByMidi: ReadonlyMap<number, PianoKeySpec>;
  midiByKeyCode: ReadonlyMap<string, number>;
  whiteKeys: readonly PianoKeySpec[];
  blackKeys: readonly PianoKeySpec[];
}

export const KEYBOARD_MODE_STORAGE_KEY = 'qinjing_keyboard_mode_v1';

const KEY_BINDINGS: Record<number, { code: string; label: string }> = {
  // Bass octave C3 - B3 (complex mode only: number row + -=)
  48: { code: 'Digit1', label: '1' },
  49: { code: 'Digit2', label: '2' },
  50: { code: 'Digit3', label: '3' },
  51: { code: 'Digit4', label: '4' },
  52: { code: 'Digit5', label: '5' },
  53: { code: 'Digit6', label: '6' },
  54: { code: 'Digit7', label: '7' },
  55: { code: 'Digit8', label: '8' },
  56: { code: 'Digit9', label: '9' },
  57: { code: 'Digit0', label: '0' },
  58: { code: 'Minus', label: '-' },
  59: { code: 'Equal', label: '=' },
  // Lower octave C4 - B4 (home row + top row sharps)
  60: { code: 'KeyA', label: 'A' },
  61: { code: 'KeyW', label: 'W' },
  62: { code: 'KeyS', label: 'S' },
  63: { code: 'KeyE', label: 'E' },
  64: { code: 'KeyD', label: 'D' },
  65: { code: 'KeyF', label: 'F' },
  66: { code: 'KeyT', label: 'T' },
  67: { code: 'KeyG', label: 'G' },
  68: { code: 'KeyY', label: 'Y' },
  69: { code: 'KeyH', label: 'H' },
  70: { code: 'KeyU', label: 'U' },
  71: { code: 'KeyJ', label: 'J' },
  // Upper octave C5 - B5 (right side + bottom row)
  72: { code: 'KeyK', label: 'K' },
  73: { code: 'KeyO', label: 'O' },
  74: { code: 'KeyL', label: 'L' },
  75: { code: 'KeyP', label: 'P' },
  76: { code: 'Semicolon', label: ';' },
  77: { code: 'KeyZ', label: 'Z' },
  78: { code: 'KeyX', label: 'X' },
  79: { code: 'KeyC', label: 'C' },
  80: { code: 'KeyV', label: 'V' },
  81: { code: 'KeyB', label: 'B' },
  82: { code: 'KeyN', label: 'N' },
  83: { code: 'KeyM', label: 'M' },
  // Top C6 (complex mode only)
  84: { code: 'Quote', label: "'" },
};

export const FIRST_MIDI = 60; // C4 (standard)
export const LAST_MIDI = 83;  // B5 (standard)
export const WHITE_KEY_COUNT = 14;
export const KEYBOARD_TOTAL_WIDTH = WHITE_KEY_COUNT * WHITE_KEY_PITCH - WHITE_KEY_GAP;

export const COMPLEX_FIRST_MIDI = 48; // C3
export const COMPLEX_LAST_MIDI = 84;  // C6
export const COMPLEX_WHITE_KEY_COUNT = 22;
export const COMPLEX_KEYBOARD_TOTAL_WIDTH =
  COMPLEX_WHITE_KEY_COUNT * WHITE_KEY_PITCH - WHITE_KEY_GAP;

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function buildPianoKeys(
  firstMidi: number = FIRST_MIDI,
  lastMidi: number = LAST_MIDI,
): PianoKeySpec[] {
  let whiteCount = 0;
  for (let midi = firstMidi; midi <= lastMidi; midi++) {
    if (!PITCH_NAMES[midi % 12].includes('#')) whiteCount += 1;
  }
  const totalWidth = whiteCount * WHITE_KEY_PITCH - WHITE_KEY_GAP;
  const leftEdge = -totalWidth / 2;
  const keys: PianoKeySpec[] = [];
  let currentWhite = -1;

  for (let midi = firstMidi; midi <= lastMidi; midi++) {
    const pitchClass = PITCH_NAMES[midi % 12];
    const octave = Math.floor(midi / 12) - 1;
    const isBlack = pitchClass.includes('#');

    if (!isBlack) {
      currentWhite += 1;
    }

    const whiteCenterX = leftEdge + currentWhite * WHITE_KEY_PITCH + WHITE_KEY_WIDTH / 2;
    const x = isBlack
      ? whiteCenterX + (BLACK_KEY_OFFSETS[pitchClass] ?? 0.5) * WHITE_KEY_PITCH
      : whiteCenterX;

    const binding = KEY_BINDINGS[midi] ?? { code: '', label: '' };
    const accentHex = isBlack ? 0x5fa8d3 : 0xe3be75;
    const accentCss = isBlack ? '#5fa8d3' : '#e3be75';

    keys.push({
      midi,
      name: `${pitchClass}${octave}`,
      pitchClass,
      solfege: SOLFEGE_MAP[pitchClass] ?? '',
      isBlack,
      frequency: midiToFrequency(midi),
      whiteIndex: currentWhite,
      x,
      width: isBlack ? BLACK_KEY_WIDTH : WHITE_KEY_WIDTH,
      keyCode: binding.code,
      keyLabel: binding.label,
      accentHex,
      accentCss,
    });
  }

  return keys;
}

function createKeyboardSpec(mode: KeyboardMode): KeyboardSpec {
  const isComplex = mode === 'complex';
  const firstMidi = isComplex ? COMPLEX_FIRST_MIDI : FIRST_MIDI;
  const lastMidi = isComplex ? COMPLEX_LAST_MIDI : LAST_MIDI;
  const keys = buildPianoKeys(firstMidi, lastMidi);
  const whiteKeys = keys.filter((k) => !k.isBlack);
  const blackKeys = keys.filter((k) => k.isBlack);
  const totalWidth = whiteKeys.length * WHITE_KEY_PITCH - WHITE_KEY_GAP;
  return {
    mode,
    label: isComplex ? '复杂 37键' : '标准 24键',
    firstMidi,
    lastMidi,
    whiteKeyCount: whiteKeys.length,
    totalWidth,
    keys,
    keyByMidi: new Map(keys.map((k) => [k.midi, k])),
    midiByKeyCode: new Map(keys.filter((k) => k.keyCode).map((k) => [k.keyCode, k.midi])),
    whiteKeys,
    blackKeys,
  };
}

export const STANDARD_KEYBOARD_SPEC: KeyboardSpec = createKeyboardSpec('standard');
export const COMPLEX_KEYBOARD_SPEC: KeyboardSpec = createKeyboardSpec('complex');

export function getKeyboardSpec(mode: KeyboardMode): KeyboardSpec {
  return mode === 'complex' ? COMPLEX_KEYBOARD_SPEC : STANDARD_KEYBOARD_SPEC;
}

export function loadKeyboardMode(): KeyboardMode {
  try {
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(KEYBOARD_MODE_STORAGE_KEY);
      if (saved === 'standard' || saved === 'complex') return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'standard';
}

export function saveKeyboardMode(mode: KeyboardMode): void {
  try {
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      localStorage.setItem(KEYBOARD_MODE_STORAGE_KEY, mode);
    }
  } catch {
    // ignore storage errors
  }
}

export const PIANO_KEYS: readonly PianoKeySpec[] = STANDARD_KEYBOARD_SPEC.keys;
export const KEY_BY_MIDI: ReadonlyMap<number, PianoKeySpec> = STANDARD_KEYBOARD_SPEC.keyByMidi;
export const MIDI_BY_KEY_CODE: ReadonlyMap<string, number> = STANDARD_KEYBOARD_SPEC.midiByKeyCode;
export const WHITE_KEYS: readonly PianoKeySpec[] = STANDARD_KEYBOARD_SPEC.whiteKeys;
export const BLACK_KEYS: readonly PianoKeySpec[] = STANDARD_KEYBOARD_SPEC.blackKeys;
