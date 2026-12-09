// Continuous scrolling of the script track.

export const SPEED_MIN = 1;
export const SPEED_MAX = 10;
export const LINE_HEIGHT = 1.45;

const LINES_PER_SEC_SLOW = 0.15;
const LINES_PER_SEC_STEP = 0.11;

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function stepOffset(offset, speedPx, dtSec, max) {
  return clamp(offset + speedPx * dtSec, 0, max);
}

export function pxPerSecond(level, fontSizePx) {
  const lvl = clamp(Math.round(level), SPEED_MIN, SPEED_MAX);
  const linesPerSec = LINES_PER_SEC_SLOW + (lvl - SPEED_MIN) * LINES_PER_SEC_STEP;
  return linesPerSec * fontSizePx * LINE_HEIGHT;
}

// Drives a translateY offset with requestAnimationFrame.
export function createScroller({ getSpeedPx, getMax, onChange, onEnd }) {
  let offset = 0;
  let playing = false;
  let last = 0;
  let raf = 0;

  function frame(now) {
    if (!playing) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    const max = getMax();
    offset = stepOffset(offset, getSpeedPx(), dt, max);
    onChange(offset);
    if (offset >= max) {
      pause();
      onEnd?.();
      return;
    }
    raf = requestAnimationFrame(frame);
  }

  function play() {
    if (playing) return;
    playing = true;
    last = 0;
    raf = requestAnimationFrame(frame);
  }

  function pause() {
    playing = false;
    cancelAnimationFrame(raf);
  }

  function setOffset(value) {
    offset = clamp(value, 0, getMax());
    onChange(offset);
  }

  return {
    play,
    pause,
    toggle: () => (playing ? pause() : play()),
    setOffset,
    nudge: (delta) => setOffset(offset + delta),
    get offset() { return offset; },
    get playing() { return playing; },
  };
}
