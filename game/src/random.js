// A small seeded random generator (splitmix32) plus smooth value noise for terrain:
// the same seed gives the same world, which is what makes the screenshot scenes
// repeatable and the missions fair.
export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x9e3779b9) | 0;
    let t = Math.imul(a ^ (a >>> 16), 0x21f0aaad);
    t = Math.imul(t ^ (t >>> 15), 0x735a2d97);
    return ((t ^ (t >>> 15)) >>> 0) / 4294967296;
  };
}

/** Smoothstep between 0 and 1, for easing noise and fades. */
export function smooth(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

/** Linear interpolation. */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * One-dimensional value noise over a seeded lattice: hash the lattice points,
 * smooth-interpolate between them. `scale` is the lattice spacing in feet.
 */
export function makeNoise(seed) {
  const rand = createRandom(seed);
  const lattice = new Float64Array(512);
  for (let i = 0; i < lattice.length; i += 1) lattice[i] = rand() * 2 - 1;
  function hash(n) {
    return lattice[((n % 512) + 512) % 512];
  }
  return function noise(x, scale) {
    const p = x / scale;
    const i = Math.floor(p);
    const f = p - i;
    return lerp(hash(i), hash(i + 1), smooth(f));
  };
}

/** Two-dimensional value noise, for hills and valleys. */
export function makeNoise2D(seed) {
  const rand = createRandom(seed);
  const size = 64;
  const lattice = new Float64Array(size * size);
  for (let i = 0; i < lattice.length; i += 1) lattice[i] = rand() * 2 - 1;
  function hash(ix, iz) {
    const x = ((ix % size) + size) % size;
    const z = ((iz % size) + size) % size;
    return lattice[z * size + x];
  }
  return function noise(x, z, scale) {
    const px = x / scale;
    const pz = z / scale;
    const ix = Math.floor(px);
    const iz = Math.floor(pz);
    const fx = smooth(px - ix);
    const fz = smooth(pz - iz);
    const a = lerp(hash(ix, iz), hash(ix + 1, iz), fx);
    const b = lerp(hash(ix, iz + 1), hash(ix + 1, iz + 1), fx);
    return lerp(a, b, fz);
  };
}
