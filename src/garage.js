// STEP G4 (whole file): the showroom garage. Pick a part, a paint and a finish.
// The camera and car turning are in garageStage.js. Styling is in garage.css.
import './garage.css';
import { journey } from './journey.js';   // STEP G6 NEW: coins come from distance driven

// STEP G6 NEW: the price of "Any colour"
const PRICE = 50;          // coins each time a custom colour is applied
const COINS_PER_KM = 15;   // CHANGED (was 10): earned by driving
const WALLET_KEY = 'roadgame.wallet';

const STYLE_KEY = 'roadgame.style';
// STEP G5: black and white are kept back, to be rare unlocks later
const BODY = [['Crimson', '#a3101f'], ['Copper', '#b5562f'], ['Ocean', '#14609e'], ['Emerald', '#0f6b4a']];
const PARTS = [
  { id: 'body',    name: 'Body',    color: 'color',        metal: 'paintMetal',   rough: 'paintRough',   normal: [0.45, 0.3],  paints: BODY },
  { id: 'roof',    name: 'Roof',    color: 'roofColor',    metal: 'roofMetal',    rough: 'roofRough',    normal: [0.4, 0.5],   paints: BODY },
  { id: 'spoiler', name: 'Spoiler', color: 'spoilerColor', metal: 'spoilerMetal', rough: 'spoilerRough', normal: [0.4, 0.5],   paints: BODY },
  { id: 'rim',     name: 'Rims',    color: 'rimColor',     metal: 'rimMetal',     rough: 'rimRough',     normal: [0.85, 0.3],
    paints: [['Silver', '#b9c0cb'], ['Gunmetal', '#4a4e57'], ['Bronze', '#8a6236'], ['Gold', '#c9a227']] },
  { id: 'glass',   name: 'Glass',   color: 'glassColor',   metal: 'glassMetal',   rough: 'glassRough',   normal: [0.6, 0.05],
    paints: [['Smoke', '#0f1a24'], ['Blue', '#123a6b'], ['Bronze', '#5a3a12'], ['Green', '#103d30']] },
  { id: 'brake',   name: 'Brakes',  color: 'caliperColor',
    paints: [['Yellow', '#e8b800'], ['Red', '#d11f1f'], ['Blue', '#1f6fe0'], ['Green', '#1fae52']] },
];
// one tap sets both metallic and rough
const FINISHES = [['Gloss', 0.2, 0.12], ['Metallic', 0.75, 0.3], ['Matte', 0.1, 0.85], ['Chrome', 1, 0.05]];
const KEYS = ['color', 'spoiler', 'glassOpacity',
  ...PARTS.flatMap((p) => [p.color, p.metal, p.rough]).filter((k) => k && k !== 'color')];

const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls ?? '', textContent: text ?? '' });
const button = (cls, text, pressed, onTap) => {
  const b = el('button', cls, text);
  b.type = 'button';
  if (pressed !== null) b.setAttribute('aria-pressed', String(pressed));
  b.addEventListener('click', onTap);
  return b;
};
const any = (list) => list[Math.floor(Math.random() * list.length)];

