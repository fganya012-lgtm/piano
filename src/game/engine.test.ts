import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLACK_KEYS,
  COMPLEX_KEYBOARD_SPEC,
  KEYBOARD_TOTAL_WIDTH,
  KEY_BY_MIDI,
  PIANO_KEYS,
  STANDARD_KEYBOARD_SPEC,
  WHITE_KEYS,
  getKeyboardSpec,
  midiToFrequency,
} from './notes';
import {
  BUILTIN_SONGS,
  COMPLEX_BUILTIN_SONGS,
  DEFAULT_SONG_ID,
  DIFFICULTY_ORDER,
  formatSongDuration,
  generateRandomChart,
  getActiveSongCue,
  getBuiltinSongs,
  sortSongsByDifficulty,
} from './songs';
import {
  CHORD_DRILLS,
  CHORD_PATTERNS,
  CHORD_RHYTHMS,
  MUSICAL_KEYS,
  buildChordMidiNotes,
  generateChordPracticeChart,
  getChordPatternHitNotes,
  getChordSymbol,
  resolveRhythmSteps,
} from './chords';
import {
  applyJudgment,
  calculateAccuracy,
  calculateRank,
  collectAutoPlayNoteIndices,
  createInitialScoreState,
  findClosestHittableNote,
  getComboMultiplier,
  getUpcomingChordGroup,
  isPlayMode,
  judgeTimingOffset,
  resolveInitialPlayMode,
  sweepMissedNotes,
  type RuntimeNote,
} from './engine';

test('piano keyboard spans 24 keys (14 white, 10 black) with accurate A4=440Hz tuning', () => {
  assert.equal(PIANO_KEYS.length, 24);
  assert.equal(WHITE_KEYS.length, 14);
  assert.equal(BLACK_KEYS.length, 10);
  assert.ok(Math.abs(midiToFrequency(69) - 440) < 1e-9);
  assert.ok(Math.abs(midiToFrequency(60) - 261.625565) < 1e-3);
  assert.ok(Math.abs(midiToFrequency(72) - 523.251131) < 1e-3);

  // All key X positions lie cleanly inside the keyboard width
  for (const k of PIANO_KEYS) {
    assert.ok(Math.abs(k.x) < KEYBOARD_TOTAL_WIDTH / 2 + 0.05);
  }
  assert.equal(KEY_BY_MIDI.get(60)?.name, 'C4');
  assert.equal(KEY_BY_MIDI.get(83)?.name, 'B5');
});

