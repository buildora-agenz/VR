import '@fontsource/sora/400.css';
import '@fontsource/sora/500.css';
import '@fontsource/sora/600.css';
import '@fontsource/sora/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import './styles.css';

import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

import { PALETTE, CUSTOM_GLB_URL, STAGE_COUNT } from './config.js';
import { createStudioEnvMap } from './textures.js';
import { buildBoseHeadset } from './headsetModel.js';
import { loadCustomGLB } from './glbLoader.js';
import { createLeaderOverlay, createScrollAnimator, STAGE_CENTERS } from './scrollRig.js';

gsap.registerPlugin(ScrollTrigger);

// DOM references
const loaderEl = document.getElementById('loader');
const loaderBar = document.getElementById('loader-bar');
const loaderLabel = document.getElementById('loader-label');
const loaderPct = document.getElementById('loader-pct');
const canvas = document.getElementById('scene-canvas');
const leaderSvg = document.getElementById('leader-svg');
const leaderLabels = document.getElementById('leader-labels');
const stageIndicator = document.getElementById('stage-indicator');
const railFill = document.getElementById('rail-fill');
const railDots = Array.from(document.querySelectorAll('.rail-dot'));
const reducedBar = document.getElementById('reduced-motion-bar');
const reducedBtns = Array.from(document.querySelectorAll('[data-rm-stage]'));
const storySections = Array.from(document.querySelectorAll('.story-stage'));
const overlayEls = Array.from(document.querySelectorAll('[data-overlay-stage]'));

// Waitlist modal elements
const modal = document.getElementById('waitlist-modal');
const waitlistForm = document.getElementById('waitlist-form');
const waitlistEmail = document.getElementById('waitlist-email');
const waitlistFeedback = document.getElementById('waitlist-feedback');
const openWaitlistBtns = [
  document.getElementById('header-waitlist-btn'),
  document.getElementById('join-waitlist-btn'),
].filter(Boolean);
const closeModalEls = Array.from(document.querySelectorAll('[data-close-modal]'));

// Viewport & motion flags
let width = window.innerWidth;
let height = window.innerHeight;
let isMobile = width <= 900;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function setProgress(pct, label) {
  const clamped = Math.min(100, Math.max(0, Math.round(pct)));
  if (loaderBar) loaderBar.style.width = `${clamped}%`;
  if (loaderPct) loaderPct.textContent = `${clamped}%`;
  if (loaderLabel && label) loaderLabel.textContent = label;
}

function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function applyOverlays(overlayStates) {
  overlayEls.forEach((el, idx) => {
    const op = overlayStates[idx] ?? 0;
    el.style.opacity = op.toFixed(3);
    el.classList.toggle('is-visible', op > 0.01);
    if (!reducedMotion) {
      const yShift = (1 - op) * (idx === 0 || idx === 7 ? -10 : 12);
      el.style.transform = `translate3d(0, ${yShift.toFixed(1)}px, 0)`;
    } else {
      el.style.transform = 'none';
    }
  });
}

