// Pure text helpers for the script shown on the prompter.

export function toParagraphs(raw) {
  return String(raw ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

export function wordCount(raw) {
  const words = String(raw ?? '').trim().split(/\s+/).filter(Boolean);
  return words.length;
}

export function estimateSeconds(raw, wordsPerMinute = 140) {
  if (wordsPerMinute <= 0) return 0;
  return Math.round((wordCount(raw) / wordsPerMinute) * 60);
}

export function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}