test('all built-in public-domain kids songs, folk songs, and classical charts are sorted and strictly within MIDI 60..83', () => {
  assert.equal(BUILTIN_SONGS.length, 26);
  const kidsSongs = BUILTIN_SONGS.filter((s) => s.category === 'kids');
  const classicSongs = BUILTIN_SONGS.filter((s) => s.category === 'classic');
  const singSongs = BUILTIN_SONGS.filter((s) => s.style === '弹唱');
  assert.ok(kidsSongs.length >= 8, 'Should include beloved public-domain kids & holiday songs');
  assert.equal(DEFAULT_SONG_ID, 'wish-merry-xmas');
  assert.ok(BUILTIN_SONGS.some((s) => s.id === DEFAULT_SONG_ID));
  assert.ok(BUILTIN_SONGS.some((s) => s.id === 'moonlight'));
  assert.ok(BUILTIN_SONGS.some((s) => s.id === 'minuet'));
  assert.ok(BUILTIN_SONGS.some((s) => s.id === 'turkish-march'));
  assert.ok(classicSongs.length >= 18, 'Should include expanded classic/folk & 37-key showcase repertoire');
  assert.ok(singSongs.length >= 7, 'Should include sing-along charts with cues');

  // Verify longer/complex masterpieces have substantial note counts
  for (const id of ['ode-to-joy', 'fur-elise', 'canon', 'moonlight', 'minuet', 'turkish-march']) {
    const piece = BUILTIN_SONGS.find((s) => s.id === id);
    assert.ok(piece && piece.notes.length >= 60, `Expected expanded piece ${id} to have >=60 notes`);
  }

  // Verify difficulty sorting & duration formatting
  const sorted = sortSongsByDifficulty(BUILTIN_SONGS);
  for (let i = 1; i < sorted.length; i++) {
    assert.ok(
      DIFFICULTY_ORDER[sorted[i].difficulty] >= DIFFICULTY_ORDER[sorted[i - 1].difficulty],
      'Songs should be ordered from easy to challenging',
    );
  }
  assert.equal(formatSongDuration(45.2), '0:45');
  assert.equal(formatSongDuration(65), '1:05');

  for (const song of BUILTIN_SONGS) {
    assert.ok(song.notes.length >= 20, `${song.id} should have plenty of notes`);
    for (let i = 0; i < song.notes.length; i++) {
      const n = song.notes[i];
      assert.ok(n.midi >= 60 && n.midi <= 83, `MIDI ${n.midi} out of range in ${song.id}`);
      assert.ok(n.duration > 0);
      if (i > 0) {
        assert.ok(n.time >= song.notes[i - 1].time, `Notes out of order in ${song.id}`);
      }
    }
    for (let i = 1; i < song.cues.length; i++) {
      assert.ok(song.cues[i].time >= song.cues[i - 1].time, `Cues out of order in ${song.id}`);
    }
  }

  const firstSing = singSongs[0];
  assert.ok(firstSing.cues.length >= 3);
  const active = getActiveSongCue(firstSing.cues, firstSing.cues[1].time + 0.1);
  assert.equal(active?.chord, firstSing.cues[1].chord);
});

test('random chart generator produces valid sorted notes inside the C-major scale', () => {
  let seed = 42;
  const detRng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const chart = generateRandomChart(24, 100, detRng);
  assert.equal(chart.isRandom, true);
  assert.ok(chart.notes.length >= 24);
  for (let i = 0; i < chart.notes.length; i++) {
    const n = chart.notes[i];
    assert.equal(KEY_BY_MIDI.get(n.midi)?.isBlack, false);
    if (i > 0) {
      assert.ok(n.time >= chart.notes[i - 1].time);
    }
  }
});

test('timing judgment windows and combo multipliers evaluate accurately', () => {
  assert.equal(judgeTimingOffset(0.02), 'perfect');
  assert.equal(judgeTimingOffset(0.095), 'perfect');
  assert.equal(judgeTimingOffset(0.14), 'great');
  assert.equal(judgeTimingOffset(0.22), 'good');
  assert.equal(judgeTimingOffset(0.35), null);

  assert.equal(getComboMultiplier(0), 1);
  assert.equal(getComboMultiplier(9), 1);
  assert.equal(getComboMultiplier(10), 2);
  assert.equal(getComboMultiplier(20), 3);
  assert.equal(getComboMultiplier(35), 4);
});

test('scoring, accuracy, miss reset, and rank grading work deterministically', () => {
  let state = createInitialScoreState(4);
  state = applyJudgment(state, 'perfect');
  state = applyJudgment(state, 'great');
  assert.equal(state.score, 500);
  assert.equal(state.combo, 2);
  assert.equal(state.maxCombo, 2);

  state = applyJudgment(state, 'miss');
  assert.equal(state.combo, 0);
  assert.equal(state.maxCombo, 2);
  assert.equal(state.miss, 1);

  state = applyJudgment(state, 'good');
  assert.equal(state.score, 600);
  assert.equal(state.combo, 1);

  const acc = calculateAccuracy(state);
  assert.equal(acc, 53); // (1 + 0.72 + 0 + 0.4) / 4 = 0.53 -> 53%
  assert.equal(calculateRank(96), 'S');
  assert.equal(calculateRank(88), 'A');
  assert.equal(calculateRank(75), 'B');
  assert.equal(calculateRank(53), 'C');
});