async function init() {
  setProgress(12, 'Preparing renderer');
  await nextFrame();

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.setClearColor(PALETTE.bg, 1);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.32;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.bg);
  scene.fog = new THREE.Fog(PALETTE.bg, 14, 30);

  const camera = new THREE.PerspectiveCamera(isMobile ? 42 : 34, width / height, 0.1, 60);
  const controlsTarget = new THREE.Vector3(0, -0.02, -0.35);

  setProgress(32, 'Generating studio reflections');
  await nextFrame();

  const envMap = createStudioEnvMap(renderer);
  scene.environment = envMap;

  // Balanced studio lighting matching the reference photograph
  const hemi = new THREE.HemisphereLight(PALETTE.muted, PALETTE.shadow, 1.12);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(PALETTE.textPrimary, 1.58);
  keyLight.position.set(-4.2, 6.2, 6.4);
  scene.add(keyLight);

  // Signature soft blue rim lights from behind left & right
  const rimBackLeft = new THREE.DirectionalLight(PALETTE.rim, 3.1);
  rimBackLeft.position.set(-5.8, 2.8, -5.5);
  scene.add(rimBackLeft);

  const rimBackRight = new THREE.DirectionalLight(PALETTE.rim, 2.65);
  rimBackRight.position.set(6.2, 2.2, -5.0);
  scene.add(rimBackRight);

  // Soft muted side fill so matte charcoal contours stay crisp
  const fillLight = new THREE.DirectionalLight(PALETTE.muted, 0.96);
  fillLight.position.set(5.5, -1.0, 4.6);
  scene.add(fillLight);

  // Top edge rim accent
  const topEdge = new THREE.DirectionalLight(PALETTE.led, 0.52);
  topEdge.position.set(0, 7.5, -4.5);
  scene.add(topEdge);

  // Subtle localized under-visor glow light
  const underLight = new THREE.PointLight(PALETTE.rim, 1.85, 4.0, 2);
  underLight.position.set(0, -0.68, 0.35);
  scene.add(underLight);

  setProgress(58, 'Assembling headset geometry');
  await nextFrame();

  let headset;
  const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), isMobile ? 2 : 8);
  if (CUSTOM_GLB_URL) {
    headset = await loadCustomGLB(CUSTOM_GLB_URL, (ratio) => {
      setProgress(58 + ratio * 24, 'Loading supplied 3D model');
    });
  } else {
    headset = buildBoseHeadset({ isMobile, anisotropy: maxAniso });
  }
  scene.add(headset.root);

  setProgress(84, 'Compiling shaders');
  await nextFrame();

  const leaderOverlay = createLeaderOverlay(leaderSvg, leaderLabels);
  const applyScrollState = createScrollAnimator({
    headset,
    camera,
    controlsTarget,
    isMobile,
    reducedMotion,
  });

  // Pre-compile scene shaders
  const initialRes = applyScrollState(0, 0);
  applyOverlays(initialRes.overlayStates);
  renderer.compile(scene, camera);
  renderer.render(scene, camera);

  const scrollState = { progress: 0 };
  let activeStageIdx = -1;
  let lenis = null;

  const updateStageUI = (progress, stageIdx) => {
    if (railFill) {
      railFill.style.height = `${(progress * 100).toFixed(2)}%`;
    }
    if (stageIdx !== activeStageIdx) {
      activeStageIdx = stageIdx;
      const num = String(stageIdx + 1).padStart(2, '0');
      if (stageIndicator) stageIndicator.textContent = `${num} / 0${STAGE_COUNT}`;
      railDots.forEach((dot, i) => dot.classList.toggle('is-active', i === stageIdx));
      reducedBtns.forEach((btn, i) => btn.classList.toggle('is-active', i === stageIdx));
    }
  };

  const renderStaticStage = (idx) => {
    const t = STAGE_CENTERS[idx] ?? 0;
    scrollState.progress = t;
    const res = applyScrollState(t, 0);
    applyOverlays(res.overlayStates);
    updateStageUI(t, idx);
    renderer.render(scene, camera);
    leaderOverlay.update(headset.parts, camera, width, height, res.leaderOpacity, isMobile);
  };

  const goToStage = (idx) => {
    const targetSection = storySections[idx];
    if (!targetSection) return;
    if (reducedMotion) {
      targetSection.scrollIntoView({ behavior: 'auto' });
      renderStaticStage(idx);
    } else if (lenis) {
      lenis.scrollTo(targetSection, { duration: 1.1 });
    } else {
      targetSection.scrollIntoView({ behavior: 'smooth' });
    }
  };

  railDots.forEach((dot) => {
    dot.addEventListener('click', () => {
      const idx = Number(dot.dataset.target);
      if (!Number.isNaN(idx)) goToStage(idx);
    });
  });

  if (reducedMotion && reducedBar) {
    reducedBar.hidden = false;
    reducedBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.rmStage);
        if (!Number.isNaN(idx)) goToStage(idx);
      });
    });
  }

  // Smooth scrolling (Lenis) + GSAP ScrollTrigger scrub
  if (!reducedMotion) {
    lenis = new Lenis({
      duration: 1.0,
      smoothWheel: true,
      touchMultiplier: 1.4,
    });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => {
      lenis.raf(time * 1000);
    });
    gsap.ticker.lagSmoothing(0);
  }

  const masterTrigger = ScrollTrigger.create({
    trigger: '#scroll-story',
    start: 'top top',
    end: 'bottom bottom',
    scrub: reducedMotion ? false : 0.35,
    onUpdate: (self) => {
      scrollState.progress = self.progress;
      if (reducedMotion) {
        const snappedIdx = Math.round(self.progress * (STAGE_COUNT - 1));
        renderStaticStage(snappedIdx);
      }
    },
  });

  // Resize handler
  const onResize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    isMobile = width <= 900;
    camera.aspect = width / height;
    camera.fov = isMobile ? 42 : 34;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    renderer.setSize(width, height, false);
    ScrollTrigger.refresh();
    if (reducedMotion) {
      const snappedIdx = Math.round(scrollState.progress * (STAGE_COUNT - 1));
      renderStaticStage(snappedIdx);
    }
  };
  window.addEventListener('resize', onResize, { passive: true });

  // Waitlist modal
  let lastFocused = null;
  const openModal = () => {
    lastFocused = document.activeElement;
    if (modal) modal.hidden = false;
    if (waitlistFeedback) waitlistFeedback.textContent = '';
    if (lenis) lenis.stop();
    setTimeout(() => waitlistEmail && waitlistEmail.focus(), 40);
  };
  const closeModal = () => {
    if (modal) modal.hidden = true;
    if (lenis) lenis.start();
    if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus();
  };
  openWaitlistBtns.forEach((btn) => btn.addEventListener('click', openModal));
  closeModalEls.forEach((el) => el.addEventListener('click', closeModal));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal && !modal.hidden) closeModal();
  });
  if (waitlistForm) {
    waitlistForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = (waitlistEmail.value || '').trim();
      if (!val || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
        waitlistFeedback.textContent = 'Please enter a valid email address.';
        return;
      }
      waitlistFeedback.textContent = 'Recorded locally for this concept preview — thank you.';
      waitlistForm.reset();
    });
  }

  // Main render loop with graceful WebGL context-loss handling
  const clock = new THREE.Clock();
  let rafId = null;
  let contextLost = false;

  const startLoop = () => {
    if (reducedMotion || rafId !== null || contextLost) return;
    const tick = () => {
      if (contextLost) {
        rafId = null;
        return;
      }
      rafId = requestAnimationFrame(tick);
      const elapsed = clock.getElapsedTime();
      const res = applyScrollState(scrollState.progress, elapsed);
      applyOverlays(res.overlayStates);
      updateStageUI(scrollState.progress, res.activeStage);
      renderer.render(scene, camera);
      leaderOverlay.update(headset.parts, camera, width, height, res.leaderOpacity, isMobile);
    };
    tick();
  };

  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault();
      contextLost = true;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    },
    false
  );

  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      contextLost = false;
      renderer.compile(scene, camera);
      if (reducedMotion) {
        const snappedIdx = Math.round(scrollState.progress * (STAGE_COUNT - 1));
        renderStaticStage(snappedIdx);
      } else {
        startLoop();
      }
    },
    false
  );

  if (!reducedMotion) {
    startLoop();
  } else {
    renderStaticStage(0);
  }

  setProgress(100, 'Ready');
  await new Promise((r) => setTimeout(r, 200));
  if (loaderEl) loaderEl.classList.add('is-hidden');

  window.addEventListener('beforeunload', () => {
    if (rafId) cancelAnimationFrame(rafId);
    masterTrigger.kill();
    if (lenis) lenis.destroy();
    headset.dispose();
    envMap.dispose();
    renderer.dispose();
  });
}

init().catch((err) => {
  console.error('Failed to initialize Bose VR scene:', err);
  if (loaderLabel) loaderLabel.textContent = 'WebGL initialization error';
});
