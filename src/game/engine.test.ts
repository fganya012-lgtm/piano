import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLACK_KEYS,
  KEYBOARD_TOTAL_WIDTH,
  KEY_BY_MIDI,
  PIANO_KEYS,
  WHITE_KEYS,
  midiToFrequency,
} from './notes';
import { BUILTIN_SONGS, generateRandomChart, getActiveSongCue } from './songs';
import {
  CHORD_DRILLS,
  MUSICAL_KEYS,
  buildChordMidiNotes,
  generateChordPracticeChart,
  getChordSymbol,
} from './chords';
import {
  applyJudgment,
  calculateAccuracy,
  calculateRank,
  createInitialScoreState,
  findClosestHittableNote,
  getComboMultiplier,
  getUpcomingChordGroup,
  judgeTimingOffset,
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

test('all built-in pop solo, pop sing-along, and classical songs are sorted and strictly within MIDI 60..83', () => {
  assert.equal(BUILTIN_SONGS.length, 13);
  const popSongs = BUILTIN_SONGS.filter((s) => s.category === 'pop');
  const singSongs = popSongs.filter((s) => s.style === '弹唱');
  const soloPopSongs = popSongs.filter((s) => s.style === '独奏');
  assert.ok(singSongs.length >= 3, 'Should include pop sing-along charts');
  assert.ok(soloPopSongs.length >= 3, 'Should include pop solo charts');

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
  assert.ok(firstSing.cues.length >= 4);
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

test('chord practice generator builds valid sorted chords across all 12 keys and 6 drills inside MIDI 60..83', () => {
  assert.equal(MUSICAL_KEYS.length, 12);
  assert.equal(CHORD_DRILLS.length, 6);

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
        assert.ok(
          midis.length === (drill.id === 'sevenths' ? 4 : 3),
          `Expected ${drill.id === 'sevenths' ? 4 : 3} notes for ${cue.chord} in ${chart.id}`,
        );
      }
    }
  }
});
