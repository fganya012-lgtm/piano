import type { SongChart, SongCueEvent, SongDifficulty, SongNoteEvent } from './songs.ts';

export const IMPORTED_SONGS_STORAGE_KEY = 'qinjing_imported_songs_v1';
export const MAX_IMPORTED_SONGS = 20;
export const MAX_SCORE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_SCORE_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export type AllowedScoreMimeType = (typeof ALLOWED_SCORE_MIME_TYPES)[number];

export interface RawImportedNote {
  midi?: unknown;
  beat?: unknown;
  durationBeats?: unknown;
  velocity?: unknown;
}

export interface RawImportedCue {
  beat?: unknown;
  chord?: unknown;
  lyric?: unknown;
}

export interface RawImportedScore {
  title?: unknown;
  composer?: unknown;
  bpm?: unknown;
  timeSignature?: unknown;
  keySignature?: unknown;
  notes?: unknown;
  cues?: unknown;
}

export interface ScoreUploadCheckResult {
  ok: boolean;
  error?: string;
  mimeType?: AllowedScoreMimeType;
  cleanBase64?: string;
  byteLength?: number;
}

export function sanitizePlainText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function deriveTitleFromFileName(fileName: string): string {
  const clean = sanitizePlainText(fileName, 120);
  if (!clean) return '导入乐谱';
  const base = clean.replace(/\.(pdf|png|jpe?g|webp)$/i, '').replace(/[_-]+/g, ' ').trim();
  return base.slice(0, 40) || '导入乐谱';
}

export function isAllowedScoreMimeType(value: string): value is AllowedScoreMimeType {
  return (ALLOWED_SCORE_MIME_TYPES as readonly string[]).includes(value);
}

