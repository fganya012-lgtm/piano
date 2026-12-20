import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { pianoSynth } from '../audio/pianoSynth';
import {
  JUDGMENT_WINDOWS,
  applyJudgment,
  calculateAccuracy,
  calculateRank,
  collectAutoPlayNoteIndices,
  createInitialScoreState,
  findClosestHittableNote,
  getUpcomingChordGroup,
  judgeTimingOffset,
  loadBestScores,
  saveBestScore,
  sweepMissedNotes,
  type JudgmentGrade,
  type PlayMode,
  type RuntimeNote,
  type ScoreState,
  type SongResultSnapshot,
} from '../game/engine';
import {
  STANDARD_KEYBOARD_SPEC,
  getKeyboardSpec,
  type KeyboardMode,
  type KeyboardSpec,
} from '../game/notes';
import type { SongChart } from '../game/songs';
import { createNoteHighway, type HighwayRig } from './noteHighway';
import { createGrandPiano, type GrandPianoRig } from './pianoModel';
import { createConcertStage, type StageEnvironmentRig } from './stageEnvironment';

export type GameState = 'title' | 'playing' | 'paused' | 'gameover';
export type CameraPreset = 'play' | 'overhead' | 'side';

export interface TargetKeyHint {
  midi: number;
  keyLabel: string;
  name: string;
  solfege: string;
  isBlack: boolean;
}

export interface HudSnapshot {
  score: ScoreState;
  accuracy: number;
  progress: number; // 0..1
  songTime: number;
  songDuration: number;
  targetKeys: TargetKeyHint[];
  targetReady: boolean;
  activeNotesCount: number;
  sustainOn: boolean;
}

export interface SceneCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onSongComplete: (result: SongResultSnapshot) => void;
  onActiveKeyChange: (midi: number | null) => void;
}

interface CameraGoal {
  pos: THREE.Vector3;
  target: THREE.Vector3;
}

const CAMERA_GOALS: Record<CameraPreset, CameraGoal> = {
  play: {
    pos: new THREE.Vector3(0, 4.35, 5.05),
    target: new THREE.Vector3(0, 2.35, -0.55),
  },
  overhead: {
    pos: new THREE.Vector3(0, 7.65, 3.15),
    target: new THREE.Vector3(0, 2.05, -0.3),
  },
  side: {
    pos: new THREE.Vector3(5.6, 3.65, 3.95),
    target: new THREE.Vector3(-0.35, 1.95, -0.85),
  },
};

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _currentLook = new THREE.Vector3(0, 1.9, -0.8);

export class PianoSceneController {
  private container: HTMLElement;
  private callbacks: SceneCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private piano: GrandPianoRig;
  private stage: StageEnvironmentRig;
  private highway: HighwayRig;
  private keyboardSpec: KeyboardSpec = STANDARD_KEYBOARD_SPEC;
  private maxAnisotropy = 1;
  private legendsVisible = true;
  private isSoftwareGl: boolean;
  private resizeObserver: ResizeObserver;

  private frameId = 0;
  private isTimerFrame = false;
  private disposed = false;
  private lastTimestamp = 0;
  private elapsedTotal = 0;
  private hudEmitAccum = 0;

  // Game state
  private gameState: GameState = 'title';
  private playMode: PlayMode = 'auto';
  private cameraPreset: CameraPreset = 'overhead';
  private song: SongChart | null = null;
  private runtimeNotes: RuntimeNote[] = [];
  private songTime = 0;
  private speedScale = 1.0;
  private scoreState: ScoreState = createInitialScoreState(0);
  private completedSent = false;
  private leadTimeSec = 2.6;
  private currentTargetMidis: number[] = [];
  private currentTargetReady = false;

  // Multi-touch & keyboard polyphony tracking
  private pointerKeyMap = new Map<number, number>(); // pointerId -> midi
  private keyboardHeldKeys = new Set<string>(); // KeyboardEvent.code
  private keyPressCounts = new Map<number, number>(); // midi -> active press source count
  private autoHeldNotes: Array<{ midi: number; releaseAt: number }> = [];
  private sustainHeld = false;

