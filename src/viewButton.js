// STEP C8 NEW: phone button that switches the camera view
import './viewButton.css';

export function createViewButton(onTap) {
  const btn = document.createElement('div');
  btn.id = 'viewbtn';
  btn.setAttribute('role', 'button');
  btn.setAttribute('aria-label', 'Change camera');
  btn.textContent = 'VIEW';
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); onTap(); });
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  document.body.append(btn);
}