function detectMagicMime(bytes: Uint8Array): AllowedScoreMimeType | null {
  if (bytes.length < 12) return null;
  // PDF: %PDF-
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d) {
    return 'application/pdf';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

/** Validate uploaded MIME type, base64 structure, decoded size, and magic bytes. */
export function validateScoreUpload(mimeTypeRaw: unknown, dataBase64Raw: unknown): ScoreUploadCheckResult {
  if (typeof mimeTypeRaw !== 'string' || typeof dataBase64Raw !== 'string') {
    return { ok: false, error: '请选择有效的 PDF 或图片乐谱文件' };
  }
  const declaredMime = mimeTypeRaw.trim().toLowerCase();
  if (!isAllowedScoreMimeType(declaredMime)) {
    return { ok: false, error: '仅支持 PDF、PNG、JPG 或 WebP 格式的五线谱文件' };
  }

  // Strip optional data URL prefix if client included it
  const stripped = dataBase64Raw.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  if (!stripped || !/^[A-Za-z0-9+/=]+$/.test(stripped)) {
    return { ok: false, error: '文件内容无法读取，请重新选择文件' };
  }

  const approxBytes = Math.floor((stripped.length * 3) / 4);
  if (approxBytes === 0 || approxBytes > MAX_SCORE_FILE_BYTES) {
    return { ok: false, error: '文件大小需在 10 MB 以内' };
  }

  const buf = Buffer.from(stripped, 'base64');
  if (buf.byteLength === 0 || buf.byteLength > MAX_SCORE_FILE_BYTES) {
    return { ok: false, error: '文件大小需在 10 MB 以内' };
  }

  const detected = detectMagicMime(buf);
  if (!detected) {
    return { ok: false, error: '文件格式校验未通过，请上传真实的 PDF 或清晰乐谱图片' };
  }

  return {
    ok: true,
    mimeType: detected,
    cleanBase64: stripped,
    byteLength: buf.byteLength,
  };
}

/** Fold any MIDI pitch into the 24-key keyboard range (60..83) preserving pitch class. */
export function foldMidiToKeyboard(midi: number): number {
  let m = Math.round(midi);
  while (m < 60) m += 12;
  while (m > 83) m -= 12;
  return m;
}

export function estimateImportedDifficulty(notes: readonly SongNoteEvent[], durationSec: number): SongDifficulty {
  if (notes.length === 0) return '入门';
  const playingSec = Math.max(4, durationSec - 2.0);
  const density = notes.length / playingSec;

  // Count chordal hits (two or more notes within 30ms)
  let chordHits = 0;
  for (let i = 1; i < notes.length; i++) {
    if (Math.abs(notes[i].time - notes[i - 1].time) < 0.03) {
      chordHits += 1;
    }
  }
  const chordRatio = chordHits / notes.length;
  const complexity = density + chordRatio * 2.2;

  if (complexity >= 3.8) return '挑战';
  if (complexity >= 2.7) return '进阶';
  if (complexity >= 1.75) return '适中';
  return '入门';
}

export interface NormalizeOptions {
  fallbackTitle?: string;
  id?: string;
  leadInSec?: number;
  maxNotes?: number;
}

export function normalizeImportedScore(
  raw: RawImportedScore,
  options: NormalizeOptions = {},
): SongChart {
  const leadInSec = options.leadInSec ?? 1.5;
  const maxNotes = options.maxNotes ?? 600;

  const rawNotes = Array.isArray(raw.notes) ? (raw.notes as RawImportedNote[]) : [];
  const validEntries: Array<{ midi: number; beat: number; dur: number; vel: number }> = [];

  for (const n of rawNotes) {
    if (!n || typeof n !== 'object') continue;
    const midiVal = Number(n.midi);
    const beatVal = Number(n.beat);
    const durVal = n.durationBeats === undefined ? 1 : Number(n.durationBeats);
    const velVal = n.velocity === undefined ? 0.84 : Number(n.velocity);

    if (!Number.isFinite(midiVal) || !Number.isFinite(beatVal)) continue;
    if (midiVal < 21 || midiVal > 108) continue;
    if (beatVal < -0.5 || beatVal > 2000) continue;

    validEntries.push({
      midi: foldMidiToKeyboard(midiVal),
      beat: Math.max(0, beatVal),
      dur: Number.isFinite(durVal) ? Math.max(0.18, Math.min(8, durVal)) : 1,
      vel: Number.isFinite(velVal) ? Math.max(0.42, Math.min(0.98, velVal)) : 0.84,
    });
  }

  if (validEntries.length === 0) {
    throw new Error('未能从该文件中识别出有效的音符，请确认上传的是清晰的五线谱 PDF 或图片');
  }

  // Shift earliest beat to 0 so playback starts cleanly after lead-in
  const minBeat = validEntries.reduce((acc, e) => Math.min(acc, e.beat), validEntries[0].beat);
  const seen = new Set<string>();
  const deduped: typeof validEntries = [];

  for (const e of validEntries) {
    const shiftedBeat = e.beat - minBeat;
    const key = `${e.midi}@${Math.round(shiftedBeat * 24)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push({ ...e, beat: shiftedBeat });
  }

  deduped.sort((a, b) => a.beat - b.beat || a.midi - b.midi);
  const trimmed = deduped.slice(0, maxNotes);

  const bpmRaw = Number(raw.bpm);
  const bpm = Number.isFinite(bpmRaw) ? Math.max(40, Math.min(200, Math.round(bpmRaw))) : 100;
  const secPerBeat = 60 / bpm;

  const notes: SongNoteEvent[] = trimmed.map((e, idx) => ({
    id: idx,
    midi: e.midi,
    time: Number((leadInSec + e.beat * secPerBeat).toFixed(4)),
    duration: Number(Math.max(0.12, e.dur * secPerBeat * 0.92).toFixed(4)),
    velocity: Number(e.vel.toFixed(2)),
  }));

  const rawCues = Array.isArray(raw.cues) ? (raw.cues as RawImportedCue[]) : [];
  const cues: SongCueEvent[] = [];
  for (const c of rawCues) {
    if (!c || typeof c !== 'object') continue;
    const beatVal = Number(c.beat);
    const chord = sanitizePlainText(c.chord, 20);
    if (!Number.isFinite(beatVal) || !chord) continue;
    const shiftedBeat = Math.max(0, beatVal - minBeat);
    const lyric = sanitizePlainText(c.lyric, 48);
    cues.push({
      time: Number((leadInSec + shiftedBeat * secPerBeat).toFixed(4)),
      chord,
      ...(lyric ? { lyric } : {}),
    });
  }
  cues.sort((a, b) => a.time - b.time);

  const lastEnd = notes.reduce((acc, n) => Math.max(acc, n.time + n.duration), leadInSec);
  const durationSec = Number((lastEnd + 2.0).toFixed(3));

  const title =
    sanitizePlainText(raw.title, 48) ||
    sanitizePlainText(options.fallbackTitle, 48) ||
    '导入乐谱';
  const composerRaw = sanitizePlainText(raw.composer, 32);
  const keySig = sanitizePlainText(raw.keySignature, 20);
  const timeSig = sanitizePlainText(raw.timeSignature, 10);
  const metaParts = ['导入乐谱'];
  if (composerRaw) metaParts.push(composerRaw);
  if (keySig) metaParts.push(keySig);
  if (timeSig) metaParts.push(timeSig);

  const difficulty = estimateImportedDifficulty(notes, durationSec);
  const style = cues.length > 0 ? '弹唱' : '独奏';
  const id = options.id || `imported-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  return {
    id,
    title,
    composer: metaParts.join(' · '),
    category: 'imported',
    style,
    difficulty,
    bpm,
    description: `已自动识别 ${notes.length} 个音符并折算至 24 键音域（C4–B5）`,
    notes,
    cues,
    durationSec,
    isImported: true,
  };
}

function isValidStoredSong(value: unknown): value is SongChart {
  if (!value || typeof value !== 'object') return false;
  const s = value as Partial<SongChart>;
  return (
    typeof s.id === 'string' &&
    s.id.startsWith('imported-') &&
    typeof s.title === 'string' &&
    Array.isArray(s.notes) &&
    s.notes.length > 0 &&
    typeof s.bpm === 'number' &&
    typeof s.durationSec === 'number'
  );
}

export function loadImportedSongs(): SongChart[] {
  try {
    const raw = window.localStorage.getItem(IMPORTED_SONGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isValidStoredSong)
      .slice(0, MAX_IMPORTED_SONGS)
      .map((s) => ({
        ...s,
        category: 'imported' as const,
        isImported: true,
        cues: Array.isArray(s.cues) ? s.cues : [],
      }));
  } catch {
    return [];
  }
}

export function saveImportedSongs(songs: readonly SongChart[]): void {
  try {
    const safe = songs.slice(0, MAX_IMPORTED_SONGS);
    window.localStorage.setItem(IMPORTED_SONGS_STORAGE_KEY, JSON.stringify(safe));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function upsertImportedSong(existing: readonly SongChart[], nextSong: SongChart): SongChart[] {
  const filtered = existing.filter((s) => s.id !== nextSong.id);
  return [nextSong, ...filtered].slice(0, MAX_IMPORTED_SONGS);
}

export function removeImportedSong(existing: readonly SongChart[], songId: string): SongChart[] {
  return existing.filter((s) => s.id !== songId);
}
