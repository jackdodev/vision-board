{
const $ = id => document.getElementById(id);
const box = $('box'), sheet = $('sheet'), host = $('boardHost'), stage = $('stage'), panel = $('panel');
let board = null, node = null, sel = null, tab = 'board', editing = null;
let past = [], future = [], lastKey = '', lastAt = 0, zoom = 1, fitted = true, replaceId = null, dragging = false, dropDrag = null, held = null, framing = null; // held: the piece picked from the list, which can be dragged even under another; framing: the piece whose picture is being moved inside its frame
const drawn = new Map(); // id -> { it, node }

// ---- Storage: boards live in this browser (IndexedDB)
const db = new Promise((ok, no) => {
  const r = indexedDB.open('vision-board', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('boards', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
db.catch(() => {});
async function store(mode, fn) {
  const t = (await db).transaction('boards', mode), r = fn(t.objectStore('boards'));
  return new Promise((ok, no) => { t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); });
}
let timer = 0, unsaved = false;
const tabs = new BroadcastChannel('vision-board');
function saveSoon() { unsaved = true; $('status').textContent = 'Saving'; clearTimeout(timer); timer = setTimeout(save, 400); }
async function save() {
  clearTimeout(timer);
  if (!board || !unsaved) return;
  unsaved = false;
  const t = editing && typed(); // words still being typed are saved too
  const b = t?.trim() ? patched(board, editing, { text: t }) : board;
  try { await store('readwrite', s => s.put({ ...b, updated: Date.now() })); tabs.postMessage('saved'); if (!unsaved) $('status').textContent = 'Saved in this browser'; }
  catch { unsaved = true; $('status').textContent = 'Not saved'; toast('This browser could not save the board. Use Backup to keep a copy.'); }
}
addEventListener('visibilitychange', () => { if (document.hidden) save(); });
addEventListener('pagehide', save);

let toastTimer = 0;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, 5000); }

// ---- Changes. Boards are never edited in place, so undo just keeps the old ones.
const current = () => board?.items.find(i => i.id === sel);
const patched = (b, id, p) => ({ ...b, items: b.items.map(i => i.id === id ? { ...i, ...p } : i) });
function change(next, key = '', fromPanel = false) {
  if (next === board) return;
  const t = Date.now();
  if (!key || key !== lastKey || t - lastAt > 900) { past.push(board); if (past.length > 100) past.shift(); }
  lastKey = key; lastAt = t; future = [];
  board = next;
  draw();
  if (!fromPanel) drawPanel();
  saveSoon();
}
const edit = (p, key, fromPanel) => sel && change(patched(board, sel, p), key && sel + key, fromPanel);
function step(from, to) {
  stopEditing();
  if (!from.length) return;
  to.push(board); board = from.pop(); lastKey = '';
  if (!current()) sel = null;
  $('name').value = board.name;
  fit(); draw(); drawPanel(); saveSoon();
}
function add(...items) {
  change({ ...board, items: [...board.items, ...items] });
  select(items.at(-1).id);
}
function remove() { if (sel) { const id = sel; sel = null; change({ ...board, items: board.items.filter(i => i.id !== id) }); } }
// New pieces go to the middle of what is on screen, a step aside if one is already exactly there.
function middle() {
  const r = stage.getBoundingClientRect(), b = sheet.getBoundingClientRect();
  const mid = (from, to, a, z) => (Math.max(from, a) + Math.min(to, z)) / 2;
  let [x, y] = spot({ clientX: mid(r.left, r.right, b.left, b.right), clientY: mid(r.top, r.bottom, b.top, b.bottom) }).map(Math.round);
  for (let n = 0; n < 50 && board.items.some(i => i.x === x && i.y === y); n++) { x = (x + 30) % board.w; y = (y + 30) % board.h; }
  return [x, y];
}
const within = (v, max) => Math.min(max, Math.max(0, v)); // the middle of a piece stays on the board, so it can't get lost
const beside = (v, max) => within(v + 30 > max ? v - 30 : v + 30, max);
function duplicate() { const i = current(); if (i) add({ ...i, id: newId(), x: beside(i.x, board.w), y: beside(i.y, board.h) }); }
function layer(where) {
  const i = current(); if (!i) return;
  const list = board.items.filter(x => x !== i), at = board.items.indexOf(i);
  list.splice({ front: list.length, back: 0, up: at + 1, down: Math.max(0, at - 1) }[where], 0, i);
  change({ ...board, items: list });
}
function select(id) {
  if (id === sel) return;
  stopEditing();
  const was = current();
  if (was?.type === 'text' && !was.text.trim()) { sel = null; change({ ...board, items: board.items.filter(i => i !== was) }); } // no invisible pieces
  const back = !id && held;
  sel = id; held = null; lastKey = ''; drawBox(); drawPanel();
  if (back) panel.querySelector(`[data-piece="${back}"]`)?.focus(); // to carry on down the list
}

// ---- Drawing
function draw() {
  paintBoard(node, board);
  const keep = new Set();
  let prev = null;
  for (const it of board.items) {
    keep.add(it.id);
    let d = drawn.get(it.id);
    if (!d || d.it !== it) {
      const o = d?.it, moved = o && Object.keys({ ...o, ...it }).every(k => o[k] === it[k] || ['x', 'y', 'r', 'px', 'py', 'zoom'].includes(k));
      if (moved) { placeItem(d.node, it); if (it.type === 'pic') placePhoto(d.node.querySelector('img'), it); d.it = it; }
      else { const n = drawItem(it); d?.node.replaceWith(n); d = { it, node: n }; drawn.set(it.id, d); }
    }
    if ((prev ? prev.nextSibling : node.firstChild) !== d.node) node.insertBefore(d.node, prev ? prev.nextSibling : node.firstChild);
    prev = d.node;
  }
  for (const [id, d] of drawn) if (!keep.has(id)) { d.node.remove(); drawn.delete(id); }
  $('undo').disabled = !past.length; $('redo').disabled = !future.length;
  drawBox();
}
const sizeOf = it => { const n = drawn.get(it.id).node; return [n.offsetWidth, n.offsetHeight]; };
function drawBox() {
  const it = current();
  box.hidden = !it || !!editing;
  if (!it) return;
  // A tiny piece gets a roomier box without side handles, so there is somewhere to hold it.
  const [w, h] = sizeOf(it).map(v => v * zoom), small = Math.min(w, h) < 64, room = v => small ? Math.max(64, v) : v;
  box.classList.toggle('small', small);
  box.classList.toggle('held', held === sel);
  box.style.cssText = `left:${it.x * zoom}px;top:${it.y * zoom}px;width:${room(w)}px;height:${room(h)}px;transform:translate(-50%,-50%) rotate(${it.r}deg)`;
  const hs = ['nw', 'ne', 'sw', 'se', 'rot', ...(small ? [] : it.type !== 'text' ? ['n', 's', 'e', 'w'] : it.dir === 'across' ? ['e', 'w'] : [])];
  if (box.dataset.hs !== hs.join()) {
    box.dataset.hs = hs.join();
    box.replaceChildren(...hs.map(k => { const i = el('i'); i.dataset.h = k; return i; }));
  }
}
function setZoom(z) {
  zoom = Math.min(3, Math.max(.1, z));
  sheet.style.width = board.w * zoom + 'px'; sheet.style.height = board.h * zoom + 'px';
  node.style.transform = `scale(${zoom})`;
  drawBox();
}
function fit() {
  if (!board || !fitted) return board && setZoom(zoom);
  const cs = getComputedStyle(stage), pad = parseFloat(cs.paddingLeft) * 2;
  setZoom(Math.min((stage.clientWidth - pad) / board.w, (stage.clientHeight - pad) / board.h));
}
new ResizeObserver(fit).observe(stage);
$('zfit').onclick = () => { fitted = true; fit(); };
// Zoom so that board point [bx, by] sits at a place on the screen.
function zoomTo(z, bx, by, cx, cy) {
  fitted = false; setZoom(z);
  const r = sheet.getBoundingClientRect();
  stage.scrollLeft += r.left + bx * zoom - cx; stage.scrollTop += r.top + by * zoom - cy;
}
const zoomAt = (z, cx, cy) => zoomTo(z, ...spot({ clientX: cx, clientY: cy }), cx, cy);
const zoomMiddle = k => { const r = stage.getBoundingClientRect(); zoomAt(zoom * k, r.left + stage.clientWidth / 2, r.top + stage.clientHeight / 2); };
$('zin').onclick = () => zoomMiddle(1.25);
$('zout').onclick = () => zoomMiddle(1 / 1.25);
// Ctrl and the wheel, which is also what a trackpad pinch sends.
stage.addEventListener('wheel', e => {
  if (!e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
  if (!dragging) zoomAt(zoom * Math.exp(-Math.max(-25, Math.min(25, e.deltaY * (e.deltaMode ? 16 : 1))) / 100), e.clientX, e.clientY);
}, { passive: false });

// ---- Changing the shape: pieces spread out, and those that were whole stay whole
function reshape(w, h) {
  if (w === board.w && h === board.h) return;
  const edge = 14, scale = (w / board.w) ** .45; // a little smaller on a narrow board, and back again on a wide one
  const items = board.items.map(it => {
    const a = it.r * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), [iw, ih] = sizeOf(it);
    const tall = iw * s + ih * c, wide = iw * c + ih * s; // the room it takes when turned
    const whole = it.x >= wide / 2 && it.x <= board.w - wide / 2 && it.y >= tall / 2 && it.y <= board.h - tall / 2;
    const x = it.x * w / board.w, y = it.y * h / board.h;
    const k = whole ? Math.min(scale, (w - edge * 2) / wide, (h - edge * 2) / tall) : scale;
    const size = it.type === 'text' ? { size: it.size * k, gap: it.gap * k, w: it.w && it.w * k } : { w: it.w * k, h: it.h * k };
    if (!whole) return { ...it, ...size, x, y }; // hung over the edge on purpose
    const keep = (v, half, max) => Math.min(max - half, Math.max(half, v));
    return { ...it, ...size, x: keep(x, wide * k / 2 + edge, w), y: keep(y, tall * k / 2 + edge, h) };
  });
  change({ ...board, w, h, items });
  fitted = true; fit();
}

// ---- View: only the board. It has its own address, #view, so the phone's back button leaves it and it can be bookmarked.
let viewing = false, cameFromEditor = false, quietTimer = 0;
// The way back shows when you move or tap, and then leaves the board alone.
function wake() {
  if (!viewing) return;
  $('leave').classList.remove('quiet');
  clearTimeout(quietTimer); quietTimer = setTimeout(() => $('leave').classList.add('quiet'), 2500);
}
for (const t of ['pointermove', 'pointerup', 'keydown']) addEventListener(t, wake);
function setView(on) {
  if (on === viewing || !board) return;
  if (on) { select(null); save(); }
  viewing = on;
  $('editor').classList.toggle('viewing', on);
  $('leave').hidden = !on;
  wake();
  fitted = true; fit();
  if (!on && document.fullscreenElement) document.exitFullscreen();
  (on ? $('leave') : $('view')).focus({ preventScroll: true });
}
function leaveView() {
  if (!viewing) return;
  if (cameFromEditor) history.back(); else { history.replaceState(null, '', location.pathname); setView(false); }
}
const followAddress = () => { const on = location.hash === '#view'; if (!on) cameFromEditor = false; setView(on); };
addEventListener('hashchange', followAddress);
$('view').onclick = () => {
  stopEditing();
  cameFromEditor = true; location.hash = 'view';
  document.documentElement.requestFullscreen?.().catch(() => {}); // not every phone has it; the view works without
};
$('leave').onclick = leaveView;
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) leaveView(); }); // Escape in full screen only reaches the browser

