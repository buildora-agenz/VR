import * as THREE from 'three';
import { PALETTE } from './config.js';
import {
  createVisorFrontTexture,
  createPlasticGrainTexture,
  createFabricTextures,
  createBraidedCableTexture,
  createPCBTextures,
  createDisplayTexture,
  createFresnelBumpTexture,
  createSpeakerGrilleTexture,
  createGlowSpriteTexture,
  createButtonCapTexture,
} from './textures.js';

/**
 * Create a horizontally-rounded stadium/squircle Shape matching the headset silhouette.
 */
function createRoundedRectShape(width, height, radius, bow = 0) {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw * 0.9, hh * 0.9);
  const s = new THREE.Shape();

  s.moveTo(-hw + r, hh);
  if (bow !== 0) {
    s.quadraticCurveTo(0, hh + bow, hw - r, hh);
  } else {
    s.lineTo(hw - r, hh);
  }
  s.absarc(hw - r, hh - r, r, Math.PI / 2, 0, true);
  s.lineTo(hw, -hh + r);
  s.absarc(hw - r, -hh + r, r, 0, -Math.PI / 2, true);
  if (bow !== 0) {
    s.quadraticCurveTo(0, -hh - bow * 0.65, -hw + r, -hh);
  } else {
    s.lineTo(-hw + r, -hh);
  }
  s.absarc(-hw + r, -hh + r, r, -Math.PI / 2, -Math.PI, true);
  s.lineTo(-hw, hh - r);
  s.absarc(-hw + r, hh - r, r, Math.PI, Math.PI / 2, true);
  return s;
}

/**
 * Apply subtle wrap-around curvature along X so front surfaces hug the face.
 */
function curveGeometryX(geometry, curvature = 0.088) {
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setZ(i, z - x * x * curvature);
  }
  pos.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Build a smooth, crease-free curved rounded-rectangle front panel (subdivided grid
 * clamped smoothly to a rounded-rect silhouette with gentle domed curvature).
 * Eliminates the diagonal flat-triangle specular artifacts from ExtrudeGeometry caps!
 */
function createCurvedPanelGeometry({
  width,
  height,
  radius,
  thickness = 0.06,
  segX = 48,
  segY = 24,
  curvatureX = 0.088,
  domeY = 0.018,
  bevelDepth = 0.026,
  centerY = 0,
  centerZ = 0,
}) {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw * 0.9, hh * 0.9);
  const ihw = hw - r;
  const ihh = hh - r;

  // Map a unit square point (u, v) in [-1, 1] smoothly onto a rounded rectangle
  const mapToRoundedRect = (u, v) => {
    const xRaw = u * hw;
    const yRaw = v * hh;
    const cx = Math.max(-ihw, Math.min(ihw, xRaw));
    const cy = Math.max(-ihh, Math.min(ihh, yRaw));
    let dx = xRaw - cx;
    let dy = yRaw - cy;
    const d = Math.hypot(dx, dy);
    if (d > r) {
      dx = (dx / d) * r;
      dy = (dy / d) * r;
    }
    const px = cx + dx;
    const py = cy + dy;
    // Slight smooth vertical bow like the reference visor
    const bowFactor = 1 - Math.pow(px / hw, 2);
    const yBow = (py >= 0 ? 1 : -0.65) * 0.042 * bowFactor * (Math.abs(py) / hh);
    return { x: px, y: py + yBow, edgeDist: d / Math.max(0.0001, r) };
  };

  // Build front surface + side skirt + rear surface cleanly
  const positions = [];
  const uvs = [];
  const indices = [];

  const row = segX + 1;
  // Front curved face (with gentle edge roll-off bevel)
  for (let iy = 0; iy <= segY; iy++) {
    const vn = iy / segY;
    const v = vn * 2 - 1;
    for (let ix = 0; ix <= segX; ix++) {
      const un = ix / segX;
      const u = un * 2 - 1;
      const { x, y } = mapToRoundedRect(u, v);

      // Compute normalized signed edge proximity for smooth chamfer roll-off
      const qx = Math.max(Math.abs(x) - ihw, 0);
      const qy = Math.max(Math.abs(y) - ihh, 0);
      const distOut = Math.hypot(qx, qy);
      const edgeT = Math.max(0, Math.min(1, (distOut - (r - 0.045)) / 0.045));
      const rollOff = edgeT * edgeT * bevelDepth;

      const zDome = (1 - Math.pow(y / (hh + 0.05), 2)) * domeY;
      const z = centerZ + thickness * 0.5 + zDome - x * x * curvatureX - rollOff;

      positions.push(x, y + centerY, z);
      uvs.push(x / width + 0.5, y / height + 0.5);
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * row + ix;
      const b = a + 1;
      const c = (iy + 1) * row + ix;
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  // Rear face
  const backOffset = positions.length / 3;
  for (let iy = 0; iy <= segY; iy++) {
    const v = (iy / segY) * 2 - 1;
    for (let ix = 0; ix <= segX; ix++) {
      const u = (ix / segX) * 2 - 1;
      const { x, y } = mapToRoundedRect(u, v);
      const z = centerZ - thickness * 0.5 - x * x * curvatureX;
      positions.push(x, y + centerY, z);
      uvs.push(x / width + 0.5, y / height + 0.5);
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = backOffset + iy * row + ix;
      const b = a + 1;
      const c = backOffset + (iy + 1) * row + ix;
      const d = c + 1;
      indices.push(a, d, b, a, c, d);
    }
  }

  // Perimeter skirt connecting front & back rims smoothly
  const stitchEdge = (fIdxA, fIdxB, bIdxA, bIdxB) => {
    indices.push(fIdxA, bIdxA, bIdxB, fIdxA, bIdxB, fIdxB);
  };
  for (let ix = 0; ix < segX; ix++) {
    // Bottom edge
    stitchEdge(ix + 1, ix, backOffset + ix + 1, backOffset + ix);
    // Top edge
    const t = segY * row;
    stitchEdge(t + ix, t + ix + 1, backOffset + t + ix, backOffset + t + ix + 1);
  }
  for (let iy = 0; iy < segY; iy++) {
    // Left edge
    stitchEdge(iy * row, (iy + 1) * row, backOffset + iy * row, backOffset + (iy + 1) * row);
    // Right edge
    const rCol = segX;
    stitchEdge(
      (iy + 1) * row + rCol,
      iy * row + rCol,
      backOffset + (iy + 1) * row + rCol,
      backOffset + iy * row + rCol
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Normalize planar UVs over X/Y bounds so textures map crisply across extruded faces.
 */
function applyPlanarXYUVs(geometry, width, height) {
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  if (!uv) return geometry;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / width + 0.5;
    const v = pos.getY(i) / height + 0.5;
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  return geometry;
}

/**
 * Twist-free swept oval tube using a stable reference up-vector (rotation-minimizing frame).
 * Eliminates Frenet frame flips/pinching on sweeping 3D curves like the halo headband!
 */
function createSweptOvalTube(curve, segments, radialSegments, radiusFn, closed = false, refUp = new THREE.Vector3(0, 1, 0)) {
  const vertices = [];
  const uvs = [];
  const indices = [];

  const tangents = [];
  const normals = [];
  const binormals = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    tangents.push(curve.getTangentAt(t).normalize());
  }

  // Initial stable normal via reference up vector (fallback if tangent parallel to refUp)
  const t0 = tangents[0];
  let n0 = new THREE.Vector3().crossVectors(refUp, t0);
  if (n0.lengthSq() < 0.001) {
    n0 = new THREE.Vector3(1, 0, 0).cross(t0);
  }
  n0.normalize();
  normals.push(n0);
  binormals.push(new THREE.Vector3().crossVectors(t0, n0).normalize());

  // Parallel transport along the curve (zero twist, buttery smooth shading!)
  for (let i = 1; i <= segments; i++) {
    const prevT = tangents[i - 1];
    const currT = tangents[i];
    const prevN = normals[i - 1].clone();
    const axis = new THREE.Vector3().crossVectors(prevT, currT);
    const axisLen = axis.length();
    if (axisLen > 1e-6) {
      axis.divideScalar(axisLen);
      const angle = Math.acos(Math.max(-1, Math.min(1, prevT.dot(currT))));
      prevN.applyAxisAngle(axis, angle);
    }
    prevN.normalize();
    normals.push(prevN);
    binormals.push(new THREE.Vector3().crossVectors(currT, prevN).normalize());
  }

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = curve.getPointAt(t);
    const N = normals[i];
    const B = binormals[i];
    const { rx, ry } = radiusFn(t);

    for (let j = 0; j <= radialSegments; j++) {
      const theta = (j / radialSegments) * Math.PI * 2;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      const sx = Math.sign(cos) * Math.pow(Math.abs(cos), 0.82) * rx;
      const sy = Math.sign(sin) * Math.pow(Math.abs(sin), 0.82) * ry;

      vertices.push(p.x + N.x * sx + B.x * sy, p.y + N.y * sx + B.y * sy, p.z + N.z * sx + B.z * sy);
      uvs.push(t * 4, j / radialSegments);
    }
  }

  const row = radialSegments + 1;
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      const c = (i + 1) * row + (j + 1);
      const d = i * row + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper to create a curved tracking camera module with flared pod housing,
 * chamfered slate barrel, dark aperture, and physical glass dome.
 */
function createCameraModule(name, mats, { scale = 1, flared = false } = {}) {
  const g = new THREE.Group();
  g.name = name;

  if (flared) {
    const pod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.112 * scale, 0.145 * scale, 0.11 * scale, 28),
      mats.mattePlastic
    );
    pod.rotation.x = Math.PI / 2;
    pod.position.z = -0.028 * scale;
    g.add(pod);
  }

  const outerBezel = new THREE.Mesh(
    new THREE.TorusGeometry(0.068 * scale, 0.015 * scale, 14, 32),
    mats.glossyTrim
  );
  outerBezel.position.z = 0.022 * scale;
  g.add(outerBezel);

  const housing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.072 * scale, 0.082 * scale, 0.06 * scale, 28),
    mats.anodizedSlate
  );
  housing.rotation.x = Math.PI / 2;
  housing.position.z = -0.005 * scale;
  g.add(housing);

  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.044 * scale, 0.006 * scale, 10, 28),
    mats.mutedMetal
  );
  innerRing.position.z = 0.022 * scale;
  g.add(innerRing);

  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042 * scale, 0.036 * scale, 0.035 * scale, 24),
    mats.deepBlack
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.z = 0.008 * scale;
  g.add(barrel);

  const opticGlint = new THREE.Mesh(
    new THREE.CircleGeometry(0.024 * scale, 24),
    mats.cameraOptic
  );
  opticGlint.position.z = 0.026 * scale;
  g.add(opticGlint);

  const lensDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.039 * scale, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.42),
    mats.lensGlass
  );
  lensDome.rotation.x = Math.PI / 2;
  lensDome.position.z = 0.009 * scale;
  g.add(lensDome);

  return g;
}

