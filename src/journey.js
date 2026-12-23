// Lifetime distance driven. Saved in small batches, never every frame. (STEP M11, whole file)
import { loadTotal, saveTotal } from './save.js';
import { PAINTS } from './paints.js';   // STEP M13 NEW

let total = loadTotal();   // metres, restored from the last visit
let dirty = false;         // is there anything new to save?

export const journey = { get total() { return total; } };

// STEP M12 NEW: "2.1 km" or "1.3 mi", matching the speed unit setting ('kmh' or 'mph')
export function formatDistance(metres, unit) {
  const miles = unit === 'mph';
  return `${(Math.max(0, metres) / (miles ? 1609.34 : 1000)).toFixed(1)} ${miles ? 'mi' : 'km'}`;
}

// STEP M13 NEW: other modules can ask to be told when a paint unlocks
const unlockListeners = [];
export function onUnlock(callback) { unlockListeners.push(callback); }

export function addDistance(metres) {
  if (!(metres > 0)) return;   // ignores 0, negatives and NaN
  const before = total;
  total += metres;
  dirty = true;
  // A paint unlocks the moment the total passes its threshold (only while playing, never at load)
  for (const paint of PAINTS) {
    if (paint.unlockAt > before && paint.unlockAt <= total) unlockListeners.forEach((cb) => cb(paint));
  }
}

function save() {
  if (!dirty) return;
  dirty = false;
  saveTotal(total);
}
setInterval(save, 5000);                               // every 5 seconds
window.addEventListener('pagehide', save);             // tab closing
document.addEventListener('visibilitychange', () => {  // phones: switching apps is the reliable signal
  if (document.hidden) save();
});