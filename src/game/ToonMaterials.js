import * as THREE from 'three';

/**
 * Generates crisp cel-shaded / cartoon procedural textures & materials
 * inspired by classic CS:GO Dust II reimagined as a vibrant animated cartoon.
 */
export class ToonMaterials {
  constructor() {
    this.gradientMap = this._createToonGradientMap();
    this.cache = {};
    this._initMaterials();
  }

  _createToonGradientMap() {
    // 4-step cel-shading ramp for crisp animated cartoon lighting bands
    const data = new Uint8Array([
      85, 85, 85, 255,
      145, 145, 145, 255,
      205, 205, 205, 255,
      255, 255, 255, 255,
    ]);
    const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    return tex;
  }

  _makeCanvasTexture(width, height, drawFn, repeatX = 1, repeatY = 1) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    drawFn(ctx, width, height);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  _initMaterials() {
    // 1. Warm Dust II Sandstone Wall (plaster, subtle brick peeks, cartoon ink cracks)
    const wallTex = this._makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#e7c697';
      ctx.fillRect(0, 0, w, h);

      // Subtle warm plaster patches
      const patches = [
        [20, 30, 90, 60, '#dfb882'],
        [140, 120, 100, 80, '#efd3a8'],
        [40, 170, 80, 55, '#d8ae76'],
        [160, 15, 75, 50, '#e3be8a'],
      ];
      for (const [x, y, pw, ph, col] of patches) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.roundRect(x, y, pw, ph, 14);
        ctx.fill();
      }

      // Exposed sandstone bricks cluster (classic Dust II vibe)
      ctx.fillStyle = '#cfa069';
      ctx.strokeStyle = '#9e7244';
      ctx.lineWidth = 2;
      const bricks = [
        [30, 110, 36, 16], [68, 110, 34, 16],
        [46, 128, 38, 16], [86, 128, 30, 16],
        [170, 195, 36, 16], [208, 195, 32, 16],
      ];
      for (const [bx, by, bw, bh] of bricks) {
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeRect(bx, by, bw, bh);
      }

      // Trim band at bottom
      ctx.fillStyle = '#c89b67';
      ctx.fillRect(0, h - 24, w, 24);
      ctx.fillStyle = '#8b6239';
      ctx.fillRect(0, h - 26, w, 4);

