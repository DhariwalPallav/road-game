// On-screen pedals and buttons for phones. STEP M3: AUTO removed.
import './touch.css';

const chevron = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

// A future button (handbrake, camera, autopilot) = one line here + a position in touch.css
const BUTTONS = [
  { name: 'left',  label: chevron('M15 5 L8 12 L15 19'), aria: 'Steer left' },
  { name: 'right', label: chevron('M9 5 L16 12 L9 19'),  aria: 'Steer right' },
  { name: 'brake', label: 'Brake',                       aria: 'Brake' },
  { name: 'gas',   label: 'Gas',                         aria: 'Accelerate' },  // STEP M2 NEW
];

const fingers = new Map(); // pointerId -> name of the button under that finger ('' = none)

const layer = document.createElement('div');
layer.id = 'touch';
layer.innerHTML = BUTTONS.map((b) =>
  `<div class="tbtn" data-btn="${b.name}" role="button" aria-label="${b.aria}">${b.label}</div>`).join('');
document.body.append(layer);

function press(id, name) {
  fingers.set(id, name);
  paint();
}

export const touch = {
  held: (name) => [...fingers.values()].includes(name),
  reset() { fingers.clear(); paint(); },
};

function paint() {
  for (const el of layer.children) el.classList.toggle('down', touch.held(el.dataset.btn));
}

const under = (e) =>
  document.elementFromPoint(e.clientX, e.clientY)?.closest('.tbtn')?.dataset.btn ?? '';

// Phones show the touch layout straight away
if (window.matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');

window.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch') return;
  document.body.classList.add('touch');
});

layer.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  press(e.pointerId, under(e)); // STEP M3 CHANGED
});
window.addEventListener('pointermove', (e) => {
  if (!fingers.has(e.pointerId)) return;
  press(e.pointerId, under(e)); // lets a thumb slide between buttons
});
const lift = (e) => { if (fingers.delete(e.pointerId)) paint(); };
window.addEventListener('pointerup', lift);
window.addEventListener('pointercancel', lift);
window.addEventListener('blur', () => touch.reset());
layer.addEventListener('contextmenu', (e) => e.preventDefault()); // no long-press popup