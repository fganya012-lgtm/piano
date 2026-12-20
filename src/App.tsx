import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { pianoSynth } from './audio/pianoSynth';
import { PauseModal, ResultsModal } from './components/GameModal';
import { ImportScoreModal } from './components/ImportScoreModal';
import { PlayingHud } from './components/PlayingHud';
import { TitleScreen } from './components/TitleScreen';
import {
  createInitialScoreState,
  loadBestScores,
  loadPreferredPlayMode,
  savePreferredPlayMode,
  type PlayMode,
  type SongResultSnapshot,
} from './game/engine';
import {
  CHORD_DRILLS,
  DEFAULT_CUSTOM_RHYTHM_STEPS,
  generateChordPracticeChart,
  type ChordDrillId,
  type ChordPatternId,
  type ChordRhythmId,
} from './game/chords';
import {
  loadKeyboardMode,
  saveKeyboardMode,
  type KeyboardMode,
} from './game/notes';
import {
  loadImportedSongs,
  removeImportedSong,
  saveImportedSongs,
  upsertImportedSong,
} from './game/scoreImport';
import {
  DEFAULT_SONG_ID,
  generateRandomChart,
  getBuiltinSongs,
  type SongChart,
} from './game/songs';
import {
  PianoSceneController,
  type CameraPreset,
  type GameState,
  type HudSnapshot,
} from './three/PianoSceneController';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<PianoSceneController | null>(null);

  const [chordRootPc, setChordRootPc] = useState<number>(0); // Default: C 调
  const [chordDrillId, setChordDrillId] = useState<ChordDrillId>('pop_1645');
  const [chordPatternId, setChordPatternId] = useState<ChordPatternId>('pop_ballad');
  const [chordRhythmId, setChordRhythmId] = useState<ChordRhythmId>('eighth');
  const [chordCustomSteps, setChordCustomSteps] = useState<boolean[]>([
    ...DEFAULT_CUSTOM_RHYTHM_STEPS,
  ]);
  const [keyboardMode, setKeyboardMode] = useState<KeyboardMode>(() => loadKeyboardMode());
  const initialKeyboardModeRef = useRef<KeyboardMode>(keyboardMode);
  const [chordBpm, setChordBpm] = useState<number>(72);
  const [chordRefSongId, setChordRefSongId] = useState<string | null>('moon_heart');

  const chordSong = useMemo<SongChart>(
    () =>
      generateChordPracticeChart(chordRootPc, chordDrillId, {
        patternId: chordPatternId,
        rhythmId: chordRhythmId,
        customSteps: chordCustomSteps,
        bpm: chordBpm,
        refSongId: chordRefSongId,
        keyboardMode,
      }),
    [
      chordRootPc,
      chordDrillId,
      chordPatternId,
      chordRhythmId,
      chordCustomSteps,
      chordBpm,
      chordRefSongId,
      keyboardMode,
    ],
  );

  const [importedSongs, setImportedSongs] = useState<SongChart[]>(() => loadImportedSongs());
  const [showImportModal, setShowImportModal] = useState<boolean>(false);
  const [randomSong, setRandomSong] = useState<SongChart>(() =>
    generateRandomChart(36, 104, Math.random, initialKeyboardModeRef.current),
  );
  const builtinSongs = useMemo(() => getBuiltinSongs(keyboardMode), [keyboardMode]);
  const songs = useMemo<readonly SongChart[]>(
    () => [...builtinSongs, ...importedSongs, chordSong, randomSong],
    [builtinSongs, importedSongs, chordSong, randomSong],
  );

  const [gameState, setGameState] = useState<GameState>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1' ? 'playing' : 'title';
  });
  const [selectedSongId, setSelectedSongId] = useState<string>(DEFAULT_SONG_ID);
  const [playMode, setPlayMode] = useState<PlayMode>(() => loadPreferredPlayMode());
  const initialPlayModeRef = useRef<PlayMode>(playMode);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overhead');
  const [showLegends, setShowLegends] = useState<boolean>(true);
  const [speedScale, setSpeedScale] = useState<number>(1.0);
  const [muted, setMuted] = useState<boolean>(false);
  const isCompactViewport = () =>
    typeof window !== 'undefined' && (window.innerWidth < 768 || window.innerHeight < 520);
  const [dockOpen, setDockOpen] = useState<boolean>(() => !isCompactViewport());
  const wasCompactRef = useRef<boolean>(isCompactViewport());
  const [bestScores, setBestScores] = useState<Record<string, number>>(() => loadBestScores());
  const [result, setResult] = useState<SongResultSnapshot | null>(null);

  const selectedSong = useMemo(
    () => songs.find((s) => s.id === selectedSongId) ?? songs[0],
    [songs, selectedSongId],
  );

  const [hud, setHud] = useState<HudSnapshot>(() => ({
    score: createInitialScoreState(selectedSong.notes.length),
    accuracy: 100,
    progress: 0,
    songTime: 0,
    songDuration: selectedSong.durationSec,
    targetKeys: [],
    targetReady: false,
    activeNotesCount: 0,
    sustainOn: false,
  }));

  // Mirror game state to body[data-state] for accessibility & testing
  useEffect(() => {
    document.body.dataset.state = gameState;
  }, [gameState]);

  // Collapse bottom dock when transitioning into mobile portrait or short landscape
  useEffect(() => {
    const onResize = () => {
      const compact = window.innerWidth < 768 || window.innerHeight < 520;
      if (compact && !wasCompactRef.current) {
        setDockOpen(false);
      }
      wasCompactRef.current = compact;
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  // Proactively unlock mobile Web Audio (iOS Safari / WeChat / Android) on the very first touch/click
  useEffect(() => {
    const unlockAudio = () => {
      pianoSynth.unlock();
    };
    const onVisibility = () => {
      if (!document.hidden) {
        pianoSynth.unlock();
      }
    };
    window.addEventListener('touchstart', unlockAudio, { passive: true, capture: true });
    window.addEventListener('touchend', unlockAudio, { passive: true, capture: true });
    window.addEventListener('pointerdown', unlockAudio, { passive: true, capture: true });
    window.addEventListener('click', unlockAudio, { passive: true, capture: true });
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('touchstart', unlockAudio, { capture: true });
      window.removeEventListener('touchend', unlockAudio, { capture: true });
      window.removeEventListener('pointerdown', unlockAudio, { capture: true });
      window.removeEventListener('click', unlockAudio, { capture: true });
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Mount Three.js scene once outside React state reconciliation
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const controller = new PianoSceneController(container, {
      onHudUpdate: (snap) => setHud(snap),
      onSongComplete: (snap) => {
        setResult(snap);
        setBestScores(loadBestScores());
        setGameState('gameover');
        controller.setGameState('gameover');
      },
      onActiveKeyChange: () => {
        // Key animation & Web Audio already triggered immediately inside controller
      },
    });

    controllerRef.current = controller;
    controller.setKeyboardMode(initialKeyboardModeRef.current);
    controller.setPlayMode(initialPlayModeRef.current);
    const initialList = getBuiltinSongs(initialKeyboardModeRef.current);
    const initialSong = initialList.find((s) => s.id === DEFAULT_SONG_ID) ?? initialList[0];
    controller.loadSong(initialSong);
    controller.setLegendsVisible(true);

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      controller.setGameState('playing');
    }

    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  const startWithSong = useCallback(
    (song: SongChart, mode: PlayMode) => {
      pianoSynth.unlock();
      if (mode === 'rhythm' || mode === 'wait') {
        pianoSynth.playChime('start');
      }
      setResult(null);
      savePreferredPlayMode(mode);
      setPlayMode(mode);
      setGameState('playing');
      const ctrl = controllerRef.current;
      if (ctrl) {
        ctrl.setPlayMode(mode);
        ctrl.loadSong(song);
        ctrl.setGameState('playing');
      }
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    },
    [],
  );

  const handleStartRhythm = useCallback(() => {
    const nextMode: PlayMode = playMode === 'rhythm' ? 'rhythm' : 'wait';
    startWithSong(selectedSong, nextMode);
  }, [playMode, selectedSong, startWithSong]);

  const handleStartPreferred = useCallback(() => {
    startWithSong(selectedSong, playMode);
  }, [playMode, selectedSong, startWithSong]);

  const handleStartFreePlay = useCallback(() => {
    startWithSong(selectedSong, 'free');
  }, [selectedSong, startWithSong]);

  const handleStartAutoPlay = useCallback(() => {
    startWithSong(selectedSong, 'auto');
  }, [selectedSong, startWithSong]);

  const buildCurrentChordChart = useCallback(
    (overrides?: {
      rootPc?: number;
      drillId?: ChordDrillId;
      patternId?: ChordPatternId;
      rhythmId?: ChordRhythmId;
      customSteps?: boolean[];
      bpm?: number;
      refSongId?: string | null;
      keyboardMode?: KeyboardMode;
    }) => {
      const nextDrillId = overrides?.drillId ?? chordDrillId;
      const resolvedRefSongId =
        overrides?.refSongId !== undefined
          ? overrides.refSongId
          : overrides?.drillId !== undefined && overrides.drillId !== chordDrillId
            ? (CHORD_DRILLS.find((d) => d.id === overrides.drillId)?.popSongs[0]?.id ?? null)
            : chordRefSongId;
      return generateChordPracticeChart(overrides?.rootPc ?? chordRootPc, nextDrillId, {
        patternId: overrides?.patternId ?? chordPatternId,
        rhythmId: overrides?.rhythmId ?? chordRhythmId,
        customSteps: overrides?.customSteps ?? chordCustomSteps,
        bpm: overrides?.bpm ?? chordBpm,
        refSongId: resolvedRefSongId,
        keyboardMode: overrides?.keyboardMode ?? keyboardMode,
      });
    },
    [
      chordRootPc,
      chordDrillId,
      chordPatternId,
      chordRhythmId,
      chordCustomSteps,
      chordBpm,
      chordRefSongId,
      keyboardMode,
    ],
  );

  const handleStartChordPractice = useCallback(() => {
    const freshChord = buildCurrentChordChart();
    setSelectedSongId(freshChord.id);
    const nextMode: PlayMode = playMode === 'auto' ? 'auto' : playMode === 'rhythm' ? 'rhythm' : 'wait';
    startWithSong(freshChord, nextMode);
  }, [buildCurrentChordChart, playMode, startWithSong]);

  const handleUpdateChordConfig = useCallback(
    (patch: {
      rootPc?: number;
      drillId?: ChordDrillId;
      patternId?: ChordPatternId;
      rhythmId?: ChordRhythmId;
      customSteps?: boolean[];
      bpm?: number;
      refSongId?: string | null;
    }) => {
      if (patch.rootPc !== undefined) setChordRootPc(patch.rootPc);
      if (patch.drillId !== undefined) setChordDrillId(patch.drillId);
      if (patch.patternId !== undefined) setChordPatternId(patch.patternId);
      if (patch.rhythmId !== undefined) setChordRhythmId(patch.rhythmId);
      if (patch.customSteps !== undefined) setChordCustomSteps(patch.customSteps);
      if (patch.bpm !== undefined) setChordBpm(patch.bpm);
      if (patch.refSongId !== undefined) {
        setChordRefSongId(patch.refSongId);
      } else if (patch.drillId !== undefined && patch.drillId !== chordDrillId) {
        const firstRef = CHORD_DRILLS.find((d) => d.id === patch.drillId)?.popSongs[0]?.id ?? null;
        setChordRefSongId(firstRef);
      }

      const nextChart = buildCurrentChordChart(patch);
      setSelectedSongId(nextChart.id);
      if (gameState === 'playing' && controllerRef.current) {
        controllerRef.current.loadSong(nextChart);
        controllerRef.current.setGameState('playing');
      }
    },
    [buildCurrentChordChart, chordDrillId, gameState],
  );

  const handleSelectSong = useCallback(
    (songId: string) => {
      setSelectedSongId(songId);
      const next = songs.find((s) => s.id === songId);
      if (next && gameState === 'playing' && controllerRef.current) {
        controllerRef.current.loadSong(next);
      }
    },
    [songs, gameState],
  );

  const handleRefreshRandom = useCallback(() => {
    const fresh = generateRandomChart(36, 104, Math.random, keyboardMode);
    setRandomSong(fresh);
    setSelectedSongId(fresh.id);
    if (gameState === 'playing' && controllerRef.current) {
      controllerRef.current.loadSong(fresh);
      controllerRef.current.setGameState('playing');
    }
  }, [gameState, keyboardMode]);

  const handleAddImportedSong = useCallback(
    (song: SongChart, action: 'save' | 'auto' | 'wait') => {
      setImportedSongs((prev) => {
        const next = upsertImportedSong(prev, song);
        saveImportedSongs(next);
        return next;
      });
      setShowImportModal(false);
      setSelectedSongId(song.id);
      if (action === 'auto' || action === 'wait') {
        startWithSong(song, action);
      } else if (controllerRef.current) {
        controllerRef.current.loadSong(song);
      }
    },
    [startWithSong],
  );

  const handleDeleteImportedSong = useCallback((songId: string) => {
    setImportedSongs((prev) => {
      const next = removeImportedSong(prev, songId);
      saveImportedSongs(next);
      return next;
    });
    setSelectedSongId((prevId) => (prevId === songId ? DEFAULT_SONG_ID : prevId));
  }, []);

  const handleTogglePause = useCallback(() => {
    setGameState((prev) => {
      if (prev === 'playing') {
        controllerRef.current?.setGameState('paused');
        return 'paused';
      }
      if (prev === 'paused') {
        controllerRef.current?.setGameState('playing');
        return 'playing';
      }
      return prev;
    });
  }, []);

  const handleRestart = useCallback(() => {
    setResult(null);
    const targetSong = selectedSong.isRandom
      ? generateRandomChart(36, 104, Math.random, keyboardMode)
      : selectedSong;
    if (selectedSong.isRandom) setRandomSong(targetSong);
    setGameState('playing');
    controllerRef.current?.loadSong(targetSong);
    controllerRef.current?.setGameState('playing');
  }, [selectedSong, keyboardMode]);

  const handleBackToTitle = useCallback(() => {
    setResult(null);
    setGameState('title');
    controllerRef.current?.setGameState('title');
  }, []);

  const handleNextSong = useCallback(() => {
    const idx = songs.findIndex((s) => s.id === selectedSongId);
    const next = songs[(idx + 1) % songs.length];
    const resolvedNext = next.isRandom
      ? generateRandomChart(36, 104, Math.random, keyboardMode)
      : next;
    if (next.isRandom) setRandomSong(resolvedNext);
    setSelectedSongId(resolvedNext.id);
    startWithSong(resolvedNext, playMode === 'free' ? 'wait' : playMode);
  }, [songs, selectedSongId, playMode, keyboardMode, startWithSong]);

  const handleChangeMode = useCallback((mode: PlayMode) => {
    if (mode === 'auto') {
      pianoSynth.unlock();
    }
    savePreferredPlayMode(mode);
    setPlayMode(mode);
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    ctrl.setPlayMode(mode);
    if (mode !== 'free') {
      ctrl.restartSong();
    }
  }, []);

  const handleChangeCamera = useCallback((preset: CameraPreset) => {
    setCameraPreset(preset);
    controllerRef.current?.setCameraPreset(preset);
  }, []);

  const handleToggleLegends = useCallback(() => {
    setShowLegends((prev) => {
      const next = !prev;
      controllerRef.current?.setLegendsVisible(next);
      return next;
    });
  }, []);

  const handleChangeSpeed = useCallback((speed: number) => {
    setSpeedScale(speed);
    controllerRef.current?.setSpeedScale(speed);
  }, []);

  const handleChangeKeyboardMode = useCallback(
    (mode: KeyboardMode) => {
      saveKeyboardMode(mode);
      setKeyboardMode(mode);
      controllerRef.current?.setKeyboardMode(mode);
      const nextRandom = generateRandomChart(36, 104, Math.random, mode);
      setRandomSong(nextRandom);

      if (selectedSong.isChordPractice) {
        const nextChord = buildCurrentChordChart({ keyboardMode: mode });
        setSelectedSongId(nextChord.id);
        if (gameState === 'playing' && controllerRef.current) {
          controllerRef.current.loadSong(nextChord);
          controllerRef.current.setGameState('playing');
        }
        return;
      }

      if (selectedSong.isRandom) {
        setSelectedSongId(nextRandom.id);
        if (gameState === 'playing' && controllerRef.current) {
          controllerRef.current.loadSong(nextRandom);
          controllerRef.current.setGameState('playing');
        }
        return;
      }

      const nextBuiltin = getBuiltinSongs(mode).find((s) => s.id === selectedSongId);
      if (nextBuiltin && controllerRef.current) {
        controllerRef.current.loadSong(nextBuiltin);
        if (gameState === 'playing') {
          controllerRef.current.setGameState('playing');
        }
      }
    },
    [selectedSong.isChordPractice, selectedSong.isRandom, selectedSongId, buildCurrentChordChart, gameState],
  );

  const handleToggleMute = useCallback(() => {
    const next = pianoSynth.toggleMute();
    setMuted(next);
  }, []);

  // Global keyboard shortcuts (Title Enter/Space, Pause P/Escape, Mute M, Restart R, Dock H)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (showImportModal) {
        if (e.code === 'Escape') {
          e.preventDefault();
          setShowImportModal(false);
        }
        return;
      }

      if (gameState === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStartPreferred();
        }
        return;
      }

      if (e.code === 'Escape') {
        if (gameState === 'playing' || gameState === 'paused') {
          e.preventDefault();
          handleTogglePause();
        }
        return;
      }

      if (e.code === 'KeyR' && !e.repeat && (gameState === 'playing' || gameState === 'paused')) {
        handleRestart();
        return;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    showImportModal,
    gameState,
    handleStartPreferred,
    handleTogglePause,
    handleToggleMute,
    handleRestart,
  ]);

  return (
    <main className="relative w-full h-[100dvh] overflow-hidden bg-[#14110e]">
      {/* Isolated WebGL canvas host outside re-rendering HUD overlays */}
      <div ref={mountRef} className="canvas-host" />

      {gameState === 'title' && (
        <TitleScreen
          songs={songs}
          selectedSongId={selectedSongId}
          bestScores={bestScores}
          preferredMode={playMode}
          keyboardMode={keyboardMode}
          chordRootPc={chordRootPc}
          chordDrillId={chordDrillId}
          chordPatternId={chordPatternId}
          chordRhythmId={chordRhythmId}
          chordCustomSteps={chordCustomSteps}
          chordBpm={chordBpm}
          chordRefSongId={chordRefSongId}
          onChangeKeyboardMode={handleChangeKeyboardMode}
          onSelectSong={handleSelectSong}
          onUpdateChordConfig={handleUpdateChordConfig}
          onStartRhythm={handleStartRhythm}
          onStartChordPractice={handleStartChordPractice}
          onStartFreePlay={handleStartFreePlay}
          onStartAutoPlay={handleStartAutoPlay}
          onOpenImport={() => setShowImportModal(true)}
          onDeleteImportedSong={handleDeleteImportedSong}
        />
      )}

      {(gameState === 'playing' || gameState === 'paused') && (
        <PlayingHud
          hud={hud}
          songs={songs}
          selectedSong={selectedSong}
          chordRootPc={chordRootPc}
          chordDrillId={chordDrillId}
          chordPatternId={chordPatternId}
          chordRhythmId={chordRhythmId}
          playMode={playMode}
          keyboardMode={keyboardMode}
          cameraPreset={cameraPreset}
          showLegends={showLegends}
          speedScale={speedScale}
          muted={muted}
          dockOpen={dockOpen}
          onToggleDock={() => setDockOpen((v) => !v)}
          onToggleMute={handleToggleMute}
          onPause={handleTogglePause}
          onRestart={handleRestart}
          onChangeMode={handleChangeMode}
          onChangeKeyboardMode={handleChangeKeyboardMode}
          onSelectSong={handleSelectSong}
          onUpdateChordConfig={handleUpdateChordConfig}
          onChangeCamera={handleChangeCamera}
          onToggleLegends={handleToggleLegends}
          onChangeSpeed={handleChangeSpeed}
          onRefreshRandom={handleRefreshRandom}
        />
      )}

      {gameState === 'paused' && (
        <PauseModal
          onResume={handleTogglePause}
          onRestart={handleRestart}
          onBackToTitle={handleBackToTitle}
        />
      )}

      {gameState === 'gameover' && result && (
        <ResultsModal
          result={result}
          onReplay={handleRestart}
          onPracticeSong={handleStartRhythm}
          onNextSong={handleNextSong}
          onBackToTitle={handleBackToTitle}
        />
      )}

      {showImportModal && (
        <ImportScoreModal
          onClose={() => setShowImportModal(false)}
          onAddSong={handleAddImportedSong}
        />
      )}
    </main>
  );
}