test('findClosestHittableNote and sweepMissedNotes track pending notes cleanly', () => {
  const notes: RuntimeNote[] = [
    { id: 0, midi: 60, time: 1.0, duration: 0.4, velocity: 0.8, state: 'pending' },
    { id: 1, midi: 64, time: 1.5, duration: 0.4, velocity: 0.8, state: 'pending' },
    { id: 2, midi: 60, time: 2.0, duration: 0.4, velocity: 0.8, state: 'pending' },
  ];

  // Wrong key returns -1
  assert.equal(findClosestHittableNote(notes, 62, 1.0), -1);
  // Correct key picks closest matching note
  assert.equal(findClosestHittableNote(notes, 60, 1.05), 0);
  assert.equal(findClosestHittableNote(notes, 60, 1.92), 2);

  // Sweeping at 1.4s marks note 0 as missed, leaving notes 1 and 2 pending
  const missed = sweepMissedNotes(notes, 1.4);
  assert.equal(missed, 1);
  assert.equal(notes[0].state, 'missed');
  assert.equal(notes[1].state, 'pending');
  assert.equal(notes[2].state, 'pending');
});

test('getUpcomingChordGroup returns all simultaneous notes together sorted by pitch', () => {
  const notes: RuntimeNote[] = [
    { id: 0, midi: 67, time: 1.5, duration: 0.4, velocity: 0.8, state: 'pending' },
    { id: 1, midi: 60, time: 1.5, duration: 0.4, velocity: 0.8, state: 'pending' },
    { id: 2, midi: 64, time: 1.52, duration: 0.4, velocity: 0.8, state: 'pending' },
    { id: 3, midi: 72, time: 2.0, duration: 0.4, velocity: 0.8, state: 'pending' },
  ];

  // Outside lookahead returns null
  assert.equal(getUpcomingChordGroup(notes, 0.2, 0.8), null);

  // Within lookahead groups all 3 simultaneous chord notes sorted ascending
  const group = getUpcomingChordGroup(notes, 1.2, 0.8);
  assert.ok(group);
  assert.deepEqual(
    group.notes.map((n) => n.midi),
    [60, 64, 67],
  );
  assert.equal(group.isReady, false);

  const readyGroup = getUpcomingChordGroup(notes, 1.42, 0.8);
  assert.ok(readyGroup);
  assert.equal(readyGroup.isReady, true);
});

test('chord practice generator builds valid sorted chords across all 12 keys and 8 drills inside MIDI 60..83', () => {
  assert.equal(MUSICAL_KEYS.length, 12);
  assert.equal(CHORD_DRILLS.length, 8);

  // Verify C major triad & inversions exact MIDI pitches
  assert.deepEqual(buildChordMidiNotes(0, [0, 4, 7], 0), [60, 64, 67]);
  assert.deepEqual(buildChordMidiNotes(0, [0, 4, 7], 1), [64, 67, 72]);
  assert.deepEqual(buildChordMidiNotes(0, [0, 4, 7], 2), [67, 72, 76]);
  assert.equal(getChordSymbol(0, '', 1, [0, 4, 7]), 'C/E');
  assert.equal(getChordSymbol(7, '7', 0, [0, 4, 7, 10]), 'G7');

  for (const key of MUSICAL_KEYS) {
    for (const drill of CHORD_DRILLS) {
      const chart = generateChordPracticeChart(key.pc, drill.id);
      assert.equal(chart.isChordPractice, true);
      assert.equal(chart.category, 'chord');
      assert.ok(chart.cues.length >= 8, `Expected >=8 chord cues in ${chart.id}`);
      assert.ok(chart.notes.length >= chart.cues.length * 3, `Expected triads/7ths in ${chart.id}`);

      for (let i = 0; i < chart.notes.length; i++) {
        const n = chart.notes[i];
        assert.ok(
          n.midi >= 60 && n.midi <= 83,
          `MIDI ${n.midi} out of 60..83 in ${chart.id}`,
        );
        if (i > 0) {
          assert.ok(n.time >= chart.notes[i - 1].time, `Out of order in ${chart.id}`);
        }
      }

      // Check simultaneous chord notes per cue have no duplicate pitches
      for (const cue of chart.cues) {
        const chordNotes = chart.notes.filter((n) => Math.abs(n.time - cue.time) < 0.01);
        const midis = chordNotes.map((n) => n.midi);
        assert.equal(
          new Set(midis).size,
          midis.length,
          `Duplicate MIDI in chord ${cue.chord} (${chart.id})`,
        );
        const expectedCount =
          drill.id === 'extended_9' || drill.id === 'jazz_251'
            ? 5
            : drill.id === 'sevenths'
              ? 4
              : 3;
        assert.ok(
          midis.length === expectedCount,
          `Expected ${expectedCount} notes for ${cue.chord} in ${chart.id}`,
        );
      }
    }
  }
});