  // Ambient title-screen gentle auto-play sparkle
  private lastTitleNoteTime = 0;
  private titleMelodyIdx = 0;
  private readonly titleMelody = [60, 64, 67, 72, 71, 67, 64, 62, 65, 69, 72, 76];

  constructor(container: HTMLElement, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(width, height);
    this.renderer.domElement.setAttribute('data-testid', 'piano-canvas');
    this.renderer.domElement.setAttribute('tabindex', '0');
    this.renderer.domElement.style.outline = 'none';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x181310);
    this.scene.fog = new THREE.FogExp2(0x181310, 0.048);

    // Mandatory studio environment map for metallic brass & clearcoat ebony reflections
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 80);
    this.camera.position.set(-2.35, 3.85, 6.25);
    _currentLook.set(0.55, 1.9, -0.95);
    this.camera.lookAt(_currentLook);

    this.setupLighting();

    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 1);
    this.stage = createConcertStage(this.maxAnisotropy);
    this.scene.add(this.stage.group);

    this.piano = createGrandPiano(this.maxAnisotropy, this.keyboardSpec);
    this.scene.add(this.piano.group);

    this.highway = createNoteHighway(this.piano.keybedY, this.piano.keyBackZ, this.keyboardSpec);
    this.scene.add(this.highway.group);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private setupLighting(): void {
    // Cool-tinted hemisphere sky/ground fill vs warm concert key light
    const hemi = new THREE.HemisphereLight(0xa8bdd4, 0x3b2a1e, 0.72);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffdfb0, 2.25);
    keyLight.position.set(4.5, 9.2, 5.2);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 26;
    const d = 6.5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    // Soft cool rim light separating piano ebony silhouette from oak slats
    const rimLight = new THREE.DirectionalLight(0x8cb4db, 0.85);
    rimLight.position.set(-5.2, 5.4, -6.0);
    this.scene.add(rimLight);

    // Warm intimate stage pool lamps flanking the piano
    const leftPool = new THREE.PointLight(0xffc980, 14, 13, 1.8);
    leftPool.position.set(-4.1, 3.8, -2.3);
    this.scene.add(leftPool);

    const rightPool = new THREE.PointLight(0xffcf8f, 14, 13, 1.8);
    rightPool.position.set(4.2, 3.8, -2.1);
    this.scene.add(rightPool);

    // Warm soft overhead keyboard spotlight so ivory/ebony contrast pops cleanly
    const keysSpot = new THREE.PointLight(0xfff0d6, 9.5, 8.5, 1.5);
    keysSpot.position.set(0, 4.1, 1.8);
    this.scene.add(keysSpot);
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private pickMidiAtClient(clientX: number, clientY: number): number | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_pointerNdc, this.camera);

    const hits = _raycaster.intersectObjects(this.piano.hitProxies, false);
    if (hits.length === 0) return null;

    // Prefer raised black keys if ray grazes near overlap seam
    let chosen = hits[0];
    for (const h of hits) {
      const m = h.object.userData.midi as number;
      if (this.keyboardSpec.keyByMidi.get(m)?.isBlack && h.distance <= chosen.distance + 0.25) {
        chosen = h;
        break;
      }
    }
    return (chosen.object.userData.midi as number) ?? null;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.gameState === 'paused' || this.gameState === 'gameover') return;
    pianoSynth.unlock();

    const midi = this.pickMidiAtClient(e.clientX, e.clientY);
    if (midi !== null) {
      e.preventDefault();
      try {
        this.renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure on synthetic events
      }
      this.pointerKeyMap.set(e.pointerId, midi);
      this.triggerKeyPress(midi, 0.88);
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.pointerKeyMap.has(e.pointerId)) return;
    const prevMidi = this.pointerKeyMap.get(e.pointerId)!;
    const nextMidi = this.pickMidiAtClient(e.clientX, e.clientY);

    if (nextMidi !== prevMidi) {
      this.triggerKeyRelease(prevMidi);
      if (nextMidi !== null) {
        this.pointerKeyMap.set(e.pointerId, nextMidi);
        this.triggerKeyPress(nextMidi, 0.82);
      } else {
        this.pointerKeyMap.delete(e.pointerId);
      }
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const midi = this.pointerKeyMap.get(e.pointerId);
    if (midi !== undefined) {
      this.pointerKeyMap.delete(e.pointerId);
      this.triggerKeyRelease(midi);
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (this.gameState !== 'playing') return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    if (e.code === 'Space') {
      e.preventDefault();
      if (!this.sustainHeld) {
        this.sustainHeld = true;
        pianoSynth.setSustain(true);
        this.emitHud();
      }
      return;
    }

    if (e.repeat) return;
    const midi = this.keyboardSpec.midiByKeyCode.get(e.code);
    if (midi === undefined) return;
    if (this.keyboardHeldKeys.has(e.code)) return;

    this.keyboardHeldKeys.add(e.code);
    pianoSynth.unlock();
    this.triggerKeyPress(midi, 0.86);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    if (e.code === 'Space') {
      if (this.sustainHeld) {
        this.sustainHeld = false;
        pianoSynth.setSustain(false);
        this.emitHud();
      }
      return;
    }

    if (this.keyboardHeldKeys.delete(e.code)) {
      const midi = this.keyboardSpec.midiByKeyCode.get(e.code);
      if (midi !== undefined) {
        this.triggerKeyRelease(midi);
      }
    }
  };

  private handleWindowBlur = (): void => {
    this.clearAllHeldInputs();
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.clearAllHeldInputs();
    }
  };

  public clearAllHeldInputs(): void {
    for (const midi of this.pointerKeyMap.values()) {
      this.triggerKeyRelease(midi);
    }
    this.pointerKeyMap.clear();
    for (const code of this.keyboardHeldKeys) {
      const midi = this.keyboardSpec.midiByKeyCode.get(code);
      if (midi !== undefined) this.triggerKeyRelease(midi);
    }
    this.keyboardHeldKeys.clear();
    for (const entry of this.autoHeldNotes) {
      this.triggerKeyRelease(entry.midi);
    }
    this.autoHeldNotes = [];
    this.sustainHeld = false;
    pianoSynth.setSustain(false);
  }

  private triggerKeyPress(midi: number, velocity: number): void {
    const prevCount = this.keyPressCounts.get(midi) ?? 0;
    this.keyPressCounts.set(midi, prevCount + 1);

    const rig = this.piano.keys.get(midi);
    if (rig) {
      rig.pressTarget = 1;
      rig.glowIntensity = 1.0;
    }

    pianoSynth.noteOn(midi, velocity);
    this.callbacks.onActiveKeyChange(midi);

    // Evaluate hit judgment in rhythm / wait modes (ignore manual judgment during auto demo)
    if (this.gameState === 'playing' && (this.playMode === 'rhythm' || this.playMode === 'wait') && this.song) {
      const hitWindow = this.playMode === 'wait' ? 0.32 : JUDGMENT_WINDOWS.good;
      const idx = findClosestHittableNote(this.runtimeNotes, midi, this.songTime, hitWindow);

      if (idx >= 0) {
        const note = this.runtimeNotes[idx];
        note.state = 'hit';
        const offset = Math.abs(note.time - this.songTime);
        const grade: JudgmentGrade =
          this.playMode === 'wait' ? 'perfect' : judgeTimingOffset(offset) ?? 'good';

        this.scoreState = applyJudgment(this.scoreState, grade);
        this.highway.pulseHitLine(grade);

        const sparkColor =
          grade === 'perfect' ? 0xffdf7a : grade === 'great' ? 0x77c8f2 : 0xdcccb2;

        // Collect all simultaneous notes belonging to this chord within 60ms
        const chordMidis: number[] = [];
        for (const other of this.runtimeNotes) {
          if (Math.abs(other.time - note.time) <= 0.06 && !chordMidis.includes(other.midi)) {
            chordMidis.push(other.midi);
          }
        }
        const isChord = chordMidis.length >= 2;
        const sparkCount = isChord
          ? grade === 'perfect'
            ? 24
            : 18
          : grade === 'perfect'
            ? 14
            : grade === 'great'
              ? 10
              : 6;
        this.highway.spawnKeySparks(midi, sparkColor, sparkCount, isChord);
        if (isChord) {
          this.highway.spawnChordWave(chordMidis, sparkColor);
        }
        this.emitHud();
        return;
      }
    }

    // Free play / off-note subtle golden spark feedback
    const spec = this.keyboardSpec.keyByMidi.get(midi);
    if (spec) {
      this.highway.spawnKeySparks(midi, spec.accentHex, 6);
    }
  }

  private triggerKeyRelease(midi: number): void {
    const count = this.keyPressCounts.get(midi) ?? 0;
    if (count <= 1) {
      this.keyPressCounts.delete(midi);
      const rig = this.piano.keys.get(midi);
      if (rig) rig.pressTarget = 0;
      pianoSynth.noteOff(midi);
    } else {
      this.keyPressCounts.set(midi, count - 1);
    }
  }

  // --- Public Control API called from React ---

  public setGameState(state: GameState): void {
    this.gameState = state;
    if (state === 'paused' || state === 'title' || state === 'gameover') {
      this.clearAllHeldInputs();
      pianoSynth.releaseAll();
    }
    if (state === 'playing') {
      this.renderer.domElement.focus();
    }
  }

  public setPlayMode(mode: PlayMode): void {
    if (this.playMode === 'auto' && mode !== 'auto') {
      for (const entry of this.autoHeldNotes) {
        this.triggerKeyRelease(entry.midi);
      }
      this.autoHeldNotes = [];
    }
    this.playMode = mode;
    this.emitHud();
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.cameraPreset = preset;
  }

  public setKeyboardMode(mode: KeyboardMode): void {
    if (this.keyboardSpec.mode === mode) return;
    this.clearAllHeldInputs();
    for (const entry of this.autoHeldNotes) {
      this.triggerKeyRelease(entry.midi);
    }
    this.autoHeldNotes = [];
    pianoSynth.releaseAll();

    this.keyboardSpec = getKeyboardSpec(mode);

    this.scene.remove(this.piano.group);
    this.piano.dispose();
    this.scene.remove(this.highway.group);
    this.highway.dispose();

    this.piano = createGrandPiano(this.maxAnisotropy, this.keyboardSpec);
    this.piano.setLegendsVisible(this.legendsVisible);
    this.scene.add(this.piano.group);

    this.highway = createNoteHighway(this.piano.keybedY, this.piano.keyBackZ, this.keyboardSpec);
    this.scene.add(this.highway.group);

    if (this.song) {
      this.emitHud();
    }
  }

  public setLegendsVisible(visible: boolean): void {
    this.legendsVisible = visible;
    this.piano.setLegendsVisible(visible);
  }

  public setSpeedScale(speed: number): void {
    this.speedScale = Math.max(0.65, Math.min(1.4, speed));
    this.leadTimeSec = 2.6 / this.speedScale;
  }

  public loadSong(song: SongChart): void {
    for (const entry of this.autoHeldNotes) {
      this.triggerKeyRelease(entry.midi);
    }
    this.autoHeldNotes = [];
    this.song = song;
    this.runtimeNotes = song.notes.map((n) => ({
      id: n.id,
      midi: n.midi,
      time: n.time,
      duration: n.duration,
      velocity: n.velocity,
      state: 'pending',
    }));
    this.songTime = 0;
    this.completedSent = false;
    this.currentTargetMidis = [];
    this.currentTargetReady = false;
    this.scoreState = createInitialScoreState(song.notes.length);
    this.emitHud();
  }

  public restartSong(): void {
    if (this.song) {
      this.loadSong(this.song);
    }
    this.setGameState('playing');
  }

  public getHudSnapshot(): HudSnapshot {
    const duration = this.song?.durationSec ?? 1;
    const targetKeys: TargetKeyHint[] = [];
    if (this.gameState === 'playing' && this.playMode !== 'free' && this.song) {
      for (const midi of this.currentTargetMidis) {
        const spec = this.keyboardSpec.keyByMidi.get(midi);
        if (spec) {
          targetKeys.push({
            midi: spec.midi,
            keyLabel: spec.keyLabel,
            name: spec.name,
            solfege: spec.solfege,
            isBlack: spec.isBlack,
          });
        }
      }
    }

    return {
      score: { ...this.scoreState },
      accuracy: calculateAccuracy(this.scoreState),
      progress: this.playMode === 'free' ? 0 : Math.max(0, Math.min(1, this.songTime / duration)),
      songTime: this.songTime,
      songDuration: duration,
      targetKeys,
      targetReady: this.currentTargetReady,
      activeNotesCount: this.keyPressCounts.size,
      sustainOn: this.sustainHeld,
    };
  }

  private emitHud(): void {
    this.callbacks.onHudUpdate(this.getHudSnapshot());
  }

  private updateCamera(dt: number): void {
    const aspect = Math.max(0.35, this.camera.aspect);
    const vHeight = this.container.clientHeight || window.innerHeight || 720;
    const tanHalfV = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const tanHalfH = aspect * tanHalfV;

    const isShortLandscape = vHeight < 520 && aspect >= 1.2;
    // Scale camera distance smoothly when switched from 24-key standard (3.516) to 37-key complex (5.532)
    const widthRatio = Math.max(1, this.keyboardSpec.totalWidth / STANDARD_KEYBOARD_SPEC.totalWidth);
    const complexScale = 1 + (widthRatio - 1) * 0.88;

    if (this.gameState === 'title') {
      const sway = Math.sin(this.elapsedTotal * 0.28) * 0.42;
      if (aspect < 0.95) {
        // Portrait title: pull back so the grand piano fits cleanly across narrow screens
        const requiredZ = (2.65 * widthRatio) / Math.max(0.14, tanHalfH);
        _camGoalPos.set(-0.9 + sway * 0.5, 4.15 + (widthRatio - 1) * 1.15, Math.max(8.2, requiredZ));
        _camGoalTarget.set(0.0, 1.55, -0.65);
      } else if (isShortLandscape) {
        // Short mobile landscape title: pull back slightly so full piano sits clear of compact left panel
        _camGoalPos.set(
          (-3.4 + sway * 0.65) * complexScale,
          3.95 + (widthRatio - 1) * 1.05 + Math.cos(this.elapsedTotal * 0.2) * 0.12,
          7.95 * complexScale,
        );
        _camGoalTarget.set(-0.95 * (1 + (widthRatio - 1) * 0.35), 1.82, -0.85);
      } else {
        // Desktop/landscape title: frame piano in right 2/3 leaving negative space for lockup
        _camGoalPos.set(
          (-3.1 + sway) * complexScale,
          3.55 + (widthRatio - 1) * 0.95 + Math.cos(this.elapsedTotal * 0.2) * 0.14,
          6.8 * complexScale,
        );
        _camGoalTarget.set(-0.65 * (1 + (widthRatio - 1) * 0.35), 1.8, -0.95);
      }
    } else {
      const preset = CAMERA_GOALS[this.cameraPreset];
      const fitHalfWidth = this.keyboardSpec.totalWidth / 2 + 0.42;

      if (this.cameraPreset === 'play' && aspect < 1.15) {
        // Portrait mobile: compute exact horizontal frustum pullback so ALL keys (plus cheek blocks) fit with side margins
        const frontKeyZ = 1.44;
        const requiredDistFromFront = fitHalfWidth / Math.max(0.14, tanHalfH);
        const targetZ = -0.35;
        const targetY = 1.92;
        const camZ = frontKeyZ + requiredDistFromFront * 0.96;
        const camY = targetY + (camZ - targetZ) * 0.42;
        _camGoalPos.set(0, camY, camZ);
        _camGoalTarget.set(0, targetY, targetZ);
      } else if (this.cameraPreset === 'overhead' && aspect < 1.15) {
        // Overhead portrait: preserve steep top-down angle while pulling back along sightline so all keys fit
        const offsetX = preset.pos.x - preset.target.x;
        const offsetY = preset.pos.y - preset.target.y;
        const offsetZ = preset.pos.z - preset.target.z;
        const baseDist = Math.hypot(offsetX, offsetY, offsetZ);
        const requiredDist = (fitHalfWidth * 1.2) / Math.max(0.14, tanHalfH);
        const scale = Math.max(1.0, requiredDist / baseDist);
        _camGoalTarget.copy(preset.target);
        _camGoalPos.set(
          preset.target.x + offsetX * scale,
          preset.target.y + offsetY * scale,
          preset.target.z + offsetZ * scale,
        );
      } else if (this.cameraPreset === 'overhead' && isShortLandscape) {
        // Short mobile landscape: ensure entire keyboard width stays comfortably inside viewport above dock
        const requiredHalfDist = fitHalfWidth / Math.max(0.28, tanHalfH);
        const offsetX = 0;
        const offsetY = 8.25 - 2.02;
        const offsetZ = 3.65 - -0.38;
        const baseDist = Math.hypot(offsetX, offsetY, offsetZ);
        const scale = Math.max(1.0, (requiredHalfDist * 1.18) / baseDist);
        _camGoalTarget.set(0, 2.02, -0.38);
        _camGoalPos.set(0, 2.02 + offsetY * scale, -0.38 + offsetZ * scale);
      } else if (this.cameraPreset === 'play' && isShortLandscape) {
        const requiredHalfDist = fitHalfWidth / Math.max(0.28, tanHalfH);
        const offsetY = 5.15 - 2.05;
        const offsetZ = 7.35 - -0.2;
        const baseDist = Math.hypot(offsetY, offsetZ);
        const scale = Math.max(1.0, (requiredHalfDist * 1.12) / baseDist);
        _camGoalTarget.set(0, 2.05, -0.2);
        _camGoalPos.set(0, 2.05 + offsetY * scale, -0.2 + offsetZ * scale);
      } else if (this.cameraPreset === 'side' && isShortLandscape) {
        const offsetX = 6.5 - -0.25;
        const offsetY = 4.15 - 1.9;
        const offsetZ = 4.65 - -0.75;
        _camGoalTarget.set(-0.25, 1.9, -0.75);
        _camGoalPos.set(
          -0.25 + offsetX * complexScale,
          1.9 + offsetY * complexScale,
          -0.75 + offsetZ * complexScale,
        );
      } else if (aspect < 1.15) {
        // Side view on portrait: guarantee horizontal keybed fit along sightline
        const offsetX = preset.pos.x - preset.target.x;
        const offsetY = preset.pos.y - preset.target.y;
        const offsetZ = preset.pos.z - preset.target.z;
        const baseDist = Math.hypot(offsetX, offsetY, offsetZ);
        const requiredDist = (fitHalfWidth * 1.12) / Math.max(0.14, tanHalfH);
        const scale = Math.max(1.0, requiredDist / baseDist);
        _camGoalTarget.copy(preset.target);
        _camGoalPos.set(
          preset.target.x + offsetX * scale,
          preset.target.y + offsetY * scale,
          preset.target.z + offsetZ * scale,
        );
      } else {
        // Desktop playing views: pull back along sightline smoothly when 37-key complex mode is active
        const offsetX = preset.pos.x - preset.target.x;
        const offsetY = preset.pos.y - preset.target.y;
        const offsetZ = preset.pos.z - preset.target.z;
        const baseDist = Math.hypot(offsetX, offsetY, offsetZ);
        const requiredDist = (fitHalfWidth * 1.14) / Math.max(0.28, tanHalfH);
        const scale = Math.max(1.0, requiredDist / baseDist);
        _camGoalTarget.copy(preset.target);
        _camGoalPos.set(
          preset.target.x + offsetX * scale,
          preset.target.y + offsetY * scale,
          preset.target.z + offsetZ * scale,
        );
      }
    }

    const alpha = 1 - Math.exp(-5.0 * dt);
    this.camera.position.lerp(_camGoalPos, alpha);
    _currentLook.lerp(_camGoalTarget, alpha);
    this.camera.lookAt(_currentLook);
  }

  private updateSimulation(dt: number): void {
    this.elapsedTotal += dt;

    // Reset target highlight every frame; active highway modes reapply current chord group below
    for (const rig of this.piano.keys.values()) {
      rig.targetHighlight = 0;
    }

    // Keep open grand lid visible for showcase/free play, lower subtly during falling-note highway modes so notes are 100% unobstructed
    const showHighway = this.gameState === 'playing' && this.playMode !== 'free';
    const lidTarget = showHighway ? 0.0 : 0.56;
    this.piano.lidPivot.rotation.z = THREE.MathUtils.damp(this.piano.lidPivot.rotation.z, lidTarget, 5.5, dt);
    this.piano.lidPivot.visible = !showHighway;
    this.piano.lidPropGroup.visible = !showHighway;

    // Gentle ambient visual key twinkle on title screen (silent, zero audio spam)
    if (this.gameState === 'title') {
      if (this.elapsedTotal - this.lastTitleNoteTime > 0.72) {
        this.lastTitleNoteTime = this.elapsedTotal;
        const midi = this.titleMelody[this.titleMelodyIdx % this.titleMelody.length];
        this.titleMelodyIdx += 1;
        const rig = this.piano.keys.get(midi);
        if (rig) {
          rig.glowIntensity = 0.75;
          this.highway.spawnKeySparks(midi, rig.spec.accentHex, 4);
        }
      }
      this.currentTargetMidis = [];
      this.currentTargetReady = false;
      this.highway.updateNotes([], 0, this.leadTimeSec, 96, false);
    } else if (this.gameState === 'playing' && this.song && this.playMode !== 'free') {
      // Wait mode pauses song clock right on the next unhit note until pressed
      let pausedForWait = false;
      if (this.playMode === 'wait') {
        for (const n of this.runtimeNotes) {
          if (n.state !== 'pending') continue;
          if (this.songTime >= n.time - 0.01) {
            pausedForWait = true;
            this.songTime = n.time - 0.005;
          }
          break;
        }
      }

      if (!pausedForWait) {
        this.songTime += dt * this.speedScale;
      }

      // Auto-play demo mode: release finished notes and trigger due notes/chords automatically
      if (this.playMode === 'auto') {
        if (this.autoHeldNotes.length > 0) {
          const remaining: Array<{ midi: number; releaseAt: number }> = [];
          for (const entry of this.autoHeldNotes) {
            if (this.songTime >= entry.releaseAt) {
              this.triggerKeyRelease(entry.midi);
            } else {
              remaining.push(entry);
            }
          }
          this.autoHeldNotes = remaining;
        }

        const dueIndices = collectAutoPlayNoteIndices(this.runtimeNotes, this.songTime);
        if (dueIndices.length > 0) {
          const waveGroups = new Map<number, number[]>();
          for (const idx of dueIndices) {
            const note = this.runtimeNotes[idx];
            note.state = 'hit';
            this.scoreState = applyJudgment(this.scoreState, 'perfect');

            const prevCount = this.keyPressCounts.get(note.midi) ?? 0;
            this.keyPressCounts.set(note.midi, prevCount + 1);
            const rig = this.piano.keys.get(note.midi);
            if (rig) {
              rig.pressTarget = 1;
              rig.glowIntensity = 1.0;
            }
            pianoSynth.noteOn(note.midi, note.velocity);
            this.callbacks.onActiveKeyChange(note.midi);

            const holdDuration = Math.max(0.18, Math.min(note.duration * 0.92, 2.2));
            this.autoHeldNotes.push({
              midi: note.midi,
              releaseAt: this.songTime + holdDuration,
            });

            // Group simultaneous notes for cohesive chord shockwaves
            const groupKey = Math.round(note.time / 0.06);
            const group = waveGroups.get(groupKey) ?? [];
            if (!group.includes(note.midi)) {
              group.push(note.midi);
            }
            waveGroups.set(groupKey, group);
          }

          this.highway.pulseHitLine('perfect');
          for (const groupMidis of waveGroups.values()) {
            const isChord = groupMidis.length >= 2;
            const sparkCount = isChord ? 22 : 12;
            for (const midi of groupMidis) {
              this.highway.spawnKeySparks(midi, 0xffdf7a, sparkCount, isChord);
            }
            if (isChord) {
              this.highway.spawnChordWave(groupMidis, 0xffdf7a);
            }
          }
          this.emitHud();
        }
      }

      // Sweep missed notes in rhythm mode
      if (this.playMode === 'rhythm') {
        const missedCount = sweepMissedNotes(this.runtimeNotes, this.songTime);
        if (missedCount > 0) {
          for (let i = 0; i < missedCount; i++) {
            this.scoreState = applyJudgment(this.scoreState, 'miss');
          }
          this.highway.pulseHitLine('miss');
          this.emitHud();
        }
      }

      // Clear previous target highlight flags before applying current chord group
      for (const rig of this.piano.keys.values()) {
        rig.targetHighlight = 0;
      }

      // Group ALL simultaneous upcoming notes so chords highlight together on keys, lanes & HUD
      const upcoming = getUpcomingChordGroup(
        this.runtimeNotes,
        this.songTime,
        this.playMode === 'wait' ? 2.0 : 1.7,
        0.06,
      );
      this.currentTargetMidis = upcoming ? upcoming.notes.map((n) => n.midi) : [];
      this.currentTargetReady = upcoming ? upcoming.isReady : false;

      if (this.currentTargetMidis.length > 0) {
        const pulseFreq = this.currentTargetReady ? 14 : 7;
        const pulseBase = this.currentTargetReady ? 0.92 : 0.58;
        const pulseAmp = this.currentTargetReady ? 0.12 : 0.14;
        const pulse = Math.min(1, pulseBase + Math.sin(this.elapsedTotal * pulseFreq) * pulseAmp);
        for (const midi of this.currentTargetMidis) {
          const rig = this.piano.keys.get(midi);
          if (rig) {
            rig.targetHighlight = pulse;
            rig.glowIntensity = Math.max(rig.glowIntensity, pulse);
          }
        }
      }

      this.highway.updateNotes(
        this.runtimeNotes,
        this.songTime,
        this.leadTimeSec,
        this.song.bpm,
        true,
        this.currentTargetMidis,
      );

      // Check song completion
      const allResolved =
        this.runtimeNotes.length > 0 &&
        this.runtimeNotes.every((n) => n.state !== 'pending');

      if (!this.completedSent && (this.songTime >= this.song.durationSec || (allResolved && this.songTime > this.runtimeNotes[this.runtimeNotes.length - 1].time + 1.1))) {
        this.completedSent = true;
        this.currentTargetMidis = [];
        this.currentTargetReady = false;
        const isDemo = this.playMode === 'auto';
        const accuracy = calculateAccuracy(this.scoreState);
        const bestScore = isDemo
          ? (loadBestScores()[this.song.id] ?? 0)
          : saveBestScore(this.song.id, this.scoreState.score);
        if (!isDemo) {
          pianoSynth.playChime('victory');
        }
        this.callbacks.onSongComplete({
          songId: this.song.id,
          songTitle: this.song.title,
          score: this.scoreState.score,
          bestScore,
          accuracy,
          rank: calculateRank(accuracy),
          maxCombo: this.scoreState.maxCombo,
          perfect: this.scoreState.perfect,
          great: this.scoreState.great,
          good: this.scoreState.good,
          miss: this.scoreState.miss,
          totalNotes: this.scoreState.totalNotes,
          isDemo,
        });
      }
    } else if (this.gameState === 'playing' && this.playMode === 'free') {
      this.currentTargetMidis = [];
      this.currentTargetReady = false;
      this.highway.updateNotes([], 0, this.leadTimeSec, 96, false);
    }

    this.piano.update(dt, this.sustainHeld);
    this.highway.updateEffects(dt);
    this.updateCamera(dt);

    // Throttled HUD updates (~12Hz) so multi-key hints feel crisp and immediate
    this.hudEmitAccum += dt;
    if (this.gameState === 'playing' && this.hudEmitAccum >= 0.08) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.isTimerFrame = true;
      this.frameId = window.setTimeout(cb, 85);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.isTimerFrame = true;
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.isTimerFrame = true;
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.isTimerFrame = true;
    this.frameId = window.setTimeout(poll, 6);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.isTimerFrame = false;
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.updateSimulation(dt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  public dispose(): void {
    this.disposed = true;
    if (this.isTimerFrame) {
      window.clearTimeout(this.frameId);
    } else {
      cancelAnimationFrame(this.frameId);
    }
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);

    pianoSynth.releaseAll();
    this.piano.dispose();
    this.stage.dispose();
    this.highway.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
