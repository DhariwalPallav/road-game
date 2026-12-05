// Wrapper around the CrazyGames SDK. Does nothing where the SDK is missing or disabled.
let playing = false;

async function init() {
  try {
    const sdk = window.CrazyGames?.SDK;
    if (!sdk) return null;                    // script blocked or not loaded
    await sdk.init();
    return sdk.environment === 'disabled' ? null : sdk;
  } catch {
    return null;                              // never let the SDK break the game
  }
}
const ready = init(); // starts as soon as this file is imported

function call(fn) {
  ready.then((sdk) => { try { if (sdk) fn(sdk); } catch { /* ignore */ } });
}

export function gameplayStart() {
  if (playing) return;                        // never report the same state twice
  playing = true;
  call((sdk) => sdk.game.gameplayStart());
}

export function gameplayStop() {
  if (!playing) return;
  playing = false;
  call((sdk) => sdk.game.gameplayStop());
}