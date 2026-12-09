// Prompter: wires the camera, scrolling text, recording and panels together.

import { mountIcons } from './icons.js';
import { toParagraphs, formatClock } from './text.js';
import { createScroller, pxPerSecond, clamp } from './scroller.js';
import { isLevel, requestMotionPermission, watchRoll } from './level.js';
import { watchLight } from './light.js';
import { addScript, updateScript, removeScript, FONT_MIN, FONT_MAX } from './model.js';
import { loadScripts, saveScripts, loadSettings, saveSettings, newId, putTake, listTakes } from './store.js';
import { openCamera, stopStream, zoomRange, setZoom, cameraErrorText, isCameraSupported, streamFormatText } from './camera.js';
import { createTakeRecorder, isRecordingSupported } from './recorder.js';
import { openScripts, openTakes, openSettings, closeModal } from './panels.js';

const $ = (id) => document.getElementById(id);
const app = $('app');
const els = {
  viewport: $('viewport'), track: $('track'), prompter: $('prompter'), sheet: $('sheet'),
  preview: $('preview'), handle: $('handle'), level: $('level'), levelBar: $('levelBar'),
  lowLight: $('lowLight'), zoom: $('zoom'), camError: $('camError'), countdown: $('countdown'),
  recTimer: $('recTimer'), recClock: $('recClock'), takesCount: $('takesCount'),
  fontUp: $('fontUp'), fontCur: $('fontCur'), fontDown: $('fontDown'), fontWheel: $('fontWheel'),
  speedHandle: $('speedHandle'), speedValue: $('speedValue'), start: $('start'), toast: $('toast'),
};

const DEMO_SCRIPT = {
  title: 'Nümunə ssenari',
  body: [
    'Salam, Azimandi Team! Bu, öz teleprompterimizdir.',
    'Mətn kameranın düz altında gedir, ona görə gözlərin linzaya yaxın qalır və tamaşaçı elə bilir ki, ona baxırsan.',
    'Mətnə bir dəfə toxun, sürüşməyə başlasın. Yenidən toxun, dayansın. Barmaqla yuxarı-aşağı çəkib istədiyin yerə qayıda bilərsən.',
    'Soldakı tutacaq sürəti, sağdakı təkər şrift ölçüsünü dəyişir. Kamera panelinin yuxarısındakı xətti çəkəndə mətn sahəsi böyüyür və ya kiçilir.',
    'Mavi düyməyə basanda yazı başlayır. Çəkilişlər telefonda qalır, oradan Fotolara saxlaya bilərsən.',
    'Azimandi Team həmişə 1 addım öndədir.',
  ].join('\n'),
};

let settings = loadSettings();
let scripts = loadScripts();
let stream = null;
let stopLight = () => {};
let wakeLock = null;
let recTimer = 0;
const recorder = createTakeRecorder();

const scroller = createScroller({
  getSpeedPx: () => pxPerSecond(settings.speed, settings.fontSize),
  getMax: maxOffset,
  onChange: applyOffset,
  onEnd: () => app.classList.remove('is-playing'),
});

/* ---------- State helpers ---------- */

function persistScripts(next) {
  scripts = next;
  if (!saveScripts(scripts)) toast('Yadda saxlamaq alınmadı: yaddaş doludur?');
}

function setSetting(key, value) {
  settings = { ...settings, [key]: value };
  saveSettings(settings);
  applySettings();
  if (key === 'resolution' || key === 'facing') startCamera();
}

function activeScript() {
  return scripts.find((s) => s.id === settings.activeScriptId) ?? scripts[0] ?? null;
}

function toast(message, ms = 2600) {
  els.toast.textContent = message;
  els.toast.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { els.toast.hidden = true; }, ms);
}

/* ---------- Rendering ---------- */