// ---- Moving, resizing, turning
const spot = e => { const r = sheet.getBoundingClientRect(); return [(e.clientX - r.left) / zoom, (e.clientY - r.top) / zoom]; };
const turn = (x, y, deg) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };

function track(e, move) {
  const base = board, [sx, sy] = spot(e), id = e.pointerId;
  let live = false;
  const onMove = ev => {
    if (ev.pointerId !== id) return;
    const [x, y] = spot(ev);
    if (!live && Math.hypot(x - sx, y - sy) * zoom < 4) return;
    live = dragging = true;
    board = patched(base, sel, move(x, y, x - sx, y - sy, ev.shiftKey));
    draw();
  };
  const end = keep => {
    removeEventListener('pointermove', onMove); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop);
    dragging = false; dropDrag = null;
    if (live) { const next = board; board = base; keep ? change(next) : draw(); }
  };
  const stop = ev => { if (ev.pointerId === id) end(true); };
  dropDrag = () => end(false);
  addEventListener('pointermove', onMove); addEventListener('pointerup', stop); addEventListener('pointercancel', stop);
}

host.addEventListener('pointerdown', e => {
  if (dragging || e.button) return;
  const n = e.target.closest('.it');
  if (n && n.dataset.id === editing) return;
  if (document.activeElement !== document.body) document.activeElement.blur();
  if (!n) return select(null);
  select(n.dataset.id);
  move(e);
});
function move(e) {
  const it = current();
  track(e, (x, y, dx, dy) => ({ x: within(it.x + dx, board.w), y: within(it.y + dy, board.h) }));
}
stage.addEventListener('pointerdown', e => { if (e.target === stage) select(null); });

