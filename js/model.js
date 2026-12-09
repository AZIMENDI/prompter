// Scripts and settings: pure, immutable helpers.

export const FONT_MIN = 12;
export const FONT_MAX = 40;
export const RESOLUTIONS = ['720', '1080', '4k'];

export const DEFAULT_SETTINGS = Object.freeze({
  fontSize: 20,
  speed: 4,
  mirror: false,
  countdown: true,
  resolution: '1080',
  facing: 'user',
  sheetRatio: 0.58,
  ringLight: false,
  activeScriptId: null,
});

const UNTITLED = 'Adsız ssenari';
const MAX_TITLE = 80;

function cleanTitle(title) {
  const t = String(title ?? '').trim().slice(0, MAX_TITLE);
  return t || UNTITLED;
}

export function addScript(list, { title, body }, id, now) {
  const script = { id, title: cleanTitle(title), body: String(body ?? ''), createdAt: now, updatedAt: now };
  return [script, ...list];
}

export function updateScript(list, id, changes, now) {
  return list.map((s) => {
    if (s.id !== id) return s;
    const next = { ...s, ...changes, updatedAt: now };
    if ('title' in changes) next.title = cleanTitle(changes.title);
    return next;
  });
}

export function removeScript(list, id) {
  return list.filter((s) => s.id !== id);
}

function num(value, min, max, fallback) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

function bool(value, fallback) {
  return typeof value === 'boolean' ? value : fallback;
}

export function normalizeSettings(raw) {
  const d = DEFAULT_SETTINGS;
  if (!raw || typeof raw !== 'object') return { ...d };
  return {
    fontSize: num(raw.fontSize, FONT_MIN, FONT_MAX, d.fontSize),
    speed: num(raw.speed, 1, 10, d.speed),
    mirror: bool(raw.mirror, d.mirror),
    countdown: bool(raw.countdown, d.countdown),
    resolution: RESOLUTIONS.includes(raw.resolution) ? raw.resolution : d.resolution,
    facing: raw.facing === 'environment' ? 'environment' : 'user',
    sheetRatio: num(raw.sheetRatio, 0.3, 0.8, d.sheetRatio),
    ringLight: bool(raw.ringLight, d.ringLight),
    activeScriptId: typeof raw.activeScriptId === 'string' ? raw.activeScriptId : null,
  };
}