test('collectAutoPlayNoteIndices collects due pending chords and stops at future notes', () => {
  const notes: RuntimeNote[] = [
    { id: 0, midi: 60, time: 0.5, duration: 0.4, velocity: 0.8, state: 'hit' },
    { id: 1, midi: 64, time: 1.0, duration: 0.4, velocity: 0.8, state: 'pending' },
    { id: 2, midi: 67, time: 1.0, duration: 0.4, velocity: 0.8, state: 'pending' },
    { id: 3, midi: 72, time: 1.5, duration: 0.4, velocity: 0.8, state: 'pending' },
  ];

  // Before 1.0s: nothing due (id 0 already hit)
  assert.deepEqual(collectAutoPlayNoteIndices(notes, 0.99), []);

  // At 1.0s: both simultaneous chord notes are due
  assert.deepEqual(collectAutoPlayNoteIndices(notes, 1.0), [1, 2]);

  // After marking chord hit, 1.2s returns empty; 1.55s returns note 3
  notes[1].state = 'hit';
  notes[2].state = 'hit';
  assert.deepEqual(collectAutoPlayNoteIndices(notes, 1.2), []);
  assert.deepEqual(collectAutoPlayNoteIndices(notes, 1.55), [3]);
});

test('resolveInitialPlayMode anchors first visit to auto and restores valid saved selections', () => {
  assert.equal(resolveInitialPlayMode(null), 'auto');
  assert.equal(resolveInitialPlayMode(undefined), 'auto');
  assert.equal(resolveInitialPlayMode(''), 'auto');
  assert.equal(resolveInitialPlayMode('invalid'), 'auto');

  assert.equal(resolveInitialPlayMode('wait'), 'wait');
  assert.equal(resolveInitialPlayMode('rhythm'), 'rhythm');
  assert.equal(resolveInitialPlayMode('free'), 'free');
  assert.equal(resolveInitialPlayMode('auto'), 'auto');

  assert.equal(isPlayMode('wait'), true);
  assert.equal(isPlayMode('demo'), false);
});

