// Persistence: scripts + settings in localStorage, takes (video blobs) in IndexedDB.

import { normalizeSettings } from './model.js';

const SCRIPTS_KEY = 'tp.scripts.v1';
const SETTINGS_KEY = 'tp.settings.v1';
const DB_NAME = 'tp-takes';
const STORE = 'takes';

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (err) {
    console.warn('could not read', key, err);
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.error('could not save', key, err);
    return false;
  }
}

export const loadScripts = () => {
  const list = readJson(SCRIPTS_KEY, []);
  return Array.isArray(list) ? list.filter((s) => s && typeof s.id === 'string') : [];
};
export const saveScripts = (list) => writeJson(SCRIPTS_KEY, list);
export const loadSettings = () => normalizeSettings(readJson(SETTINGS_KEY, null));
export const saveSettings = (s) => writeJson(SETTINGS_KEY, s);

export function newId() {
  return crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);
}

let dbPromise = null;
function db() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function tx(mode, run) {
  const database = await db();
  return new Promise((resolve, reject) => {
    const t = database.transaction(STORE, mode);
    const result = run(t.objectStore(STORE));
    t.oncomplete = () => resolve(result?.result ?? result);
    t.onerror = () => reject(t.error);
  });
}

export const putTake = (take) => tx('readwrite', (s) => s.put(take));
export const deleteTake = (id) => tx('readwrite', (s) => s.delete(id));
export async function listTakes() {
  const all = await tx('readonly', (s) => s.getAll());
  return [...(all || [])].sort((a, b) => b.createdAt - a.createdAt);
}