      // Stylized cartoon ink line accents
      ctx.strokeStyle = 'rgba(105, 68, 35, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(120, 45);
      ctx.lineTo(132, 62);
      ctx.lineTo(126, 78);
      ctx.stroke();
    }, 2, 1);

    // 2. Desert Sand / Cobble Floor
    const sandTex = this._makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#ebd2a4';
      ctx.fillRect(0, 0, w, h);

      // Wind-swept cartoon sand ripples
      ctx.strokeStyle = '#dcbe89';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      for (let y = 24; y < h; y += 44) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w * 0.33, y - 10, w * 0.66, y + 10, w, y);
        ctx.stroke();
      }

      // Scattered cartoon pebbles
      const pebbles = [
        [34, 48, 6], [112, 82, 5], [196, 40, 7],
        [75, 168, 6], [164, 190, 5], [220, 134, 6],
        [45, 224, 5], [140, 24, 4],
      ];
      for (const [px, py, r] of pebbles) {
        ctx.fillStyle = '#c9a672';
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }, 16, 18);

    // 3. Stone Platform / Tile (A Site, B Plat, Catwalk, T Spawn)
    const tileTex = this._makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#d7be96';
      ctx.fillRect(0, 0, w, h);
      const step = 64;
      ctx.strokeStyle = '#a88a60';
      ctx.lineWidth = 3;
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const shade = ((x + y) / step) % 2 === 0 ? '#dcc49e' : '#d1b589';
          ctx.fillStyle = shade;
          ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
          ctx.strokeRect(x, y, step, step);
        }
      }
    }, 4, 4);

    // 4. Iconic CS:GO Wooden Crate
    const crateTex = this._makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#c98a4b';
      ctx.fillRect(0, 0, w, h);

      // Horizontal planks
      ctx.strokeStyle = '#7d4a1e';
      ctx.lineWidth = 4;
      for (let y = 32; y < h; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Outer wooden frame
      ctx.fillStyle = '#b47438';
      ctx.fillRect(0, 0, w, 24);
      ctx.fillRect(0, h - 24, w, 24);
      ctx.fillRect(0, 0, 24, h);
      ctx.fillRect(w - 24, 0, 24, h);

      // Diagonal brace
      ctx.strokeStyle = '#a6652c';
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.moveTo(26, 26);
      ctx.lineTo(w - 26, h - 26);
      ctx.stroke();

      // Bold cartoon border & nail dots
      ctx.strokeStyle = '#4e2b10';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.strokeRect(24, 24, w - 48, h - 48);

      ctx.fillStyle = '#3b2412';
      const nails = [[12, 12], [w - 12, 12], [12, h - 12], [w - 12, h - 12]];
      for (const [nx, ny] of nails) {
        ctx.beginPath();
        ctx.arc(nx, ny, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }, 1, 1);

    // 5. Iconic Dust II Rusty Teal Steel Mid / Long / B Doors
    const doorTex = this._makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#4f7d78';
      ctx.fillRect(0, 0, w, h);

      // Corrugated steel panels
      ctx.fillStyle = '#3f6a65';
      for (let x = 18; x < w; x += 36) {
        ctx.fillRect(x, 16, 14, h - 32);
      }

      // Rust patches for Dust II authenticity
      ctx.fillStyle = '#9e5c3b';
      ctx.beginPath();
      ctx.roundRect(14, h - 62, 74, 46, 12);
      ctx.roundRect(w - 92, 24, 70, 38, 12);
      ctx.fill();

      // Heavy metal frame & handle
      ctx.strokeStyle = '#253d3a';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, w - 10, h - 10);

      // Horizontal steel crossbar
      ctx.fillStyle = '#334e4b';
      ctx.fillRect(8, h * 0.48, w - 16, 16);
      ctx.fillStyle = '#d9b44a';
      ctx.fillRect(w - 42, h * 0.45, 20, 26);
    }, 1, 1);

    // 6. Tunnel Dark Sandstone
    const tunnelTex = this._makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#b4926c';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#7e6041';
      ctx.lineWidth = 4;
      for (let y = 0; y < h; y += 48) {
        const offset = (y / 48) % 2 === 0 ? 0 : 32;
        for (let x = -32; x < w + 32; x += 64) {
          ctx.strokeRect(x + offset, y, 64, 48);
        }
      }
    }, 2, 1);

    // 7. Terracotta Roof / Trim
    const terracottaTex = this._makeCanvasTexture(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#c86443';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#b35233';
      for (let x = 0; x < w; x += 24) {
        ctx.fillRect(x, 0, 10, h);
      }
    }, 2, 2);

    this.sandstone = new THREE.MeshToonMaterial({
      map: wallTex,
      gradientMap: this.gradientMap,
    });

    this.sandstoneTrim = new THREE.MeshToonMaterial({
      color: 0xd9aa73,
      gradientMap: this.gradientMap,
    });

    this.sandFloor = new THREE.MeshToonMaterial({
      map: sandTex,
      gradientMap: this.gradientMap,
    });

    this.stoneTile = new THREE.MeshToonMaterial({
      map: tileTex,
      gradientMap: this.gradientMap,
    });

    this.crate = new THREE.MeshToonMaterial({
      map: crateTex,
      gradientMap: this.gradientMap,
    });

    this.crateDark = new THREE.MeshToonMaterial({
      map: crateTex,
      color: 0xc29e7a,
      gradientMap: this.gradientMap,
    });

    this.metalDoor = new THREE.MeshToonMaterial({
      map: doorTex,
      gradientMap: this.gradientMap,
    });

    this.tunnelWall = new THREE.MeshToonMaterial({
      map: tunnelTex,
      gradientMap: this.gradientMap,
    });

    this.terracotta = new THREE.MeshToonMaterial({
      map: terracottaTex,
      gradientMap: this.gradientMap,
    });

    this.barrelRed = new THREE.MeshToonMaterial({
      color: 0xd9483b,
      gradientMap: this.gradientMap,
    });

    this.barrelBlue = new THREE.MeshToonMaterial({
      color: 0x3b7ea1,
      gradientMap: this.gradientMap,
    });

    this.carBody = new THREE.MeshToonMaterial({
      color: 0xd97f34,
      gradientMap: this.gradientMap,
    });

    this.carBlue = new THREE.MeshToonMaterial({
      color: 0x45809e,
      gradientMap: this.gradientMap,
    });

    this.darkMetal = new THREE.MeshToonMaterial({
      color: 0x343a40,
      gradientMap: this.gradientMap,
    });

    this.glass = new THREE.MeshToonMaterial({
      color: 0x89c4e1,
      gradientMap: this.gradientMap,
    });

    this.palmTrunk = new THREE.MeshToonMaterial({
      color: 0x9c6b43,
      gradientMap: this.gradientMap,
    });

    this.palmLeaf = new THREE.MeshToonMaterial({
      color: 0x5ca84c,
      gradientMap: this.gradientMap,
      side: THREE.DoubleSide,
    });

    this.awningStripe = new THREE.MeshToonMaterial({
      map: this._makeCanvasTexture(128, 128, (ctx, w, h) => {
        for (let x = 0; x < w; x += 32) {
          ctx.fillStyle = (x / 32) % 2 === 0 ? '#c94c3e' : '#f4e8d1';
          ctx.fillRect(x, 0, 32, h);
        }
      }, 2, 1),
      gradientMap: this.gradientMap,
      side: THREE.DoubleSide,
    });

    this.outline = new THREE.MeshBasicMaterial({
      color: 0x2a1f1a,
      side: THREE.BackSide,
    });
  }

  /**
   * Creates a classic CS:GO painted bombsite sign decal texture ("A" or "B" or "GOOSE")
   */
  createSignMaterial(label, bgHex = '#e6c596', textHex = '#c2342b') {
    const tex = this._makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, w, h);

      // Spraypaint border ring
      ctx.strokeStyle = textHex;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 98, 0, Math.PI * 2);
      ctx.stroke();

      // Bold stenciled letter
      ctx.fillStyle = textHex;
      ctx.font = '900 132px "Fredoka", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, w / 2, h / 2 + 8);
    }, 1, 1);

    return new THREE.MeshToonMaterial({
      map: tex,
      gradientMap: this.gradientMap,
    });
  }

  /**
   * Creates a solid toon material for cartoon characters
   */
  createToonColor(hex) {
    return new THREE.MeshToonMaterial({
      color: hex,
      gradientMap: this.gradientMap,
    });
  }
}