test('broken-chord patterns, rhythm presets, and custom step sequences produce valid musical charts', () => {
  assert.equal(CHORD_PATTERNS.length, 6);
  assert.equal(CHORD_RHYTHMS.length, 7);

  // Verify Alberti bass (low-high-mid-high) on C major triad [60, 64, 67]
  const cMaj = [60, 64, 67];
  assert.deepEqual(
    [0, 1, 2, 3].map((h) => getChordPatternHitNotes(cMaj, 'alberti', h)),
    [[60], [67], [64], [67]],
  );
  // Ascending / descending arpeggios
  assert.deepEqual(
    [0, 1, 2].map((h) => getChordPatternHitNotes(cMaj, 'arp_up', h)),
    [[60], [64], [67]],
  );
  assert.deepEqual(
    [0, 1, 2].map((h) => getChordPatternHitNotes(cMaj, 'arp_down', h)),
    [[67], [64], [60]],
  );

  // All-false custom rhythm falls back to step 0 so charts are never empty
  const emptyCustom = resolveRhythmSteps('custom', [false, false, false, false, false, false, false, false]);
  assert.equal(emptyCustom.steps[0], true);

  // Every texture x rhythm combination stays sorted & strictly within MIDI 60..83
  for (const pat of CHORD_PATTERNS) {
    for (const rhythm of CHORD_RHYTHMS) {
      const chart = generateChordPracticeChart(0, 'pop_1645', {
        patternId: pat.id,
        rhythmId: rhythm.id,
        customSteps: [true, false, true, true, false, false, true, false],
        bpm: 84,
      });
      assert.ok(chart.notes.length >= chart.cues.length, `${pat.id}/${rhythm.id} has notes`);
      assert.equal(chart.bpm, 84);
      for (let i = 0; i < chart.notes.length; i++) {
        const n = chart.notes[i];
        assert.ok(n.midi >= 60 && n.midi <= 83);
        if (i > 0) assert.ok(n.time >= chart.notes[i - 1].time);
      }
    }
  }

  // Rolled single-hit arpeggio staggers note start times instead of flat block chords
  const rolled = generateChordPracticeChart(0, 'pop_1645', {
    patternId: 'arp_up',
    rhythmId: 'whole',
  });
  assert.ok(rolled.notes[1].time > rolled.notes[0].time);
  assert.ok(rolled.notes[2].time > rolled.notes[1].time);
});

test('every chord drill includes valid pop song sing-along references and emits progression cue metadata', () => {
  const validPatterns = new Set(CHORD_PATTERNS.map((p) => p.id));
  const validRhythms = new Set(CHORD_RHYTHMS.map((r) => r.id));

  for (const drill of CHORD_DRILLS) {
    assert.ok(drill.popSongs.length >= 3, `${drill.id} should list at least 3 pop song references`);
    assert.ok(drill.progressionLabel.length > 0);
    for (const song of drill.popSongs) {
      assert.ok(song.title.length > 0 && song.artist.length > 0);
      assert.ok(song.bpm >= 48 && song.bpm <= 160, `BPM out of bounds for ${song.title}`);
      assert.ok(validPatterns.has(song.patternId), `Unknown pattern ${song.patternId}`);
      assert.ok(validRhythms.has(song.rhythmId), `Unknown rhythm ${song.rhythmId}`);
    }
  }

  const refSong = CHORD_DRILLS.find((d) => d.id === 'pop_1645')!.popSongs[0];
  const chart = generateChordPracticeChart(0, 'pop_1645', {
    patternId: refSong.patternId,
    rhythmId: refSong.rhythmId,
    bpm: refSong.bpm,
    refSongId: refSong.id,
  });
  assert.ok(chart.refSongLabel?.includes(refSong.title));
  assert.ok(chart.progressionTokens && chart.progressionTokens.length === chart.cues.length);
  assert.equal(chart.cues[0].barIndex, 0);
  assert.ok(chart.cues[0].degreeShort && chart.cues[0].singHint);
  assert.ok(chart.title.includes(refSong.title));
});

