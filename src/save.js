const KEY = 'roadgame.garage';
const BIOME_KEY = 'roadgame.biome';   // STEP B3 NEW

export function loadGarage(defaults) {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...defaults, ...JSON.parse(raw) } : { ...defaults };
  } catch {
    return { ...defaults };   // storage blocked or data corrupt: use defaults
  }
}

export function saveGarage(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // storage blocked or full: the game still works, it just won't remember
  }
}

// STEP B3 NEW: returns the saved biome name, but only if it is one we know
export function loadBiome(fallback, allowed) {
  try {
    const name = localStorage.getItem(BIOME_KEY);
    return allowed.includes(name) ? name : fallback;
  } catch {
    return fallback;
  }
}

// STEP B3 NEW
export function saveBiome(name) {
  try {
    localStorage.setItem(BIOME_KEY, name);
  } catch {
    // storage blocked or full: ignore
  }
}