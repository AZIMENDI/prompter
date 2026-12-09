// Picks the best recording format the browser supports (iPhone Safari = mp4).

const CANDIDATES = [
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm',
];

export function pickMime(isSupported) {
  return CANDIDATES.find((type) => isSupported(type)) ?? '';
}

export function extensionFor(mime) {
  return mime.startsWith('video/webm') ? 'webm' : 'mp4';
}