function applySettings() {
  const root = document.documentElement.style;
  root.setProperty('--font', `${settings.fontSize}px`);
  root.setProperty('--sheet-h', `${Math.round(settings.sheetRatio * 100)}dvh`);
  app.classList.toggle('is-mirror', settings.mirror);
  app.classList.toggle('is-ring', settings.ringLight);
  $('btnMirror').classList.toggle('is-on', settings.mirror);
  $('btnLight').classList.toggle('is-on', settings.ringLight);
  els.fontCur.textContent = settings.fontSize;
  els.fontUp.textContent = settings.fontSize < FONT_MAX ? settings.fontSize + 2 : '';
  els.fontDown.textContent = settings.fontSize > FONT_MIN ? settings.fontSize - 2 : '';
  els.speedValue.textContent = settings.speed;
  els.speedHandle.setAttribute('aria-valuenow', String(settings.speed));
  applyOffset(scroller.offset);
}

function renderScript() {
  const script = activeScript();
  const paragraphs = script ? toParagraphs(script.body) : [];
  const nodes = paragraphs.map((text) => {
    const p = document.createElement('p');
    p.textContent = text;
    return p;
  });
  if (!nodes.length) {
    const p = document.createElement('p');
    p.className = 'is-empty';
    p.textContent = 'Ssenari boşdur. Aşağıdakı sənəd düyməsinə bas və mətnini yapışdır.';
    nodes.push(p);
  }
  const spacer = document.createElement('div');
  spacer.className = 'end-space';
  els.track.replaceChildren(...nodes, spacer);
  scroller.pause();
  app.classList.remove('is-playing');
  scroller.setOffset(0);
}

function maxOffset() {
  const paragraphs = els.track.querySelectorAll('p');
  const last = paragraphs[paragraphs.length - 1];
  return last ? Math.max(0, last.offsetTop + last.offsetHeight - settings.fontSize * 1.5) : 0;
}

function applyOffset(offset) {
  const mirror = settings.mirror ? ' scaleX(-1)' : '';
  els.track.style.transform = `translate3d(0, ${-offset}px, 0)${mirror}`;
}

/* ---------- Camera ---------- */

async function startCamera() {
  stopLight();
  stopStream(stream);
  stream = null;
  els.camError.hidden = true;
  app.classList.remove('no-camera');
  if (!isCameraSupported()) {
    showCamError('Bu brauzer kameranı dəstəkləmir. iPhone-da Safari ilə aç.');
    return;
  }
  try {
    stream = await openCamera({ facing: settings.facing, resolution: settings.resolution });
    els.preview.srcObject = stream;
    els.preview.classList.toggle('is-front', settings.facing === 'user');
    await els.preview.play().catch(() => {});
    stopLight = watchLight(els.preview, (low) => { els.lowLight.hidden = !low; });
    setupZoom();
  } catch (err) {
    console.error('camera failed', err);
    showCamError(cameraErrorText(err));
  }
}

function showCamError(text) {
  els.camError.textContent = text;
  els.camError.hidden = false;
  app.classList.add('no-camera');
}

function setupZoom() {
  const range = zoomRange(stream);
  const canZoom = range && range.max >= 1.5;
  els.zoom.hidden = !canZoom;
  els.zoom.querySelectorAll('.zoom__btn').forEach((b) => b.classList.toggle('is-on', b.dataset.zoom === '1'));
}

/* ---------- Recording ---------- */

async function startRecording() {
  if (!stream) { toast('Kamera açıq deyil.'); return; }
  if (!isRecordingSupported()) { toast('Bu brauzer video yazmağı dəstəkləmir.'); return; }
  app.classList.add('is-arming');
  if (settings.countdown) await countdown(3);
  app.classList.remove('is-arming');
  try {
    recorder.start(stream);
  } catch (err) {
    console.error(err);
    toast('Yazı başlamadı: ' + err.message);
    return;
  }
  app.classList.add('is-recording');
  els.recTimer.hidden = false;
  els.recClock.textContent = '00:00';
  recTimer = setInterval(() => { els.recClock.textContent = formatClock(recorder.elapsed()); }, 250);
  scroller.play();
  app.classList.add('is-playing');
  keepAwake();
}

