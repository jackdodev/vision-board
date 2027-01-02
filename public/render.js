// Turns board data into DOM. Used by the editor, the thumbnails and the image export.
const FONTS = ['Playfair Display', 'Bodoni Moda', 'Abril Fatface', 'Cinzel', 'Montserrat', 'Anton', 'Special Elite', 'Caveat', 'Homemade Apple', 'Dancing Script', 'Pacifico', 'Permanent Marker', 'Gowun Batang', 'Black Han Sans', 'Nanum Pen Script', 'Gaegu'];
const ONE_WEIGHT = new Set(['Abril Fatface', 'Anton', 'Special Elite', 'Homemade Apple', 'Pacifico', 'Permanent Marker', 'Black Han Sans', 'Nanum Pen Script']);
const HAS_ITALIC = new Set(['Playfair Display', 'Bodoni Moda', 'Montserrat']);
const CUTS = [['Abril Fatface', '#fff', '#c8321f'], ['Anton', '#17191c', '#f7e9c9'], ['Special Elite', '#1c1c1c', '#f3ead6'], ['Playfair Display', '#1c1c1c', '#ffd34d'], ['Montserrat', '#fff', '#1f6f8b'], ['Permanent Marker', '#1c1c1c', '#f5b7c4'], ['Bodoni Moda', '#fff', '#1c1c1c'], ['Anton', '#c8321f', '#fff']];

const el = (tag, cls = '', kids = []) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids);
  return e;
};
const splitChars = s => window.Intl?.Segmenter ? [...new Intl.Segmenter().segment(s)].map(x => x.segment) : [...s];
// Repeatable random numbers, so torn edges and cut letters keep their shape.
function seeded(str) {
  let h = 2166136261;
  for (const c of str) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x6d2b79f5 | 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
}
function tornEdge(id) {
  const rnd = seeded(id), n = 22, p = [], j = () => (rnd() * 3).toFixed(2);
  for (let i = 0; i < n; i++) p.push(`${i / n * 100}% ${j()}%`);
  for (let i = 0; i < n; i++) p.push(`${100 - j() / 2}% ${i / n * 100}%`);
  for (let i = n; i > 0; i--) p.push(`${i / n * 100}% ${100 - j()}%`);
  for (let i = n; i > 0; i--) p.push(`${j() / 2}% ${i / n * 100}%`);
  return `polygon(${p.join()})`;
}
const ruler = document.createElement('canvas').getContext('2d');
const weightOf = it => it.bold && !ONE_WEIGHT.has(it.font) ? 700 : 400;

function placeOnCurve(box, it) {
  ruler.font = `${it.italic && HAS_ITALIC.has(it.font) ? 'italic ' : ''}${weightOf(it)} ${it.size}px "${it.font}"`;
  const chars = splitChars(it.text.replace(/\n/g, ' '));
  const widths = chars.map(c => ruler.measureText(c).width + it.gap);
  const total = widths.reduce((a, b) => a + b, 0) || 1;
  const turn = (Math.abs(it.curve) < 2 ? 2 : it.curve) / 100 * Math.PI * 1.8, R = total / turn;
  let run = 0;
  const pts = chars.map((c, i) => {
    const a = (run + widths[i] / 2 - total / 2) / R;
    run += widths[i];
    return { c, a, x: R * Math.sin(a), y: R - R * Math.cos(a) };
  });
  const pad = it.size * .6;
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const x0 = Math.min(0, ...xs) - pad, y0 = Math.min(0, ...ys) - pad;
  const inner = el('div');
  inner.style.cssText = `position:relative;width:${Math.max(0, ...xs) + pad - x0}px;height:${Math.max(0, ...ys) + pad - y0}px`;
  for (const p of pts) {
    const s = el('span', 'ch', [p.c]);
    s.style.left = p.x - x0 + 'px';
    s.style.top = p.y - y0 + 'px';
    s.style.transform = `translate(-50%,-50%) rotate(${p.a}rad)`;
    inner.append(s);
  }
  box.append(inner);
}

