const KEY = 'roadgame.garage';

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