import * as THREE from 'three';

function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface WoodTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export function createWalnutParquetTextures(maxAnisotropy: number): WoodTextureSet {
  const size = 512;
  const rng = createSeededRandom(202612);

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  cCtx.fillStyle = '#332319';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#606060';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#909090';
  rCtx.fillRect(0, 0, size, size);

  const rows = 8;
  const plankH = size / rows;

  for (let row = 0; row < rows; row++) {
    const y = row * plankH;
    const cols = 3;
    const offset = (row % 2) * (size / (cols * 2));

    for (let col = -1; col <= cols; col++) {
      const plankW = size / cols;
      const x = col * plankW + offset;
      const tone = 0.85 + rng() * 0.3;
      const r = Math.round(62 * tone);
      const g = Math.round(42 * tone);
      const b = Math.round(28 * tone);

      cCtx.fillStyle = `rgb(${r},${g},${b})`;
      cCtx.fillRect(x + 1, y + 1, plankW - 2, plankH - 2);

      // Subtle wood grain streaks
      for (let s = 0; s < 16; s++) {
        const sy = y + 2 + rng() * (plankH - 4);
        const alpha = 0.06 + rng() * 0.1;
        cCtx.strokeStyle = rng() < 0.5 ? `rgba(20,12,8,${alpha})` : `rgba(115,80,52,${alpha})`;
        cCtx.lineWidth = 1 + rng() * 1.4;
        cCtx.beginPath();
        cCtx.moveTo(x + 1, sy);
        cCtx.bezierCurveTo(
          x + plankW * 0.33,
          sy + (rng() - 0.5) * 4,
          x + plankW * 0.66,
          sy + (rng() - 0.5) * 4,
          x + plankW - 1,
          sy,
        );
        cCtx.stroke();

        bCtx.strokeStyle = `rgba(160,160,160,${alpha * 1.3})`;
        bCtx.lineWidth = 1;
        bCtx.beginPath();
        bCtx.moveTo(x + 1, sy);
        bCtx.lineTo(x + plankW - 1, sy);
        bCtx.stroke();
      }

      // Plank bevel seam
      cCtx.strokeStyle = 'rgba(12,8,5,0.65)';
      cCtx.lineWidth = 2;
      cCtx.strokeRect(x + 0.5, y + 0.5, plankW - 1, plankH - 1);

      bCtx.strokeStyle = '#181818';
      bCtx.lineWidth = 2;
      bCtx.strokeRect(x + 0.5, y + 0.5, plankW - 1, plankH - 1);

      // Slight roughness variation across planks (polished satin hardwood)
      const roughVal = Math.round(95 + rng() * 45);
      rCtx.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
      rCtx.fillRect(x + 1, y + 1, plankW - 2, plankH - 2);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(5, 5);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(5, 5);
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(5, 5);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, bumpMap, roughnessMap };
}

export function createSpruceSoundboardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const rng = createSeededRandom(8842);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c99b5d';
  ctx.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 2) {
    const shade = 0.88 + Math.sin(x * 0.25) * 0.05 + rng() * 0.08;
    const r = Math.round(202 * shade);
    const g = Math.round(154 * shade);
    const b = Math.round(92 * shade);
    ctx.fillStyle = `rgba(${r},${g},${b},0.65)`;
    ctx.fillRect(x, 0, 2, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.49);
  grad.addColorStop(0, 'rgba(0,0,0,0.72)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.34)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createKeyLegendTexture(
  keyLabel: string,
  solfege: string,
  isBlack: boolean,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const w = 128;
  const h = 192;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (isBlack) {
    ctx.fillStyle = 'rgba(232, 224, 210, 0.9)';
    ctx.font = '600 44px "JetBrains Mono", monospace';
    ctx.fillText(keyLabel, w / 2, h * 0.62);
  } else {
    // Solfège subtle numeral above
    ctx.fillStyle = 'rgba(130, 102, 62, 0.86)';
    ctx.font = '600 40px "PingFang SC", sans-serif';
    ctx.fillText(solfege, w / 2, h * 0.34);

    // Keyboard binding legend below
    ctx.fillStyle = 'rgba(34, 28, 22, 0.92)';
    ctx.font = '700 48px "JetBrains Mono", monospace';
    ctx.fillText(keyLabel, w / 2, h * 0.72);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createBrandNameplateTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e6c882';
  ctx.font = '600 50px "Songti SC", "STSong", "Noto Serif SC", Georgia, serif';
  ctx.fillText('3D 钢琴', w / 2, h / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}
