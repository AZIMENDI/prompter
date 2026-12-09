// Low-light detection from a tiny sample of the camera preview.

const LOW_LIGHT_LUMA = 55;
const SAMPLE_SIZE = 24;

export function meanLuma(rgba) {
  let sum = 0;
  let count = 0;
  for (let i = 0; i + 2 < rgba.length; i += 4) {
    sum += 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2];
    count += 1;
  }
  return count ? sum / count : 0;
}

export function isLowLight(luma, threshold = LOW_LIGHT_LUMA) {
  return luma < threshold;
}

export function watchLight(video, onChange, intervalMs = 1200) {
  const canvas = document.createElement('canvas');
  canvas.width = SAMPLE_SIZE;
  canvas.height = SAMPLE_SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let lastState = null;

  const timer = setInterval(() => {
    if (!video.videoWidth) return;
    try {
      ctx.drawImage(video, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
      const low = isLowLight(meanLuma(ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data));
      if (low !== lastState) {
        lastState = low;
        onChange(low);
      }
    } catch (err) {
      console.warn('light sample failed', err);
    }
  }, intervalMs);

  return () => clearInterval(timer);
}