/**
 * Helper to create a curved ring-style VR controller matching the reference photo.
 */
function createController(side, mats, isMobile) {
  const s = side === 'left' ? -1 : 1;
  const seg = isMobile ? 28 : 48;
  const rSeg = isMobile ? 12 : 18;
  const group = new THREE.Group();
  group.name = side === 'left' ? 'controller_left' : 'controller_right';

  // Curved ergonomic handle grip (twist-free!)
  const gripCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.06, 0.02),
    new THREE.Vector3(0, -0.14, 0.0),
    new THREE.Vector3(0, -0.39, -0.055),
    new THREE.Vector3(0, -0.66, -0.115),
    new THREE.Vector3(0, -0.88, -0.155),
  ]);
  const gripGeo = createSweptOvalTube(
    gripCurve,
    isMobile ? 20 : 32,
    rSeg,
    (t) => {
      const taper = 1 - Math.pow(t, 1.35) * 0.34;
      const bulge = Math.sin(t * Math.PI) * 0.022;
      return { rx: 0.128 * taper + bulge * 0.6, ry: 0.156 * taper + bulge };
    },
    false,
    new THREE.Vector3(1, 0, 0)
  );
  const gripMesh = new THREE.Mesh(gripGeo, mats.mattePlastic);
  gripMesh.name = `${group.name}_grip`;
  group.add(gripMesh);

  // Bottom lanyard cap
  const baseCap = new THREE.Mesh(new THREE.SphereGeometry(0.088, 18, 14), mats.mattePlastic);
  baseCap.scale.set(0.95, 0.58, 1.15);
  baseCap.position.set(0, -0.885, -0.156);
  group.add(baseCap);

  // Top thumb deck bridging grip & tracking halo ring
  const deckGeo = new THREE.CylinderGeometry(0.185, 0.145, 0.125, isMobile ? 20 : 28);
  const deck = new THREE.Mesh(deckGeo, mats.mattePlastic);
  deck.scale.set(1.06, 1, 1.24);
  deck.position.set(0, 0.085, 0.03);
  deck.rotation.x = 0.22;
  group.add(deck);

  const deckRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.175, 0.011, 10, 28),
    mats.glossyTrim
  );
  deckRim.rotation.x = Math.PI / 2 + 0.22;
  deckRim.scale.set(1.06, 1.22, 1);
  deckRim.position.set(0, 0.132, 0.038);
  group.add(deckRim);

  // Iconic oval halo tracking ring tilted cleanly upward (twist-free Z-normal!)
  const ringPivot = new THREE.Group();
  ringPivot.position.set(0, 0.16, 0.11);
  ringPivot.rotation.x = 0.44;
  ringPivot.rotation.z = s * -0.08;

  const ringPts = [];
  const ringSteps = 36;
  for (let i = 0; i <= ringSteps; i++) {
    const a = (i / ringSteps) * Math.PI * 2;
    ringPts.push(new THREE.Vector3(Math.cos(a) * 0.345, Math.sin(a) * 0.415 + 0.31, Math.sin(a) * 0.052));
  }
  const ringCurve = new THREE.CatmullRomCurve3(ringPts, true);
  const ringGeo = createSweptOvalTube(
    ringCurve,
    seg,
    rSeg,
    () => ({ rx: 0.072, ry: 0.036 }),
    true,
    new THREE.Vector3(0, 0, 1)
  );
  const ringMesh = new THREE.Mesh(ringGeo, mats.mattePlastic);
  ringMesh.name = `${group.name}_ring`;
  ringPivot.add(ringMesh);

  // Thin glossy accent band along inner edge of tracking ring
  const ringRimPts = ringPts.map(
    (p) => new THREE.Vector3(p.x * 0.905, (p.y - 0.31) * 0.905 + 0.31, p.z + 0.014)
  );
  const ringRimCurve = new THREE.CatmullRomCurve3(ringRimPts, true);
  const ringRim = new THREE.Mesh(
    new THREE.TubeGeometry(ringRimCurve, seg, 0.011, 8, true),
    mats.glossyTrim
  );
  ringPivot.add(ringRim);

  group.add(ringPivot);

  // Curved glossy index trigger under the thumb deck
  const triggerGeo = new THREE.BoxGeometry(0.115, 0.21, 0.078, 4, 10, 2);
  const tPos = triggerGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const y = tPos.getY(i);
    const z = tPos.getZ(i);
    tPos.setZ(i, z - Math.pow((y + 0.1) * 1.6, 2) * 0.085);
    tPos.setX(i, tPos.getX(i) * (0.86 + (0.12 - y) * 0.55));
  }
  triggerGeo.computeVertexNormals();
  const trigger = new THREE.Mesh(triggerGeo, mats.glossyBlack);
  trigger.position.set(0, -0.095, 0.178);
  trigger.rotation.x = 0.24;
  group.add(trigger);

  // Side squeeze grip button
  const sideBtn = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.135, 8, 16), mats.glossyBlack);
  sideBtn.scale.set(0.65, 1.0, 1.25);
  sideBtn.position.set(-s * 0.118, -0.255, 0.052);
  sideBtn.rotation.z = s * 0.12;
  sideBtn.rotation.x = 0.18;
  group.add(sideBtn);

  // Thumbstick on top deck
  const stickBase = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.028, 20), mats.deepBlack);
  stickBase.position.set(s * -0.065, 0.155, 0.085);
  stickBase.rotation.x = 0.22;
  group.add(stickBase);

  const stickStem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.082, 14), mats.anodizedSlate);
  stickStem.position.set(s * -0.065, 0.19, 0.094);
  stickStem.rotation.x = 0.22;
  group.add(stickStem);

  const stickCap = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.022, 20), mats.mattePlastic);
  stickCap.position.set(s * -0.065, 0.23, 0.104);
  stickCap.rotation.x = 0.22;
  group.add(stickCap);

  // Two face buttons with subtle legend decals
  const labels = side === 'left' ? ['X', 'Y'] : ['A', 'B'];
  [
    [s * 0.07, 0.165, 0.015, labels[0]],
    [s * 0.082, 0.148, -0.068, labels[1]],
  ].forEach(([bx, by, bz, label]) => {
    const tex = createButtonCapTexture(label);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.35,
      metalness: 0.25,
    });
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.024, 18), mat);
    btn.position.set(bx, by, bz);
    btn.rotation.x = 0.22;
    group.add(btn);
  });

  const menuBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.016, 14), mats.anodizedSlate);
  menuBtn.position.set(-s * 0.025, 0.135, -0.075);
  menuBtn.rotation.x = 0.22;
  group.add(menuBtn);

  const statusDot = new THREE.Mesh(new THREE.SphereGeometry(0.01, 10, 10), mats.controllerLed);
  statusDot.position.set(0, 0.155, -0.028);
  group.add(statusDot);

  return group;
}

