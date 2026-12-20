import * as THREE from 'three';
import {
  BLACK_KEY_HEIGHT,
  BLACK_KEY_LENGTH,
  BLACK_KEY_WIDTH,
  STANDARD_KEYBOARD_SPEC,
  WHITE_KEY_HEIGHT,
  WHITE_KEY_LENGTH,
  WHITE_KEY_WIDTH,
  type KeyboardSpec,
  type PianoKeySpec,
} from '../game/notes';
import {
  createBrandNameplateTexture,
  createKeyLegendTexture,
  createSpruceSoundboardTexture,
} from './textures';

export interface KeyRig {
  spec: PianoKeySpec;
  pivot: THREE.Group;
  bodyMesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  hitProxy: THREE.Mesh;
  legendMesh: THREE.Mesh;
  baseColor: THREE.Color;
  glowColor: THREE.Color;
  pressAmount: number;
  pressTarget: number;
  glowIntensity: number;
  targetHighlight: number;
  stringIndex: number;
}

export interface GrandPianoRig {
  group: THREE.Group;
  keys: Map<number, KeyRig>;
  hitProxies: THREE.Mesh[];
  legendMeshes: THREE.Mesh[];
  sustainPedalPivot: THREE.Group;
  hammerGroup: THREE.Group;
  stringMeshes: THREE.InstancedMesh;
  stringStates: Float32Array;
  lidPivot: THREE.Group;
  lidPropGroup: THREE.Group;
  keybedY: number;
  keyBackZ: number;
  setLegendsVisible: (visible: boolean) => void;
  update: (dt: number, sustainPressed: boolean) => void;
  dispose: () => void;
}

const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _baseStringColor = new THREE.Color(0xd2b372);
const _activeStringColor = new THREE.Color(0xffdfa0);

