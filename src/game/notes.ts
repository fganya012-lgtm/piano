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

const KEY_BINDINGS: Record<number, { code: string; label: string }> = {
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
};

export const FIRST_MIDI = 60; // C4
export const LAST_MIDI = 83;  // B5
export const WHITE_KEY_COUNT = 14;
export const KEYBOARD_TOTAL_WIDTH = WHITE_KEY_COUNT * WHITE_KEY_PITCH - WHITE_KEY_GAP;

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function buildPianoKeys(): PianoKeySpec[] {
  const keys: PianoKeySpec[] = [];
  const leftEdge = -KEYBOARD_TOTAL_WIDTH / 2;
  let currentWhite = -1;

  for (let midi = FIRST_MIDI; midi <= LAST_MIDI; midi++) {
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

export const PIANO_KEYS: readonly PianoKeySpec[] = buildPianoKeys();

export const KEY_BY_MIDI: ReadonlyMap<number, PianoKeySpec> = new Map(
  PIANO_KEYS.map((k) => [k.midi, k]),
);

export const MIDI_BY_KEY_CODE: ReadonlyMap<string, number> = new Map(
  PIANO_KEYS.filter((k) => k.keyCode).map((k) => [k.keyCode, k.midi]),
);

export const WHITE_KEYS: readonly PianoKeySpec[] = PIANO_KEYS.filter((k) => !k.isBlack);
export const BLACK_KEYS: readonly PianoKeySpec[] = PIANO_KEYS.filter((k) => k.isBlack);
