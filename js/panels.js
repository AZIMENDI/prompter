// Bottom-sheet panels: scripts, takes, settings.

import { icon } from './icons.js';
import { wordCount, estimateSeconds, formatClock } from './text.js';
import { listTakes, deleteTake } from './store.js';
import { extensionFor } from './mime.js';

const modal = document.getElementById('modal');
const panel = document.getElementById('modalPanel');
let onCloseHooks = [];

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'html') node.innerHTML = v; // only for our own static icons
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  });
  children.filter(Boolean).forEach((c) => node.append(c));
  return node;
}

export function closeModal() {
  onCloseHooks.forEach((fn) => fn());
  onCloseHooks = [];
  modal.hidden = true;
  panel.replaceChildren();
}

function openModal(title, body, extraHead = []) {
  closeModal();
  const head = el('div', { class: 'm-head' }, [
    el('h2', { text: title }),
    el('div', { style: 'display:flex;gap:8px' }, [
      ...extraHead,
      el('button', { class: 'icon-btn', 'aria-label': 'Bağla', html: icon('close', 20), onclick: closeModal }),
    ]),
  ]);
  panel.replaceChildren(head, el('div', { class: 'm-body' }, [body]));
  modal.hidden = false;
}

modal.addEventListener('click', (e) => {
  if (e.target === modal) closeModal();
});

/* ---------- Scripts ---------- */

export function openScripts(ctx) {
  const list = el('div', { class: 'list' });
  const scripts = ctx.getScripts();
  if (!scripts.length) {
    list.append(el('div', { class: 'empty', text: 'Hələ ssenari yoxdur. Yuxarıdakı + düyməsi ilə əlavə et.' }));
  }
  scripts.forEach((s) => {
    const active = s.id === ctx.getActiveId();
    const item = el('div', { class: 'item' + (active ? ' is-active' : '') }, [
      el('button', {
        class: 'item__main', style: 'text-align:left',
        onclick: () => { ctx.setActive(s.id); closeModal(); },
      }, [
        el('div', { class: 'item__title', text: s.title }),
        el('div', { class: 'item__meta', text: `${wordCount(s.body)} söz · ~${formatClock(estimateSeconds(s.body))}` }),
      ]),
      el('button', { class: 'btn', style: 'height:38px;padding:0 14px;font-size:14px', text: 'Redaktə', onclick: () => openEditor(ctx, s.id) }),
    ]);
    list.append(item);
  });
  const add = el('button', {
    class: 'icon-btn', 'aria-label': 'Yeni ssenari', html: icon('plus', 20),
    onclick: () => openEditor(ctx, ctx.createScript()),
  });
  openModal('Ssenarilər', list, [add]);
}

function openEditor(ctx, id) {
  const script = ctx.getScripts().find((s) => s.id === id);
  if (!script) return;
  const title = el('input', { class: 'field field--title', value: script.title, placeholder: 'Başlıq', maxlength: '80' });
  const body = el('textarea', { class: 'field field--body', placeholder: 'Mətni bura yaz və ya yapışdır…' });
  body.value = script.body;

  let timer = 0;
  const save = () => ctx.updateScript(id, { title: title.value, body: body.value });
  const queueSave = () => { clearTimeout(timer); timer = setTimeout(save, 350); };
  title.addEventListener('input', queueSave);
  body.addEventListener('input', queueSave);

  const paste = el('button', {
    class: 'btn', text: 'Yapışdır',
    onclick: async () => {
      try {
        const text = await navigator.clipboard.readText();
        if (text) { body.value = body.value ? `${body.value}\n${text}` : text; save(); }
      } catch {
        ctx.toast('Yapışdırmaq alınmadı. Mətn sahəsinə uzun bas → Yapışdır.');
      }
    },
  });
  const use = el('button', {
    class: 'btn btn--primary', text: 'Bunu oxu',
    onclick: () => { clearTimeout(timer); save(); ctx.setActive(id); closeModal(); },
  });
  const del = el('button', {
    class: 'btn btn--danger', text: 'Sil',
    onclick: () => {
      if (!confirm(`"${script.title}" silinsin?`)) return;
      clearTimeout(timer);
      onCloseHooks = [];
      ctx.removeScript(id);
      openScripts(ctx);
    },
  });
  const back = el('button', { class: 'icon-btn', 'aria-label': 'Siyahı', html: icon('script', 20), onclick: () => { clearTimeout(timer); save(); openScripts(ctx); } });
  openModal('Ssenari', el('div', {}, [title, body, el('div', { class: 'row-actions' }, [del, paste, use])]), [back]);
  onCloseHooks.push(() => { clearTimeout(timer); save(); });
}

/* ---------- Takes ---------- */