export function createGrandPiano(
  maxAnisotropy: number,
  keyboardSpec: KeyboardSpec = STANDARD_KEYBOARD_SPEC,
): GrandPianoRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const group = new THREE.Group();
  group.name = 'GrandPiano';

  const keybedY = 1.62;
  const keyBackZ = 0.0;
  const kbWidth = keyboardSpec.totalWidth;
  const kbKeys = keyboardSpec.keys;
  const bodyW = kbWidth + 0.56;
  const halfW = bodyW / 2;

  // --- Shared PBR Materials (contrasting roughness & metalness across adjacent parts) ---
  const ebonyLacquerMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0e0c0b,
      roughness: 0.2,
      metalness: 0.06,
      clearcoat: 0.88,
      clearcoatRoughness: 0.12,
      envMapIntensity: 0.42,
    }),
  );

  const matteDarkWoodMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x241d18,
      roughness: 0.74,
      metalness: 0.02,
      envMapIntensity: 0.45,
    }),
  );

  const crimsonFeltMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x991c22,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );

  const brassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdcb66a,
      roughness: 0.22,
      metalness: 0.92,
      envMapIntensity: 1.0,
    }),
  );

  const brushedBrassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc8a156,
      roughness: 0.34,
      metalness: 0.88,
      envMapIntensity: 0.9,
    }),
  );

  const soundboardTex = track(createSpruceSoundboardTexture(maxAnisotropy));
  const soundboardMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe6bf84,
      map: soundboardTex,
      roughness: 0.56,
      metalness: 0.03,
      envMapIntensity: 0.5,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );

  // --- 1. Curved Grand Piano Rim & Soundbox ---
  const rimShape = new THREE.Shape();
  rimShape.moveTo(-halfW, 0.0);
  rimShape.lineTo(halfW, 0.0);
  rimShape.lineTo(halfW, -1.35);
  // Iconic grand piano S-curve bentside on treble (right) side
  rimShape.bezierCurveTo(halfW, -2.05, halfW * 0.42, -2.18, halfW * 0.34, -2.95);
  rimShape.bezierCurveTo(halfW * 0.26, -3.72, -halfW * 0.32, -4.1, -halfW * 0.72, -3.85);
  rimShape.bezierCurveTo(-halfW, -3.65, -halfW, -2.8, -halfW, -1.8);
  rimShape.closePath();

  const bodyGeo = track(
    new THREE.ExtrudeGeometry(rimShape, {
      depth: 0.52,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.025,
      bevelSegments: 3,
      curveSegments: 28,
    }),
  );
  bodyGeo.rotateX(Math.PI / 2);

  const bodyMesh = new THREE.Mesh(bodyGeo, ebonyLacquerMat);
  bodyMesh.position.y = keybedY + 0.54;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // Recessed interior spruce soundboard cleanly seated above rim bevel (no Z-fighting)
  const sbShape = new THREE.Shape();
  sbShape.moveTo(-halfW + 0.14, -0.14);
  sbShape.lineTo(halfW - 0.14, -0.14);
  sbShape.lineTo(halfW - 0.14, -1.28);
  sbShape.bezierCurveTo(halfW - 0.14, -1.9, halfW * 0.35, -2.08, halfW * 0.24, -2.86);
  sbShape.bezierCurveTo(halfW * 0.16, -3.54, -halfW * 0.3, -3.88, -halfW * 0.68, -3.66);
  sbShape.bezierCurveTo(-halfW + 0.14, -3.48, -halfW + 0.14, -2.75, -halfW + 0.14, -1.8);
  sbShape.closePath();

  const sbGeo = track(
    new THREE.ExtrudeGeometry(sbShape, { depth: 0.04, bevelEnabled: false, curveSegments: 24 }),
  );
  sbGeo.rotateX(Math.PI / 2);
  const soundboardMesh = new THREE.Mesh(sbGeo, soundboardMat);
  soundboardMesh.position.y = keybedY + 0.61;
  soundboardMesh.receiveShadow = true;
  group.add(soundboardMesh);

  // --- 2. Golden Cast-Iron Harp Struts & Instanced Strings ---
  const harpGroup = new THREE.Group();
  harpGroup.position.y = keybedY + 0.6;
  group.add(harpGroup);

  // Harp struts scaled proportionally to piano body width
  const strutScale = halfW / 2.038;
  const strutGeo = track(new THREE.BoxGeometry(0.085, 0.075, 2.55));
  const strutPositions: Array<[number, number, number]> = [
    [-0.95 * strutScale, -1.55, 0.04],
    [-0.22 * strutScale, -1.62, -0.05],
    [0.52 * strutScale, -1.42, -0.16],
  ];
  for (const [sx, sz, rotY] of strutPositions) {
    const strut = new THREE.Mesh(strutGeo, brushedBrassMat);
    strut.position.set(sx, 0.04, sz);
    strut.rotation.y = rotY;
    harpGroup.add(strut);
  }

  // Curved brass pinblock bar
  const pinBarGeo = track(new THREE.BoxGeometry(bodyW - 0.34, 0.08, 0.34));
  const pinBar = new THREE.Mesh(pinBarGeo, brushedBrassMat);
  pinBar.position.set(0, 0.03, -0.32);
  harpGroup.add(pinBar);

  // Taut strings (1 per key) via InstancedMesh
  const stringCount = kbKeys.length;
  const stringGeo = track(new THREE.CylinderGeometry(0.0085, 0.0085, 1, 6));
  stringGeo.rotateX(Math.PI / 2);
  const stringMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.85,
    }),
  );
  const stringMeshes = new THREE.InstancedMesh(stringGeo, stringMat, stringCount);
  const stringStates = new Float32Array(stringCount);

  for (let i = 0; i < stringCount; i++) {
    const k = kbKeys[i];
    const t = i / Math.max(1, stringCount - 1);
    const len = 3.15 - t * 1.9;
    _pos.set(k.x * 0.96, 0.068, -0.32 - len / 2);
    _quat.identity();
    _scale.set(1, 1, len);
    _mat4.compose(_pos, _quat, _scale);
    stringMeshes.setMatrixAt(i, _mat4);
    stringMeshes.setColorAt(i, _baseStringColor);
  }
  stringMeshes.instanceMatrix.needsUpdate = true;
  if (stringMeshes.instanceColor) stringMeshes.instanceColor.needsUpdate = true;
  stringMeshes.computeBoundingSphere();
  harpGroup.add(stringMeshes);

  // Brass tuning pins via InstancedMesh
  const pinGeo = track(new THREE.CylinderGeometry(0.016, 0.016, 0.08, 8));
  const pinInst = new THREE.InstancedMesh(pinGeo, brassMat, stringCount);
  for (let i = 0; i < stringCount; i++) {
    const k = kbKeys[i];
    _pos.set(k.x * 0.96, 0.08, -0.32);
    _quat.identity();
    _scale.set(1, 1, 1);
    _mat4.compose(_pos, _quat, _scale);
    pinInst.setMatrixAt(i, _mat4);
  }
  pinInst.instanceMatrix.needsUpdate = true;
  pinInst.computeBoundingSphere();
  harpGroup.add(pinInst);

  // --- 3. Open Grand Piano Lid & Brass Prop Stick ---
  const lidPivot = new THREE.Group();
  lidPivot.position.set(-halfW + 0.04, keybedY + 0.58, 0);
  // Subtle opening tilted up so internal harp & strings shine beautifully
  lidPivot.rotation.z = 0.56;
  group.add(lidPivot);

  const lidGeo = track(
    new THREE.ExtrudeGeometry(rimShape, {
      depth: 0.065,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
      curveSegments: 28,
    }),
  );
  lidGeo.rotateX(Math.PI / 2);
  const lidMesh = new THREE.Mesh(lidGeo, ebonyLacquerMat);
  lidMesh.position.set(halfW - 0.04, 0.065, 0);
  lidMesh.castShadow = true;
  lidPivot.add(lidMesh);

  // Brass lid prop stick anchored on the right rim up to the open lid
  const lidPropGroup = new THREE.Group();
  const propGeo = track(new THREE.CylinderGeometry(0.022, 0.028, 1.98, 12));
  const propStick = new THREE.Mesh(propGeo, brassMat);
  propStick.position.set(halfW - 0.42, keybedY + 1.38, -1.05);
  propStick.rotation.z = 0.14;
  lidPropGroup.add(propStick);

  const propCollarGeo = track(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 12));
  const propCollar = new THREE.Mesh(propCollarGeo, brushedBrassMat);
  propCollar.position.set(halfW - 0.28, keybedY + 0.58, -1.05);
  lidPropGroup.add(propCollar);
  group.add(lidPropGroup);

  // --- 4. Keybed, Cheek Blocks, Fallboard & Crimson Felt Rail ---
  const keybedGeo = track(new THREE.BoxGeometry(bodyW, 0.22, WHITE_KEY_LENGTH + 0.22));
  const keybedMesh = new THREE.Mesh(keybedGeo, ebonyLacquerMat);
  keybedMesh.position.set(0, keybedY - 0.11, WHITE_KEY_LENGTH / 2 + 0.04);
  keybedMesh.castShadow = true;
  keybedMesh.receiveShadow = true;
  group.add(keybedMesh);

  // Subtle brass front keybed trim bar
  const trimBarGeo = track(new THREE.BoxGeometry(bodyW - 0.06, 0.024, 0.024));
  const trimBar = new THREE.Mesh(trimBarGeo, brassMat);
  trimBar.position.set(0, keybedY - 0.02, WHITE_KEY_LENGTH + 0.155);
  group.add(trimBar);

  // Cheek blocks flanking left and right of keys
  const cheekW = (bodyW - kbWidth) / 2 - 0.015;
  const cheekGeo = track(new THREE.BoxGeometry(cheekW, 0.24, WHITE_KEY_LENGTH + 0.16));
  const leftCheek = new THREE.Mesh(cheekGeo, ebonyLacquerMat);
  leftCheek.position.set(-halfW + cheekW / 2, keybedY + 0.1, WHITE_KEY_LENGTH / 2 + 0.04);
  leftCheek.castShadow = true;
  leftCheek.receiveShadow = true;
  group.add(leftCheek);

  const rightCheek = new THREE.Mesh(cheekGeo, ebonyLacquerMat);
  rightCheek.position.set(halfW - cheekW / 2, keybedY + 0.1, WHITE_KEY_LENGTH / 2 + 0.04);
  rightCheek.castShadow = true;
  rightCheek.receiveShadow = true;
  group.add(rightCheek);

  // Fallboard behind the keys with brass crest nameplate
  const fallboardGeo = track(new THREE.BoxGeometry(kbWidth + 0.06, 0.34, 0.12));
  const fallboard = new THREE.Mesh(fallboardGeo, ebonyLacquerMat);
  fallboard.position.set(0, keybedY + 0.26, -0.06);
  fallboard.receiveShadow = true;
  group.add(fallboard);

  const nameplateTex = track(createBrandNameplateTexture(maxAnisotropy));
  const nameplateMat = track(
    new THREE.MeshStandardMaterial({
      map: nameplateTex,
      transparent: true,
      roughness: 0.3,
      metalness: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const nameplateGeo = track(new THREE.PlaneGeometry(0.68, 0.17));
  const nameplate = new THREE.Mesh(nameplateGeo, nameplateMat);
  nameplate.position.set(0, keybedY + 0.26, 0.005);
  group.add(nameplate);

  // Crimson wool felt strip resting at the back edge of keys
  const feltGeo = track(new THREE.BoxGeometry(kbWidth + 0.02, 0.028, 0.055));
  const feltRail = new THREE.Mesh(feltGeo, crimsonFeltMat);
  feltRail.position.set(0, keybedY + WHITE_KEY_HEIGHT + 0.008, 0.025);
  group.add(feltRail);

  // --- 5. Three Fluted Grand Piano Legs with Solid Brass Casters (bottom flush at y = 0) ---
  const legProfile = [
    new THREE.Vector2(0.0, 0.1),
    new THREE.Vector2(0.065, 0.1),
    new THREE.Vector2(0.088, 0.52),
    new THREE.Vector2(0.11, 1.05),
    new THREE.Vector2(0.135, 1.24),
    new THREE.Vector2(0.125, 1.46),
    new THREE.Vector2(0.145, 1.49),
    new THREE.Vector2(0.0, 1.49),
  ];
  const legGeo = track(new THREE.LatheGeometry(legProfile, 16));
  const wheelGeo = track(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 14));
  wheelGeo.rotateZ(Math.PI / 2);
  const cupGeo = track(new THREE.CylinderGeometry(0.07, 0.052, 0.07, 12));

  const legCoords: Array<[number, number]> = [
    [-halfW + 0.36, 0.24],
    [halfW - 0.36, 0.24],
    [-halfW * 0.45, -3.2],
  ];

  for (const [lx, lz] of legCoords) {
    const legGroup = new THREE.Group();
    legGroup.position.set(lx, 0, lz);

    const legMesh = new THREE.Mesh(legGeo, ebonyLacquerMat);
    legMesh.castShadow = true;
    legMesh.receiveShadow = true;
    legGroup.add(legMesh);

    const cup = new THREE.Mesh(cupGeo, brassMat);
    cup.position.y = 0.085;
    legGroup.add(cup);

    const wheel = new THREE.Mesh(wheelGeo, brassMat);
    wheel.position.y = 0.055; // bottom of radius 0.055 touches y = 0.0
    wheel.castShadow = true;
    legGroup.add(wheel);

    group.add(legGroup);
  }

  // --- 6. Pedal Lyre Assembly with 3 Brass Pedals ---
  const lyreGroup = new THREE.Group();
  lyreGroup.position.set(0, 0, -0.52);
  group.add(lyreGroup);

  const lyreTopBarGeo = track(new THREE.BoxGeometry(0.92, 0.09, 0.16));
  const lyreTopBar = new THREE.Mesh(lyreTopBarGeo, ebonyLacquerMat);
  lyreTopBar.position.y = keybedY - 0.24;
  lyreGroup.add(lyreTopBar);

  const lyrePillarGeo = track(new THREE.CylinderGeometry(0.032, 0.038, keybedY - 0.46, 12));
  const lyrePillarL = new THREE.Mesh(lyrePillarGeo, ebonyLacquerMat);
  lyrePillarL.position.set(-0.32, (keybedY - 0.46) / 2 + 0.16, 0);
  lyreGroup.add(lyrePillarL);
  const lyrePillarR = new THREE.Mesh(lyrePillarGeo, ebonyLacquerMat);
  lyrePillarR.position.set(0.32, (keybedY - 0.46) / 2 + 0.16, 0);
  lyreGroup.add(lyrePillarR);

  const lyreBottomBoxGeo = track(new THREE.BoxGeometry(0.76, 0.18, 0.2));
  const lyreBottomBox = new THREE.Mesh(lyreBottomBoxGeo, matteDarkWoodMat);
  lyreBottomBox.position.y = 0.2;
  lyreGroup.add(lyreBottomBox);

  const pedalGeo = track(new THREE.BoxGeometry(0.058, 0.025, 0.34));
  const rodGeo = track(new THREE.CylinderGeometry(0.008, 0.008, keybedY - 0.42, 8));
  let sustainPedalPivot = new THREE.Group();

  [-0.2, 0, 0.2].forEach((px, idx) => {
    const rod = new THREE.Mesh(rodGeo, brassMat);
    rod.position.set(px, (keybedY - 0.42) / 2 + 0.24, -0.02);
    lyreGroup.add(rod);

    const pivot = new THREE.Group();
    pivot.position.set(px, 0.17, 0.02);
    const pedal = new THREE.Mesh(pedalGeo, brassMat);
    pedal.position.z = 0.14;
    pivot.add(pedal);
    lyreGroup.add(pivot);

    if (idx === 2) {
      sustainPedalPivot = pivot; // Rightmost = Sustain pedal
    }
  });

  // --- 7. Subtle Hammer Rail inside Harp ---
  const hammerGroup = new THREE.Group();
  hammerGroup.position.set(0, keybedY + 0.56, -0.25);
  group.add(hammerGroup);

  // --- 8. 24 Articulated 3D Piano Keys (14 White Ivory + 10 Raised Ebony) ---
  const whiteKeyGeo = track(new THREE.BoxGeometry(WHITE_KEY_WIDTH, WHITE_KEY_HEIGHT, WHITE_KEY_LENGTH));
  const blackKeyGeo = track(new THREE.BoxGeometry(BLACK_KEY_WIDTH, BLACK_KEY_HEIGHT, BLACK_KEY_LENGTH));
  const whiteLegendGeo = track(new THREE.PlaneGeometry(WHITE_KEY_WIDTH * 0.86, 0.38));
  const blackLegendGeo = track(new THREE.PlaneGeometry(BLACK_KEY_WIDTH * 0.9, 0.22));
  const whiteProxyGeo = track(new THREE.BoxGeometry(WHITE_KEY_WIDTH + 0.01, WHITE_KEY_HEIGHT + 0.08, WHITE_KEY_LENGTH + 0.06));
  const blackProxyGeo = track(new THREE.BoxGeometry(BLACK_KEY_WIDTH + 0.02, BLACK_KEY_HEIGHT + 0.08, BLACK_KEY_LENGTH + 0.04));

  const proxyInvisibleMat = track(
    new THREE.MeshBasicMaterial({ visible: false }),
  );

  const keys = new Map<number, KeyRig>();
  const hitProxies: THREE.Mesh[] = [];
  const legendMeshes: THREE.Mesh[] = [];

  for (let i = 0; i < kbKeys.length; i++) {
    const spec = kbKeys[i];
    const pivot = new THREE.Group();
    pivot.position.set(
      spec.x,
      spec.isBlack ? keybedY + WHITE_KEY_HEIGHT + 0.015 : keybedY + WHITE_KEY_HEIGHT * 0.5,
      keyBackZ,
    );
    group.add(pivot);

    const baseColor = new THREE.Color(spec.isBlack ? 0x1d1917 : 0xf4efe4);
    const glowColor = new THREE.Color(spec.accentHex);

    const mat = track(
      new THREE.MeshStandardMaterial({
        color: baseColor.clone(),
        roughness: spec.isBlack ? 0.36 : 0.22,
        metalness: spec.isBlack ? 0.12 : 0.04,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0,
      }),
    );

    const body = new THREE.Mesh(spec.isBlack ? blackKeyGeo : whiteKeyGeo, mat);
    body.position.set(0, spec.isBlack ? 0.01 : 0, (spec.isBlack ? BLACK_KEY_LENGTH : WHITE_KEY_LENGTH) / 2);
    body.castShadow = true;
    body.receiveShadow = true;
    pivot.add(body);

    // Legend decal slightly raised above key top to prevent Z-fighting
    const legendTex = track(createKeyLegendTexture(spec.keyLabel, spec.solfege, spec.isBlack, maxAnisotropy));
    const legendMat = track(
      new THREE.MeshBasicMaterial({
        map: legendTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    const legendMesh = new THREE.Mesh(spec.isBlack ? blackLegendGeo : whiteLegendGeo, legendMat);
    legendMesh.rotation.x = -Math.PI / 2;
    legendMesh.position.set(
      0,
      spec.isBlack ? BLACK_KEY_HEIGHT / 2 + 0.014 : WHITE_KEY_HEIGHT / 2 + 0.005,
      spec.isBlack ? BLACK_KEY_LENGTH - 0.19 : WHITE_KEY_LENGTH - 0.25,
    );
    pivot.add(legendMesh);
    legendMeshes.push(legendMesh);

    // Invisible simplified proxy for fast, generous multi-touch raycasting
    const hitProxy = new THREE.Mesh(spec.isBlack ? blackProxyGeo : whiteProxyGeo, proxyInvisibleMat);
    hitProxy.position.set(
      0,
      spec.isBlack ? 0.03 : 0.02,
      (spec.isBlack ? BLACK_KEY_LENGTH : WHITE_KEY_LENGTH) / 2,
    );
    hitProxy.userData = { midi: spec.midi };
    pivot.add(hitProxy);
    hitProxies.push(hitProxy);

    keys.set(spec.midi, {
      spec,
      pivot,
      bodyMesh: body,
      material: mat,
      hitProxy,
      legendMesh,
      baseColor,
      glowColor,
      pressAmount: 0,
      pressTarget: 0,
      glowIntensity: 0,
      targetHighlight: 0,
      stringIndex: i,
    });
  }

  return {
    group,
    keys,
    hitProxies,
    legendMeshes,
    sustainPedalPivot,
    hammerGroup,
    stringMeshes,
    stringStates,
    lidPivot,
    lidPropGroup,
    keybedY,
    keyBackZ,
    setLegendsVisible(visible: boolean) {
      for (const m of legendMeshes) {
        m.visible = visible;
      }
    },
    update(dt: number, sustainPressed: boolean) {
      const keyLambda = 24;
      const glowDecay = 1 - Math.exp(-7.5 * dt);
      let stringsDirty = false;

      // Smooth sustain pedal tilt
      const pedalTarget = sustainPressed ? 0.22 : 0;
      sustainPedalPivot.rotation.x = THREE.MathUtils.damp(
        sustainPedalPivot.rotation.x,
        pedalTarget,
        18,
        dt,
      );

      for (const rig of keys.values()) {
        rig.pressAmount = THREE.MathUtils.damp(rig.pressAmount, rig.pressTarget, keyLambda, dt);
        rig.pivot.rotation.x = rig.pressAmount * (rig.spec.isBlack ? 0.095 : 0.078);

        if (rig.pressTarget > 0) {
          rig.glowIntensity = Math.max(rig.glowIntensity, 0.85);
        } else {
          rig.glowIntensity = Math.max(0, rig.glowIntensity - glowDecay * rig.glowIntensity * 1.15);
        }

        const highlight = Math.max(rig.targetHighlight, rig.pressTarget > 0 ? 0.65 : 0);
        if (highlight > 0.01) {
          _color.setHex(rig.spec.isBlack ? 0x26c6ff : 0xd97706);
          rig.material.color.copy(rig.baseColor).lerp(_color, rig.spec.isBlack ? highlight * 0.96 : highlight * 0.88);
          rig.material.envMapIntensity = rig.spec.isBlack ? 0.45 : 0.25;
        } else {
          rig.material.color.copy(rig.baseColor);
          rig.material.envMapIntensity = 1.0;
        }

        const effGlow = Math.max(rig.glowIntensity, highlight);
        if (effGlow > 0.01) {
          rig.material.emissive.setHex(rig.spec.isBlack ? 0x0ea5e9 : 0xc26d00);
          rig.material.emissiveIntensity = effGlow * (rig.spec.isBlack ? 0.85 : 0.55);
        } else {
          rig.material.emissiveIntensity = 0;
        }

        // Internal string glow decay
        const sIdx = rig.stringIndex;
        const prevS = stringStates[sIdx];
        const nextS = rig.pressTarget > 0 ? Math.max(prevS, 1.0) : Math.max(0, prevS - dt * 1.6);
        if (Math.abs(nextS - prevS) > 0.005) {
          stringStates[sIdx] = nextS;
          _color.copy(_baseStringColor).lerp(_activeStringColor, nextS);
          stringMeshes.setColorAt(sIdx, _color);
          stringsDirty = true;
        }
      }

      if (stringsDirty && stringMeshes.instanceColor) {
        stringMeshes.instanceColor.needsUpdate = true;
      }
    },
    dispose() {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
