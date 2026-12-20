import * as THREE from 'three';
import {
  STANDARD_KEYBOARD_SPEC,
  WHITE_KEY_PITCH,
  type KeyboardSpec,
} from '../game/notes';
import type { JudgmentGrade, RuntimeNote } from '../game/engine';

export interface HighwayRig {
  group: THREE.Group;
  updateNotes: (
    notes: RuntimeNote[],
    songTimeSec: number,
    leadTimeSec: number,
    bpm: number,
    active: boolean,
    targetMidis?: number[],
  ) => void;
  pulseHitLine: (grade: JudgmentGrade) => void;
  spawnKeySparks: (midi: number, colorHex: number, count: number, isChord?: boolean) => void;
  spawnChordWave: (midis: number[], colorHex: number) => void;
  updateEffects: (dt: number) => void;
  dispose: () => void;
}

const TRACK_LENGTH = 4.9;
const TRACK_TILT_RAD = 0.62;
const MAX_VISIBLE_NOTES = 72;
const MAX_BEAT_LINES = 8;
const MAX_LANE_BEAMS = 8;
const MAX_CHORD_BRIDGES = 12;
const MAX_SHOCKWAVES = 16;
const MAX_KEY_BEAMS = 8;
const PARTICLE_COUNT = 220;

interface ParticleSlot {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  color: THREE.Color;
}

interface ShockwaveSlot {
  active: boolean;
  life: number;
  maxLife: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  baseScale: number;
}

interface KeyBeamSlot {
  active: boolean;
  life: number;
  maxLife: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();

export function createNoteHighway(
  keybedY: number,
  keyBackZ: number,
  keyboardSpec: KeyboardSpec = STANDARD_KEYBOARD_SPEC,
): HighwayRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const kbWidth = keyboardSpec.totalWidth;
  const whiteKeys = keyboardSpec.whiteKeys;
  const keyByMidi = keyboardSpec.keyByMidi;

  const group = new THREE.Group();
  group.name = 'NoteHighway';
  group.position.set(0, keybedY + 0.36, keyBackZ + 0.08);

  const trackPlane = new THREE.Group();
  trackPlane.rotation.x = TRACK_TILT_RAD;
  group.add(trackPlane);

  // Dark obsidian translucent guide bed
  const bedGeo = track(new THREE.PlaneGeometry(kbWidth + 0.18, TRACK_LENGTH));
  bedGeo.rotateX(-Math.PI / 2);
  const bedMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x120d0a,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const bedMesh = new THREE.Mesh(bedGeo, bedMat);
  bedMesh.position.set(0, 0, -TRACK_LENGTH / 2);
  trackPlane.add(bedMesh);

