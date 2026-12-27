import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function configureTexture(canvas, { srgb = false, repeat = null, anisotropy = 4 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural front visor face with subtle satin gradient, micro-grain,
 * and crisp "BOSE" wordmark replacing the Oculus logo from the reference.
 */
export function createVisorFrontTexture(anisotropy = 4) {
  const w = 1024;
  const h = 512;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');

  // Satin matte charcoal-slate faceplate gradient matching the reference image
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0.0, '#2A333E');
  grad.addColorStop(0.32, '#222830');
  grad.addColorStop(0.68, '#1B1F24');
  grad.addColorStop(1.0, '#171A1E');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Very soft upper-left studio sheen reflection
  const sheen = ctx.createRadialGradient(w * 0.28, h * 0.22, 10, w * 0.28, h * 0.22, w * 0.62);
  sheen.addColorStop(0.0, 'rgba(88, 107, 130, 0.22)');
  sheen.addColorStop(0.45, 'rgba(70, 111, 163, 0.08)');
  sheen.addColorStop(1.0, 'rgba(21, 23, 27, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  // Lower subtle horizon shadow
  const botGrad = ctx.createLinearGradient(0, h * 0.65, 0, h);
  botGrad.addColorStop(0, 'rgba(21, 23, 27, 0)');
  botGrad.addColorStop(1, 'rgba(21, 23, 27, 0.45)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, h * 0.65, w, h * 0.35);

  // Ultra-fine plastic grain
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < data.length; i += 4) {
    const n = (rand() - 0.5) * 6;
    data[i] = Math.min(255, Math.max(0, data[i] + n));
    data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + n));
    data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + n));
  }
  ctx.putImageData(imgData, 0, 0);

  // Subtle top bevel hairline
  ctx.strokeStyle = 'rgba(154, 168, 184, 0.22)';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  // Crisp "BOSE" wordmark positioned cleanly in the upper-center (replacing Oculus)
  ctx.save();
  ctx.font = '800 54px "Sora", "Inter", system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#CBD6E2';
  // Slight shadow for engraved/silkscreen depth
  ctx.shadowColor = 'rgba(15, 17, 20, 0.8)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;

  // Manually letter-space with subtle slanted/wide geometric poise
  const text = 'BOSE';
  const spacing = 18;
  const chars = text.split('');
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
  let cursorX = w * 0.5 - totalWidth * 0.5;
  const baseY = h * 0.22;

  ctx.transform(1, 0, -0.14, 1, baseY * 0.14, 0);
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cursorX + widths[i] * 0.5, baseY);
    cursorX += widths[i] + spacing;
  }
  ctx.restore();

  return configureTexture(c, { srgb: true, anisotropy });
}

/**
 * Matte dark plastic micro-stipple bump texture.
 */
export function createPlasticGrainTexture(repeat = [4, 4]) {
  const s = 256;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(s, s);
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 112 + Math.floor(rand() * 34);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return configureTexture(c, { repeat, anisotropy: 2 });
}

/**
 * Woven acoustic fabric texture for face cushion and halo headband pads.
 */
export function createFabricTextures(repeat = [6, 3], anisotropy = 4) {
  const s = 256;
  const col = makeCanvas(s, s);
  const bump = makeCanvas(s, s);
  const cCtx = col.getContext('2d');
  const bCtx = bump.getContext('2d');

  cCtx.fillStyle = '#252C35';
  cCtx.fillRect(0, 0, s, s);
  bCtx.fillStyle = '#606060';
  bCtx.fillRect(0, 0, s, s);

  const step = 8;
  for (let y = 0; y < s; y += step) {
    for (let x = 0; x < s; x += step) {
      const even = ((x / step) + (y / step)) % 2 === 0;
      cCtx.fillStyle = even ? '#2D3744' : '#1E242C';
      cCtx.fillRect(x, y, step - 1, step - 1);
      cCtx.fillStyle = '#354251';
      if (even) {
        cCtx.fillRect(x + 1, y + 2, step - 3, 2);
      } else {
        cCtx.fillRect(x + 2, y + 1, 2, step - 3);
      }

      bCtx.fillStyle = even ? '#C8C8C8' : '#787878';
      bCtx.fillRect(x + 1, y + 1, step - 2, step - 2);
    }
  }

  return {
    map: configureTexture(col, { srgb: true, repeat, anisotropy }),
    bumpMap: configureTexture(bump, { repeat, anisotropy: 2 }),
  };
}

/**
 * Braided tether cable sheath texture.
 */
export function createBraidedCableTexture(repeat = [24, 2]) {
  const s = 128;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#303030';
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = '#B8B8B8';
  ctx.lineWidth = 6;
  for (let i = -s; i < s * 2; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + s, s);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i + s, 0);
    ctx.lineTo(i, s);
    ctx.stroke();
  }
  return configureTexture(c, { repeat, anisotropy: 2 });
}

/**
 * Concept internal PCB texture strictly in deep slate/muted blue/rim blue hues.
 */