export async function openTakes(ctx) {
  const grid = el('div', { class: 'takes' });
  openModal('Çəkilişlər', grid);
  const urls = [];
  onCloseHooks.push(() => urls.forEach((u) => URL.revokeObjectURL(u)));

  let takes = [];
  try {
    takes = await listTakes();
  } catch (err) {
    console.error(err);
    grid.replaceWith(el('div', { class: 'empty', text: 'Çəkilişləri oxumaq alınmadı.' }));
    return;
  }
  if (!takes.length) {
    grid.replaceWith(el('div', { class: 'empty', text: 'Hələ çəkiliş yoxdur. Mavi düyməyə bas və oxumağa başla.' }));
    return;
  }
  takes.forEach((take) => {
    const url = URL.createObjectURL(take.blob);
    urls.push(url);
    const video = el('video', { src: url + '#t=0.1', controls: '', playsinline: '', preload: 'metadata' });
    const card = el('div', { class: 'take' }, [
      video,
      el('div', { class: 'take__bar' }, [
        el('span', { text: formatClock(take.duration) }),
        el('div', { class: 'take__actions' }, [
          el('button', { class: 'icon-btn', 'aria-label': 'Yadda saxla', html: icon('share', 18), onclick: () => shareTake(take, ctx) }),
          el('button', {
            class: 'icon-btn', 'aria-label': 'Sil', html: icon('trash', 18),
            onclick: async () => {
              if (!confirm('Bu çəkiliş silinsin? Geri qaytarmaq olmayacaq.')) return;
              await deleteTake(take.id);
              card.remove();
              ctx.refreshTakes();
            },
          }),
        ]),
      ]),
    ]);
    grid.append(card);
  });
}

async function shareTake(take, ctx) {
  const stamp = new Date(take.createdAt).toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const file = new File([take.blob], `prompter-${stamp}.${extensionFor(take.type || '')}`, { type: take.type || 'video/mp4' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (err) {
      if (err?.name !== 'AbortError') ctx.toast('Paylaşmaq alınmadı.');
    }
    return;
  }
  const a = el('a', { href: URL.createObjectURL(file), download: file.name });
  document.body.append(a);
  a.click();
  a.remove();
}

/* ---------- Settings ---------- */

function row(label, sub, control) {
  return el('div', { class: 'set-row' }, [
    el('div', {}, [el('div', { class: 'set-row__label', text: label }), sub && el('div', { class: 'set-row__sub', text: sub })]),
    control,
  ]);
}

function toggle(on, onChange) {
  const sw = el('button', { class: 'switch' + (on ? ' is-on' : ''), role: 'switch', 'aria-checked': String(on) });
  sw.addEventListener('click', () => {
    const next = !sw.classList.contains('is-on');
    sw.classList.toggle('is-on', next);
    sw.setAttribute('aria-checked', String(next));
    onChange(next);
  });
  return sw;
}

function range(min, max, value, onInput) {
  const input = el('input', { type: 'range', min: String(min), max: String(max), step: '1' });
  input.value = String(value);
  input.addEventListener('input', () => onInput(Number(input.value)));
  return input;
}

export function openSettings(ctx) {
  const s = ctx.getSettings();
  const seg = el('div', { class: 'seg' });
  [['720', '720p'], ['1080', '1080p'], ['4k', '4K']].forEach(([value, label]) => {
    const b = el('button', { class: s.resolution === value ? 'is-on' : '', text: label });
    b.addEventListener('click', () => {
      seg.querySelectorAll('button').forEach((x) => x.classList.toggle('is-on', x === b));
      ctx.setSetting('resolution', value);
    });
    seg.append(b);
  });

  const body = el('div', {}, [
    row('Sürət', 'Soldakı tutacaqla da dəyişir', range(1, 10, s.speed, (v) => ctx.setSetting('speed', v))),
    row('Şrift ölçüsü', 'Sağdakı təkərlə də dəyişir', range(12, 40, s.fontSize, (v) => ctx.setSetting('fontSize', v))),
    row('Güzgü rejimi', 'Teleprompter şüşəsi üçün mətni çevirir', toggle(s.mirror, (v) => ctx.setSetting('mirror', v))),
    row('Geri sayım', 'Yazıdan əvvəl 3 saniyə', toggle(s.countdown, (v) => ctx.setSetting('countdown', v))),
    row('Video keyfiyyəti', 'Brauzer dəstəkləyən ən yaxın ölçü seçilir', seg),
    row('Səslə izləmə', 'Danışdıqca mətn özü gedir. Növbəti versiyada.', el('span', { class: 'set-row__sub', text: 'tezliklə' })),
    el('p', { class: 'set-row__sub', style: 'padding:16px 2px 0;line-height:1.6', text: 'İdarə: mətnə toxun, dayanır və ya başlayır. Barmaqla sürüşdürsən, geri-irəli gedir. Kamera panelinin yuxarısındakı xətti çəkəndə mətn sahəsi böyüyür və ya kiçilir.' }),
  ]);
  openModal('Ayarlar', body);
}