// ---- Getting around when zoomed in: drag an empty spot, or use two fingers to move and zoom
stage.addEventListener('pointerdown', e => {
  if (e.button || e.target.closest('.it, #box') || (e.target === stage && e.pointerType === 'mouse')) return; // the mouse may be on a scrollbar
  let x = e.clientX, y = e.clientY;
  const onMove = ev => {
    if (ev.pointerId !== e.pointerId) return;
    if (!pinch) { stage.scrollLeft -= ev.clientX - x; stage.scrollTop -= ev.clientY - y; }
    x = ev.clientX; y = ev.clientY;
  };
  const stop = ev => {
    if (ev.pointerId !== e.pointerId) return;
    removeEventListener('pointermove', onMove); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop);
  };
  addEventListener('pointermove', onMove); addEventListener('pointerup', stop); addEventListener('pointercancel', stop);
});
const fingers = new Map(); // pointerId -> [x, y]
let pinch = null;
const spread = () => { const [[ax, ay], [bx, by]] = [...fingers.values()]; return [Math.hypot(ax - bx, ay - by) || 1, (ax + bx) / 2, (ay + by) / 2]; };
stage.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'touch') return;
  if (fingers.size < 2) fingers.set(e.pointerId, [e.clientX, e.clientY]);
  else return e.stopPropagation();
  if (fingers.size < 2) return;
  e.stopPropagation(); // the second finger must not pick up a piece
  dropDrag?.(); // and the first one lets go of what it had, where it was
  const [d, x, y] = spread();
  pinch = { d, zoom, at: spot({ clientX: x, clientY: y }) };
}, true);
addEventListener('pointermove', e => {
  if (!fingers.has(e.pointerId)) return;
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (!pinch) return;
  const [d, x, y] = spread();
  zoomTo(pinch.zoom * d / pinch.d, ...pinch.at, x, y);
});
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (fingers.delete(e.pointerId)) pinch = null; });

box.addEventListener('pointerdown', e => {
  const h = e.target.dataset.h, it = current();
  if (!it || dragging || e.button) return;
  e.preventDefault();
  if (!h) { document.activeElement.blur(); return move(e); }
  if (h === 'rot') return track(e, (x, y, dx, dy, shift) => {
    let r = Math.atan2(y - it.y, x - it.x) * 180 / Math.PI - 90;
    r = ((r + 540) % 360) - 180;
    if (shift) r = Math.round(r / 15) * 15; else if (Math.abs(r - Math.round(r / 90) * 90) < 3) r = Math.round(r / 90) * 90;
    return { r: Math.round(r) };
  });
  const [w, hh] = sizeOf(it), sx = /e/.test(h) ? 1 : /w/.test(h) ? -1 : 0, sy = /s/.test(h) ? 1 : /n/.test(h) ? -1 : 0;
  const words = it.type === 'text';
  track(e, (x, y, dx, dy, shift) => {
    const [lx, ly] = turn(dx, dy, -it.r);
    let nw = Math.max(20, w + lx * sx), nh = Math.max(20, hh + ly * sy), p;
    if (sx && sy && (words || !shift)) {
      // Corners keep the shape; hold Shift to stretch a picture freely.
      let k = Math.max(.05, ((w + lx * sx) * w + (hh + ly * sy) * hh) / (w * w + hh * hh));
      if (words) k = Math.min(600, Math.max(8, it.size * k)) / it.size; else k = Math.max(k, 20 / Math.min(w, hh));
      nw = w * k; nh = hh * k;
      p = words ? { size: it.size * k, gap: it.gap * k, w: it.w && it.w * k } : { w: nw, h: nh };
    } else if (words) { nh = hh; p = { w: nw }; }
    else p = { w: nw, h: nh };
    const [cx, cy] = turn((nw - w) / 2 * sx, (nh - hh) / 2 * sy, it.r); // the opposite side stays put
    return { ...p, x: it.x + cx, y: it.y + cy };
  });
});

// ---- Moving a picture inside its frame
// Only what the frame hides can be moved into view: that much picture is left over on each side.
function leftover(it) {
  const img = drawn.get(it.id).node.querySelector('img'), fw = img.offsetWidth, fh = img.offsetHeight;
  const k = Math.max(fw / (img.naturalWidth || fw), fh / (img.naturalHeight || fh)) * it.zoom;
  return [(img.naturalWidth || fw) * k - fw, (img.naturalHeight || fh) * k - fh];
}
function moveInside(e, it) {
  const [ox, oy] = leftover(it);
  if (ox < 1 && oy < 1) return toast('The whole picture is showing. Zoom in to move it.');
  const go = (from, by, over) => over < 1 ? from : Math.min(100, Math.max(0, from - by / over * 100));
  track(e, (x, y, dx, dy) => { const [lx, ly] = turn(dx, dy, -it.r); return { px: go(it.px, lx, ox), py: go(it.py, ly, oy) }; });
}
function setFraming(on) { framing = on ? sel : null; drawPanel(); }
// These come before the usual handlers, which would move the piece or swap the picture.
const inFrame = e => framing && e.target.closest('.it')?.dataset.id === framing;
host.addEventListener('pointerdown', e => {
  if (!inFrame(e) || dragging || e.button) return;
  e.stopImmediatePropagation();
  document.activeElement.blur();
  moveInside(e, current());
}, true);
host.addEventListener('dblclick', e => { if (inFrame(e)) { e.stopImmediatePropagation(); setFraming(false); } }, true);
addEventListener('keydown', e => { if (framing && e.key === 'Escape') { e.stopImmediatePropagation(); setFraming(false); } });

