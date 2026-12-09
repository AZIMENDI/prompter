// Camera + microphone stream.

// Recording format: ask for 4K at 30 fps; the browser falls back to the
// nearest size the camera allows (usually 1080p).
const SIZES = {
  '4k': { width: 3840, height: 2160 },
  '1080': { width: 1920, height: 1080 },
};
export const TARGET_FPS = 30;

export function isCameraSupported() {
  return Boolean(navigator.mediaDevices?.getUserMedia);
}

export async function openCamera({ facing = 'user', resolution = '4k' } = {}) {
  const size = SIZES[resolution] ?? SIZES['4k'];
  const video = {
    facingMode: { ideal: facing },
    width: { ideal: size.width },
    height: { ideal: size.height },
    frameRate: { ideal: TARGET_FPS, max: TARGET_FPS },
  };
  const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  try {
    return await navigator.mediaDevices.getUserMedia({ video, audio });
  } catch (err) {
    // Some devices refuse the requested size: retry with defaults.
    if (err?.name === 'OverconstrainedError') {
      return navigator.mediaDevices.getUserMedia({ video: { facingMode: facing }, audio: true });
    }
    throw err;
  }
}

export function streamFormatText(stream) {
  const s = stream?.getVideoTracks()[0]?.getSettings?.();
  if (!s?.width || !s?.height) return '4K · 30 fps';
  const p = Math.min(s.width, s.height);
  if (p >= 2160) return `4K · ${Math.round(s.frameRate || TARGET_FPS)} fps`;
  const fps = Math.round(s.frameRate || TARGET_FPS);
  return `${p}p · ${fps} fps`;
}

export function stopStream(stream) {
  stream?.getTracks().forEach((t) => t.stop());
}

export function zoomRange(stream) {
  const track = stream?.getVideoTracks()[0];
  const caps = track?.getCapabilities?.();
  return caps?.zoom ? { min: caps.zoom.min, max: caps.zoom.max } : null;
}

export async function setZoom(stream, value) {
  const track = stream?.getVideoTracks()[0];
  if (!track) return false;
  try {
    await track.applyConstraints({ advanced: [{ zoom: value }] });
    return true;
  } catch (err) {
    console.warn('zoom not applied', err);
    return false;
  }
}

export function cameraErrorText(err) {
  switch (err?.name) {
    case 'NotAllowedError':
      return 'Kameraya icazə verilmədi. Ayarlar → Safari → Kamera və Mikrofon → İcazə ver.';
    case 'NotFoundError':
      return 'Kamera tapılmadı.';
    case 'NotReadableError':
      return 'Kamera başqa tətbiqdə açıqdır. Onu bağla və yenidən yoxla.';
    case 'SecurityError':
      return 'Kamera yalnız təhlükəsiz (https) ünvanda işləyir.';
    default:
      return 'Kamera açılmadı: ' + (err?.message || 'naməlum xəta');
  }
}