export function createPCBTextures(anisotropy = 4) {
  const w = 1024;
  const h = 512;
  const col = makeCanvas(w, h);
  const bump = makeCanvas(w, h);
  const emissive = makeCanvas(w, h);
  const ctx = col.getContext('2d');
  const bCtx = bump.getContext('2d');
  const eCtx = emissive.getContext('2d');

  // Deep matte slate substrate
  ctx.fillStyle = '#192028';
  ctx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#404040';
  bCtx.fillRect(0, 0, w, h);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  // Subtle internal ground plane grid
  ctx.strokeStyle = 'rgba(53, 66, 81, 0.35)';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Board perimeter outline
  ctx.strokeStyle = '#466FA3';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  // Bus traces (strictly slate blue / muted blue / rim blue)
  const traceSets = [
    { startY: 96, count: 6, step: 10, color: '#466FA3', glow: '#2B4C74' },
    { startY: 224, count: 8, step: 9, color: '#586B82', glow: '#1F3654' },
    { startY: 360, count: 5, step: 11, color: '#354251', glow: '#182A40' },
  ];
  traceSets.forEach((set) => {
    for (let i = 0; i < set.count; i++) {
      const y = set.startY + i * set.step;
      const mid1 = 220 + i * 16;
      const mid2 = 700 - i * 14;
      const jog = (i % 2 === 0 ? -1 : 1) * 28;
      [ctx, bCtx, eCtx].forEach((target, idx) => {
        target.beginPath();
        target.lineWidth = idx === 1 ? 4 : 3;
        target.strokeStyle = idx === 0 ? set.color : idx === 1 ? '#B8B8B8' : set.glow;
        target.moveTo(40, y);
        target.lineTo(mid1, y);
        target.lineTo(mid1 + 26, y + jog);
        target.lineTo(mid2, y + jog);
        target.lineTo(mid2 + 26, y);
        target.lineTo(w - 40, y);
        target.stroke();
      });
    }
  });

  // Vertical interconnect traces
  for (let x = 140; x < w - 120; x += 48) {
    ctx.strokeStyle = '#354251';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, 42);
    ctx.lineTo(x, h - 42);
    ctx.stroke();

    // Via pads
    ctx.fillStyle = '#586B82';
    ctx.beginPath();
    ctx.arc(x, 70, 5, 0, Math.PI * 2);
    ctx.arc(x, h - 70, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Silkscreen IC outlines
  const drawBox = (x, y, bw, bh, label) => {
    ctx.fillStyle = '#15171B';
    ctx.fillRect(x, y, bw, bh);
    ctx.strokeStyle = '#586B82';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, bw, bh);
    bCtx.fillStyle = '#DCDCDC';
    bCtx.fillRect(x, y, bw, bh);

    // Pin pads around IC
    ctx.fillStyle = '#9AA8B8';
    for (let px = x + 10; px < x + bw - 8; px += 12) {
      ctx.fillRect(px, y - 6, 5, 6);
      ctx.fillRect(px, y + bh, 5, 6);
    }

    if (label) {
      ctx.fillStyle = '#9AA8B8';
      ctx.font = '600 18px "Inter", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + bw / 2, y + bh / 2);
    }
  };

  drawBox(w * 0.5 - 105, h * 0.5 - 88, 210, 176, 'BOSE CORE');
  drawBox(120, 110, 150, 96, 'OPT-01');
  drawBox(120, 308, 150, 96, 'DSP-L');
  drawBox(w - 270, 110, 150, 96, 'OPT-02');
  drawBox(w - 270, 308, 150, 96, 'DSP-R');

  // Subtle status LEDs along top edge
  for (let i = 0; i < 4; i++) {
    eCtx.fillStyle = '#5BCCFF';
    eCtx.fillRect(460 + i * 28, 30, 12, 6);
    ctx.fillStyle = '#5BCCFF';
    ctx.fillRect(460 + i * 28, 30, 12, 6);
  }

  // Corner mounting holes
  const holes = [
    [42, 42],
    [w - 42, 42],
    [42, h - 42],
    [w - 42, h - 42],
  ];
  holes.forEach(([hx, hy]) => {
    ctx.strokeStyle = '#9AA8B8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(hx, hy, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#15171B';
    ctx.beginPath();
    ctx.arc(hx, hy, 8, 0, Math.PI * 2);
    ctx.fill();
  });

  return {
    map: configureTexture(col, { srgb: true, anisotropy }),
    bumpMap: configureTexture(bump, { anisotropy: 2 }),
    emissiveMap: configureTexture(emissive, { srgb: true, anisotropy: 2 }),
  };
}

/**
 * Dual micro-display panel texture (subtle blue matrix + optical reticle).
 */