// ---- Typing on the board
for (const on of [host, box]) on.addEventListener('dblclick', e => {
  if (e.target.dataset.h) return;
  if (editing) return; // a double-click while typing selects a word, as usual
  const it = current();
  if (it?.type === 'pic') { replaceId = it.id; $('file').multiple = false; $('file').click(); }
  if (it?.type === 'text') startEditing();
});
// A piece of words holds at most this many characters. A longer one from before stays, but can't grow.
const MOST = 30;
const tooLong = () => toast(`Words can be up to ${MOST} characters.`);
const countOf = t => `${splitChars(t).length} of ${MOST} characters`;
const shown = f => f.value ?? f.innerText.replace(/\n$/, '');
function cursor(f) {
  if (f.value !== undefined) return f.selectionEnd;
  const r = getSelection().getRangeAt(0), upTo = r.cloneRange();
  upTo.setStart(f, 0);
  return upTo.toString().length;
}
function limit(f) {
  let before = shown(f);
  f.addEventListener('beforeinput', e => {
    if (!e.inputType.startsWith('insert') || e.isComposing || e.inputType === 'insertCompositionText') return;
    const text = /LineBreak|Paragraph/.test(e.inputType) ? '\n' : e.data ?? e.dataTransfer?.getData('text/plain') ?? '';
    const marked = f.value === undefined ? getSelection().toString() : f.value.slice(f.selectionStart, f.selectionEnd);
    const room = Math.max(0, MOST - splitChars(shown(f)).length + splitChars(marked).length), chars = splitChars(text);
    if (chars.length <= room) return;
    e.preventDefault(); tooLong();
    if (room) document.execCommand('insertText', false, chars.slice(0, room).join('')); // as much as fits
  });
  // Letters put together from several keys, such as Korean, and words from a phone's keyboard can't be stopped beforehand.
  f.addEventListener('compositionstart', () => before = shown(f));
  f.addEventListener('compositionend', () => {
    const over = splitChars(shown(f)).length - Math.max(MOST, splitChars(before).length);
    if (over <= 0) return;
    // Take the extra letters off where they were typed, just before the cursor.
    const at = cursor(f), head = splitChars(shown(f).slice(0, at)).slice(0, -over).join('');
    const all = head + shown(f).slice(at);
    if (f.value === undefined) { f.textContent = all; getSelection().setPosition(f.firstChild || f, head.length); }
    else { f.value = all; f.setSelectionRange(head.length, head.length); }
    tooLong();
    f.dispatchEvent(new InputEvent('input', { bubbles: true }));
  });
}
function startEditing() {
  const it = current();
  if (it.style === 'cutout' || it.dir === 'curve') { const t = panel.querySelector('textarea'); t.focus(); t.select(); return; }
  const n = drawn.get(it.id).node, w = n.querySelector('.hi') || n.querySelector('.words');
  editing = it.id;
  n.classList.add('editing');
  w.contentEditable = 'plaintext-only';
  limit(w);
  w.focus();
  getSelection().selectAllChildren(w);
  w.onblur = stopEditing;
  w.oninput = () => { const c = panel.querySelector('.count'); if (c) c.textContent = countOf(typed()); saveSoon(); };
  drawBox();
}
const typed = () => drawn.get(editing).node.querySelector('[contenteditable]').innerText.replace(/\n$/, '');
function stopEditing() {
  if (!editing) return;
  const id = editing, d = drawn.get(id);
  const t = typed();
  editing = null;
  node.scrollLeft = node.scrollTop = 0; // the browser moves the board's contents to follow the cursor
  d.node.querySelector('[contenteditable]').onblur = null;
  drawn.set(id, { ...d, it: null }); // force a clean redraw
  const it = board.items.find(i => i.id === id);
  if (!t.trim()) { if (sel === id) sel = null; change({ ...board, items: board.items.filter(i => i !== it) }); }
  else if (t !== it.text) {
    // Typing often ends with a click in the panel. Rebuilding the panel here would swallow that click.
    change(patched(board, id, { text: t }), '', true);
    const f = panel.querySelector('textarea');
    if (f) f.value = t;
  } else { draw(); saveSoon(); }
}

