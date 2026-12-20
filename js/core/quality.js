// Phase 13: quality tiers (spec 7.4) and the FPS probe that picks one. Pure data and a small state machine: no three.js, no DOM.
export const TIER_NAMES = Object.freeze(['low', 'med', 'high']);
export const TIERS = Object.freeze({
  low: Object.freeze({ pixelRatio: 1, shadows: false, shadowSize: 512, shadowType: 'basic', bloom: false, dust: 40, wisps: 3 }),
  med: Object.freeze({ pixelRatio: 1.5, shadows: true, shadowSize: 1024, shadowType: 'pcf', bloom: false, dust: 120, wisps: 6 }),
  high: Object.freeze({ pixelRatio: 2, shadows: true, shadowSize: 2048, shadowType: 'soft', bloom: true, dust: 260, wisps: 8 }),
});
// warmup frames are skipped (shader compile, texture upload); a frame slower than maxDt is a hitch; fps limits decide the tier
export const PROBE = Object.freeze({ warmup: 20, sample: 90, maxDt: 0.25, maxHitches: 4, upFps: 56, downFps: 40, highOkFps: 50 });

export const isTier = (t) => TIER_NAMES.includes(t);
export const pixelRatioFor = (tier, dpr) => Math.max(0.5, Math.min(Number.isFinite(dpr) && dpr > 0 ? dpr : 1, TIERS[tier].pixelRatio));
// the URL override (?quality=) beats the saved setting; "auto" (or anything unknown) takes the probe result, med until there is one
export function effectiveTier(setting, probeTier, urlTier) {
  if (isTier(urlTier)) return urlTier;
  if (isTier(setting)) return setting;
  return isTier(probeTier) ? probeTier : 'med';
}
// frames per second from frame times in seconds, ignoring the slowest 10% (one-off hitches)
export function trimmedFps(dts) {
  if (!dts.length) return 0;
  const keep = [...dts].sort((a, b) => a - b).slice(0, Math.max(1, Math.floor(dts.length * 0.9)));
  const mean = keep.reduce((a, b) => a + b, 0) / keep.length;
  return mean > 0 ? 1 / mean : 0;
}

// Starts on med. Fast enough -> tries high; high too slow -> back to med; med too slow -> low. frame(dt) returns null or { tier, done, fps }.
export function createProbe({ start = 'med', cfg = PROBE } = {}) {
  let tier = isTier(start) ? start : 'med';
  let frames = 0;
  let hitches = 0;
  let samples = [];
  let finished = false;
  const end = (fps) => { finished = true; return { tier, done: true, fps }; };
  return {
    get tier() { return tier; },
    get done() { return finished; },
    frame(dt) {
      if (finished || !(dt > 0)) return null;
      if (dt > cfg.maxDt) { // tab switch or a long stall: measure again; a device that always stalls is a low device
        frames = 0; samples = [];
        if (++hitches >= cfg.maxHitches) { tier = 'low'; return end(0); }
        return null;
      }
      if (++frames <= cfg.warmup) return null;
      samples.push(dt);
      if (samples.length < cfg.sample) return null;
      const fps = trimmedFps(samples);
      frames = 0; samples = []; hitches = 0;
      if (tier === 'high') { if (fps < cfg.highOkFps) tier = 'med'; return end(fps); }
      if (tier === 'low') return end(fps);
      if (fps < cfg.downFps) { tier = 'low'; return end(fps); }
      if (fps >= cfg.upFps) { tier = 'high'; return { tier, done: false, fps }; }
      return end(fps);
    },
  };
}