export function createDisplayTexture(anisotropy = 4) {
  const s = 512;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');

  const bg = ctx.createRadialGradient(s / 2, s / 2, 18, s / 2, s / 2, s * 0.62);
  bg.addColorStop(0.0, '#2B425E');
  bg.addColorStop(0.55, '#1D2938');
  bg.addColorStop(1.0, '#15171B');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, s, s);

  // Fine pixel matrix
  ctx.strokeStyle = 'rgba(70, 111, 163, 0.22)';
  ctx.lineWidth = 1;
  for (let i = 0; i < s; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(s, i);
    ctx.stroke();
  }

  // Optical framing reticle
  ctx.strokeStyle = 'rgba(91, 204, 255, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s * 0.34, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(154, 168, 184, 0.4)';
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s * 0.2, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(s / 2 - 42, s / 2);
  ctx.lineTo(s / 2 + 42, s / 2);
  ctx.moveTo(s / 2, s / 2 - 42);
  ctx.lineTo(s / 2, s / 2 + 42);
  ctx.stroke();

  // Inner corner ticks
  const pad = 42;
  const len = 34;
  ctx.strokeStyle = 'rgba(91, 204, 255, 0.68)';
  ctx.lineWidth = 3;
  [
    [pad, pad, 1, 1],
    [s - pad, pad, -1, 1],
    [pad, s - pad, 1, -1],
    [s - pad, s - pad, -1, -1],
  ].forEach(([x, y, dx, dy]) => {
    ctx.beginPath();
    ctx.moveTo(x + dx * len, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + dy * len);
    ctx.stroke();
  });

  return configureTexture(c, { srgb: true, anisotropy });
}

/**
 * Concentric Fresnel lens groove bump map.
 */
export function createFresnelBumpTexture() {
  const s = 512;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, s, s);

  const cx = s / 2;
  const cy = s / 2;
  for (let r = 8; r < s * 0.5; r += 8) {
    const grad = ctx.createRadialGradient(cx, cy, r - 8, cx, cy, r);
    grad.addColorStop(0.0, '#282828');
    grad.addColorStop(0.75, '#EAEAEA');
    grad.addColorStop(1.0, '#383838');
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 8;
    ctx.stroke();
  }
  return configureTexture(c, { anisotropy: 4 });
}

/**
 * Perforated acoustic speaker grille texture.
 */
export function createSpeakerGrilleTexture() {
  const s = 256;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#252C35';
  ctx.fillRect(0, 0, s, s);
  const step = 12;
  for (let y = step / 2; y < s; y += step) {
    const offset = ((y / step) | 0) % 2 === 0 ? 0 : step / 2;
    for (let x = step / 2; x < s; x += step) {
      ctx.fillStyle = '#15171B';
      ctx.beginPath();
      ctx.arc((x + offset) % s, y, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(70, 111, 163, 0.25)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
  }
  return configureTexture(c, { srgb: true, repeat: [2, 1], anisotropy: 2 });
}

/**
 * Soft radial blue glow texture for under-visor light spill and LED halo.
 */
export function createGlowSpriteTexture(innerColor = '#5BCCFF', midColor = '#466FA3') {
  const s = 256;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0.0, innerColor);
  g.addColorStop(0.28, midColor);
  g.addColorStop(0.65, 'rgba(70, 111, 163, 0.16)');
  g.addColorStop(1.0, 'rgba(28, 30, 32, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  return configureTexture(c, { srgb: true, anisotropy: 1 });
}

/**
 * Controller face button legend texture.
 */
export function createButtonCapTexture(label) {
  const s = 128;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#181C22';
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = '#354251';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, 54, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#9AA8B8';
  ctx.font = '600 48px "Inter", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, s / 2, s / 2 + 2);
  return configureTexture(c, { srgb: true, anisotropy: 2 });
}

/**
 * Procedural softbox studio environment map using ONLY the allowed palette.
 * Produces sleek curved rim reflections on the glossy visor, camera lenses,
 * matte chassis, and ring controllers with zero external HDR dependencies.
 */
export function createStudioEnvMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#15171B');

  const panel = (color, intensity, w, h, pos, lookAt) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    envScene.add(mesh);
  };

  // Large cool-neutral overhead key softbox (gives crisp curved visor highlight)
  panel('#E8EDF2', 1.35, 14, 5, [-3, 9, 8], [0, 0, 0]);
  // Soft left slate fill strip
  panel('#586B82', 1.4, 9, 10, [-11, 2, 3], [0, 0, 0]);
  // Strong signature blue rear-right rim strip (matches reference rim light)
  panel('#466FA3', 3.4, 10, 8, [9, 3, -9], [0, 0, 0]);
  // Secondary blue rear-left rim strip
  panel('#466FA3', 2.8, 12, 6, [-9, 4, -8], [0, 0, 0]);
  // Crisp thin high-back edge kicker
  panel('#5BCCFF', 1.25, 14, 1.4, [0, 7, -10], [0, 0, 0]);
  // Subtle lower bounce strip so underside bevels read cleanly
  panel('#354251', 1.1, 16, 8, [0, -7, 4], [0, 0, 0]);
  // Front-right gentle gradient card for glossy visor bezel sheen
  panel('#9AA8B8', 0.9, 6, 4, [7, 2, 9], [0, 0, 0]);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  envScene.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) obj.material.dispose();
  });
  return rt.texture;
}