// ---- Pictures
async function shrink(file, most = 1800) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const iw = img.naturalWidth || 800, ih = img.naturalHeight || 800, k = Math.min(1, most / Math.max(iw, ih));
    const c = el('canvas');
    c.width = Math.round(iw * k); c.height = Math.round(ih * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    let src = c.toDataURL('image/webp', .88);
    // Safari can't make WebP and hands back a PNG, which is several times larger for a photo.
    if (!src.startsWith('data:image/webp') && !seeThrough(c)) src = c.toDataURL('image/jpeg', .88);
    return { src, ratio: iw / ih };
  } finally { URL.revokeObjectURL(url); }
}
function seeThrough(c) {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 255) return true;
  return false;
}
// Pictures go into the given sample pieces first, keeping their frame and place. The rest become new pieces.
async function addPictures(files, at, samples = []) {
  const target = replaceId, home = board.id;
  replaceId = null;
  const made = [], start = at || middle();
  let failed = 0, done = 0;
  // Each picture lands a little further along, starting again from the other side at the edge.
  const along = (from, by, max) => by && from + by > max - 80 ? 80 + (from + by - 80) % (max - 160) : from + by;
  for (const f of files) {
    if (files.length > 1) toast(`Adding picture ${++done} of ${files.length}`);
    try {
      const { src, ratio } = await shrink(f);
      if (target) { if (board?.id === home) change(patched(board, target, { src, px: 50, py: 50, zoom: 1 })); return; }
      const n = made.length, w = Math.sqrt(110000 * ratio);
      made.push(pic('sea', along(start[0], n * 46, board.w), along(start[1], n * 40, board.h), w, w / ratio, 0, { src }));
    } catch { failed++; }
  }
  if (made.length && board?.id === home) {
    const into = new Map(board.items.filter(i => samples.includes(i.id)).map((i, n) => [i.id, made[n]]).filter(([, p]) => p));
    const rest = made.slice(into.size);
    if (into.size) change({ ...board, items: [...board.items.map(i => into.has(i.id) ? { ...i, src: into.get(i.id).src, px: 50, py: 50, zoom: 1 } : i), ...rest] });
    else add(...rest);
    if (into.size && rest.length) select(rest.at(-1).id);
  }
  if (done) $('toast').hidden = true;
  if (failed) toast(`${failed} file${failed > 1 ? 's' : ''} could not be opened as a picture. Try JPG, PNG or WebP.`);
}
$('backFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const { src } = await shrink(f, 2400);
    change({ ...board, photo: src, fade: board.photo ? board.fade : 30 });
  } catch { toast('That file could not be opened as a picture. Try JPG, PNG or WebP.'); }
};
let fillSamples = false;
const sampleIds = () => board.items.filter(isSample).map(i => i.id);
$('file').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) addPictures(f, null, fillSamples && !replaceId ? sampleIds() : []); };
$('file').oncancel = () => replaceId = null;
const choose = fill => { replaceId = null; fillSamples = fill; $('file').multiple = true; $('file').click(); };
for (const t of ['dragenter', 'dragover']) $('editor').addEventListener(t, e => { e.preventDefault(); if (!viewing) sheet.classList.add('drop'); });
$('editor').addEventListener('dragleave', e => { if (!e.relatedTarget) sheet.classList.remove('drop'); });
$('editor').addEventListener('drop', e => {
  e.preventDefault(); sheet.classList.remove('drop');
  if (viewing) return;
  const f = [...e.dataTransfer.files], [x, y] = spot(e);
  replaceId = null;
  const on = board.items.find(i => i.id === e.target.closest('.it')?.dataset.id);
  if (f.length) addPictures(f, [Math.min(board.w, Math.max(0, x)), Math.min(board.h, Math.max(0, y))], on && isSample(on) ? [on.id] : []);
  else toast('Save that picture to your computer first, then drop the file here.');
});
const typing = () => editing || /^(TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || document.activeElement.matches('input:not([type=range],[type=color])');
addEventListener('paste', e => {
  if (!board || viewing || typing()) return;
  const f = [...e.clipboardData.files].filter(x => x.type.startsWith('image/')), t = e.clipboardData.getData('text/plain').trim();
  replaceId = null;
  if (f.length) addPictures(f); else if (t) {
    const chars = splitChars(t);
    add(text(chars.slice(0, MOST).join('').trim(), ...middle(), 48));
    if (chars.length > MOST) tooLong();
  }
});

// ---- Options panel
const COLORS = ['#1f1d1a', '#ffffff', '#c8321f', '#f2603c', '#f4b01e', '#ffe27a', '#4b8e63', '#143c36', '#1f6f8b', '#8bb8f0', '#f2a7b5', '#ead2a8'];
const head = t => el('h3', '', [t]);
const button = (label, fn, cls) => { const b = el('button', cls, [label]); b.onclick = fn; return b; };
function choice(label, options, value, pickFn) {
  const row = el('div', 'row', Object.entries(options).map(([k, name]) => { const b = button(name, () => pickFn(k), k === value ? 'on' : ''); b.setAttribute('aria-pressed', k === value); return b; }));
  return [head(label), row];
}
function color(label, value, fn) {
  const more = el('input'); more.type = 'color'; more.value = value; more.setAttribute('aria-label', label + ', any colour');
  const row = el('div', 'sw', COLORS.map(c => { const b = button('', () => fn(c, false), c === value ? 'on' : ''); b.style.background = c; b.setAttribute('aria-label', `${label} ${c}`); return b; }));
  more.oninput = () => fn(more.value, true);
  row.append(more);
  return [head(label), row];
}
function slider(label, value, min, max, st, fn) {
  const i = el('input'), o = el('output', '', [String(Math.round(value * 100) / 100)]);
  Object.assign(i, { type: 'range', min, max, step: st }); i.value = value;
  i.oninput = () => { o.textContent = i.value; fn(+i.value); };
  return el('label', 'slide', [label, i, o]);
}
function field(tag, label, value, fn) {
  const f = el(tag); if (tag === 'input') f.type = 'text';
  f.value = value; f.setAttribute('aria-label', label); f.oninput = () => fn(f.value);
  return f;
}
function fontList(value, fn) {
  return el('div', 'fonts', FONTS.map(f => { const b = button(/Gowun|Han Sans|Nanum|Gaegu/.test(f) ? f + ' 한글' : f, () => fn(f), f === value ? 'on' : ''); b.style.fontFamily = `"${f}"`; return b; }));
}
function common() {
  return [head('Arrange'), el('div', 'row', [button('To front', () => layer('front')), button('Forward', () => layer('up')), button('Backward', () => layer('down')), button('To back', () => layer('back'))]),
    head('Piece'), el('div', 'row', [button('Duplicate', duplicate), button('Delete', remove)])];
}
const live = key => v => edit({ [key]: v }, key, true);

function picPanel(it) {
  return [el('h2', '', ['Picture']), button('Replace picture', () => { replaceId = it.id; $('file').multiple = false; $('file').click(); }, framing ? 'wide' : 'main wide'),
    button(framing ? 'Done' : 'Move picture in frame', () => setFraming(!framing), framing ? 'main wide' : 'wide'),
    ...(framing ? [el('p', 'under', ['Drag the picture on the board, or use the arrow keys. Zoom is further down.'])] : []),
    ...choice('Frame', { none: 'None', polaroid: 'Polaroid', white: 'White edge', torn: 'Torn', round: 'Rounded', circle: 'Circle', arch: 'Arch' }, it.frame, k => edit({ frame: k })),
    ...(it.frame === 'polaroid' ? [head('Caption'), field('input', 'Caption', it.cap, live('cap')), head('Caption font'), fontList(it.capFont, f => edit({ capFont: f }))] : []),
    ...choice('Held by', { none: 'Nothing', tape: 'Tape', pin: 'Pin', clip: 'Paper clip' }, it.fix, k => edit({ fix: k })),
    ...(it.fix === 'tape' || it.fix === 'pin' ? color('Tape or pin colour', it.fixColor, (c, l) => edit({ fixColor: c }, 'fixColor', l)) : []),
    ...choice('Look', { none: 'Original', bw: 'Black & white', warm: 'Warm', faded: 'Faded', vivid: 'Vivid' }, it.look, k => edit({ look: k })),
    ...choice('Shadow', { on: 'On', off: 'Off' }, it.shadow ? 'on' : 'off', k => edit({ shadow: k === 'on' })),
    head('Crop and angle'), slider('Zoom', it.zoom, 1, 4, .05, live('zoom')), slider('Left–right', it.px, 0, 100, 1, live('px')), slider('Up–down', it.py, 0, 100, 1, live('py')), slider('Angle', it.r, -180, 180, 1, live('r')),
    ...common()];
}
function wordsField(it) {
  const count = el('p', 'count', [countOf(it.text)]);
  const f = field('textarea', 'Words', it.text, t => { count.textContent = countOf(t); edit({ text: t }, 'text', true); });
  limit(f);
  return [f, count];
}
function textPanel(it) {
  const curve = it.dir === 'curve';
  return [el('h2', '', ['Words']), ...wordsField(it),
    ...choice('Direction', { across: 'Across', up: 'Up', down: 'Down', stack: 'Stacked', curve: 'Curved' }, it.dir, k => edit({ dir: k })),
    ...(curve ? [slider('Bend', it.curve, -100, 100, 1, live('curve'))] : []),
    ...choice('Written on', { none: 'Nothing', label: 'Label', hi: 'Highlighter', note: 'Sticky note', torn: 'Torn paper', ...(curve ? {} : { cutout: 'Cut-out letters' }) }, it.style, k => edit({ style: k })),
    ...(it.style === 'cutout' && !curve ? [] : [
      head('Font'), fontList(it.font, f => edit({ font: f })),
      head('Weight and shape'), el('div', 'row', [['bold', 'Bold', !ONE_WEIGHT.has(it.font)], ['italic', 'Italic', HAS_ITALIC.has(it.font)], ['outline', 'Outline', true]].map(([k, n, ok]) => { const b = button(n, () => edit({ [k]: !it[k] }), it[k] && ok ? 'on' : ''); b.disabled = !ok; b.setAttribute('aria-pressed', !!it[k]); return b; })),
      ...color('Colour', it.color, (c, l) => edit({ color: c }, 'color', l)),
      ...(['none', 'cutout'].includes(it.style) ? [] : color('Paper colour', it.back, (c, l) => edit({ back: c }, 'back', l)))]),
    ...(curve ? [] : choice('Line up', { left: 'Left', center: 'Centre', right: 'Right' }, it.align, k => edit({ align: k }))),
    head('Size and spacing'), slider('Size', it.size, 8, 400, 1, live('size')), slider('Letters', it.gap, -10, 60, 1, live('gap')),
    ...(curve ? [] : [slider('Lines', it.line, .7, 2.5, .05, live('line'))]), slider('Angle', it.r, -180, 180, 1, live('r')),
    ...common()];
}
function markPanel(it) {
  return [el('h2', '', ['Sticker']), ...color('Colour', it.color, (c, l) => edit({ color: c }, 'color', l)), head('Angle'), slider('Angle', it.r, -180, 180, 1, live('r')), ...common()];
}
function backPicture() {
  return [head('Background picture'), slider('Fade', board.fade, 0, 90, 5, v => change({ ...board, fade: v }, 'fade', true)),
    el('p', '', ['Fading mixes in the background colour, so your pieces stand out.']),
    el('div', 'row', [button('Change picture', () => $('backFile').click()), button('Remove picture', () => change({ ...board, photo: '', fade: 0 }))])];
}
function addPanel() {
  if (tab === 'text') return [el('h2', '', ['Add words']), el('p', '', ['Click one, then double-click it on the board to type.']),
    el('div', 'row', [['Headline', 'Your headline', 100, {}], ['Handwritten', 'a little note', 64, { font: 'Caveat', bold: true }], ['Typewriter label', 'my goal', 40, { font: 'Special Elite', style: 'label' }], ['Sticky note', 'remember\nthis', 44, { font: 'Nanum Pen Script', style: 'note' }], ['Torn paper', 'one day', 60, { font: 'Special Elite', style: 'torn', back: '#ead2a8' }], ['Cut-out letters', 'DREAM BIG', 90, { style: 'cutout' }], ['Sideways', 'GO FURTHER', 110, { font: 'Anton', dir: 'up' }], ['Curved', 'good things are coming', 54, { font: 'Dancing Script', bold: true, dir: 'curve' }], ['Outline', YEAR, 170, { font: 'Abril Fatface', outline: true }], ['Highlighter', 'say yes first', 50, { font: 'Montserrat', bold: true, style: 'hi' }]].map(([n, t, s, m]) => button(n, () => add(text(t, ...middle(), s, m)))))];
  if (tab === 'mark') return [el('h2', '', ['Add a sticker']), el('div', 'pics', Object.keys(STICKERS).map(k => { const c = { star: '#f4b01e', sun: '#f4b01e', leaf: '#4b8e63', flower: '#f08bab', plane: '#1f6f8b' }[k] || '#c8321f'; const b = button('', () => add(mark(k, ...middle(), 160, 160, c))); b.innerHTML = stickerSvg(k); b.style.color = c; b.setAttribute('aria-label', k); return b; }))];
  const samples = tab === 'pic' ? sampleIds() : [], left = `${samples.length} sample picture${samples.length > 1 ? 's' : ''}`;
  if (tab === 'pic') return [el('h2', '', ['Add pictures']),
    ...(samples.length ? [button('Swap in my pictures', () => choose(true), 'main wide'), el('p', 'under', [`Choose several at once. They take the place of the ${left} and keep the frames. Extra ones are added to the board.`])] : []),
    button(samples.length ? 'Add as new pieces' : 'Choose pictures', () => choose(false), samples.length ? 'wide' : 'main wide'),
    ...(samples.length ? [button(`Remove the ${left}`, () => { change({ ...board, items: board.items.filter(i => !isSample(i)) }); toast('Samples removed. Undo brings them back.'); }, 'wide')] : []),
    el('p', '', []), el('p', '', [samples.length ? 'You can also drop a file on a sample to swap it, drop files anywhere else to add them, or copy a picture and press Ctrl+V.' : 'You can also drop files on the board, or copy a picture and press Ctrl+V.'])];
  const size = Object.keys(SIZES).find(k => SIZES[k][0] === board.w && SIZES[k][1] === board.h);
  return [el('h2', '', ['Board']), el('p', '', ['Click a piece to change it. Double-click a picture to swap in your own, or words to retype them.']),
    ...color('Background', board.bg, (c, l) => change({ ...board, bg: c }, 'bg', l)),
    ...(board.photo ? backPicture() : choice('Paper', { plain: 'Plain', grid: 'Grid', dots: 'Dots', lines: 'Lined', cork: 'Cork', glow: 'Soft light' }, board.pattern, k => change({ ...board, pattern: k }))),
    ...(board.photo ? [] : [button('Use a picture as background', () => $('backFile').click(), 'wide below')]),
    ...choice('Shape', Object.fromEntries(Object.keys(SIZES).map(k => [k, k])), size, k => reshape(...SIZES[k])), head(''), el('p', '', ['Changing the shape spreads the pieces out again and keeps them on the board. They get a little smaller on a narrow one.']),
    ...pieceList(),
    head('Whole board'), el('div', 'row', [button('Open a backup', () => $('copyFile').click()), button('Clear board', () => { change({ ...board, items: [] }); toast('Board cleared. Undo brings it back.'); })]), ...installPart()];
}
// All pieces in a list: reaches those hidden under others, and works from the keyboard
const KINDS = { pic: 'Picture', text: 'Words', mark: 'Sticker' };
function pieceRow(it) {
  const thumb = el('span', 'thumb');
  if (it.type === 'pic') { const i = el('img'); i.src = it.src; i.alt = ''; thumb.append(i); }
  else if (it.type === 'mark') { thumb.innerHTML = stickerSvg(it.kind); thumb.style.color = it.color; }
  else { thumb.textContent = 'Aa'; thumb.style.fontFamily = `"${it.font}"`; }
  const words = (it.type === 'text' ? it.text : it.type === 'mark' ? it.kind : it.frame === 'polaroid' ? it.cap : '').replace(/\s+/g, ' ').trim();
  const b = button('', () => { select(it.id); held = it.id; drawBox(); panel.scrollTop = 0; });
  b.dataset.piece = it.id;
  b.append(thumb, el('span', 'what', [words || KINDS[it.type]]));
  b.setAttribute('aria-label', KINDS[it.type] + (words ? ': ' + words : ''));
  return b;
}
function pieceList() {
  if (!board.items.length) return [];
  return [head('All pieces, front to back'), el('div', 'pieces', [...board.items].reverse().map(pieceRow)),
    el('p', 'under', ['Pick one here if another piece covers it. You can then drag it, or bring it to the front.'])];
}
let panelFor = '';
function drawPanel() {
  if (!board) return;
  if (framing !== sel) framing = null; // picking another piece ends it
  for (const e of [box, host]) e.classList.toggle('framing', !!framing);
  const it = current(), key = it ? it.id : tab, top = panelFor === key ? panel.scrollTop : 0;
  const from = panelFor === key && panel.contains(document.activeElement) ? document.activeElement : null; // so the keyboard can carry on
  const list = panelFor === key ? panel.querySelector('.fonts')?.scrollTop : null;
  panelFor = key;
  panel.replaceChildren(...(it ? { pic: picPanel, text: textPanel, mark: markPanel }[it.type](it) : addPanel()));
  const name = n => n.tagName + (n.getAttribute('aria-label') || n.textContent);
  if (from) [...panel.querySelectorAll('button,input,textarea')].find(n => name(n) === name(from))?.focus({ preventScroll: true });
  panel.scrollTop = top;
  const f = panel.querySelector('.fonts');
  if (f) { const on = f.querySelector('.on'); f.scrollTop = list ?? (on ? on.offsetTop - f.offsetTop - 60 : 0); }
  for (const b of $('rail').children) b.classList.toggle('on', !it && b.dataset.add === tab);
}
$('rail').onclick = e => { const t = e.target.dataset.add; if (t) { tab = t; select(null); drawPanel(); } };

// ---- Top bar and keys
$('undo').onclick = () => step(past, future);
$('redo').onclick = () => step(future, past);
$('name').oninput = e => change({ ...board, name: e.target.value }, 'name', true);
const fileName = ext => (board.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'vision board') + ext;
const download = (blob, ext) => {
  const a = el('a'); a.href = URL.createObjectURL(blob);
  a.download = fileName(ext);
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};
$('backup').onclick = () => { stopEditing(); download(new Blob([JSON.stringify({ kind: 'vision-board', board })], { type: 'application/json' }), '.json'); };
// On a phone a download ends up among the files. The share sheet can put it in the photos or send it.
// Sharing has to start from a tap, and making the image takes too long for that, so there is a second button.
const ready = $('ready');
function handOver(blob) {
  const file = new File([blob], fileName('.png'), { type: 'image/png' });
  if (!matchMedia('(pointer:coarse)').matches || !navigator.canShare?.({ files: [file] })) return download(blob, '.png');
  const img = ready.querySelector('img'), note = ready.querySelector('p');
  img.src = URL.createObjectURL(blob); note.textContent = '';
  $('share').onclick = async () => {
    try { await navigator.share({ files: [file] }); ready.close(); }
    catch (err) { if (err.name !== 'AbortError') note.textContent = 'Sharing did not work here. Download the file instead.'; }
  };
  $('keep').onclick = () => { download(blob, '.png'); ready.close(); };
  ready.onclose = () => { URL.revokeObjectURL(img.src); img.removeAttribute('src'); };
  ready.showModal();
}
$('shut').onclick = () => ready.close();
// Keys and pasting must not change the board behind it.
for (const t of ['keydown', 'paste']) addEventListener(t, e => { if (ready.open) e.stopImmediatePropagation(); }, true);
$('png').onclick = async () => {
  stopEditing();
  const b = $('png'), label = [...b.childNodes]; b.disabled = true; b.textContent = 'Making image';
  try { handOver(await boardToPng(board)); }
  catch (err) { console.error(err); toast('The image could not be made. Check your internet connection (fonts are needed) and try again.'); }
  b.disabled = false; b.replaceChildren(...label);
};
addEventListener('keydown', e => {
  if (!board) return;
  if (viewing) { if (e.key === 'Escape') leaveView(); return; }
  if (dragging) { if (e.key === 'Escape') dropDrag?.(); return; } // a piece being dragged is not in the history yet
  if (e.key === 'Escape') { if (editing) stopEditing(); else select(null); return; }
  if (typing()) return;
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? step(future, past) : step(past, future); }
  else if (mod && k === 'y') { e.preventDefault(); step(future, past); }
  else if (mod && k === 'd') { e.preventDefault(); duplicate(); }
  else if (mod || !current()) return;
  else if (k === 'delete' || k === 'backspace') { e.preventDefault(); remove(); }
  else if (k === ']') layer('up');
  else if (k === '[') layer('down');
  else if (k.startsWith('arrow') && document.activeElement.type !== 'range') {
    e.preventDefault();
    const d = e.shiftKey ? 20 : 2, it = current();
    if (framing) {
      const go = (v, less, more) => Math.min(100, Math.max(0, v + (k === less ? -1 : k === more ? 1 : 0) * d));
      return edit({ px: go(it.px, 'arrowright', 'arrowleft'), py: go(it.py, 'arrowdown', 'arrowup') }, 'inside');
    }
    edit({ x: within(it.x + (k === 'arrowright' ? d : k === 'arrowleft' ? -d : 0), board.w), y: within(it.y + (k === 'arrowdown' ? d : k === 'arrowup' ? -d : 0), board.h) }, 'move');
  }
});

