// STEP C8: phone button that switches the camera view. STEP U1 CHANGED: camera icon.
import './viewButton.css';

export function createViewButton(onTap) {
  const btn = document.createElement('div');
  btn.id = 'viewbtn';
  btn.setAttribute('role', 'button');
  btn.setAttribute('aria-label', 'Change camera');
  btn.innerHTML = '<span class="ic"><i class="i-cam"></i></span>';   // STEP U3 CHANGED
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); onTap(); });
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  document.body.append(btn);
}