export function createGarage(state, onChange) {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STYLE_KEY)) ?? {}; } catch { /* storage blocked */ }
  for (const key of KEYS) if (saved[key] !== undefined) state[key] = saved[key];
  state.wheelScale = 1;
  state.rideHeight = 0.05;
  let wallet = { spent: 0, owned: [] };
  try { wallet = { ...wallet, ...JSON.parse(localStorage.getItem(WALLET_KEY)) }; } catch { /* storage blocked */ }
  const coins = () => Math.max(0, Math.floor((journey.total / 1000) * COINS_PER_KM) - wallet.spent);
  let trying = null;   // a colour being previewed but not paid for: { key, before }
  // colours saved earlier that are neither offered nor bought go back to the normal look
  for (const part of PARTS) {
    const now = String(state[part.color] ?? '').toLowerCase();
    if (!part.paints.some(([, c]) => c === now) && !wallet.owned.includes(now)) state[part.color] = part.id === 'body' ? BODY[0][1] : '';
  }

  function changed() {
    const style = {};
    for (const key of KEYS) style[key] = state[key];
    if (trying) style[trying.key] = trying.before ?? '';   // CHANGED: never save an unpaid colour
    try { localStorage.setItem(STYLE_KEY, JSON.stringify(style)); } catch { /* ignore */ }
    onChange(state);
  }

  const panel = el('div');
  panel.id = 'garage';
  const hint = el('div', 'g-hint', 'Make it yours. Drag the car to turn it.');
  const purse = el('h3');   // CHANGED: coin balance, always at the top
  const tabs = el('div', 'g-tabs');
  const card = el('div', 'g-card');
  const foot = el('div', 'g-foot');
  panel.append(hint, purse, tabs, card, foot);
  let current = PARTS[0];
  // STEP G6 NEW: take back a preview that was not paid for
  function cancelTry() {
    if (!trying) return;
    state[trying.key] = trying.before;
    trying = null;
    onChange(state);
  }
  // CHANGED: finish and slider changes keep the preview; only a new colour replaces it
  const set = (values) => {
    if (trying && trying.key in values) trying = null;
    Object.assign(state, values);
    changed();
  };
  function pay() {
    if (!trying || coins() < PRICE) return;
    wallet.spent += PRICE;
    wallet.owned.push(String(state[trying.key]).toLowerCase());
    try { localStorage.setItem(WALLET_KEY, JSON.stringify(wallet)); } catch { /* ignore */ }
    trying = null;
    changed();
    draw();
  }
  const value = (key, normal) => (state[key] === undefined || state[key] === '' ? normal : state[key]);

  function slider(label, key, normal, min, max) {
    const row = el('div', 'g-row');
    const out = el('b');
    const input = Object.assign(el('input'), { type: 'range', min, max, step: 0.05 });
    input.value = value(key, normal);
    input.setAttribute('aria-label', label);
    const show = () => { out.textContent = `${Math.round(input.value * 100)}%`; };
    input.addEventListener('input', () => { show(); set({ [key]: Number(input.value) }); });
    input.addEventListener('change', () => { input.blur(); draw(); });
    show();
    row.append(el('span', '', label), input, out);
    return row;
  }

  function draw() {
    const part = current, chosen = String(state[part.color] ?? '').toLowerCase();
    for (const t of tabs.children) t.setAttribute('aria-pressed', String(t.dataset.id === part.id));
    card.textContent = '';
    purse.textContent = `🪙 ${coins()} coins · earn ${COINS_PER_KM} per km`;

    const paints = el('div', 'g-paints');
    for (const [name, colour] of part.paints) {
      const b = button('g-paint', '', chosen === colour, () => { set({ [part.color]: colour }); draw(); });
      const dot = el('i');
      dot.style.setProperty('--c', colour);
      b.append(dot, el('small', '', name));
      paints.append(b);
    }
    // STEP G6 NEW: any colour: try it on the car for free, pay to keep it
    const custom = el('label', 'g-paint g-any');
    const picker = Object.assign(el('input', 'g-custom'), { type: 'color', value: chosen || '#888888' });
    picker.addEventListener('input', () => {
      trying ??= { key: part.color, before: state[part.color] };
      state[part.color] = picker.value;
      onChange(state);   // preview only: nothing is saved as yours yet
    });
    picker.addEventListener('change', draw);
    custom.append(picker, el('small', '', `Any colour · ${PRICE} coins`));
    paints.append(custom);
    card.append(el('h3', '', 'Colour'), paints);
    if (trying) {
      const enough = coins() >= PRICE;
      const buy = button('g-buy', enough ? `Keep this colour · ${PRICE} coins` : `Drive ${((PRICE - coins()) / COINS_PER_KM).toFixed(1)} km more to keep it`, null, pay);
      buy.disabled = !enough;
      card.append(buy, button('g-original', 'Cancel', null, () => { cancelTry(); draw(); }));
    }

    if (part.metal) {
      const [metal, rough] = part.normal;
      if (part.id !== 'glass') {
        card.append(el('h3', '', 'Finish'));
        const finishes = el('div', 'g-choice');
        for (const [name, m, r] of FINISHES) {
          finishes.append(button('', name, state[part.metal] === m && state[part.rough] === r,
            () => { set({ [part.metal]: m, [part.rough]: r }); draw(); }));
        }
        card.append(finishes);
      }
      card.append(el('h3', '', 'Fine tune'), slider('Metallic', part.metal, metal, 0, 1), slider('Rough', part.rough, rough, 0.05, 1));
    }
    if (part.id === 'glass') card.append(slider('Darkness', 'glassOpacity', 0.45, 0.15, 0.95));
    if (part.id === 'spoiler') {
      const styles = el('div', 'g-choice');
      for (const s of ['none', 'small', 'large']) {
        styles.append(button('', s, state.spoiler === s, () => { set({ spoiler: s }); draw(); }));
      }
      card.append(el('h3', '', 'Size'), styles);
    }
    if (part.id !== 'body') {
      card.append(button('g-original', 'Factory colour', null, () => {
        set({ [part.color]: '', ...(part.metal && { [part.metal]: '', [part.rough]: '' }) });
        draw();
      }));
    }
  }

  for (const part of PARTS) tabs.append(button('', part.name, false, () => { cancelTry(); current = part; draw(); }));
  PARTS.forEach((part, i) => { tabs.children[i].dataset.id = part.id; });

  foot.append(
    button('g-surprise', 'Surprise me', null, () => {
      const values = { spoiler: any(['none', 'small', 'large']) };
      for (const part of PARTS) values[part.color] = any(part.paints)[1];
      const [, m, r] = any(FINISHES.slice(0, 3));
      set({ ...values, paintMetal: m, paintRough: r });
      draw();
    }),
    button('', 'Reset', null, () => {
      trying = null;
      for (const key of KEYS) state[key] = '';
      state.color = BODY[0][1];
      state.spoiler = 'none';
      changed();
      draw();
    }));
  draw();

  (document.getElementById('garage-slot') ?? document.body).append(panel);
  onChange(state);

  // STEP G6 NEW: leaving the garage drops an unpaid colour; opening it updates the coins
  const menu = document.getElementById('menu');
  if (menu) {
    new MutationObserver(() => {
      if (menu.dataset.view === 'garage' && !menu.classList.contains('hidden')) draw();
      else cancelTry();
    }).observe(menu, { attributes: true, attributeFilter: ['data-view', 'class'] });
  }
}