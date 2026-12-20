import * as THREE from 'three';
import { createContactShadowTexture, createWalnutParquetTextures } from './textures';

export interface StageEnvironmentRig {
  group: THREE.Group;
  dispose: () => void;
}

const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();

export function createConcertStage(maxAnisotropy: number): StageEnvironmentRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const group = new THREE.Group();
  group.name = 'ConcertStage';

  // --- 1. Walnut Parquet Concert Stage Floor (extending deep into horizon fog) ---
  const parquet = createWalnutParquetTextures(maxAnisotropy);
  track(parquet.map);
  track(parquet.bumpMap);
  track(parquet.roughnessMap);

  const floorGeo = track(new THREE.CircleGeometry(28, 64));
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: parquet.map,
      bumpMap: parquet.bumpMap,
      bumpScale: 0.015,
      roughnessMap: parquet.roughnessMap,
      roughness: 0.72,
      metalness: 0.06,
    }),
  );
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.y = 0;
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // Subtle raised oval brass edge inlay rug/podium disc beneath the piano
  const podiumMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2a1f1b,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );
  const podiumGeo = track(new THREE.CylinderGeometry(4.6, 4.72, 0.03, 48));
  const podiumMesh = new THREE.Mesh(podiumGeo, podiumMat);
  podiumMesh.position.set(0, 0.015, -0.5);
  podiumMesh.receiveShadow = true;
  group.add(podiumMesh);

  // --- 2. Soft Radial Contact Shadow Discs (Piano + Bench) ---
  const shadowTex = track(createContactShadowTexture());
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );

  const pianoShadowGeo = track(new THREE.PlaneGeometry(5.8, 5.4));
  pianoShadowGeo.rotateX(-Math.PI / 2);
  const pianoShadow = new THREE.Mesh(pianoShadowGeo, shadowMat);
  pianoShadow.position.set(-0.2, 0.034, -1.35);
  group.add(pianoShadow);

  const benchShadowGeo = track(new THREE.PlaneGeometry(2.6, 1.3));
  benchShadowGeo.rotateX(-Math.PI / 2);
  const benchShadow = new THREE.Mesh(benchShadowGeo, shadowMat);
  benchShadow.position.set(0, 0.035, 2.55);
  group.add(benchShadow);

  // --- 3. Composite Velvet-Cushioned Concert Piano Bench ---
  const benchGroup = new THREE.Group();
  benchGroup.position.set(0, 0, 2.55);

  const benchWoodMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a1512,
      roughness: 0.28,
      metalness: 0.08,
    }),
  );
  const velvetMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x4c1b1f,
      roughness: 0.92,
      metalness: 0.02,
    }),
  );
  const brassCapMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd4af68,
      roughness: 0.24,
      metalness: 0.9,
    }),
  );

  const benchLegGeo = track(new THREE.CylinderGeometry(0.044, 0.03, 0.86, 10));
  const benchCapGeo = track(new THREE.CylinderGeometry(0.032, 0.035, 0.06, 10));
  const legOffsets: Array<[number, number]> = [
    [-0.84, -0.28],
    [0.84, -0.28],
    [-0.84, 0.28],
    [0.84, 0.28],
  ];
  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(benchLegGeo, benchWoodMat);
    leg.position.set(lx, 0.46, lz);
    leg.castShadow = true;
    benchGroup.add(leg);

    const cap = new THREE.Mesh(benchCapGeo, brassCapMat);
    cap.position.set(lx, 0.03, lz); // bottom flush at y = 0
    benchGroup.add(cap);
  }

  const apronGeo = track(new THREE.BoxGeometry(1.92, 0.14, 0.72));
  const apron = new THREE.Mesh(apronGeo, benchWoodMat);
  apron.position.y = 0.89;
  apron.castShadow = true;
  benchGroup.add(apron);

  const cushionGeo = track(new THREE.BoxGeometry(1.94, 0.13, 0.74));
  const cushion = new THREE.Mesh(cushionGeo, velvetMat);
  cushion.position.y = 1.02;
  cushion.receiveShadow = true;
  benchGroup.add(cushion);

  // Brass height-adjustment knobs on bench sides
  const knobGeo = track(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 12));
  knobGeo.rotateZ(Math.PI / 2);
  const knobL = new THREE.Mesh(knobGeo, brassCapMat);
  knobL.position.set(-0.98, 0.89, 0);
  benchGroup.add(knobL);
  const knobR = new THREE.Mesh(knobGeo, brassCapMat);
  knobR.position.set(0.98, 0.89, 0);
  benchGroup.add(knobR);

  group.add(benchGroup);

  // --- 4. Curved Acoustic Walnut-Slat Concert Hall Backdrop (InstancedMesh) ---
  const slatCount = 72;
  const slatGeo = track(new THREE.BoxGeometry(0.19, 9.4, 0.24));
  const slatMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.04,
      envMapIntensity: 0.35,
    }),
  );
  const slatInst = new THREE.InstancedMesh(slatGeo, slatMat, slatCount);
  const radius = 10.6;
  const tempColor = new THREE.Color();
  for (let i = 0; i < slatCount; i++) {
    const t = i / (slatCount - 1);
    const angle = Math.PI + (t - 0.5) * 2.15;
    const x = Math.sin(angle) * radius;
    const z = Math.cos(angle) * radius - 1.5;
    _pos.set(x, 4.7, z);
    _quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);
    const hScale = 0.94 + Math.sin(t * Math.PI) * 0.14;
    _scale.set(1, hScale, 1);
    _mat4.compose(_pos, _quat, _scale);
    slatInst.setMatrixAt(i, _mat4);
    tempColor.setHSL(0.068, 0.34, 0.13 + (i % 2) * 0.032);
    slatInst.setColorAt(i, tempColor);
  }
  slatInst.instanceMatrix.needsUpdate = true;
  if (slatInst.instanceColor) slatInst.instanceColor.needsUpdate = true;
  slatInst.computeBoundingSphere();
  group.add(slatInst);

  // Curved dark backing wall behind the slats so there's rich depth
  const backWallGeo = track(
    new THREE.CylinderGeometry(11.0, 11.0, 11.2, 64, 1, true, Math.PI - 1.15, 2.3),
  );
  const backWallMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x110d0a,
      roughness: 0.95,
      metalness: 0.0,
      side: THREE.BackSide,
    }),
  );
  const backWall = new THREE.Mesh(backWallGeo, backWallMat);
  backWall.position.set(0, 5.4, -1.5);
  group.add(backWall);

  // --- 5. Two Slim Brass Concert Floor Lamps ---
  const lampBaseGeo = track(new THREE.CylinderGeometry(0.28, 0.32, 0.06, 20));
  const lampStemGeo = track(new THREE.CylinderGeometry(0.025, 0.032, 3.65, 10));
  const lampGlobeGeo = track(new THREE.SphereGeometry(0.2, 18, 16));
  const lampGlobeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfff3d8,
      emissive: 0xffd289,
      emissiveIntensity: 1.5,
      roughness: 0.25,
      metalness: 0.0,
    }),
  );

  const lampCoords: Array<[number, number]> = [
    [-4.35, -2.55],
    [4.45, -2.35],
  ];

  for (const [lx, lz] of lampCoords) {
    const lamp = new THREE.Group();
    lamp.position.set(lx, 0, lz);

    const base = new THREE.Mesh(lampBaseGeo, brassCapMat);
    base.position.y = 0.03;
    lamp.add(base);

    const stem = new THREE.Mesh(lampStemGeo, brassCapMat);
    stem.position.y = 1.85;
    lamp.add(stem);

    const globe = new THREE.Mesh(lampGlobeGeo, lampGlobeMat);
    globe.position.y = 3.8;
    lamp.add(globe);

    group.add(lamp);
  }

  return {
    group,
    dispose() {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