async function stopRecording() {
  clearInterval(recTimer);
  app.classList.remove('is-recording');
  els.recTimer.hidden = true;
  scroller.pause();
  app.classList.remove('is-playing');
  try {
    const { blob, duration, type } = await recorder.stop();
    await putTake({ id: newId(), blob, duration, type, createdAt: Date.now(), script: activeScript()?.title ?? '' });
    toast(`Çəkiliş saxlandı · ${formatClock(duration)}`);
    refreshTakes();
  } catch (err) {
    console.error(err);
    toast('Çəkilişi saxlamaq alınmadı.');
  }
}

function countdown(seconds) {
  return new Promise((resolve) => {
    let n = seconds;
    els.countdown.hidden = false;
    els.countdown.textContent = n;
    const t = setInterval(() => {
      n -= 1;
      if (n <= 0) {
        clearInterval(t);
        els.countdown.hidden = true;
        resolve();
      } else {
        els.countdown.textContent = n;
      }
    }, 1000);
  });
}

async function keepAwake() {
  try {
    if ('wakeLock' in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    }
  } catch (err) {
    console.warn('wake lock unavailable', err);
  }
}

async function refreshTakes() {
  try {
    const n = (await listTakes()).length;
    els.takesCount.textContent = n;
    els.takesCount.hidden = n === 0;
  } catch (err) {
    console.warn('takes count failed', err);
  }
}

/* ---------- Gestures ---------- */

// Vertical drag helper: calls onStep(+1/-1) every `step` px; onTap if barely moved.
function dragSteps(node, step, onStep, onTap) {
  let startY = 0;
  let acc = 0;
  let moved = false;
  node.addEventListener('pointerdown', (e) => {
    node.setPointerCapture(e.pointerId);
    startY = e.clientY;
    acc = 0;
    moved = false;
    node.classList.add('is-active');
  });
  node.addEventListener('pointermove', (e) => {
    if (!node.hasPointerCapture(e.pointerId)) return;
    const dy = startY - e.clientY;
    if (Math.abs(dy) > 6) moved = true;
    const steps = Math.trunc((dy - acc) / step);
    if (steps) {
      acc += steps * step;
      onStep(Math.sign(steps) * Math.min(Math.abs(steps), 3));
    }
  });
  node.addEventListener('pointerup', (e) => {
    node.classList.remove('is-active');
    if (!moved) onTap?.(e);
  });
}

function bindPrompterGestures() {
  let startY = 0;
  let startOffset = 0;
  let moved = false;
  let wasPlaying = false;
  const vp = els.viewport;
  vp.addEventListener('pointerdown', (e) => {
    vp.setPointerCapture(e.pointerId);
    startY = e.clientY;
    startOffset = scroller.offset;
    moved = false;
    wasPlaying = scroller.playing;
  });
  vp.addEventListener('pointermove', (e) => {
    if (!vp.hasPointerCapture(e.pointerId)) return;
    const dy = e.clientY - startY;
    if (!moved && Math.abs(dy) > 8) {
      moved = true;
      scroller.pause();
    }
    if (moved) scroller.setOffset(startOffset - dy);
  });
  vp.addEventListener('pointerup', () => {
    if (moved) {
      if (wasPlaying) scroller.play();
      return;
    }
    scroller.toggle();
    app.classList.toggle('is-playing', scroller.playing);
    app.classList.add('has-played');
  });
  vp.addEventListener('wheel', (e) => { e.preventDefault(); scroller.nudge(e.deltaY); }, { passive: false });
}

function bindSheetResize() {
  const h = els.handle;
  h.addEventListener('pointerdown', (e) => h.setPointerCapture(e.pointerId));
  h.addEventListener('pointermove', (e) => {
    if (!h.hasPointerCapture(e.pointerId)) return;
    const ratio = clamp((window.innerHeight - e.clientY) / window.innerHeight, 0.3, 0.8);
    settings = { ...settings, sheetRatio: ratio };
    document.documentElement.style.setProperty('--sheet-h', `${Math.round(ratio * 1000) / 10}dvh`);
  });
  h.addEventListener('pointerup', () => saveSettings(settings));
}