// Lines hold at most this many characters, unless the piece was given a width. The text itself stays as typed.
const LINE = 30;
function breakLines(text) {
  return text.split('\n').flatMap(line => {
    const out = [];
    let left = splitChars(line);
    while (left.length > LINE) {
      const space = left.slice(0, LINE + 1).findLastIndex(c => /\s/.test(c)); // no space: cut the long word
      out.push(left.slice(0, space > 0 ? space : LINE).join(''));
      left = left.slice(space > 0 ? space + 1 : LINE);
    }
    return left.length || !out.length ? [...out, left.join('')] : out;
  }).join('\n');
}
const wraps = it => it.wrap && !it.w && it.dir === 'across';

function drawWords(node, it) {
  const words = wraps(it) ? breakLines(it.text) : it.text;
  const box = el('div', `words s-${it.style} d-${it.dir}`);
  const s = box.style;
  s.fontFamily = `"${it.font}", "Gowun Batang", serif`;
  s.fontSize = it.size + 'px';
  s.fontWeight = weightOf(it);
  if (it.italic && HAS_ITALIC.has(it.font)) s.fontStyle = 'italic';
  s.lineHeight = it.line;
  s.letterSpacing = it.gap + 'px';
  s.textAlign = it.align;
  s.setProperty('--back', it.back);
  if (it.outline && it.style !== 'cutout') {
    s.color = 'transparent';
    s.webkitTextStroke = `${Math.max(1, it.size / 45)}px ${it.color}`;
  } else s.color = it.color;
  if (it.w && it.dir === 'across') s.width = it.w + 'px'; else box.classList.add('auto');
  if (it.dir === 'curve') placeOnCurve(box, it);
  else if (it.style === 'cutout') {
    const rnd = seeded(it.id);
    let last = -1;
    for (const c of splitChars(words)) {
      if (/\s/.test(c)) { box.append(c); continue; }
      let k = Math.floor(rnd() * CUTS.length);
      if (k === last) k = (k + 1) % CUTS.length;
      last = k;
      const [font, ink, paper] = CUTS[k], cut = el('span', 'cut', [c]);
      cut.style.cssText = `font-family:"${font}","Black Han Sans",sans-serif;font-weight:${ONE_WEIGHT.has(font) ? 400 : 700};color:${ink};background:${paper};transform:rotate(${(rnd() * 14 - 7).toFixed(1)}deg);font-size:${(.85 + rnd() * .3).toFixed(2)}em`;
      box.append(cut);
    }
  } else if (it.style === 'hi') box.append(el('span', 'hi', [words]));
  else box.textContent = words;
  if (it.style === 'torn') { s.clipPath = tornEdge(it.id); node.classList.add('shadow'); }
  if (it.style === 'note') node.classList.add('shadow');
  node.append(box);
}

function placePhoto(img, it) {
  img.style.objectPosition = img.style.transformOrigin = `${it.px}% ${it.py}%`;
  img.style.transform = `scale(${it.zoom})`;
}
function drawPicture(node, it) {
  node.classList.add('f-' + it.frame, 'x-' + it.look);
  node.style.setProperty('--pad', Math.min(it.w, it.h) * .05 + 'px');
  node.style.setProperty('--cap', it.h * .17 + 'px');
  const img = el('img');
  img.alt = it.cap || '';
  img.draggable = false;
  img.src = it.src;
  placePhoto(img, it);
  const photo = el('div', 'photo', [img]), paper = el('div', 'paper', [photo]);
  if (it.frame === 'torn') paper.style.clipPath = tornEdge(it.id);
  if (it.frame === 'polaroid') {
    const cap = el('div', 'cap', [it.cap]);
    cap.style.fontFamily = `"${it.capFont}", "Nanum Pen Script", cursive`;
    cap.style.fontSize = Math.min(it.h * .1, it.w * 1.75 / Math.max(8, it.cap.length)) + 'px';
    paper.append(cap);
  }
  const lift = el('div', it.shadow ? 'shadow' : '', [paper]);
  lift.style.height = '100%';
  node.append(lift);
  if (it.fix !== 'none') {
    const fix = el('div', 'fix ' + it.fix);
    if (it.fix === 'clip') fix.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 26 66" fill="none" stroke="#7d868c" stroke-width="3" stroke-linecap="round"><path d="M7 18v34a6 6 0 0012 0V12a9 9 0 00-17 0v40"/></svg>';
    else fix.style.backgroundColor = it.fixColor;
    node.append(fix);
  }
}