// ---- The one board
function open(b) {
  board = b; past = []; future = []; sel = null; tab = 'board'; fitted = true; lastKey = ''; unsaved = false;
  drawn.clear();
  node = el('div'); host.replaceChildren(node);
  $('editor').hidden = false;
  $('name').value = b.name; $('status').textContent = '';
  draw(); fit(); drawPanel();
  followAddress();
}
// A backup may come from anywhere, so keep only known fields of the right kind.
function clean(d) {
  const b = d?.board;
  if (d?.kind !== 'vision-board' || !Array.isArray(b?.items)) throw new Error('not a backup');
  const num = (v, a, z, or) => Number.isFinite(v) ? Math.min(z, Math.max(a, v)) : or;
  const hex = (v, or) => /^#[0-9a-f]{6}$/i.test(v) ? v : or;
  const ids = new Set();
  const like = (v, base) => {
    const o = { ...base };
    // Torn edges and cut-out letters are drawn from the id, so keep it.
    if (/^[a-z0-9]{1,40}$/i.test(v.id) && !ids.has(v.id)) o.id = v.id;
    ids.add(o.id);
    for (const k in base) if (typeof v[k] === typeof base[k] && k !== 'id') o[k] = v[k];
    for (const k of ['color', 'back', 'fixColor']) if (k in o) o[k] = hex(o[k], base[k]);
    for (const k of ['frame', 'fix', 'look', 'dir', 'style']) if (k in o && !/^[a-z]+$/.test(o[k])) o[k] = base[k];
    for (const k of ['font', 'capFont']) if (k in o && !FONTS.includes(o[k])) o[k] = base[k];
    for (const k in o) if (typeof o[k] === 'number' && !Number.isFinite(o[k])) o[k] = base[k];
    return o;
  };
  const items = b.items.filter(v => v && typeof v === 'object').map(v => {
    if (v.type === 'text') return { ...like(v, text('', 0, 0, 40)), w: num(v.w, 20, 5000, null) };
    if (v.type === 'mark') return like(v, mark('star', 0, 0, 100, 100, '#c8321f'));
    const p = like(v, pic('sea', 0, 0, 300, 300));
    return p.src.startsWith('data:image/') ? p : { ...p, src: scene('sea') };
  });
  return { id: board.id, name: String(b.name || 'Vision board').slice(0, 60), w: num(b.w, 200, 4000, 1600), h: num(b.h, 200, 4000, 1000), bg: hex(b.bg, '#ffffff'), pattern: /^[a-z]+$/.test(b.pattern) ? b.pattern : 'plain',
    ...(/^data:image\/[a-z+]+;base64,[a-z0-9+/=]+$/i.test(b.photo) ? { photo: b.photo, fade: num(b.fade, 0, 90, 30) } : {}), items };
}
$('copyFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  try {
    const b = clean(JSON.parse(await f.text()));
    stopEditing(); sel = null; change(b);
    $('name').value = b.name; fitted = true; fit();
    toast('Backup opened. Undo brings back the board you had.');
  } catch { toast('That file is not a vision board backup.'); }
};
// Curved words are measured, so draw again once their fonts have arrived.
document.fonts.addEventListener('loadingdone', () => { if (board && !editing && !dragging) { for (const [id, d] of drawn) if (d.it?.dir === 'curve') drawn.set(id, { ...d, it: null }); draw(); }});