test('complex 37-key keyboard mode expands range to C3..C6 with unique key bindings and wide extended chords', () => {
  assert.equal(STANDARD_KEYBOARD_SPEC.keys.length, 24);
  assert.equal(COMPLEX_KEYBOARD_SPEC.keys.length, 37);
  assert.equal(COMPLEX_KEYBOARD_SPEC.firstMidi, 48);
  assert.equal(COMPLEX_KEYBOARD_SPEC.lastMidi, 84);
  assert.ok(COMPLEX_KEYBOARD_SPEC.totalWidth > STANDARD_KEYBOARD_SPEC.totalWidth);
  assert.equal(getKeyboardSpec('complex').mode, 'complex');

  // Every key in complex mode has a unique keyCode binding
  const codes = COMPLEX_KEYBOARD_SPEC.keys.map((k) => k.keyCode);
  assert.equal(new Set(codes).size, 37, 'All 37 keys must have distinct keyboard bindings');
  assert.ok(!codes.includes('KeyR'), 'Complex key bindings must not hijack KeyR restart');
  assert.ok(!codes.includes('Space'), 'Complex key bindings must not hijack Space sustain');

  // Extended 9th/13th chord in complex mode includes bass root in C3..B3 and >= 4 wide notes inside 48..84
  const cmaj9 = buildChordMidiNotes(0, [0, 4, 7, 11, 14], 0, 'complex');
  assert.ok(cmaj9[0] >= 48 && cmaj9[0] <= 59, 'Bass root should sit in lower octave C3..B3');
  assert.ok(cmaj9.length >= 5, 'Cmaj9 in complex mode should preserve rich 5-6 note voicing');
  assert.ok(cmaj9.every((m) => m >= 48 && m <= 84));

  for (const drillId of ['extended_9', 'jazz_251'] as const) {
    const complexChart = generateChordPracticeChart(0, drillId, {
      patternId: 'pop_ballad',
      rhythmId: 'eighth',
      keyboardMode: 'complex',
    });
    assert.ok(complexChart.notes.length >= 24);
    assert.ok(complexChart.notes.some((n) => n.midi < 60), `${drillId} should use bass octave keys`);
    assert.ok(complexChart.notes.every((n) => n.midi >= 48 && n.midi <= 84));
  }
});

test('all 26 built-in songs gain bass-octave 37-key arrangements and showcase masterpieces span C3..C6', () => {
  assert.equal(getBuiltinSongs('standard'), BUILTIN_SONGS);
  assert.equal(getBuiltinSongs('complex'), COMPLEX_BUILTIN_SONGS);
  assert.equal(COMPLEX_BUILTIN_SONGS.length, 26);

  for (const song of COMPLEX_BUILTIN_SONGS) {
    assert.ok(song.notes.length >= 25, `${song.id} should have rich notes in 37-key mode`);
    assert.ok(
      song.notes.some((n) => n.midi < 60),
      `${song.id} should include bass-octave keys (C3..B3) in 37-key mode`,
    );
    const seen = new Set<string>();
    for (let i = 0; i < song.notes.length; i++) {
      const n = song.notes[i];
      assert.ok(n.midi >= 48 && n.midi <= 84, `MIDI ${n.midi} out of 48..84 in complex ${song.id}`);
      assert.ok(n.duration > 0);
      if (i > 0) {
        assert.ok(n.time >= song.notes[i - 1].time, `Out of order in complex ${song.id}`);
      }
      const key = `${Math.round(n.time * 1000)}:${n.midi}`;
      assert.ok(!seen.has(key), `Duplicate note ${key} in complex ${song.id}`);
      seen.add(key);
    }
  }

  for (const id of [
    'gymnopedie-1',
    'bach-prelude-c',
    'chopin-nocturne',
    'pathetique',
    'swan-lake',
    'clair-de-lune',
    'cancan',
  ] as const) {
    const piece = COMPLEX_BUILTIN_SONGS.find((s) => s.id === id);
    assert.ok(piece, `Missing showcase piece ${id}`);
    assert.equal(piece.isComplexShowcase, true);
    assert.ok(piece.notes.length >= 70, `${id} should have >=70 notes (got ${piece.notes.length})`);
    if (id !== 'gymnopedie-1') {
      assert.ok(piece.notes.some((n) => n.midi === 84), `${id} should reach high C6 (84)`);
    }
  }

  for (const id of ['auld-lang-syne', 'amazing-grace', 'greensleeves'] as const) {
    const piece = BUILTIN_SONGS.find((s) => s.id === id);
    assert.ok(piece && piece.notes.length >= 40, `Expected new classic ${id} to exist with >=40 notes`);
  }

  let seed = 99;
  const detRng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const randComplex = generateRandomChart(24, 100, detRng, 'complex');
  assert.ok(randComplex.notes.some((n) => n.midi < 60), 'Complex random chart should add bass notes');
  assert.ok(randComplex.notes.every((n) => n.midi >= 48 && n.midi <= 84));
});
