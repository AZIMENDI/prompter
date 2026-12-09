// Phone roll (left/right tilt) from the gravity vector, for the level dial.

const LEVEL_TOLERANCE_DEG = 1.5;

// Returns degrees; 0 when the phone stands upright in portrait.
// Works whichever sign the platform uses for the y axis.
export function rollFromGravity(x, y) {
  return (Math.atan2(x, Math.abs(y)) * 180) / Math.PI;
}

export function isLevel(rollDeg, tolerance = LEVEL_TOLERANCE_DEG) {
  return Math.abs(rollDeg) <= tolerance;
}

// iOS needs a user gesture before motion events are delivered.
export async function requestMotionPermission() {
  const Motion = globalThis.DeviceMotionEvent;
  if (Motion && typeof Motion.requestPermission === 'function') {
    try {
      return (await Motion.requestPermission()) === 'granted';
    } catch {
      return false;
    }
  }
  return Boolean(Motion);
}

export function watchRoll(onRoll) {
  let smoothed = 0;
  const handler = (event) => {
    const g = event.accelerationIncludingGravity;
    if (!g || g.x == null || g.y == null) return;
    // Phone lying flat: the dial is meaningless.
    if (Math.abs(g.y) < 2 && Math.abs(g.x) < 2) return;
    smoothed = smoothed * 0.8 + rollFromGravity(g.x, g.y) * 0.2;
    onRoll(smoothed);
  };
  window.addEventListener('devicemotion', handler);
  return () => window.removeEventListener('devicemotion', handler);
}