function bindControls() {
  dragSteps(els.fontWheel, 22,
    (dir) => setSetting('fontSize', clamp(settings.fontSize + dir * 2, FONT_MIN, FONT_MAX)),
    (e) => {
      if (e.target === els.fontUp) setSetting('fontSize', clamp(settings.fontSize + 2, FONT_MIN, FONT_MAX));
      if (e.target === els.fontDown) setSetting('fontSize', clamp(settings.fontSize - 2, FONT_MIN, FONT_MAX));
    });
  dragSteps(els.speedHandle, 18, (dir) => setSetting('speed', clamp(settings.speed + dir, 1, 10)));

  $('btnRec').addEventListener('click', () => {
    if (app.classList.contains('is-arming')) return;
    (recorder.recording ? stopRecording : startRecording)();
  });
  $('btnTop').addEventListener('click', () => {
    scroller.pause();
    app.classList.remove('is-playing');
    scroller.setOffset(0);
  });
  $('btnFlip').addEventListener('click', () => {
    if (recorder.recording) { toast('Yazı gedərkən kamera çevrilmir.'); return; }
    setSetting('facing', settings.facing === 'user' ? 'environment' : 'user');
  });
  $('btnMirror').addEventListener('click', () => setSetting('mirror', !settings.mirror));
  $('btnLight').addEventListener('click', () => setSetting('ringLight', !settings.ringLight));
  $('btnSettings').addEventListener('click', () => openSettings(panelCtx));
  $('btnScripts').addEventListener('click', () => openScripts(panelCtx));
  $('btnTakes').addEventListener('click', () => openTakes(panelCtx));
  els.zoom.addEventListener('click', async (e) => {
    const b = e.target.closest('.zoom__btn');
    if (!b) return;
    if (await setZoom(stream, Number(b.dataset.zoom))) {
      els.zoom.querySelectorAll('.zoom__btn').forEach((x) => x.classList.toggle('is-on', x === b));
    }
  });

  document.addEventListener('keydown', (e) => {
    if (!$('modal').hidden || e.target.matches('input, textarea')) return;
    if (e.code === 'Space') { e.preventDefault(); scroller.toggle(); app.classList.toggle('is-playing', scroller.playing); }
    if (e.code === 'ArrowUp') setSetting('speed', clamp(settings.speed + 1, 1, 10));
    if (e.code === 'ArrowDown') setSetting('speed', clamp(settings.speed - 1, 1, 10));
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && recorder.recording) keepAwake();
  });
}

const panelCtx = {
  getScripts: () => scripts,
  getActiveId: () => activeScript()?.id ?? null,
  getSettings: () => settings,
  getFormatText: () => streamFormatText(stream),
  setSetting,
  toast,
  refreshTakes,
  setActive: (id) => { setSetting('activeScriptId', id); renderScript(); },
  createScript: () => {
    const id = newId();
    persistScripts(addScript(scripts, { title: '', body: '' }, id, Date.now()));
    return id;
  },
  updateScript: (id, changes) => {
    persistScripts(updateScript(scripts, id, changes, Date.now()));
    if (id === activeScript()?.id) renderScript();
  },
  removeScript: (id) => {
    persistScripts(removeScript(scripts, id));
    if (settings.activeScriptId === id) setSetting('activeScriptId', scripts[0]?.id ?? null);
    renderScript();
  },
};

/* ---------- Boot ---------- */

async function begin() {
  const motionOk = await requestMotionPermission();
  if (motionOk) {
    watchRoll((roll) => {
      els.levelBar.style.transform = `rotate(${-roll}deg)`;
      els.level.classList.toggle('is-level', isLevel(roll));
    });
  }
  els.start.hidden = true;
  await startCamera();
}

function init() {
  if (!scripts.length) {
    const id = newId();
    persistScripts(addScript([], DEMO_SCRIPT, id, Date.now()));
    settings = { ...settings, activeScriptId: id };
    saveSettings(settings);
  }
  mountIcons();
  applySettings();
  renderScript();
  bindPrompterGestures();
  bindSheetResize();
  bindControls();
  refreshTakes();
  $('btnStart').addEventListener('click', begin);
  window.addEventListener('resize', () => scroller.setOffset(scroller.offset));
  window.addEventListener('pagehide', closeModal);
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch((err) => console.warn('sw failed', err));
  }
}

init();
