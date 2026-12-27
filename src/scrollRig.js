import * as THREE from 'three';
import { EXPLODED_LABELS, PALETTE } from './config.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const range = (t, a, b) => clamp01((t - a) / (b - a));
const smoother = (x) => x * x * x * (x * (x * 6 - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;

// Exact stage center coordinates for 8 x 100vh layout (maxScroll = 700vh)
export const STAGE_CENTERS = [0, 1 / 7, 2 / 7, 3 / 7, 4 / 7, 5 / 7, 6 / 7, 1];

/**
 * Evaluate a smooth bell window (0 -> 1 -> 0) over progress t.
 */
function windowSmooth(t, startIn, fullStart, fullEnd, endOut) {
  if (t <= startIn || t >= endOut) return 0;
  if (t < fullStart) return smoother(range(t, startIn, fullStart));
  if (t > fullEnd) return 1 - smoother(range(t, fullEnd, endOut));
  return 1;
}

/**
 * Compute camera position & lookAt target across all 8 story stages.
 * Keyframes sit symmetrically at exact k/7 stage centers.
 */
function sampleCamera(t, outPos, outTarget, isMobile) {
  const distMul = isMobile ? 1.85 : 1.0;

  const keyframes = [
    // Stage 1 (0.000): Hero — iconic 3/4 view matching reference photo
    { t: 0 / 7, pos: [-2.05, 0.58, 5.85], target: [0.0, -0.02, -0.35] },
    // Stage 2 (0.143): Turn — clean side profile; controllers drifted out
    { t: 1 / 7, pos: [6.45, 0.34, 0.28], target: [-0.35, -0.04, -0.78] },
    // Stage 3 (0.286): Tracking — visor & 5 cameras lift forward (caption right -> nudge left)
    { t: 2 / 7, pos: [3.85, 0.82, 5.15], target: [0.58, 0.04, 0.42] },
    // Stage 4 (0.429): Display — shell opens, PCB & displays separate (caption left -> nudge right)
    { t: 3 / 7, pos: [-3.95, 0.96, 4.95], target: [-0.62, 0.06, 0.24] },
    // Stage 5 (0.571): Full axial exploded view — wide elevated broadside along Z axis
    { t: 4 / 7, pos: [8.05, 1.72, 3.95], target: [0.0, 0.14, -0.08] },
    // Stage 6 (0.714): Sound isolation — halo headband & integrated speakers (caption right)
    { t: 5 / 7, pos: [5.45, 0.96, 2.55], target: [0.72, -0.04, -1.05] },
    // Stage 7 (0.857): Reassembly — parts return & click home (caption left)
    { t: 6 / 7, pos: [-2.45, 0.72, 5.65], target: [-0.45, -0.04, -0.35] },
    // Stage 8 (1.000): Closing — composed hero frame with breathing room for CTA
    { t: 7 / 7, pos: [-2.12, 0.52, 6.45], target: [0.0, -0.08, -0.35] },
  ];

  let i = 0;
  while (i < keyframes.length - 2 && t > keyframes[i + 1].t) i++;
  const k0 = keyframes[i];
  const k1 = keyframes[i + 1];
  const localT = smoother(range(t, k0.t, k1.t));

  outPos.set(
    lerp(k0.pos[0], k1.pos[0], localT) * distMul,
    lerp(k0.pos[1], k1.pos[1], localT) * (isMobile ? 1.06 : 1.0),
    lerp(k0.pos[2], k1.pos[2], localT) * distMul
  );
  outTarget.set(
    lerp(k0.target[0], k1.target[0], localT) * (isMobile ? 0.0 : 1.0),
    lerp(k0.target[1], k1.target[1], localT) + (isMobile ? -0.16 : 0.0),
    lerp(k0.target[2], k1.target[2], localT)
  );
}

function setOffset(part, dx, dy, dz, rx = 0, ry = 0, rz = 0) {
  if (!part || !part.userData.homePos) return;
  part.position.set(
    part.userData.homePos.x + dx,
    part.userData.homePos.y + dy,
    part.userData.homePos.z + dz
  );
  if (part.userData.homeRot) {
    part.rotation.set(
      part.userData.homeRot.x + rx,
      part.userData.homeRot.y + ry,
      part.userData.homeRot.z + rz
    );
  }
}

/**
 * Manages SVG leader lines + floating HTML part labels for Stage 5.
 */
export function createLeaderOverlay(svgEl, labelsEl) {
  const ns = 'http://www.w3.org/2000/svg';
  const items = [];

  EXPLODED_LABELS.forEach((def) => {
    const line = document.createElementNS(ns, 'polyline');
    line.setAttribute('fill', 'none');
    line.setAttribute('stroke', '#586B82');
    line.setAttribute('stroke-width', '1');
    line.setAttribute('stroke-opacity', '0.88');
    svgEl.appendChild(line);

    const dot = document.createElementNS(ns, 'circle');
    dot.setAttribute('r', '3');
    dot.setAttribute('fill', PALETTE.ledHex);
    svgEl.appendChild(dot);

    const label = document.createElement('div');
    label.className = 'leader-label';
    label.innerHTML = `<strong>${def.label}</strong><span>${def.sub}</span>`;
    labelsEl.appendChild(label);

    items.push({ def, line, dot, label });
  });

  const scratch = new THREE.Vector3();
  const box = new THREE.Box3();

  return {
    update(parts, camera, width, height, opacity, isMobile) {
      svgEl.style.opacity = opacity.toFixed(3);
      labelsEl.style.opacity = opacity.toFixed(3);
      if (opacity < 0.01) return;

      const scaleY = isMobile ? 0.68 : 1.0;

      items.forEach(({ def, line, dot, label }) => {
        const obj = parts[def.id];
        if (!obj) return;

        box.setFromObject(obj);
        if (box.isEmpty()) {
          obj.getWorldPosition(scratch);
        } else {
          box.getCenter(scratch);
          const halfH = (box.max.y - box.min.y) * 0.34;
          if (typeof def.anchorYBias === 'number') {
            scratch.y = box.min.y + (box.max.y - box.min.y) * (0.5 + def.anchorYBias);
          } else {
            scratch.y += def.side === 'top' ? halfH : -halfH;
          }
        }

        scratch.project(camera);
        const ax = (scratch.x * 0.5 + 0.5) * width;
        const ay = (-scratch.y * 0.5 + 0.5) * height;

        const lx = Math.max(84, Math.min(width - 96, ax + def.offsetX * (isMobile ? 0.5 : 1)));
        const ly = Math.max(110, Math.min(height - 52, ay + def.offsetY * scaleY));
        const elbowY = lerp(ay, ly, 0.58);

        dot.setAttribute('cx', ax.toFixed(1));
        dot.setAttribute('cy', ay.toFixed(1));
        line.setAttribute(
          'points',
          `${ax.toFixed(1)},${ay.toFixed(1)} ${lx.toFixed(1)},${elbowY.toFixed(1)} ${lx.toFixed(1)},${ly.toFixed(1)}`
        );

        label.style.left = `${lx.toFixed(1)}px`;
        label.style.top = `${ly.toFixed(1)}px`;
      });
    },
  };
}

/**
 * Deterministic frame evaluator for the entire 8-stage scroll story.
 * Every stage k sits cleanly at progress t = k / 7.
 */
export function createScrollAnimator({ headset, camera, controlsTarget, isMobile, reducedMotion }) {
  const { parts, mats, ledGlow, underGlow, trackingRings, soundWaveGroups, partMaterialSets } = headset;
  const camPos = new THREE.Vector3();
  const nonAudioParts = [
    'front_visor',
    'led_bar',
    'cameras',
    'outer_shell',
    'circuit_board',
    'displays',
    'lenses',
    'face_cushion',
    'cable',
  ];

  const matOriginalTransparent = new Map();
  const matOriginalOpacity = new Map();
  const matOriginalDepthWrite = new Map();
  Object.values(partMaterialSets).forEach((list) => {
    list.forEach((m) => {
      if (!matOriginalTransparent.has(m)) {
        matOriginalTransparent.set(m, m.transparent);
        matOriginalOpacity.set(m, m.opacity);
        matOriginalDepthWrite.set(m, m.depthWrite);
      }
    });
  });

  // Also ensure outer_shell_top_cap stays dimmed with outer_shell in Stage 6
  const headbandMats = new Set(partMaterialSets.headband || []);
  const dimmableMats = new Set();
  nonAudioParts.forEach((key) => {
    (partMaterialSets[key] || []).forEach((m) => {
      if (!headbandMats.has(m)) dimmableMats.add(m);
    });
  });
  if (parts.outer_shell_top_cap && parts.outer_shell_top_cap.material) {
    const cm = parts.outer_shell_top_cap.material;
    if (!headbandMats.has(cm)) {
      if (!matOriginalTransparent.has(cm)) {
        matOriginalTransparent.set(cm, cm.transparent);
        matOriginalOpacity.set(cm, cm.opacity);
        matOriginalDepthWrite.set(cm, cm.depthWrite);
      }
      dimmableMats.add(cm);
    }
  }

  return function applyScrollState(t, elapsed) {
    const idleAmp = reducedMotion ? 0 : 1;

    // 1. Sample camera orbit & target
    sampleCamera(t, camPos, controlsTarget, isMobile);
    camera.position.copy(camPos);
    camera.lookAt(controlsTarget);

    // Subtle idle float in Stage 1 and Stage 8
    const heroIdle = Math.max(1 - smoother(range(t, 0.04, 0.12)), smoother(range(t, 0.92, 1.0)));
    const floatY = Math.sin(elapsed * 1.15) * 0.05 * heroIdle * idleAmp;
    const floatRx = Math.sin(elapsed * 0.7) * 0.016 * heroIdle * idleAmp;
    const floatRy = Math.cos(elapsed * 0.55) * 0.024 * heroIdle * idleAmp;
    headset.hmdGroup.position.set(0, floatY, 0);
    headset.hmdGroup.rotation.set(floatRx, floatRy, 0);

    // 2. Controllers drift smoothly out in Stage 2, return for Stage 8 Closing
    const ctrlOut = smoother(range(t, 0.04, 0.14)) * (1 - smoother(range(t, 0.88, 0.99)));
    const ctrlHoverL = Math.sin(elapsed * 1.35 + 1.0) * 0.06 * heroIdle * idleAmp;
    const ctrlHoverR = Math.sin(elapsed * 1.25 + 2.8) * 0.06 * heroIdle * idleAmp;
    setOffset(
      parts.controller_left,
      -ctrlOut * 5.2,
      ctrlOut * -0.4 + ctrlHoverL,
      ctrlOut * -1.4,
      0,
      -ctrlOut * 0.5,
      -ctrlOut * 0.35
    );
    setOffset(
      parts.controller_right,
      ctrlOut * 5.2,
      ctrlOut * -0.35 + ctrlHoverR,
      ctrlOut * -1.4,
      0,
      ctrlOut * 0.5,
      ctrlOut * 0.35
    );

    // 3. Disassembly phase envelopes centered EXACTLY at k/7!
    // Stage 3 center = 0.286, Stage 4 = 0.429, Stage 5 = 0.571, Stage 6 = 0.714, Stage 7 = 0.857
    const visorStage = windowSmooth(t, 0.19, 0.275, 0.61, 0.86);
    const camStage = windowSmooth(t, 0.21, 0.285, 0.61, 0.85);
    const shellStage = windowSmooth(t, 0.34, 0.42, 0.61, 0.835);
    const coreStage = windowSmooth(t, 0.35, 0.425, 0.61, 0.845);
    const explode = windowSmooth(t, 0.48, 0.555, 0.60, 0.675);
    const soundStage = windowSmooth(t, 0.64, 0.70, 0.745, 0.815);
    const lockPulse = windowSmooth(t, 0.835, 0.86, 0.885, 0.94);

    // Front Visor
    const visorZ = visorStage * 1.12 + explode * 1.48;
    const visorY = visorStage * 0.12 * (1 - explode);
    setOffset(parts.front_visor, 0, visorY, visorZ);

    // Status LED Bar
    const ledZ = visorStage * 1.32 + explode * 1.82;
    const ledY = visorStage * 0.08 * (1 - explode);
    setOffset(parts.led_bar, 0, ledY, ledZ);

    // Tracking Cameras
    const camGroupZ = camStage * 0.72 + explode * 1.32;
    setOffset(parts.cameras, 0, 0, camGroupZ);
    if (parts.cameras) {
      const pop = camStage * (1 - explode * 0.62);
      parts.cameras.children.forEach((cam) => {
        const hp = cam.userData.homePos;
        if (!hp) return;
        if (cam.name === 'cam_front_left') {
          cam.position.set(hp.x - pop * 0.14, hp.y - pop * 0.08, hp.z + pop * 0.38);
        } else if (cam.name === 'cam_front_right') {
          cam.position.set(hp.x + pop * 0.14, hp.y - pop * 0.08, hp.z + pop * 0.38);
        } else if (cam.name === 'cam_side_left') {
          cam.position.set(hp.x - pop * 0.40, hp.y - pop * 0.05, hp.z + pop * 0.12);
        } else if (cam.name === 'cam_side_right') {
          cam.position.set(hp.x + pop * 0.40, hp.y - pop * 0.05, hp.z + pop * 0.12);
        } else if (cam.name === 'cam_top') {
          cam.position.set(hp.x, hp.y + pop * 0.36, hp.z + pop * 0.06);
        }
      });
    }

    // Subtle tracking field rings in Stage 3
    const trAlpha = windowSmooth(t, 0.23, 0.275, 0.31, 0.36) * 0.72;
    trackingRings.forEach((ring, idx) => {
      ring.material.opacity = trAlpha;
      const pulse = reducedMotion ? 1 : 1 + Math.sin(elapsed * 2.4 + idx * 0.8) * 0.09;
      ring.scale.set(pulse, pulse, 1);
    });

    // Outer Shell (smooth contoured crown hatch lifts on Stage 4!)
    const shellZ = -shellStage * 0.26 + explode * 0.10;
    setOffset(parts.outer_shell, 0, 0, shellZ);
    setOffset(parts.outer_shell_top_cap, 0, shellStage * (0.44 - explode * 0.32), 0);

    // Circuit Board
    const pcbZ = coreStage * 0.76 + explode * 0.62;
    const pcbY = coreStage * 0.22 * (1 - explode);
    setOffset(parts.circuit_board, 0, pcbY, pcbZ);

    // Dual Displays
    const dispZ = coreStage * 0.40 + explode * 0.24;
    const dispY = -coreStage * 0.16 * (1 - explode);
    setOffset(parts.displays, 0, dispY, dispZ);

    // Lenses
    setOffset(parts.lenses, 0, 0, -explode * 1.0);

    // Face Cushion
    setOffset(parts.face_cushion, 0, 0, -explode * 1.72);

    // Halo Headband & Cable
    setOffset(parts.headband, 0, 0, -explode * 2.18);
    setOffset(parts.cable, explode * 0.58, -explode * 0.12, -explode * 2.18);

    // 4. Stage 6 Sound Isolation: cleanly fade non-audio parts while headband & speakers stay crisp
    const dimAmount = soundStage;
    dimmableMats.forEach((m) => {
      const baseOp = matOriginalOpacity.get(m);
      const baseTrans = matOriginalTransparent.get(m);
      const baseDW = matOriginalDepthWrite.get(m);
      const wantTrans = dimAmount > 0.005 ? true : baseTrans;
      if (m.transparent !== wantTrans) {
        m.transparent = wantTrans;
        m.needsUpdate = true;
      }
      if (dimAmount > 0.005) {
        m.depthWrite = false;
        m.opacity = lerp(baseOp, 0.08, dimAmount);
      } else {
        m.depthWrite = baseDW;
        m.opacity = baseOp;
      }
    });

    // Concentric blue sound-wave rings emanating softly from both acoustic ports
    soundWaveGroups.forEach(({ rings }) => {
      rings.forEach((ring) => {
        if (soundStage < 0.01) {
          ring.material.opacity = 0;
          return;
        }
        const phase = reducedMotion
          ? ring.userData.phase
          : (elapsed * 0.5 + ring.userData.phase) % 1;
        const sc = 0.9 + phase * 3.1;
        ring.scale.set(sc, sc, 1);
        ring.position.z = phase * 0.48 * (ring.parent.parent.name === 'speaker_left' ? -1 : 1);
        const fade = Math.sin(phase * Math.PI);
        ring.material.opacity = fade * 0.62 * soundStage;
      });
    });

    // 5. Status LED breathing + Stage 7 lock-in confirmation pulse
    const breathe = reducedMotion ? 1.0 : 0.86 + Math.sin(elapsed * 2.1) * 0.16;
    const ledIntensity = 2.2 * breathe + lockPulse * 4.0;
    if (mats.ledAccent) mats.ledAccent.emissiveIntensity = ledIntensity;
    if (ledGlow) {
      const gScale = 0.46 + lockPulse * 0.42;
      ledGlow.scale.set(gScale, gScale * 0.48, 1);
      ledGlow.material.opacity = (0.7 * breathe + lockPulse * 0.5) * (1 - dimAmount * 0.9);
    }
    if (underGlow) {
      underGlow.material.opacity = 0.46 * (1 - Math.max(visorStage * 0.72, dimAmount * 0.95));
    }

    // Active stage index: exact nearest k/7!
    const activeStage = Math.min(7, Math.max(0, Math.round(t * 7)));

    // Compute per-stage fixed overlay opacity & gentle slide offset
    const overlayStates = STAGE_CENTERS.map((center, idx) => {
      let op = 0;
      if (idx === 0) {
        op = 1 - smoother(range(t, 0.035, 0.105));
      } else if (idx === 7) {
        op = smoother(range(t, 0.915, 0.98));
      } else {
        op = windowSmooth(t, center - 0.095, center - 0.04, center + 0.04, center + 0.095);
      }
      return op;
    });

    return {
      leaderOpacity: windowSmooth(t, 0.525, 0.555, 0.59, 0.625),
      activeStage,
      overlayStates,
    };
  };
}
