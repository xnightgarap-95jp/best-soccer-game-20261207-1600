// A tiny seeded RNG (mulberry32) so staged screenshots and the crowd layout
// are identical on every load. Gameplay itself uses Math.random; only the
// deterministic scenes go through here.

// One mulberry32 stream from an integer seed.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pick an integer in [min, max] from a stream.
export function intFrom(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

// Pick one element of an array from a stream.
export function pickFrom(rng, list) {
  return list[Math.floor(rng() * list.length)];
}
