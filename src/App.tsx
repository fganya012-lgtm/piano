import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { pianoSynth } from './audio/pianoSynth';
import { PauseModal, ResultsModal } from './components/GameModal';
import { PlayingHud } from './components/PlayingHud';
import { TitleScreen } from './components/TitleScreen';
import {
  createInitialScoreState,
  loadBestScores,
  type PlayMode,
  type SongResultSnapshot,
} from './game/engine';
import {
  generateChordPracticeChart,
  type ChordDrillId,
} from './game/chords';
import { BUILTIN_SONGS, generateRandomChart, type SongChart } from './game/songs';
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
  const [chordDrillId, setChordDrillId] = useState<ChordDrillId>('diatonic');
  const chordSong = useMemo<SongChart>(
    () => generateChordPracticeChart(chordRootPc, chordDrillId),
    [chordRootPc, chordDrillId],
  );

  const [randomSong, setRandomSong] = useState<SongChart>(() => generateRandomChart(36, 104));
  const songs = useMemo<readonly SongChart[]>(
    () => [...BUILTIN_SONGS, chordSong, randomSong],
    [chordSong, randomSong],
  );

  const [gameState, setGameState] = useState<GameState>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1' ? 'playing' : 'title';
  });
  const [selectedSongId, setSelectedSongId] = useState<string>(BUILTIN_SONGS[0].id);
  const [playMode, setPlayMode] = useState<PlayMode>('rhythm');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('play');
  const [showLegends, setShowLegends] = useState<boolean>(true);
  const [speedScale, setSpeedScale] = useState<number>(1.0);
  const [muted, setMuted] = useState<boolean>(false);
  const [dockOpen, setDockOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );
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
    controller.loadSong(BUILTIN_SONGS[0]);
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
    startWithSong(selectedSong, 'rhythm');
  }, [selectedSong, startWithSong]);

  const handleStartFreePlay = useCallback(() => {
    startWithSong(selectedSong, 'free');
  }, [selectedSong, startWithSong]);

  const handleStartChordPractice = useCallback(() => {
    const freshChord = generateChordPracticeChart(chordRootPc, chordDrillId);
    setSelectedSongId(freshChord.id);
    startWithSong(freshChord, 'wait');
  }, [chordRootPc, chordDrillId, startWithSong]);

  const handleChangeChordConfig = useCallback(
    (rootPc: number, drillId: ChordDrillId) => {
      setChordRootPc(rootPc);
      setChordDrillId(drillId);
      const nextChart = generateChordPracticeChart(rootPc, drillId);
      setSelectedSongId(nextChart.id);
      if (gameState === 'playing' && controllerRef.current) {
        controllerRef.current.loadSong(nextChart);
        controllerRef.current.setGameState('playing');
      }
    },
    [gameState],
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
    const fresh = generateRandomChart(36, 104);
    setRandomSong(fresh);
    setSelectedSongId(fresh.id);
    if (gameState === 'playing' && controllerRef.current) {
      controllerRef.current.loadSong(fresh);
      controllerRef.current.setGameState('playing');
    }
  }, [gameState]);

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
    const targetSong = selectedSong.isRandom ? generateRandomChart(36, 104) : selectedSong;
    if (selectedSong.isRandom) setRandomSong(targetSong);
    setGameState('playing');
    controllerRef.current?.loadSong(targetSong);
    controllerRef.current?.setGameState('playing');
  }, [selectedSong]);

  const handleBackToTitle = useCallback(() => {
    setResult(null);
    setGameState('title');
    controllerRef.current?.setGameState('title');
  }, []);

  const handleNextSong = useCallback(() => {
    const idx = songs.findIndex((s) => s.id === selectedSongId);
    const next = songs[(idx + 1) % songs.length];
    const resolvedNext = next.isRandom ? generateRandomChart(36, 104) : next;
    if (next.isRandom) setRandomSong(resolvedNext);
    setSelectedSongId(resolvedNext.id);
    startWithSong(resolvedNext, playMode === 'free' ? 'rhythm' : playMode);
  }, [songs, selectedSongId, playMode, startWithSong]);

  const handleChangeMode = useCallback((mode: PlayMode) => {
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

  const handleToggleMute = useCallback(() => {
    const next = pianoSynth.toggleMute();
    setMuted(next);
  }, []);

  // Global keyboard shortcuts (Title Enter/Space, Pause P/Escape, Mute M, Restart R, Dock H)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (gameState === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStartRhythm();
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
  }, [gameState, handleStartRhythm, handleTogglePause, handleToggleMute, handleRestart]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#14110e]">
      {/* Isolated WebGL canvas host outside re-rendering HUD overlays */}
      <div ref={mountRef} className="canvas-host" />

      {gameState === 'title' && (
        <TitleScreen
          songs={songs}
          selectedSongId={selectedSongId}
          bestScores={bestScores}
          chordRootPc={chordRootPc}
          chordDrillId={chordDrillId}
          onSelectSong={handleSelectSong}
          onChangeChordConfig={handleChangeChordConfig}
          onStartRhythm={handleStartRhythm}
          onStartChordPractice={handleStartChordPractice}
          onStartFreePlay={handleStartFreePlay}
        />
      )}

      {(gameState === 'playing' || gameState === 'paused') && (
        <PlayingHud
          hud={hud}
          songs={songs}
          selectedSong={selectedSong}
          chordRootPc={chordRootPc}
          chordDrillId={chordDrillId}
          playMode={playMode}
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
          onSelectSong={handleSelectSong}
          onChangeChordConfig={handleChangeChordConfig}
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
          onNextSong={handleNextSong}
          onBackToTitle={handleBackToTitle}
        />
      )}
    </main>
  );
}
