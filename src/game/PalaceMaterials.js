import * as THREE from 'three';

/**
 * Semi-Realistic Stylized PBR Materials for the Krakow Palace / Office Map
 * Inspired by "CS: GO Map Experiment (Codewise, Krakow)" on Behance:
 * warm ochre stucco, weathered Krakow red brick, cobblestone, varnished parquet wood,
 * dark charcoal metal balconies, hazard bollards, and brass chandeliers.
 */
export class PalaceMaterials {
  constructor() {
    this._init();
  }

  _makeTex(w, h, drawFn, rx = 1, ry = 1, isColor = true) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    drawFn(ctx, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  _init() {
    // 1. Historic Ochre-Cream Palace Stucco Facade (#C8A878 -> #B59467)
    const stuccoTex = this._makeTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#c8a97b';
      ctx.fillRect(0, 0, w, h);
      // Soft plaster weathering & subtle architectural streaks
      for (let i = 0; i < 42; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(155, 120, 74, 0.14)' : 'rgba(235, 214, 178, 0.14)';
        ctx.beginPath();
        ctx.arc(Math.random() * w, Math.random() * h, 14 + Math.random() * 28, 0, Math.PI * 2);
        ctx.fill();
      }
      // Subtle molded cornice shadow lines
      ctx.fillStyle = 'rgba(72, 54, 34, 0.16)';
      ctx.fillRect(0, 0, w, 10);
      ctx.fillRect(0, h - 18, w, 18);
      ctx.fillStyle = 'rgba(248, 232, 200, 0.25)';
      ctx.fillRect(0, 10, w, 4);
    }, 2, 1);

