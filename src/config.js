/**
 * Strict color palette & configuration for the Bose Concept VR Headset study.
 * Only these hex colors and their shades are used across WebGL and UI.
 */
export const PALETTE = {
  bg: 0x1c1e20,
  bgHex: '#1C1E20',
  shadow: 0x15171b,
  shadowHex: '#15171B',
  panel: 0x252c35,
  panelHex: '#252C35',
  slate: 0x354251,
  slateHex: '#354251',
  muted: 0x586b82,
  mutedHex: '#586B82',
  rim: 0x466fa3,
  rimHex: '#466FA3',
  led: 0x5bccff,
  ledHex: '#5BCCFF',
  textPrimary: 0xe8edf2,
  textPrimaryHex: '#E8EDF2',
  textSecondary: 0x9aa8b8,
  textSecondaryHex: '#9AA8B8',
};

/**
 * Optional drop-in GLB path.
 * If you place a GLB file in /public/model.glb and set this to './model.glb',
 * the loader will use your supplied model instead of the procedural assembly.
 * Leave as null to use the procedural Three.js headset with zero 404 requests.
 */
export const CUSTOM_GLB_URL = null;

/**
 * Label definitions for Stage 5 (full axial exploded view).
 * Each entry binds to a named mesh/group inside the headset.
 */
export const EXPLODED_LABELS = [
  {
    id: 'led_bar',
    label: 'Status LED',
    sub: 'Recessed accent bar',
    side: 'bottom',
    offsetY: 82,
    offsetX: -12,
  },
  {
    id: 'front_visor',
    label: 'Front Visor',
    sub: 'Gloss-bevel fascia & Bose mark',
    side: 'top',
    offsetY: -78,
    offsetX: -8,
  },
  {
    id: 'cameras',
    label: 'Tracking Cameras',
    sub: 'Five optical modules',
    side: 'top',
    offsetY: -126,
    offsetX: 6,
  },
  {
    id: 'circuit_board',
    label: 'Circuit Board',
    sub: 'Concept internal PCB',
    side: 'top',
    offsetY: -82,
    offsetX: 6,
  },
  {
    id: 'displays',
    label: 'Dual Displays',
    sub: 'Concept micro-display panels',
    side: 'bottom',
    offsetY: 112,
    offsetX: -6,
  },
  {
    id: 'outer_shell',
    label: 'Outer Shell',
    sub: 'Matte structural chassis',
    side: 'bottom',
    offsetY: 78,
    offsetX: 0,
  },
  {
    id: 'lenses',
    label: 'Fresnel Lenses',
    sub: 'Dual optical barrels',
    side: 'top',
    offsetY: -118,
    offsetX: 12,
  },
  {
    id: 'face_cushion',
    label: 'Face Cushion',
    sub: 'Woven acoustic interface',
    side: 'bottom',
    offsetY: 102,
    offsetX: 12,
  },
  {
    id: 'headband',
    label: 'Halo Headband',
    sub: 'Integrated spatial speakers',
    side: 'top',
    offsetY: -62,
    offsetX: 14,
  },
  {
    id: 'cable',
    label: 'Tether Cable',
    sub: 'Braided routed lead',
    side: 'bottom',
    offsetY: -22,
    offsetX: -28,
    anchorYBias: 0.25,
  },
];

export const STAGE_COUNT = 8;
