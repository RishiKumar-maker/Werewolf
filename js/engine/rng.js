// Seeded RNG (mulberry32) with shuffle and weighted pick. The engine never calls Math.random.
export function createRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n) => Math.floor(next() * n);
  const pick = (arr) => arr[int(arr.length)];
  const chance = (p) => next() < p;
  const shuffle = (arr) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = int(i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };
  const weighted = (entries) => { // entries: [[key, weight], ...]
    const total = entries.reduce((s, e) => s + e[1], 0);
    let r = next() * total;
    for (const [key, w] of entries) {
      if (r < w) return key;
      r -= w;
    }
    return entries.filter((e) => e[1] > 0).pop()[0];
  };
  return { next, int, pick, chance, shuffle, weighted };
}

export const randomSeed = () => (Math.random() * 4294967296) >>> 0;
