import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveTitleFromFileName,
  foldMidiToKeyboard,
  normalizeImportedScore,
  removeImportedSong,
  upsertImportedSong,
  validateScoreUpload,
} from './scoreImport.ts';

test('foldMidiToKeyboard shifts any MIDI note by octaves into 60..83 preserving pitch class', () => {
  for (let m = 21; m <= 108; m++) {
    const folded = foldMidiToKeyboard(m);
    assert.ok(folded >= 60 && folded <= 83, `Expected ${m} folded to 60..83, got ${folded}`);
    assert.equal(((folded - m) % 12 + 12) % 12, 0);
  }
});

test('validateScoreUpload verifies MIME allowlist, base64 structure, size, and PDF/PNG magic bytes', () => {
  const fakePdfBytes = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n', 'ascii');
  const okPdf = validateScoreUpload('application/pdf', fakePdfBytes.toString('base64'));
  assert.equal(okPdf.ok, true);
  assert.equal(okPdf.mimeType, 'application/pdf');

  // Fake PNG disguised as PDF rejected if neither valid magic header matches
  const garbage = Buffer.from('NOT_A_REAL_PDF_FILE_AT_ALL', 'ascii');
  const badMagic = validateScoreUpload('application/pdf', garbage.toString('base64'));
  assert.equal(badMagic.ok, false);

  // Disallowed MIME rejected
  const badMime = validateScoreUpload('text/html', fakePdfBytes.toString('base64'));
  assert.equal(badMime.ok, false);

  // Real PNG magic bytes accepted
  const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const okPng = validateScoreUpload('image/png', pngHeader.toString('base64'));
  assert.equal(okPng.ok, true);
  assert.equal(okPng.mimeType, 'image/png');
});

test('normalizeImportedScore builds sorted, deduplicated 24-key SongChart with difficulty & cues', () => {
  const song = normalizeImportedScore(
    {
      title: '测试五线谱',
      composer: '用户乐谱',
      bpm: 120,
      timeSignature: '4/4',
      keySignature: 'C 大调',
      notes: [
        { midi: 48, beat: 2, durationBeats: 1, velocity: 0.8 }, // folds C3 -> C4 (60)
        { midi: 72, beat: 0, durationBeats: 1, velocity: 0.9 },
        { midi: 72, beat: 0, durationBeats: 1, velocity: 0.7 }, // duplicate ignored
        { midi: 88, beat: 1, durationBeats: 0.5, velocity: 0.85 }, // folds E6 -> E5 (76)
        { midi: Number.NaN, beat: 1 }, // ignored
      ],
      cues: [{ beat: 0, chord: 'C' }, { beat: 2, chord: 'F' }],
    },
    { id: 'imported-test-1', fallbackTitle: 'fallback.pdf' },
  );

  assert.equal(song.id, 'imported-test-1');
  assert.equal(song.category, 'imported');
  assert.equal(song.isImported, true);
  assert.equal(song.style, '弹唱');
  assert.equal(song.notes.length, 3);
  assert.deepEqual(
    song.notes.map((n) => n.midi),
    [72, 76, 60],
  );
  assert.ok(song.notes[0].time < song.notes[1].time && song.notes[1].time < song.notes[2].time);
  assert.equal(song.cues.length, 2);

  // Empty notes throws a friendly error
  assert.throws(() => normalizeImportedScore({ bpm: 100, notes: [] }));

  // Upsert & remove helpers
  const list = upsertImportedSong([], song);
  assert.equal(list.length, 1);
  assert.equal(removeImportedSong(list, song.id).length, 0);
  assert.equal(deriveTitleFromFileName('ode_to_joy-v2.pdf'), 'ode to joy v2');
});