function snapshotRestStates(parts) {
  Object.values(parts).forEach((obj) => {
    if (!obj) return;
    obj.userData.homePos = obj.position.clone();
    obj.userData.homeRot = obj.rotation.clone();
    obj.userData.homeScale = obj.scale.clone();
  });
}

/**
 * Build the complete procedural Bose Concept VR Headset and flanking controllers.
 * Every part is a separate, clearly named THREE.Group or THREE.Mesh.
 */
export function buildBoseHeadset({ isMobile = false, anisotropy = 4 } = {}) {
  const root = new THREE.Group();
  root.name = 'bose_vr_root';

  const hmdGroup = new THREE.Group();
  hmdGroup.name = 'headset_assembly';
  root.add(hmdGroup);

  const visorTex = createVisorFrontTexture(anisotropy);
  const grainBump = createPlasticGrainTexture([4, 4]);
  const fabric = createFabricTextures([7, 3], anisotropy);
  const fabricTight = createFabricTextures([5, 5], anisotropy);
  const cableBump = createBraidedCableTexture([26, 2]);
  const pcbTex = createPCBTextures(anisotropy);
  const displayTex = createDisplayTexture(anisotropy);
  const fresnelBump = createFresnelBumpTexture();
  const speakerGrilleTex = createSpeakerGrilleTexture();
  const glowTex = createGlowSpriteTexture('#5BCCFF', '#466FA3');
  const spillTex = createGlowSpriteTexture('#466FA3', '#253D5E');

  // Strict-palette PBR materials tuned for crisp studio readability matching the reference photo
  const mats = {
    mattePlastic: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2E353F'),
      roughness: 0.44,
      metalness: 0.18,
      bumpMap: grainBump,
      bumpScale: 0.004,
      envMapIntensity: 1.15,
    }),
    headbandPlastic: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2E353F'),
      roughness: 0.44,
      metalness: 0.18,
      bumpMap: grainBump,
      bumpScale: 0.004,
      envMapIntensity: 1.15,
    }),
    headbandSlate: new THREE.MeshStandardMaterial({
      color: new THREE.Color(PALETTE.slateHex),
      roughness: 0.30,
      metalness: 0.62,
      envMapIntensity: 1.32,
    }),
    headbandMetal: new THREE.MeshStandardMaterial({
      color: new THREE.Color(PALETTE.mutedHex),
      roughness: 0.26,
      metalness: 0.78,
      envMapIntensity: 1.4,
    }),
    headbandGloss: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#1E252E'),
      roughness: 0.14,
      metalness: 0.36,
      clearcoat: 0.95,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.45,
    }),
    matteShellDark: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#232932'),
      roughness: 0.48,
      metalness: 0.16,
      bumpMap: grainBump,
      bumpScale: 0.0045,
      envMapIntensity: 1.08,
    }),
    anodizedSlate: new THREE.MeshStandardMaterial({
      color: new THREE.Color(PALETTE.slateHex),
      roughness: 0.30,
      metalness: 0.62,
      envMapIntensity: 1.32,
    }),
    mutedMetal: new THREE.MeshStandardMaterial({
      color: new THREE.Color(PALETTE.mutedHex),
      roughness: 0.26,
      metalness: 0.78,
      envMapIntensity: 1.4,
    }),
    glossyBlack: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#161B22'),
      roughness: 0.12,
      metalness: 0.25,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.45,
    }),
    glossyTrim: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#1E252E'),
      roughness: 0.14,
      metalness: 0.36,
      clearcoat: 0.95,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.45,
    }),
    deepBlack: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#14171B'),
      roughness: 0.72,
      metalness: 0.08,
    }),
    visorFace: new THREE.MeshPhysicalMaterial({
      map: visorTex,
      roughness: 0.28,
      metalness: 0.22,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.18,
    }),
    fabricCushion: new THREE.MeshStandardMaterial({
      map: fabric.map,
      bumpMap: fabric.bumpMap,
      bumpScale: 0.015,
      color: new THREE.Color('#C4D2E2'),
      roughness: 0.92,
      metalness: 0.04,
      envMapIntensity: 0.85,
    }),
    fabricHeadband: new THREE.MeshStandardMaterial({
      map: fabricTight.map,
      bumpMap: fabricTight.bumpMap,
      bumpScale: 0.013,
      color: new THREE.Color('#C2D4E8'),
      roughness: 0.88,
      metalness: 0.05,
      envMapIntensity: 0.95,
    }),
    braidedCable: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#222831'),
      bumpMap: cableBump,
      bumpScale: 0.011,
      roughness: 0.56,
      metalness: 0.16,
      envMapIntensity: 1.0,
    }),
    ledAccent: new THREE.MeshStandardMaterial({
      color: new THREE.Color(PALETTE.ledHex),
      emissive: new THREE.Color(PALETTE.ledHex),
      emissiveIntensity: 2.35,
      roughness: 0.12,
      metalness: 0.1,
    }),
    controllerLed: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#9CDFFF'),
      emissive: new THREE.Color(PALETTE.ledHex),
      emissiveIntensity: 0.9,
      roughness: 0.2,
    }),
    cameraOptic: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#203A5C'),
      emissive: new THREE.Color(PALETTE.rimHex),
      emissiveIntensity: 0.52,
      roughness: 0.08,
      metalness: 0.65,
      clearcoat: 1.0,
    }),
    lensGlass: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#466FA3'),
      transparent: true,
      opacity: 0.45,
      roughness: 0.06,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.85,
    }),
    fresnelLens: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#3B6291'),
      bumpMap: fresnelBump,
      bumpScale: 0.028,
      transparent: true,
      opacity: 0.72,
      roughness: 0.12,
      metalness: 0.15,
      clearcoat: 0.95,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.9,
    }),
    pcbBoard: new THREE.MeshStandardMaterial({
      map: pcbTex.map,
      bumpMap: pcbTex.bumpMap,
      bumpScale: 0.015,
      emissiveMap: pcbTex.emissiveMap,
      emissive: new THREE.Color(PALETTE.rimHex),
      emissiveIntensity: 1.15,
      roughness: 0.42,
      metalness: 0.44,
    }),
    displayPanel: new THREE.MeshStandardMaterial({
      map: displayTex,
      emissiveMap: displayTex,
      emissive: new THREE.Color('#5BCCFF'),
      emissiveIntensity: 0.78,
      roughness: 0.16,
      metalness: 0.25,
    }),
    speakerGrille: new THREE.MeshStandardMaterial({
      map: speakerGrilleTex,
      roughness: 0.50,
      metalness: 0.55,
      envMapIntensity: 1.15,
    }),
  };

  // =========================================================================
  // 1. OUTER SHELL (Hollow rounded chassis + sculpted flush crown hatch)
  // =========================================================================
  const outerShell = new THREE.Group();
  outerShell.name = 'outer_shell';
  hmdGroup.add(outerShell);

  const shellShape = createRoundedRectShape(1.94, 0.96, 0.33, 0.045);
  const shellHole = new THREE.Path();
  const holeShape = createRoundedRectShape(1.66, 0.72, 0.22, 0.025);
  shellHole.setFromPoints(holeShape.getPoints(48));
  shellShape.holes.push(shellHole);

  const shellUpperGeo = new THREE.ExtrudeGeometry(shellShape, {
    depth: 0.68,
    bevelEnabled: true,
    bevelSegments: isMobile ? 3 : 6,
    steps: 2,
    bevelSize: 0.042,
    bevelThickness: 0.05,
    curveSegments: isMobile ? 22 : 38,
  });
  shellUpperGeo.translate(0, 0, -0.32);
  curveGeometryX(shellUpperGeo, 0.088);
  const shellWall = new THREE.Mesh(shellUpperGeo, mats.mattePlastic);
  shellWall.name = 'outer_shell_frame';
  outerShell.add(shellWall);

  // Smooth contoured top crown hatch (flush with rounded outer shell — zero boxy corners!)
  const crownGeo = createCurvedPanelGeometry({
    width: 1.56,
    height: 0.62,
    radius: 0.22,
    thickness: 0.065,
    segX: isMobile ? 20 : 32,
    segY: isMobile ? 10 : 16,
    curvatureX: 0.055,
    domeY: 0.032,
    bevelDepth: 0.022,
  });
  crownGeo.rotateX(-Math.PI / 2);
  const shellTopCap = new THREE.Mesh(crownGeo, mats.matteShellDark);
  shellTopCap.name = 'outer_shell_top_cap';
  shellTopCap.position.set(0, 0.505, -0.02);
  outerShell.add(shellTopCap);

  // Rear inner baffle plate
  const baffleShape = createRoundedRectShape(1.86, 0.90, 0.29, 0.03);
  const baffleGeo = new THREE.ExtrudeGeometry(baffleShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.02,
    bevelThickness: 0.02,
    curveSegments: 24,
  });
  baffleGeo.translate(0, 0, -0.36);
  curveGeometryX(baffleGeo, 0.088);
  const rearBaffle = new THREE.Mesh(baffleGeo, mats.matteShellDark);
  rearBaffle.name = 'outer_shell_rear_baffle';
  outerShell.add(rearBaffle);

  // Side sculpted hinge pivot bosses, recessed dimples & flared cheek fairings
  [-1, 1].forEach((side) => {
    const boss = new THREE.Mesh(
      new THREE.CylinderGeometry(0.102, 0.118, 0.09, 24),
      mats.anodizedSlate
    );
    boss.rotation.z = Math.PI / 2;
    boss.position.set(side * 1.00, 0.06, -0.14);
    outerShell.add(boss);

    const dimple = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.032, 0.045, 16),
      mats.deepBlack
    );
    dimple.rotation.z = Math.PI / 2;
    dimple.position.set(side * 0.995, 0.12, 0.14);
    outerShell.add(dimple);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.165, 22, 16), mats.mattePlastic);
    cheek.scale.set(0.65, 0.85, 1.35);
    cheek.position.set(side * 0.90, -0.24, 0.08);
    outerShell.add(cheek);
  });

  // Lower nose-cutout sculpted chin arch
  const chinCut = new THREE.Mesh(new THREE.SphereGeometry(0.19, 18, 14), mats.deepBlack);
  chinCut.scale.set(1.1, 0.85, 0.9);
  chinCut.position.set(0, -0.45, -0.22);
  outerShell.add(chinCut);

  // Subtle under-visor blue ambient spill matching the reference photograph
  const underGlowMat = new THREE.SpriteMaterial({
    map: spillTex,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const underGlow = new THREE.Sprite(underGlowMat);
  underGlow.name = 'under_visor_glow';
  underGlow.scale.set(1.75, 0.95, 1);
  underGlow.position.set(0, -0.60, 0.18);
  outerShell.add(underGlow);

  // =========================================================================
  // 2. FRONT VISOR (Subdivided crease-free curved glossy bezel & BOSE faceplate)
  // =========================================================================
  const frontVisor = new THREE.Group();
  frontVisor.name = 'front_visor';
  hmdGroup.add(frontVisor);

  // Smooth curved glossy piano-slate bezel frame
  const visorBezelGeo = createCurvedPanelGeometry({
    width: 1.94,
    height: 0.95,
    radius: 0.31,
    thickness: 0.092,
    segX: isMobile ? 28 : 48,
    segY: isMobile ? 14 : 24,
    curvatureX: 0.088,
    domeY: 0.015,
    bevelDepth: 0.032,
    centerZ: 0.435,
  });
  const visorBezel = new THREE.Mesh(visorBezelGeo, mats.glossyBlack);
  visorBezel.name = 'front_visor_bezel';
  frontVisor.add(visorBezel);

  // Smooth curved satin-matte faceplate (zero diagonal shading artifacts!)
  const faceGeo = createCurvedPanelGeometry({
    width: 1.84,
    height: 0.65,
    radius: 0.25,
    thickness: 0.038,
    segX: isMobile ? 28 : 48,
    segY: isMobile ? 14 : 24,
    curvatureX: 0.088,
    domeY: 0.014,
    bevelDepth: 0.016,
    centerY: 0.135,
    centerZ: 0.492,
  });
  const visorFace = new THREE.Mesh(faceGeo, mats.visorFace);
  visorFace.name = 'front_visor_faceplate';
  frontVisor.add(visorFace);

  // Crisp slim slate-metal hairline perimeter accent between bezel & satin plate
  const trimShape = createRoundedRectShape(1.86, 0.665, 0.255, 0.04);
  const trimPts = trimShape.getPoints(56).map((p) => {
    const x = p.x;
    const y = p.y + 0.135;
    const z = 0.506 - x * x * 0.088;
    return new THREE.Vector3(x, y, z);
  });
  const trimCurve = new THREE.CatmullRomCurve3(trimPts, true);
  const visorTrim = new THREE.Mesh(
    new THREE.TubeGeometry(trimCurve, isMobile ? 48 : 72, 0.0085, 6, true),
    mats.mutedMetal
  );
  visorTrim.name = 'front_visor_trim';
  frontVisor.add(visorTrim);

  // =========================================================================
  // 3. STATUS LED BAR (#5BCCFF recessed pill on chin bezel + soft glow)
  // =========================================================================
  const ledBar = new THREE.Group();
  ledBar.name = 'led_bar';
  hmdGroup.add(ledBar);

  const ledRecess = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.023, 0.132, 6, 14),
    mats.deepBlack
  );
  ledRecess.rotation.z = Math.PI / 2;
  ledRecess.position.set(0, -0.252, 0.492);
  ledBar.add(ledRecess);

  const ledCore = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.013, 0.105, 6, 14),
    mats.ledAccent
  );
  ledCore.rotation.z = Math.PI / 2;
  ledCore.position.set(0, -0.252, 0.506);
  ledCore.name = 'led_emitter';
  ledBar.add(ledCore);

  const ledGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const ledGlow = new THREE.Sprite(ledGlowMat);
  ledGlow.scale.set(0.46, 0.22, 1);
  ledGlow.position.set(0, -0.252, 0.526);
  ledBar.add(ledGlow);

  // =========================================================================
  // 4. TRACKING CAMERAS (5 distinct named optical modules)
  // =========================================================================
  const camerasGroup = new THREE.Group();
  camerasGroup.name = 'cameras';
  hmdGroup.add(camerasGroup);

  const camConfigs = [
    { name: 'cam_front_left', pos: [-0.62, -0.352, 0.455], rot: [0.08, -0.14, 0], scale: 1.0, flared: false },
    { name: 'cam_front_right', pos: [0.62, -0.352, 0.455], rot: [0.08, 0.14, 0], scale: 1.0, flared: false },
    { name: 'cam_side_left', pos: [-0.94, -0.24, 0.145], rot: [0.06, -1.08, 0], scale: 1.12, flared: true },
    { name: 'cam_side_right', pos: [0.94, -0.24, 0.145], rot: [0.06, 1.08, 0], scale: 1.12, flared: true },
    { name: 'cam_top', pos: [0, 0.495, 0.19], rot: [-1.18, 0, 0], scale: 0.92, flared: false },
  ];

  const trackingRings = [];
  camConfigs.forEach((cfg) => {
    const cam = createCameraModule(cfg.name, mats, { scale: cfg.scale, flared: cfg.flared });
    cam.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    cam.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);
    cam.userData.homePos = cam.position.clone();

    const trMat = new THREE.MeshBasicMaterial({
      color: PALETTE.led,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const tr = new THREE.Mesh(new THREE.RingGeometry(0.11, 0.128, 32), trMat);
    tr.position.z = 0.088;
    cam.add(tr);
    trackingRings.push(tr);

    camerasGroup.add(cam);
  });

  // =========================================================================
  // 5. CIRCUIT BOARD (Concept internal PCB assembly)
  // =========================================================================
  const circuitBoard = new THREE.Group();
  circuitBoard.name = 'circuit_board';
  hmdGroup.add(circuitBoard);

  const pcbShape = createRoundedRectShape(1.56, 0.66, 0.14, 0.02);
  const pcbGeo = new THREE.ExtrudeGeometry(pcbShape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.01,
    bevelThickness: 0.01,
    curveSegments: 16,
  });
  applyPlanarXYUVs(pcbGeo, 1.56, 0.66);
  pcbGeo.translate(0, 0, 0.18);
  const pcbPlate = new THREE.Mesh(pcbGeo, mats.pcbBoard);
  pcbPlate.name = 'pcb_substrate';
  circuitBoard.add(pcbPlate);

  const heatSpreader = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.048), mats.anodizedSlate);
  heatSpreader.position.set(0, 0.0, 0.242);
  circuitBoard.add(heatSpreader);

  for (let i = -3; i <= 3; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.012, 0.014), mats.mutedMetal);
    rib.position.set(0, i * 0.032, 0.27);
    circuitBoard.add(rib);
  }

  [
    [-0.5, 0.14],
    [-0.5, -0.14],
    [0.5, 0.14],
    [0.5, -0.14],
  ].forEach(([ix, iy]) => {
    const chip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.032), mats.deepBlack);
    chip.position.set(ix, iy, 0.232);
    circuitBoard.add(chip);
  });

  for (let i = 0; i < 6; i++) {
    const x = -0.32 + i * 0.128;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.042, 12), mats.mutedMetal);
    cap.rotation.x = Math.PI / 2;
    cap.position.set(x, -0.225, 0.232);
    circuitBoard.add(cap);
  }

  [-0.34, 0.34].forEach((cx) => {
    const conn = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.036), mats.glossyTrim);
    conn.position.set(cx, 0.23, 0.232);
    circuitBoard.add(conn);
  });

  // =========================================================================
  // 6. DUAL DISPLAYS (Concept micro-display panels in slate frames)
  // =========================================================================
  const displaysGroup = new THREE.Group();
  displaysGroup.name = 'displays';
  hmdGroup.add(displaysGroup);

  const dispBridge = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.032), mats.anodizedSlate);
  dispBridge.position.set(0, 0, 0.04);
  displaysGroup.add(dispBridge);

  [-1, 1].forEach((side) => {
    const dGroup = new THREE.Group();
    dGroup.name = side < 0 ? 'display_left' : 'display_right';
    dGroup.position.set(side * 0.34, 0, 0.04);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 0.042), mats.anodizedSlate);
    dGroup.add(frame);

    const screenFront = new THREE.Mesh(new THREE.PlaneGeometry(0.49, 0.41), mats.displayPanel);
    screenFront.position.z = 0.023;
    dGroup.add(screenFront);

    const screenBack = new THREE.Mesh(new THREE.PlaneGeometry(0.49, 0.41), mats.displayPanel);
    screenBack.rotation.y = Math.PI;
    screenBack.position.z = -0.023;
    dGroup.add(screenBack);

    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.008), mats.mutedMetal);
    ribbon.position.set(0, 0.27, 0.0);
    dGroup.add(ribbon);

    displaysGroup.add(dGroup);
  });

  // =========================================================================
  // 7. FRESNEL LENSES (Dual optical barrels + IPD slider bridge)
  // =========================================================================
  const lensesGroup = new THREE.Group();
  lensesGroup.name = 'lenses';
  hmdGroup.add(lensesGroup);

  const ipdRail = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.048, 0.042), mats.anodizedSlate);
  ipdRail.position.set(0, 0.14, -0.26);
  lensesGroup.add(ipdRail);

  [-1, 1].forEach((side) => {
    const lGroup = new THREE.Group();
    lGroup.name = side < 0 ? 'lens_left' : 'lens_right';
    lGroup.position.set(side * 0.34, 0, -0.26);

    const barrelMat = mats.matteShellDark.clone();
    barrelMat.side = THREE.DoubleSide;
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.245, 0.225, 0.12, isMobile ? 24 : 36, 1, true),
      barrelMat
    );
    barrel.rotation.x = Math.PI / 2;
    lGroup.add(barrel);

    const trimRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.232, 0.016, 12, isMobile ? 24 : 36),
      mats.mutedMetal
    );
    trimRing.position.z = -0.058;
    lGroup.add(trimRing);

    const optic = new THREE.Mesh(new THREE.CircleGeometry(0.224, isMobile ? 24 : 36), mats.fresnelLens);
    optic.position.z = -0.048;
    optic.rotation.y = Math.PI;
    lGroup.add(optic);

    const opticFront = new THREE.Mesh(new THREE.CircleGeometry(0.224, isMobile ? 24 : 36), mats.fresnelLens);
    opticFront.position.z = 0.048;
    lGroup.add(opticFront);

    lensesGroup.add(lGroup);
  });

  // =========================================================================
  // 8. FACE CUSHION (Contoured acoustic-fabric horseshoe interface)
  // =========================================================================
  const faceCushion = new THREE.Group();
  faceCushion.name = 'face_cushion';
  hmdGroup.add(faceCushion);

  const cPts = [];
  const cSteps = 44;
  for (let i = 0; i <= cSteps; i++) {
    const a = (i / cSteps) * Math.PI * 2;
    let x = Math.cos(a) * 0.84;
    let y = Math.sin(a) * 0.405;
    x = Math.sign(x) * Math.pow(Math.abs(x / 0.84), 0.78) * 0.84;
    y = Math.sign(y) * Math.pow(Math.abs(y / 0.405), 0.82) * 0.405;
    const noseBump = Math.exp(-Math.pow(x / 0.22, 2)) * (y < 0 ? 0.14 : 0);
    y += noseBump;
    const z = -0.50 - x * x * 0.11;
    cPts.push(new THREE.Vector3(x, y, z));
  }
  const cushionCurve = new THREE.CatmullRomCurve3(cPts, true);

  const flangeGeo = createSweptOvalTube(
    cushionCurve,
    isMobile ? 36 : 56,
    12,
    () => ({ rx: 0.055, ry: 0.095 }),
    true,
    new THREE.Vector3(0, 0, 1)
  );
  const flange = new THREE.Mesh(flangeGeo, mats.matteShellDark);
  flange.position.z = 0.075;
  flange.name = 'face_interface_frame';
  faceCushion.add(flange);

  const foamGeo = createSweptOvalTube(
    cushionCurve,
    isMobile ? 36 : 56,
    isMobile ? 12 : 16,
    (t) => {
      const a = t * Math.PI * 2;
      const bottomThin = Math.sin(a) < -0.5 ? 0.82 : 1.0;
      return { rx: 0.098 * bottomThin, ry: 0.118 * bottomThin };
    },
    true,
    new THREE.Vector3(0, 0, 1)
  );
  const foam = new THREE.Mesh(foamGeo, mats.fabricCushion);
  foam.name = 'face_cushion_foam';
  faceCushion.add(foam);

  const noseMat = mats.deepBlack.clone();
  noseMat.side = THREE.DoubleSide;
  const noseBaffle = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.14, 16, 1, true), noseMat);
  noseBaffle.scale.set(1.2, 0.45, 0.8);
  noseBaffle.position.set(0, -0.34, -0.45);
  noseBaffle.rotation.x = Math.PI * 0.52;
  faceCushion.add(noseBaffle);

  // =========================================================================
  // 9. HALO HEADBAND & INTEGRATED SPATIAL SPEAKERS (twist-free smooth arcs!)
  // =========================================================================
  const headband = new THREE.Group();
  headband.name = 'headband';
  hmdGroup.add(headband);

  // Smooth sweeping brow halo arch (parallel-transported with vertical refUp)
  const browCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.98, 0.05, -0.16),
    new THREE.Vector3(-1.02, 0.24, -0.48),
    new THREE.Vector3(-0.88, 0.56, -0.74),
    new THREE.Vector3(-0.52, 0.80, -0.60),
    new THREE.Vector3(0.0, 0.88, -0.48),
    new THREE.Vector3(0.52, 0.80, -0.60),
    new THREE.Vector3(0.88, 0.56, -0.74),
    new THREE.Vector3(1.02, 0.24, -0.48),
    new THREE.Vector3(0.98, 0.05, -0.16),
  ]);
  const browGeo = createSweptOvalTube(
    browCurve,
    isMobile ? 42 : 72,
    16,
    (t) => {
      const centerFactor = Math.sin(t * Math.PI);
      return {
        rx: 0.165 + centerFactor * 0.125,
        ry: 0.068 + centerFactor * 0.036,
      };
    },
    false,
    new THREE.Vector3(0, 0, -1)
  );
  const browArch = new THREE.Mesh(browGeo, mats.headbandPlastic);
  browArch.name = 'headband_brow_arch';
  headband.add(browArch);

  // Forehead inner woven slate-blue cushion pad
  const browPadCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.56, 0.72, -0.58),
    new THREE.Vector3(-0.28, 0.79, -0.47),
    new THREE.Vector3(0.0, 0.81, -0.44),
    new THREE.Vector3(0.28, 0.79, -0.47),
    new THREE.Vector3(0.56, 0.72, -0.58),
  ]);
  const browPad = new THREE.Mesh(
    createSweptOvalTube(
      browPadCurve,
      28,
      12,
      (t) => ({
        rx: 0.16 + Math.sin(t * Math.PI) * 0.05,
        ry: 0.058,
      }),
      false,
      new THREE.Vector3(0, 0, -1)
    ),
    mats.fabricHeadband
  );
  browPad.name = 'headband_brow_pad';
  headband.add(browPad);

  // Lower rear occipital cradle loop (twist-free!)
  const rearCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.98, 0.04, -0.18),
    new THREE.Vector3(-1.02, -0.02, -0.78),
    new THREE.Vector3(-0.92, -0.14, -1.42),
    new THREE.Vector3(-0.58, -0.32, -1.84),
    new THREE.Vector3(0.0, -0.40, -1.98),
    new THREE.Vector3(0.58, -0.32, -1.84),
    new THREE.Vector3(0.92, -0.14, -1.42),
    new THREE.Vector3(1.02, -0.02, -0.78),
    new THREE.Vector3(0.98, 0.04, -0.18),
  ]);
  const rearGeo = createSweptOvalTube(
    rearCurve,
    isMobile ? 42 : 72,
    16,
    (t) => {
      const center = Math.sin(t * Math.PI);
      return {
        rx: 0.145 + center * 0.145,
        ry: 0.058 + center * 0.032,
      };
    },
    false,
    new THREE.Vector3(0, 1, 0)
  );
  const rearLoop = new THREE.Mesh(rearGeo, mats.headbandPlastic);
  rearLoop.name = 'headband_rear_loop';
  headband.add(rearLoop);

  // Inner blue-slate woven rear occipital cushion
  const rearPadCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.74, -0.21, -1.56),
    new THREE.Vector3(-0.42, -0.33, -1.79),
    new THREE.Vector3(0.0, -0.38, -1.88),
    new THREE.Vector3(0.42, -0.33, -1.79),
    new THREE.Vector3(0.74, -0.21, -1.56),
  ]);
  const rearPad = new THREE.Mesh(
    createSweptOvalTube(
      rearPadCurve,
      32,
      14,
      (t) => ({
        rx: 0.185 + Math.sin(t * Math.PI) * 0.09,
        ry: 0.075,
      }),
      false,
      new THREE.Vector3(0, 1, 0)
    ),
    mats.fabricHeadband
  );
  rearPad.name = 'headband_rear_pad';
  headband.add(rearPad);

  // Rear tension adjustment dial centered on back hub
  const rearDialBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.145, 0.165, 0.065, 28),
    mats.headbandSlate
  );
  rearDialBase.rotation.x = Math.PI / 2 - 0.14;
  rearDialBase.position.set(0, -0.41, -2.06);
  headband.add(rearDialBase);

  const rearDial = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.118, 0.075, 24), mats.headbandGloss);
  rearDial.rotation.x = Math.PI / 2 - 0.14;
  rearDial.position.set(0, -0.415, -2.11);
  headband.add(rearDial);

  const rearDialAccent = new THREE.Mesh(
    new THREE.TorusGeometry(0.078, 0.008, 10, 28),
    mats.headbandMetal
  );
  rearDialAccent.rotation.x = -0.14;
  rearDialAccent.position.set(0, -0.42, -2.148);
  headband.add(rearDialAccent);

  // Top fabric stabilizer strap arching smoothly from brow to rear hub
  const topStrapCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.87, -0.54),
    new THREE.Vector3(0, 0.96, -1.04),
    new THREE.Vector3(0, 0.62, -1.56),
    new THREE.Vector3(0, -0.20, -1.92),
  ]);
  const topStrapGeo = createSweptOvalTube(
    topStrapCurve,
    28,
    10,
    () => ({ rx: 0.115, ry: 0.016 }),
    false,
    new THREE.Vector3(1, 0, 0)
  );
  const topStrap = new THREE.Mesh(topStrapGeo, mats.fabricHeadband);
  topStrap.name = 'headband_top_strap';
  headband.add(topStrap);

  // Side accent slider trim rails
  [-1, 1].forEach((side) => {
    const sliderCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 1.04, 0.08, -0.35),
      new THREE.Vector3(side * 1.08, 0.0, -0.78),
      new THREE.Vector3(side * 1.02, -0.10, -1.24),
    ]);
    const slider = new THREE.Mesh(
      new THREE.TubeGeometry(sliderCurve, 18, 0.022, 8, false),
      mats.headbandSlate
    );
    headband.add(slider);
  });

  // Integrated Spatial Audio Speaker Pods (left & right halo arms) + Sound Wave Rings!
  const soundWaveGroups = [];
  [-1, 1].forEach((side) => {
    const sGroup = new THREE.Group();
    sGroup.name = side < 0 ? 'speaker_left' : 'speaker_right';
    sGroup.position.set(side * 1.02, -0.15, -0.96);

    const pod = new THREE.Mesh(new THREE.CapsuleGeometry(0.086, 0.36, 8, 18), mats.headbandSlate);
    pod.rotation.x = Math.PI / 2 - 0.14;
    pod.scale.set(0.65, 1.0, 1.12);
    sGroup.add(pod);

    const grille = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.105), mats.speakerGrille);
    grille.position.set(-side * 0.056, -0.02, 0);
    grille.rotation.y = (side * -Math.PI) / 2;
    grille.rotation.order = 'YXZ';
    sGroup.add(grille);

    const trimRing = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.32, 6, 16), mats.headbandMetal);
    trimRing.rotation.x = Math.PI / 2 - 0.14;
    trimRing.scale.set(0.18, 1.0, 1.0);
    trimRing.position.set(-side * 0.052, -0.02, 0);
    sGroup.add(trimRing);

    const waveGroup = new THREE.Group();
    waveGroup.name = side < 0 ? 'sound_waves_left' : 'sound_waves_right';
    waveGroup.position.set(side * 0.08, -0.03, 0);
    waveGroup.rotation.y = Math.PI / 2;

    const rings = [];
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? PALETTE.led : PALETTE.rim,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.182, 48), mat);
      ring.userData.phase = i / 4;
      waveGroup.add(ring);
      rings.push(ring);
    }
    sGroup.add(waveGroup);
    soundWaveGroups.push({ group: waveGroup, rings, side });

    headband.add(sGroup);
  });

  // =========================================================================
  // 10. BRAIDED TETHER CABLE (+X side matching reference image!)
  // =========================================================================
  const cableGroup = new THREE.Group();
  cableGroup.name = 'cable';
  hmdGroup.add(cableGroup);

  const portPlug = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.14, 16), mats.glossyTrim);
  portPlug.rotation.z = Math.PI / 2;
  portPlug.position.set(0.99, 0.24, -0.22);
  cableGroup.add(portPlug);

  const clip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.16), mats.anodizedSlate);
  clip.position.set(1.07, 0.04, -0.96);
  clip.rotation.y = -0.22;
  cableGroup.add(clip);

  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.01, 0.24, -0.22),
    new THREE.Vector3(1.12, 0.23, -0.45),
    new THREE.Vector3(1.14, 0.14, -0.78),
    new THREE.Vector3(1.10, 0.04, -1.00),
    new THREE.Vector3(1.15, -0.28, -1.16),
    new THREE.Vector3(1.16, -0.92, -1.22),
    new THREE.Vector3(1.04, -1.68, -1.12),
    new THREE.Vector3(0.76, -2.55, -0.96),
    new THREE.Vector3(0.45, -3.50, -0.82),
  ]);
  const cableGeo = new THREE.TubeGeometry(cableCurve, isMobile ? 38 : 64, 0.031, isMobile ? 8 : 12, false);
  const cableMesh = new THREE.Mesh(cableGeo, mats.braidedCable);
  cableMesh.name = 'cable_tether_mesh';
  cableGroup.add(cableMesh);

  // =========================================================================
  // 11. FLANKING RING CONTROLLERS (balanced inside hero frame!)
  // =========================================================================
  const controllerLeft = createController('left', mats, isMobile);
  controllerLeft.position.set(-2.05, -0.46, 0.45);
  controllerLeft.rotation.set(-0.22, 0.72, -0.52);
  root.add(controllerLeft);

  const controllerRight = createController('right', mats, isMobile);
  controllerRight.position.set(2.18, -0.52, 0.26);
  controllerRight.rotation.set(-0.18, -0.56, 0.18);
  root.add(controllerRight);

  const parts = {
    front_visor: frontVisor,
    led_bar: ledBar,
    cameras: camerasGroup,
    outer_shell: outerShell,
    outer_shell_top_cap: shellTopCap,
    circuit_board: circuitBoard,
    displays: displaysGroup,
    lenses: lensesGroup,
    face_cushion: faceCushion,
    headband: headband,
    cable: cableGroup,
    controller_left: controllerLeft,
    controller_right: controllerRight,
  };

  snapshotRestStates(parts);

  const partMaterialSets = {};
  Object.entries(parts).forEach(([key, obj]) => {
    if (!obj || key === 'outer_shell_top_cap') return;
    const matSet = new Set();
    obj.traverse((child) => {
      if (child.isMesh && child.material && !child.name.includes('glow')) {
        matSet.add(child.material);
      }
    });
    partMaterialSets[key] = Array.from(matSet);
  });

  const dispose = () => {
    root.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    [
      visorTex,
      grainBump,
      fabric.map,
      fabric.bumpMap,
      fabricTight.map,
      fabricTight.bumpMap,
      cableBump,
      pcbTex.map,
      pcbTex.bumpMap,
      pcbTex.emissiveMap,
      displayTex,
      fresnelBump,
      speakerGrilleTex,
      glowTex,
      spillTex,
    ].forEach((t) => t && t.dispose());
  };

  return {
    root,
    hmdGroup,
    parts,
    mats,
    ledCore,
    ledGlow,
    underGlow,
    trackingRings,
    soundWaveGroups,
    partMaterialSets,
    dispose,
  };
}
