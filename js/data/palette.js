// Colour-blind-safe palette of 8 (Okabe-Ito based) plus a shape per seat, so colour is never the only cue (6.8).
export const COLORS = Object.freeze(['#E69F00', '#56B4E9', '#009E73', '#F0E442', '#0072B2', '#D55E00', '#CC79A7', '#BBBBBB']);
export const SHAPES = Object.freeze(['circle', 'square', 'triangle', 'diamond', 'star', 'hexagon', 'cross', 'pentagon']);

// Per-seat look for the 8 recolored avatars: outfit = seat colour (darkened), plus skin, hair colour and hair style.
export const SKINS = Object.freeze(['#f1c9a5', '#e0ac80', '#c68642', '#8d5524', '#f6d7b8', '#b9835a', '#a1664a', '#6f4a32']);
export const HAIRS = Object.freeze(['#2b1b12', '#6b3f1d', '#c8a45a', '#1a1a1a', '#8b2e1d', '#d9d4c7', '#4a2c4a', '#3a3a52']);
export const HAIR_STYLES = Object.freeze(['short', 'long', 'bun', 'short', 'long', 'bun', 'short', 'long']);
export const ACCENT = '#efe6d2'; // collar, tie, cuffs
