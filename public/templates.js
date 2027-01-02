// The starting board. x and y are the centre of each piece, on a 1600 x 1000 board.
let nextId = 0;
const newId = () => Date.now().toString(36) + (nextId++).toString(36) + Math.random().toString(36).slice(2, 6);
const pic = (kind, x, y, w, h, r = 0, more = {}) => ({ id: newId(), type: 'pic', src: scene(kind), x, y, w, h, r, frame: 'none', fix: 'none', fixColor: '#e8d9a8', look: 'none', zoom: 1, px: 50, py: 50, cap: '', capFont: 'Caveat', shadow: true, ...more });
const text = (t, x, y, size, more = {}) => ({ id: newId(), type: 'text', text: t, x, y, w: null, size, r: 0, font: 'Playfair Display', color: '#1f1d1a', back: '#ffe27a', dir: 'across', style: 'none', bold: false, italic: false, outline: false, align: 'center', gap: 0, line: 1.15, curve: 40, wrap: true, ...more });
const mark = (kind, x, y, w, h, color, r = 0) => ({ id: newId(), type: 'mark', kind, x, y, w, h, r, color });

const now = new Date();
const YEAR = String(now.getFullYear() + (now.getMonth() >= 9 ? 1 : 0)); // from October, plan the next year
const SIZES = { Landscape: [1600, 1000], Portrait: [1000, 1400], Square: [1200, 1200], Phone: [900, 1950] };

const starterBoard = () => ({ name: `My vision board ${YEAR}`, w: 1600, h: 1000, bg: '#fbfaf6', pattern: 'grid', items: [
  pic('mountain', 235, 285, 300, 330, -6, { frame: 'polaroid', fix: 'tape', cap: 'climb something big' }),
  pic('books', 505, 205, 250, 250, 4, { frame: 'white', fix: 'clip' }),
  pic('sea', 1350, 270, 330, 350, 5, { frame: 'polaroid', fix: 'tape', fixColor: '#f3a8a0', cap: 'two weeks by the sea' }),
  pic('home', 1070, 205, 260, 240, -4, { frame: 'white', fix: 'tape', fixColor: '#a9d4c6' }),
  pic('plant', 250, 735, 290, 310, 5, { frame: 'torn', fix: 'pin', fixColor: '#d9431e' }),
  pic('road', 560, 800, 300, 230, -5, { frame: 'white', fix: 'tape', fixColor: '#f6cf6a' }),
  pic('city', 1385, 745, 290, 310, -5, { frame: 'polaroid', fix: 'tape', cap: 'new city, new job' }),
  pic('plane', 1065, 805, 270, 250, 4, { frame: 'torn', fix: 'clip' }),
  text('MY VISION', 800, 440, 92, { style: 'cutout' }),
  text(YEAR, 800, 592, 74, { font: 'Special Elite', style: 'torn', back: '#ead2a8', r: -2 }),
  text('Work', 90, 70, 34, { font: 'Special Elite', style: 'label', back: '#ffe680', r: -8 }),
  text('Travel', 1510, 62, 34, { font: 'Special Elite', style: 'label', back: '#a6e3d4', r: 8 }),
  text('Health', 92, 935, 34, { font: 'Special Elite', style: 'label', back: '#b9e7a5', r: 8 }),
  text('one small step\nevery day', 806, 875, 44, { font: 'Caveat', bold: true, style: 'note', back: '#ffd9e2', r: 3, size: 38 }),
  text('make room for good things', 800, 330, 46, { font: 'Caveat', bold: true, color: '#d9431e', dir: 'curve', curve: 30 }),
  mark('sun', 790, 130, 130, 130, '#f4b01e'), mark('flower', 440, 530, 96, 96, '#f08bab'), mark('heart', 1130, 560, 74, 74, '#e2402f', 12),
  mark('star', 1000, 660, 70, 70, '#f4b01e', -10), mark('flower', 1540, 520, 84, 84, '#8bb8f0'), mark('leaf', 580, 600, 78, 78, '#4b8e63', -10),
] });
