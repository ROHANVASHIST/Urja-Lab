import * as THREE from 'three';

export interface ProceduralTextureSet {
  solarCell: THREE.CanvasTexture;
  groundGrid: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  brushedMetal: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Monocrystalline Silicon Solar Cell Grid Texture
  const pvCanvas = document.createElement('canvas');
  pvCanvas.width = 512;
  pvCanvas.height = 512;
  const pv = pvCanvas.getContext('2d')!;
  pv.fillStyle = '#0f2347';
  pv.fillRect(0, 0, 512, 512);

  // Subtle cell-to-cell iridescent navy variation
  const cols = 6;
  const rows = 10;
  const cw = 512 / cols;
  const ch = 512 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const shade = 14 + ((r * 7 + c * 13) % 9);
      pv.fillStyle = `rgb(${shade}, ${shade + 24}, ${shade + 62})`;
      pv.fillRect(c * cw + 2, r * ch + 2, cw - 4, ch - 4);

      // Fine silver fingers
      pv.strokeStyle = 'rgba(180, 205, 240, 0.25)';
      pv.lineWidth = 1;
      for (let f = 1; f < 5; f++) {
        const y = r * ch + (ch / 5) * f;
        pv.beginPath();
        pv.moveTo(c * cw + 3, y);
        pv.lineTo((c + 1) * cw - 3, y);
        pv.stroke();
      }
      // Vertical busbars
      pv.fillStyle = 'rgba(203, 213, 225, 0.55)';
      pv.fillRect(c * cw + cw * 0.26, r * ch + 2, 1.5, ch - 4);
      pv.fillRect(c * cw + cw * 0.74, r * ch + 2, 1.5, ch - 4);
    }
  }
  const solarCell = new THREE.CanvasTexture(pvCanvas);
  solarCell.colorSpace = THREE.SRGBColorSpace;
  solarCell.anisotropy = maxAnisotropy;

  // 2. Architectural CAD Floor Grid Texture
  const gridCanvas = document.createElement('canvas');
  gridCanvas.width = 512;
  gridCanvas.height = 512;
  const g = gridCanvas.getContext('2d')!;
  g.fillStyle = '#e5ebf2';
  g.fillRect(0, 0, 512, 512);
  g.strokeStyle = 'rgba(100, 116, 139, 0.14)';
  g.lineWidth = 1;
  for (let i = 0; i <= 512; i += 64) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i, 512);
    g.stroke();
    g.beginPath();
    g.moveTo(0, i);
    g.lineTo(512, i);
    g.stroke();
  }
  g.strokeStyle = 'rgba(71, 85, 105, 0.28)';
  g.lineWidth = 2;
  g.strokeRect(0, 0, 512, 512);
  const groundGrid = new THREE.CanvasTexture(gridCanvas);
  groundGrid.colorSpace = THREE.SRGBColorSpace;
  groundGrid.wrapS = THREE.RepeatWrapping;
  groundGrid.wrapT = THREE.RepeatWrapping;
  groundGrid.repeat.set(24, 24);
  groundGrid.anisotropy = maxAnisotropy;

  // 3. Subtle Concrete Grain Texture
  const concCanvas = document.createElement('canvas');
  concCanvas.width = 256;
  concCanvas.height = 256;
  const cn = concCanvas.getContext('2d')!;
  cn.fillStyle = '#cbd5e1';
  cn.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    const x = (i * 73) % 256;
    const y = (i * 151) % 256;
    const v = 185 + ((i * 29) % 38);
    cn.fillStyle = `rgb(${v}, ${v + 4}, ${v + 10})`;
    cn.fillRect(x, y, 2, 2);
  }
  const concrete = new THREE.CanvasTexture(concCanvas);
  concrete.colorSpace = THREE.SRGBColorSpace;
  concrete.wrapS = THREE.RepeatWrapping;
  concrete.wrapT = THREE.RepeatWrapping;
  concrete.repeat.set(2, 2);
  concrete.anisotropy = maxAnisotropy;

  // 4. Brushed Industrial Metal Texture
  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = 256;
  metalCanvas.height = 256;
  const mt = metalCanvas.getContext('2d')!;
  mt.fillStyle = '#dce3ea';
  mt.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const shade = 208 + ((y * 37) % 24);
    mt.fillStyle = `rgba(${shade}, ${shade + 4}, ${shade + 9}, 0.55)`;
    mt.fillRect(0, y, 256, 1);
  }
  const brushedMetal = new THREE.CanvasTexture(metalCanvas);
  brushedMetal.colorSpace = THREE.SRGBColorSpace;
  brushedMetal.anisotropy = maxAnisotropy;

  // 5. Soft Radial Contact Shadow
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 256;
  shCanvas.height = 256;
  const sh = shCanvas.getContext('2d')!;
  const grad = sh.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.34)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.14)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
  sh.fillStyle = grad;
  sh.fillRect(0, 0, 256, 256);
  const contactShadow = new THREE.CanvasTexture(shCanvas);

  return {
    solarCell,
    groundGrid,
    concrete,
    brushedMetal,
    contactShadow,
    dispose: () => {
      solarCell.dispose();
      groundGrid.dispose();
      concrete.dispose();
      brushedMetal.dispose();
      contactShadow.dispose();
    },
  };
}
