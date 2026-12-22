// Lifetime distance driven. Saved in small batches, never every frame. (STEP M11, whole file)
import { loadTotal, saveTotal } from './save.js';

let total = loadTotal();   // metres, restored from the last visit
let dirty = false;         // is there anything new to save?

export const journey = { get total() { return total; } };

export function addDistance(metres) {
  if (!(metres > 0)) return;   // ignores 0, negatives and NaN
  total += metres;
  dirty = true;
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