    // 2. Krakow Terracotta Red Brick (#9E4A32 -> #7C3825)
    const brickTex = this._makeTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#6f5c4e'; // mortar
      ctx.fillRect(0, 0, w, h);
      const bh = 16, bw = 42;
      for (let row = 0; row < h / bh; row++) {
        const off = (row % 2) * (bw / 2);
        for (let col = -1; col < w / bw + 1; col++) {
          const tones = ['#9e4a32', '#8e3f2b', '#a8553b', '#7c3825', '#96452e'];
          ctx.fillStyle = tones[(row * 7 + col * 3 + 11) % tones.length];
          ctx.fillRect(col * bw + off + 2, row * bh + 2, bw - 3, bh - 3);
        }
      }
    }, 3, 2);

    // 3. Weathered European Cobblestone Courtyard (#7A7670)
    const cobbleTex = this._makeTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#534f4a';
      ctx.fillRect(0, 0, w, h);
      const step = 32;
      for (let y = 0; y < h; y += step) {
        const off = ((y / step) % 2) * 14;
        for (let x = -step; x < w + step; x += step) {
          const shades = ['#7b766f', '#6e6a64', '#868078', '#736d66'];
          ctx.fillStyle = shades[(x * 3 + y * 5 + 100) % shades.length];
          ctx.beginPath();
          ctx.roundRect(x + off + 2, y + 2, step - 4, step - 4, 6);
          ctx.fill();
        }
      }
    }, 16, 16);

    // 4. Varnished Honey-Oak Parquet Wood Floor (Interior Palace & Attic Office)
    const parquetTex = this._makeTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#8b653f';
      ctx.fillRect(0, 0, w, h);
      const pw = 64, ph = 16;
      for (let y = 0; y < h; y += ph) {
        const off = ((y / ph) % 2) * 32;
        for (let x = -pw; x < w + pw; x += pw) {
          const woods = ['#916a43', '#845e3a', '#9c7349', '#7d5936'];
          ctx.fillStyle = woods[Math.abs((x / pw) * 3 + (y / ph) * 5) % woods.length];
          ctx.fillRect(x + off + 1, y + 1, pw - 2, ph - 2);
          // Subtle wood grain
          ctx.fillStyle = 'rgba(55, 34, 16, 0.14)';
          ctx.fillRect(x + off + 2, y + 6, pw - 4, 2);
        }
      }
    }, 8, 8);

    // 5. Interior Cream Plaster Walls (#D8D0C1)
    const plasterTex = this._makeTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#d9d0c0';
      ctx.fillRect(0, 0, w, h);
      // Wainscoting wood trim at lower wall
      ctx.fillStyle = '#8c6946';
      ctx.fillRect(0, h - 42, w, 42);
      ctx.fillStyle = '#63462c';
      ctx.fillRect(0, h - 46, w, 5);
    }, 2, 1);

    // 6. Corrugated Roll-Up Garage Door
    const garageTex = this._makeTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#b9bcc0';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 16) {
        ctx.fillStyle = '#9ea3a9';
        ctx.fillRect(0, y, w, 5);
        ctx.fillStyle = '#cfd2d6';
        ctx.fillRect(0, y + 5, w, 3);
      }
      ctx.strokeStyle = '#5c6168';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, w - 6, h - 6);
    }, 1, 1);

    // 7. Yellow-and-Black Hazard Bollard Stripes
    const hazardTex = this._makeTex(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#d9b032';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#222428';
      for (let y = -128; y < 256; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y + 32);
        ctx.lineTo(w, y + 48);
        ctx.lineTo(0, y + 16);
        ctx.closePath();
        ctx.fill();
      }
    }, 1, 1);

    // 8. Multi-Pane Historic Palace Window Texture
    const windowTex = this._makeTex(128, 192, (ctx, w, h) => {
      // Warm interior/reflective blue-grey glass
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#5a7382');
      grad.addColorStop(0.5, '#7e97a3');
      grad.addColorStop(1, '#3e5360');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      // Crisp cream wooden muntins & outer frame
      ctx.strokeStyle = '#e5dcc9';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h);
      ctx.moveTo(0, h * 0.36); ctx.lineTo(w, h * 0.36);
      ctx.moveTo(0, h * 0.68); ctx.lineTo(w, h * 0.68);
      ctx.stroke();
    }, 1, 1);

    // 9. Wooden CS Cargo Crate (Semi-realistic warmer wood)
    const crateTex = this._makeTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#ad7b48';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#6f4822';
      ctx.lineWidth = 3;
      for (let y = 32; y < h; y += 32) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
      ctx.fillStyle = '#99693a';
      ctx.fillRect(0, 0, w, 20); ctx.fillRect(0, h - 20, w, 20);
      ctx.fillRect(0, 0, 20, h); ctx.fillRect(w - 20, 0, 20, h);
      ctx.strokeStyle = '#8b5d31';
      ctx.lineWidth = 18;
      ctx.beginPath(); ctx.moveTo(22, 22); ctx.lineTo(w - 22, h - 22); ctx.stroke();
      ctx.strokeStyle = '#4a2e14';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, w - 4, h - 4);
      ctx.strokeRect(20, 20, w - 40, h - 40);
    }, 1, 1);

    // 10. Garage Concrete Floor
    const concreteTex = this._makeTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#807e7a';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#686662';
      ctx.lineWidth = 3;
      ctx.strokeRect(0, 0, 128, 128);
      ctx.strokeRect(128, 128, 128, 128);
      ctx.strokeRect(128, 0, 128, 128);
      ctx.strokeRect(0, 128, 128, 128);
    }, 6, 6);

    // Procedural bump maps for crisp golden-hour lighting relief!
    const brickBump = this._makeTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#222222';
      ctx.fillRect(0, 0, w, h);
      const bh = 16, bw = 42;
      ctx.fillStyle = '#dcdcdc';
      for (let row = 0; row < h / bh; row++) {
        const off = (row % 2) * (bw / 2);
        for (let col = -1; col < w / bw + 1; col++) {
          ctx.fillRect(col * bw + off + 2, row * bh + 2, bw - 3, bh - 3);
        }
      }
    }, 3, 2, false);

    const cobbleBump = this._makeTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#181818';
      ctx.fillRect(0, 0, w, h);
      const step = 32;
      ctx.fillStyle = '#e2e2e2';
      for (let y = 0; y < h; y += step) {
        const off = ((y / step) % 2) * 14;
        for (let x = -step; x < w + step; x += step) {
          ctx.beginPath();
          ctx.roundRect(x + off + 3, y + 3, step - 6, step - 6, 7);
          ctx.fill();
        }
      }
    }, 16, 16, false);

    const parquetBump = this._makeTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#404040';
      ctx.fillRect(0, 0, w, h);
      const pw = 64, ph = 16;
      ctx.fillStyle = '#d4d4d4';
      for (let y = 0; y < h; y += ph) {
        const off = ((y / ph) % 2) * 32;
        for (let x = -pw; x < w + pw; x += pw) {
          ctx.fillRect(x + off + 1, y + 1, pw - 2, ph - 2);
        }
      }
    }, 8, 8, false);

    // Semi-realistic PBR MeshStandardMaterials with real bump/roughness depth
    this.stucco = new THREE.MeshStandardMaterial({ map: stuccoTex, bumpMap: stuccoTex, bumpScale: 0.04, roughness: 0.84, metalness: 0.04 });
    this.stuccoTrim = new THREE.MeshStandardMaterial({ color: 0xb79668, roughness: 0.78, metalness: 0.06 });
    this.brick = new THREE.MeshStandardMaterial({ map: brickTex, bumpMap: brickBump, bumpScale: 0.14, roughness: 0.86, metalness: 0.04 });
    this.cobble = new THREE.MeshStandardMaterial({ map: cobbleTex, bumpMap: cobbleBump, bumpScale: 0.12, roughness: 0.78, metalness: 0.08 });
    this.parquet = new THREE.MeshStandardMaterial({ map: parquetTex, bumpMap: parquetBump, bumpScale: 0.045, roughness: 0.34, metalness: 0.12 });
    this.plaster = new THREE.MeshStandardMaterial({ map: plasterTex, roughness: 0.82, metalness: 0.02 });
    this.concrete = new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.9, metalness: 0.04 });
    this.charcoalMetal = new THREE.MeshStandardMaterial({ color: 0x2d3238, roughness: 0.48, metalness: 0.55 });
    this.slateRoof = new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.62, metalness: 0.35 });
    this.garageDoor = new THREE.MeshStandardMaterial({ map: garageTex, roughness: 0.52, metalness: 0.45 });
    this.hazard = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.55, metalness: 0.25 });
    this.windowPane = new THREE.MeshStandardMaterial({ map: windowTex, roughness: 0.2, metalness: 0.35 });
    this.crate = new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.78, metalness: 0.05 });
    this.darkWood = new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.6, metalness: 0.05 });
    this.deskTop = new THREE.MeshStandardMaterial({ color: 0xd9cdb8, roughness: 0.5, metalness: 0.04 });
    this.vanWhite = new THREE.MeshStandardMaterial({ color: 0xdad7cf, roughness: 0.38, metalness: 0.25 });
    this.truckOlive = new THREE.MeshStandardMaterial({ color: 0x9b9682, roughness: 0.65, metalness: 0.2 });
    this.glass = new THREE.MeshStandardMaterial({ color: 0x628091, roughness: 0.14, metalness: 0.4 });
    this.tire = new THREE.MeshStandardMaterial({ color: 0x202326, roughness: 0.9, metalness: 0.05 });
    this.grass = new THREE.MeshStandardMaterial({ color: 0x4b6834, roughness: 0.95, metalness: 0.0 });
    this.foliage = new THREE.MeshStandardMaterial({ color: 0x334d27, roughness: 0.88, metalness: 0.0 });
    this.craneYellow = new THREE.MeshStandardMaterial({ color: 0xd9b032, roughness: 0.5, metalness: 0.35 });
    this.brass = new THREE.MeshStandardMaterial({ color: 0xd4a448, roughness: 0.28, metalness: 0.78 });
    this.lampGlow = new THREE.MeshBasicMaterial({ color: 0xfff1c4 });
    this.exitGlow = new THREE.MeshBasicMaterial({ color: 0x35e678 });
    this.sofaDark = new THREE.MeshStandardMaterial({ color: 0x222731, roughness: 0.75, metalness: 0.05 });
    this.beanCyan = new THREE.MeshStandardMaterial({ color: 0x25b8c7, roughness: 0.82, metalness: 0.02 });
    this.beanMagenta = new THREE.MeshStandardMaterial({ color: 0xc93b7b, roughness: 0.82, metalness: 0.02 });
    this.beanLime = new THREE.MeshStandardMaterial({ color: 0x7bc73b, roughness: 0.82, metalness: 0.02 });
    this.screenGlow = new THREE.MeshBasicMaterial({ color: 0x7dc2eb });
    this.scaffoldMetal = new THREE.MeshStandardMaterial({ color: 0x687078, roughness: 0.45, metalness: 0.6 });
    this.skylightGlass = new THREE.MeshBasicMaterial({ color: 0xdff2f7, transparent: true, opacity: 0.42, side: THREE.DoubleSide });
  }
}