async function load() {
  let b = null;
  try {
    b = await store('readonly', s => s.get('main'));
    if (!b) {
      // Earlier versions kept several boards: carry on with the newest scrapbook one. The others stay stored, unused.
      const old = (await store('readonly', s => s.getAll())).sort((x, y) => y.updated - x.updated);
      b = { ...(old.find(o => o.items.some(i => i.style === 'cutout')) || starterBoard()), id: 'main' };
      open(b); saveSoon();
      return;
    }
  } catch {
    // Not saved under 'main', so a board that could not be read is never overwritten.
    open({ ...starterBoard(), id: newId() });
    toast('This browser could not open your saved board. Use Backup to keep your work.');
    return;
  }
  open(b);
  $('status').textContent = 'Saved in this browser';
}
// ---- Installing, and opening without internet
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
let askInstall = null;
function installPart() {
  if (installed) return [];
  const how = askInstall ? [button('Install', async () => { const ask = askInstall; askInstall = null; await ask.prompt(); drawPanel(); })]
    : [el('p', '', ['On a phone, choose Add to Home Screen in the browser menu (on iPhone, under Share).'])];
  return [head('Keep it on your home screen'), ...how, el('p', 'under', ['It opens like an app, also without internet. If it starts with the sample board, open a backup of yours there.'])];
}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); askInstall = e; if (!sel && tab === 'board') drawPanel(); });
addEventListener('appinstalled', () => { askInstall = null; navigator.storage?.persist?.(); drawPanel(); });
if (installed) navigator.storage?.persist?.(); // ask the browser not to clear the board when space runs low
if (navigator.serviceWorker) {
  // Once the worker listens, ask for the fonts again so that it keeps them: those on screen, and those an image export needs.
  const keepFonts = () => setTimeout(() => {
    if (board) fontsFor(board, drawBoard(board)).catch(() => {});
    for (const r of performance.getEntriesByType('resource')) if (/^https:\/\/fonts\./.test(r.name)) fetch(r.name).catch(() => {});
  }, 1000);
  if (navigator.serviceWorker.controller) keepFonts(); else navigator.serviceWorker.addEventListener('controllerchange', keepFonts, { once: true });
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
// A second tab picks up what was saved in the first, instead of overwriting it later.
tabs.onmessage = async () => {
  const idle = () => board && !unsaved && !editing && !dragging;
  if (!idle()) return;
  const b = await store('readonly', s => s.get(board.id)).catch(() => null);
  if (!b || !idle()) return;
  if (lastKey !== 'tab') past.push(board);
  lastKey = 'tab'; future = []; board = b;
  if (!current()) sel = null;
  $('name').value = b.name;
  fit(); draw(); drawPanel();
};
load();
}
