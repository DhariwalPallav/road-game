// Paint colours for the garage. unlockAt = lifetime metres driven; 0 = free from the start.
// To add a paint, add one line. (STEP M12, whole file)
export const PAINTS = [
  { name: 'Red',           color: '#d94f3d', unlockAt: 0 },
  { name: 'White',         color: '#e8ecf1', unlockAt: 0 },
  { name: 'Black',         color: '#23262b', unlockAt: 0 },
  { name: 'Blue',          color: '#2f6fd0', unlockAt: 0 },
  { name: 'Sunset Orange', color: '#f08a24', unlockAt: 5000 },
  { name: 'Forest Green',  color: '#2f8f5b', unlockAt: 15000 },
  { name: 'Gold',          color: '#e0b13a', unlockAt: 40000 },
];

export const isUnlocked = (paint, totalMetres) => totalMetres >= paint.unlockAt;