function placeItem(node, it) {
  node.style.left = it.x + 'px';
  node.style.top = it.y + 'px';
  node.style.transform = `translate(-50%,-50%) rotate(${it.r}deg)`;
}
function drawItem(it) {
  const node = el('div', 'it ' + it.type);
  node.dataset.id = it.id;
  placeItem(node, it);
  // Without this, a piece near the right edge would be squeezed by the board's edge.
  if (it.type === 'text') { node.style.width = 'max-content'; drawWords(node, it); return node; }
  node.style.width = it.w + 'px';
  node.style.height = it.h + 'px';
  if (it.type === 'pic') drawPicture(node, it);
  else { node.style.color = it.color; node.innerHTML = stickerSvg(it.kind); }
  return node;
}
const painted = new WeakMap(); // board node -> its background picture
function paintBoard(node, b) {
  node.className = 'board b-' + b.pattern;
  node.style.width = b.w + 'px';
  node.style.height = b.h + 'px';
  node.style.backgroundColor = b.bg;
  if (!b.photo) { painted.delete(node); node.style.removeProperty('--photo'); return; }
  node.className = 'board b-photo';
  node.style.setProperty('--veil', b.bg + Math.round((b.fade || 0) * 2.55).toString(16).padStart(2, '0'));
  if (painted.get(node) !== b.photo) node.style.setProperty('--photo', `url("${b.photo}")`); // long, so only when it is another picture
  painted.set(node, b.photo);
}
function drawBoard(b) {
  const node = el('div');
  paintBoard(node, b);
  node.append(...b.items.map(drawItem));
  return node;
}

// ---- Save as image: the board is wrapped in an SVG with its fonts inside, then painted to a canvas.
const asDataUrl = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
async function getText(url) { const r = await fetch(url); if (!r.ok) throw new Error(url); return r.text(); }

async function fontsFor(b, node) {
  const css = await getText(document.getElementById('boardFonts').href);
  const used = new Set();
  for (const e of [node, ...node.querySelectorAll('*')]) for (const f of e.style.fontFamily.split(',')) used.add(f.trim().replace(/["']/g, '')); // one-word names lose their quotes
  const codes = [...new Set(b.items.map(i => (i.text || '') + (i.cap || '')).join(''))].map(c => c.codePointAt(0));
  const wanted = (css.match(/@font-face\s*{[^}]+}/g) || []).filter(f => {
    if (!used.has(f.match(/font-family:\s*['"]([^'"]+)/)?.[1])) return false;
    const range = f.match(/unicode-range:\s*([^;}]+)/)?.[1];
    return !range || range.split(',').some(p => {
      const [a, z = a] = p.trim().replace(/^U\+/i, '').split('-').map(h => parseInt(h, 16));
      return codes.some(c => c >= a && c <= z);
    });
  });
  const files = new Map();
  return (await Promise.all(wanted.map(async f => {
    const url = f.match(/url\(([^)]+)\)/)[1].replace(/['"]/g, '');
    if (!files.has(url)) files.set(url, fetch(url).then(r => { if (!r.ok) throw new Error('font'); return r.blob(); }).then(asDataUrl));
    return f.replace(/url\([^)]+\)/, `url(${await files.get(url)})`);
  }))).join('\n');
}

async function boardToPng(b, scale = 2) {
  await document.fonts.ready;
  const node = drawBoard(b);
  const [css, fonts] = await Promise.all([getText('board.css'), fontsFor(b, node)]);
  const style = el('style');
  style.textContent = fonts + css;
  const wrap = el('div', '', [style, node]);
  // Pasted words can hold invisible characters that XML doesn't allow.
  const xml = new XMLSerializer().serializeToString(wrap).replace(/[^\t\n\r\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${b.w * scale}" height="${b.h * scale}" viewBox="0 0 ${b.w} ${b.h}"><foreignObject width="${b.w}" height="${b.h}">${xml}</foreignObject></svg>`;
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  const c = el('canvas');
  c.width = b.w * scale; c.height = b.h * scale;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  await new Promise(r => setTimeout(r, 150)); // embedded fonts and pictures can arrive a moment after decode
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob(x => x ? ok(x) : no(new Error('empty image')), 'image/png'));
}