  // Brass edge rails
  const railGeo = track(new THREE.BoxGeometry(0.036, 0.045, TRACK_LENGTH));
  const railMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe3bd6f,
      roughness: 0.24,
      metalness: 0.9,
      emissive: 0x5c4215,
      emissiveIntensity: 0.35,
    }),
  );
  const leftRail = new THREE.Mesh(railGeo, railMat);
  leftRail.position.set(-(kbWidth / 2 + 0.09), 0.02, -TRACK_LENGTH / 2);
  trackPlane.add(leftRail);
  const rightRail = new THREE.Mesh(railGeo, railMat);
  rightRail.position.set(kbWidth / 2 + 0.09, 0.02, -TRACK_LENGTH / 2);
  trackPlane.add(rightRail);

  // Vertical lane dividers aligned with white key gaps
  const dividerGeo = track(new THREE.PlaneGeometry(0.012, TRACK_LENGTH));
  dividerGeo.rotateX(-Math.PI / 2);
  const dividerMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xd4af68,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    }),
  );
  const dividerInst = new THREE.InstancedMesh(dividerGeo, dividerMat, whiteKeys.length - 1);
  for (let i = 0; i < whiteKeys.length - 1; i++) {
    const x = whiteKeys[i].x + WHITE_KEY_PITCH / 2;
    _pos.set(x, 0.008, -TRACK_LENGTH / 2);
    _quat.identity();
    _scale.set(1, 1, 1);
    _mat4.compose(_pos, _quat, _scale);
    dividerInst.setMatrixAt(i, _mat4);
  }
  dividerInst.instanceMatrix.needsUpdate = true;
  dividerInst.computeBoundingSphere();
  trackPlane.add(dividerInst);

  // Glowing horizontal hit-line bar
  const hitLineGeo = track(new THREE.BoxGeometry(kbWidth + 0.18, 0.036, 0.078));
  const hitLineMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf4d88c,
      transparent: true,
      opacity: 0.92,
    }),
  );
  const hitLine = new THREE.Mesh(hitLineGeo, hitLineMat);
  hitLine.position.set(0, 0.028, 0);
  trackPlane.add(hitLine);

  let hitLinePulse = 0;
  const hitLineBaseColor = new THREE.Color(0xf4d88c);
  const hitLineTargetColor = new THREE.Color(0xf4d88c);

  // Spotlight lane beams highlighting ALL simultaneous target keys approaching the hit line
  const laneBeamGeo = track(new THREE.PlaneGeometry(1, TRACK_LENGTH));
  laneBeamGeo.rotateX(-Math.PI / 2);
  const laneBeams: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = [];
  for (let i = 0; i < MAX_LANE_BEAMS; i++) {
    const mat = track(
      new THREE.MeshBasicMaterial({
        color: 0xffd66b,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    const mesh = new THREE.Mesh(laneBeamGeo, mat);
    mesh.visible = false;
    trackPlane.add(mesh);
    laneBeams.push({ mesh, mat });
  }

  // Luminous horizontal chord bridge bars connecting simultaneous falling notes!
  const bridgeGeo = track(new THREE.BoxGeometry(1, 0.026, 0.048));
  const bridgeMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffe49c,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const chordBridges: THREE.Mesh[] = [];
  for (let i = 0; i < MAX_CHORD_BRIDGES; i++) {
    const mesh = new THREE.Mesh(bridgeGeo, bridgeMat);
    mesh.visible = false;
    trackPlane.add(mesh);
    chordBridges.push(mesh);
  }

  // Descending beat guide lines
  const beatGeo = track(new THREE.PlaneGeometry(kbWidth, 0.024));
  beatGeo.rotateX(-Math.PI / 2);
  const beatMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xd4af68,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    }),
  );
  const beatMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < MAX_BEAT_LINES; i++) {
    const bm = new THREE.Mesh(beatGeo, beatMat);
    bm.visible = false;
    trackPlane.add(bm);
    beatMeshes.push(bm);
  }

  // Pre-allocated pool of falling note bars
  const noteBarGeo = track(new THREE.BoxGeometry(1, 0.088, 1));
  const whiteNoteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfad77d,
      emissive: 0xe6a632,
      emissiveIntensity: 0.82,
      roughness: 0.18,
      metalness: 0.25,
    }),
  );
  const blackNoteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x70d0ff,
      emissive: 0x2492d1,
      emissiveIntensity: 0.9,
      roughness: 0.18,
      metalness: 0.25,
    }),
  );
  const chordNoteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfff0b3,
      emissive: 0xf5b942,
      emissiveIntensity: 1.05,
      roughness: 0.14,
      metalness: 0.3,
    }),
  );
  const missedNoteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x8f3434,
      emissive: 0x451111,
      emissiveIntensity: 0.35,
      roughness: 0.65,
      metalness: 0.05,
    }),
  );

  const notePool: THREE.Mesh[] = [];
  for (let i = 0; i < MAX_VISIBLE_NOTES; i++) {
    const mesh = new THREE.Mesh(noteBarGeo, whiteNoteMat);
    mesh.visible = false;
    trackPlane.add(mesh);
    notePool.push(mesh);
  }

  // Expanding glowing shockwave rings at key strikes (extra dramatic on chords!)
  const ringGeo = track(new THREE.RingGeometry(0.11, 0.17, 28));
  ringGeo.rotateX(-Math.PI / 2);
  const shockwaves: ShockwaveSlot[] = [];
  let shockCursor = 0;
  for (let i = 0; i < MAX_SHOCKWAVES; i++) {
    const mat = track(
      new THREE.MeshBasicMaterial({
        color: 0xffe07d,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.visible = false;
    group.add(mesh);
    shockwaves.push({ active: false, life: 0, maxLife: 0.48, mesh, mat, baseScale: 1 });
  }

  // Vertical laser light-pillars shooting up when notes/chords are hit
  const pillarGeo = track(new THREE.CylinderGeometry(0.05, 0.11, 1.55, 12, 1, true));
  const keyBeams: KeyBeamSlot[] = [];
  let keyBeamCursor = 0;
  for (let i = 0; i < MAX_KEY_BEAMS; i++) {
    const mat = track(
      new THREE.MeshBasicMaterial({
        color: 0xffdf80,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    const mesh = new THREE.Mesh(pillarGeo, mat);
    mesh.visible = false;
    group.add(mesh);
    keyBeams.push({ active: false, life: 0, maxLife: 0.34, mesh, mat });
  }

  // Zero-GC Particle Spark Pool (brighter, larger diamond bursts!)
  const particleGeo = track(new THREE.OctahedronGeometry(0.048, 0));
  const particleMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
    }),
  );
  const particleInst = new THREE.InstancedMesh(particleGeo, particleMat, PARTICLE_COUNT);
  particleInst.frustumCulled = false;

  const particles: ParticleSlot[] = [];
  let particleCursor = 0;
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    particles.push({
      active: false,
      life: 0,
      maxLife: 0.55,
      x: 0,
      y: -10,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      scale: 0,
      color: new THREE.Color(0xffdfa0),
    });
    _pos.set(0, -10, 0);
    _quat.identity();
    _scale.set(0, 0, 0);
    _mat4.compose(_pos, _quat, _scale);
    particleInst.setMatrixAt(i, _mat4);
    particleInst.setColorAt(i, new THREE.Color(0xffdfa0));
  }
  particleInst.instanceMatrix.needsUpdate = true;
  if (particleInst.instanceColor) particleInst.instanceColor.needsUpdate = true;
  group.add(particleInst);

  return {
    group,
    updateNotes(
      notes: RuntimeNote[],
      songTimeSec: number,
      leadTimeSec: number,
      bpm: number,
      active: boolean,
      targetMidis: number[] = [],
    ) {
      group.visible = active;
      if (!active) return;

      const speed = TRACK_LENGTH / leadTimeSec;
      let poolIdx = 0;
      let bridgeIdx = 0;

      // Group visible pending notes by rounded timestamp so simultaneous notes get chord bridges
      const timeBuckets = new Map<number, Array<{ x: number; z: number }>>();

      for (let i = 0; i < notes.length && poolIdx < MAX_VISIBLE_NOTES; i++) {
        const n = notes[i];
        if (n.state === 'hit') continue;

        const dtStart = n.time - songTimeSec;
        const dtEnd = n.time + n.duration - songTimeSec;
        if (dtEnd < -0.35 || dtStart > leadTimeSec) continue;

        const keySpec = keyByMidi.get(n.midi);
        if (!keySpec) continue;

        const clampedStart = Math.max(-0.28, dtStart);
        const clampedEnd = Math.min(leadTimeSec, dtEnd);
        const barLen = Math.max(0.16, (clampedEnd - clampedStart) * speed - 0.05);
        const centerZ = -((clampedStart + clampedEnd) / 2) * speed;
        const frontZ = -clampedStart * speed;

        // Track bucket for simultaneous chord detection
        let isPartOfChord = false;
        if (n.state === 'pending') {
          const bucketKey = Math.round(n.time * 20); // 50ms bucket
          const list = timeBuckets.get(bucketKey) ?? [];
          list.push({ x: keySpec.x, z: frontZ });
          timeBuckets.set(bucketKey, list);
          if (list.length >= 2) isPartOfChord = true;
        }

        const mesh = notePool[poolIdx++];
        mesh.visible = true;
        mesh.material =
          n.state === 'missed'
            ? missedNoteMat
            : keySpec.isBlack
              ? blackNoteMat
              : isPartOfChord
                ? chordNoteMat
                : whiteNoteMat;

        mesh.scale.set(keySpec.width * 0.86, keySpec.isBlack ? 1.2 : 1.05, barLen);
        mesh.position.set(keySpec.x, keySpec.isBlack ? 0.072 : 0.052, centerZ);
      }

      for (let i = poolIdx; i < MAX_VISIBLE_NOTES; i++) {
        notePool[i].visible = false;
      }

      // Render glowing horizontal bridge bars linking simultaneous chord notes
      for (const [, list] of timeBuckets) {
        if (list.length < 2 || bridgeIdx >= MAX_CHORD_BRIDGES) continue;
        let minX = Infinity;
        let maxX = -Infinity;
        for (const pt of list) {
          if (pt.x < minX) minX = pt.x;
          if (pt.x > maxX) maxX = pt.x;
        }
        const span = maxX - minX;
        if (span < 0.05) continue;

        const bridge = chordBridges[bridgeIdx++];
        bridge.visible = true;
        bridge.scale.set(span, 1, 1);
        bridge.position.set((minX + maxX) / 2, 0.064, list[0].z);
      }
      for (let i = bridgeIdx; i < MAX_CHORD_BRIDGES; i++) {
        chordBridges[i].visible = false;
      }

      // Spotlight lane beams lighting up ALL simultaneous target keys together!
      const isChordTarget = targetMidis.length >= 2;
      for (let i = 0; i < MAX_LANE_BEAMS; i++) {
        const beam = laneBeams[i];
        const midi = targetMidis[i];
        const spec = midi !== undefined ? keyByMidi.get(midi) : undefined;
        if (!spec) {
          beam.mesh.visible = false;
          continue;
        }
        beam.mesh.visible = true;
        beam.mesh.scale.set(spec.width * 0.92, 1, 1);
        beam.mesh.position.set(spec.x, 0.015, -TRACK_LENGTH / 2);
        beam.mat.color.setHex(spec.isBlack ? 0x5fd0ff : isChordTarget ? 0xffe48c : 0xffcf60);
        beam.mat.opacity = isChordTarget ? 0.34 : 0.22;
      }

      // Descending beat guide lines
      const secPerBeat = 60 / Math.max(40, bpm);
      const firstBeatIdx = Math.ceil(songTimeSec / secPerBeat);
      for (let b = 0; b < MAX_BEAT_LINES; b++) {
        const beatTime = (firstBeatIdx + b) * secPerBeat;
        const dt = beatTime - songTimeSec;
        const bm = beatMeshes[b];
        if (dt >= 0 && dt <= leadTimeSec) {
          bm.visible = true;
          bm.position.set(0, 0.012, -dt * speed);
        } else {
          bm.visible = false;
        }
      }
    },
    pulseHitLine(grade: JudgmentGrade) {
      hitLinePulse = 1.0;
      if (grade === 'perfect') hitLineTargetColor.setHex(0xffe680);
      else if (grade === 'great') hitLineTargetColor.setHex(0x70d4ff);
      else if (grade === 'good') hitLineTargetColor.setHex(0xd4c3a3);
      else hitLineTargetColor.setHex(0xc44c4c);
    },
    spawnKeySparks(midi: number, colorHex: number, count: number, isChord = false) {
      const spec = keyByMidi.get(midi);
      if (!spec) return;

      // Spark particle fountain
      for (let i = 0; i < count; i++) {
        const slot = particles[particleCursor];
        particleCursor = (particleCursor + 1) % PARTICLE_COUNT;
        const angle = Math.random() * Math.PI * 2;
        const speed = (isChord ? 0.72 : 0.5) + Math.random() * 1.35;

        slot.active = true;
        slot.life = 0;
        slot.maxLife = (isChord ? 0.52 : 0.42) + Math.random() * 0.3;
        slot.x = spec.x + (Math.random() - 0.5) * spec.width * 0.8;
        slot.y = spec.isBlack ? 0.16 : 0.1;
        slot.z = 0.08 + (Math.random() - 0.5) * 0.22;
        slot.vx = Math.cos(angle) * speed * 0.55;
        slot.vy = (isChord ? 1.85 : 1.35) + Math.random() * 1.55;
        slot.vz = Math.sin(angle) * speed * 0.4 + 0.25;
        slot.scale = (isChord ? 1.15 : 0.8) + Math.random() * 0.9;
        slot.color.setHex(colorHex);
      }

      // Expanding shockwave ring at the struck key
      const ring = shockwaves[shockCursor];
      shockCursor = (shockCursor + 1) % MAX_SHOCKWAVES;
      ring.active = true;
      ring.life = 0;
      ring.maxLife = isChord ? 0.54 : 0.4;
      ring.baseScale = isChord ? 1.35 : 0.95;
      ring.mesh.visible = true;
      ring.mesh.position.set(spec.x, spec.isBlack ? 0.14 : 0.08, 0.06);
      ring.mesh.scale.setScalar(0.5);
      ring.mat.color.setHex(colorHex);
      ring.mat.opacity = 0.9;

      // Vertical laser pillar flash shooting up from the hit key
      const pillar = keyBeams[keyBeamCursor];
      keyBeamCursor = (keyBeamCursor + 1) % MAX_KEY_BEAMS;
      pillar.active = true;
      pillar.life = 0;
      pillar.maxLife = isChord ? 0.38 : 0.28;
      pillar.mesh.visible = true;
      pillar.mesh.position.set(spec.x, 0.78, 0.06);
      pillar.mesh.scale.set(isChord ? 1.35 : 0.9, 1, isChord ? 1.35 : 0.9);
      pillar.mat.color.setHex(colorHex);
      pillar.mat.opacity = isChord ? 0.58 : 0.42;
    },
    spawnChordWave(midis: number[], colorHex: number) {
      if (midis.length < 2) return;
      let sumX = 0;
      let count = 0;
      for (const m of midis) {
        const s = keyByMidi.get(m);
        if (s) {
          sumX += s.x;
          count++;
        }
      }
      if (count === 0) return;
      const ring = shockwaves[shockCursor];
      shockCursor = (shockCursor + 1) % MAX_SHOCKWAVES;
      ring.active = true;
      ring.life = 0;
      ring.maxLife = 0.62;
      ring.baseScale = 2.4;
      ring.mesh.visible = true;
      ring.mesh.position.set(sumX / count, 0.12, 0.08);
      ring.mesh.scale.setScalar(0.8);
      ring.mat.color.setHex(colorHex);
      ring.mat.opacity = 0.95;
    },
    updateEffects(dt: number) {
      // Hit-line glow pulse decay
      if (hitLinePulse > 0.005) {
        hitLinePulse = Math.max(0, hitLinePulse - dt * 3.4);
        hitLineMat.color.copy(hitLineBaseColor).lerp(hitLineTargetColor, hitLinePulse);
        hitLine.scale.y = 1 + hitLinePulse * 1.15;
      } else {
        hitLineMat.color.copy(hitLineBaseColor);
        hitLine.scale.y = 1;
      }

      // Shockwave rings
      for (let i = 0; i < MAX_SHOCKWAVES; i++) {
        const r = shockwaves[i];
        if (!r.active) continue;
        r.life += dt;
        if (r.life >= r.maxLife) {
          r.active = false;
          r.mesh.visible = false;
          continue;
        }
        const t = r.life / r.maxLife;
        const ease = 1 - Math.pow(1 - t, 3);
        r.mesh.scale.setScalar(r.baseScale * (0.45 + ease * 2.2));
        r.mat.opacity = (1 - t) * 0.92;
      }

      // Vertical hit light-pillars
      for (let i = 0; i < MAX_KEY_BEAMS; i++) {
        const b = keyBeams[i];
        if (!b.active) continue;
        b.life += dt;
        if (b.life >= b.maxLife) {
          b.active = false;
          b.mesh.visible = false;
          continue;
        }
        const t = b.life / b.maxLife;
        b.mat.opacity = (1 - t) * 0.56;
        b.mesh.scale.y = 1 + t * 0.4;
      }

      // Particle spark pool step
      let dirty = false;
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p = particles[i];
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          _pos.set(0, -10, 0);
          _scale.set(0, 0, 0);
          _mat4.compose(_pos, _quat, _scale);
          particleInst.setMatrixAt(i, _mat4);
          dirty = true;
          continue;
        }

        const progress = p.life / p.maxLife;
        p.vy -= 3.4 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;

        const s = p.scale * (1 - progress * 0.92);
        _pos.set(p.x, p.y, p.z);
        _quat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, p.life * 7.5);
        _scale.set(s, s, s);
        _mat4.compose(_pos, _quat, _scale);
        particleInst.setMatrixAt(i, _mat4);
        particleInst.setColorAt(i, p.color);
        dirty = true;
      }

      if (dirty) {
        particleInst.instanceMatrix.needsUpdate = true;
        if (particleInst.instanceColor) particleInst.instanceColor.needsUpdate = true;
      }
    },
    dispose() {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
