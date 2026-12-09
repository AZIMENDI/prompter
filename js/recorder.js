// Records takes from the live camera stream.

import { pickMime } from './mime.js';

const BITRATE_4K = 35_000_000;
const BITRATE_HD = 12_000_000;

function bitrateFor(stream) {
  const s = stream?.getVideoTracks()[0]?.getSettings?.();
  return s && Math.min(s.width || 0, s.height || 0) >= 2160 ? BITRATE_4K : BITRATE_HD;
}

export function isRecordingSupported() {
  return typeof window.MediaRecorder === 'function';
}

export function createTakeRecorder() {
  let recorder = null;
  let chunks = [];
  let startedAt = 0;

  function start(stream) {
    const mimeType = pickMime((t) => MediaRecorder.isTypeSupported(t));
    const options = { videoBitsPerSecond: bitrateFor(stream) };
    if (mimeType) options.mimeType = mimeType;
    chunks = [];
    recorder = new MediaRecorder(stream, options);
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size) chunks.push(e.data);
    };
    recorder.start(1000);
    startedAt = performance.now();
  }

  function stop() {
    return new Promise((resolve, reject) => {
      if (!recorder || recorder.state === 'inactive') {
        reject(new Error('Yazı getmir'));
        return;
      }
      const type = recorder.mimeType || 'video/mp4';
      const duration = (performance.now() - startedAt) / 1000;
      recorder.onstop = () => {
        resolve({ blob: new Blob(chunks, { type }), duration, type });
        recorder = null;
        chunks = [];
      };
      recorder.onerror = (e) => reject(e.error || new Error('Yazı xətası'));
      recorder.stop();
    });
  }

  return {
    start,
    stop,
    get recording() { return recorder?.state === 'recording'; },
    elapsed: () => (recorder ? (performance.now() - startedAt) / 1000 : 0),
  };
}
