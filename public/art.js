// Drawn stickers and the sample pictures used by the starting styles.
const STICKERS = {
  star: '<path d="M50 4l14 31 34 4-25 23 7 34-30-17-30 17 7-34L2 39l34-4z"/>',
  heart: '<path d="M50 92C10 62 3 44 6 28 10 8 38 4 50 27 62 4 90 8 94 28c3 16-4 34-44 64z"/>',
  sun: '<circle cx="50" cy="50" r="22"/><path d="M50 3v16M50 81v16M3 50h16M81 50h16M17 17l11 11M72 72l11 11M83 17L72 28M28 72L17 83" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>',
  flower: '<g>' + [0, 60, 120, 180, 240, 300].map(a => `<ellipse cx="50" cy="24" rx="14" ry="22" transform="rotate(${a} 50 50)"/>`).join('') + '</g><circle cx="50" cy="50" r="12" fill="#f4b832"/>',
  sparkle: '<path d="M50 2c5 32 16 43 48 48-32 5-43 16-48 48C45 66 34 55 2 50c32-5 43-16 48-48z"/>',
  leaf: '<path d="M12 90C2 40 30 8 92 8c2 60-28 88-70 76z"/><path d="M12 94C30 62 48 44 72 28" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>',
  plane: '<path d="M4 52L96 8 74 90 46 66z"/><path d="M96 8L38 60v28l12-18z" fill="#00000040"/>',
  crown: '<path d="M8 80L4 26l24 20L50 12l22 34 24-20-4 54z"/>',
  arrow: '<path d="M6 74C26 24 58 20 86 42M66 44l22 0-1-23" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',
  squiggle: '<path d="M4 50q11-26 23 0t23 0 23 0 23 0" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>',
  check: '<path d="M10 54l26 28L90 18" fill="none" stroke="currentColor" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>',
  loop: '<ellipse cx="50" cy="50" rx="46" ry="40" transform="rotate(-6 50 50)" fill="none" stroke="currentColor" stroke-width="4"/><ellipse cx="51" cy="50" rx="45" ry="43" transform="rotate(5 50 50)" fill="none" stroke="currentColor" stroke-width="3"/>',
  block: '<rect width="100" height="100"/>',
  dot: '<circle cx="50" cy="50" r="50"/>',
  arch: '<path d="M0 100V50a50 50 0 01100 0v50z"/>',
  frame: '<rect x="1" y="1" width="98" height="98" fill="none" stroke="currentColor" stroke-width="3" vector-effect="non-scaling-stroke"/>',
};
const STRETCHY = new Set(['block', 'dot', 'arch', 'frame', 'loop', 'squiggle']);
function stickerSvg(kind) {
  const art = Object.hasOwn(STICKERS, kind) ? STICKERS[kind] : STICKERS.star;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="currentColor" preserveAspectRatio="${STRETCHY.has(kind) ? 'none' : 'xMidYMid meet'}">${art}</svg>`;
}

const sky = (a, b) => `<defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="400" height="400" fill="url(#s)"/>`;
const SCENES = {
  mountain: sky('#5f9fc4', '#f6d9b8') + '<circle cx="292" cy="108" r="34" fill="#fff1cf"/><path d="M0 262L96 150l70 84 78-110 156 160v116H0z" fill="#8ba9bb"/><path d="M-20 330L150 128l190 220z" fill="#41637a"/><path d="M150 128l190 220H190l-22-90z" fill="#2f4d62"/><path d="M150 128l-46 55 22-6 18 18 20-22 26 8z" fill="#fff"/><path d="M0 330q110-50 220-14t180-22v106H0z" fill="#2f6b57"/><path d="M0 366q140-40 400 0v34H0z" fill="#1d4c3d"/>',
  sea: sky('#7cc7dc', '#fdeccb') + '<rect y="172" width="400" height="120" fill="#1f8fa6"/><rect y="172" width="400" height="34" fill="#176f8a"/><path d="M0 276q60-26 130-4t140-6 130 4v130H0z" fill="#fff"/><path d="M0 290q60-26 130-4t140-6 130 4v116H0z" fill="#efcf9c"/><path d="M262 336V190" stroke="#7b4a2b" stroke-width="7"/><path d="M170 212q92-94 186 4-46-14-62 0-32-16-62-2-30-14-62-2z" fill="#e8573a"/><path d="M232 214q8-52 32-49 22 2 30 51-32-16-62-2z" fill="#fff"/><path d="M196 352l52-26 74 18-52 28z" fill="#f7f2e6"/><path d="M196 352l52-26 14 4-50 26z" fill="#e8573a"/>',
  plane: sky('#2f6fb4', '#f8c9a4') + '<g fill="#fff"><ellipse cx="90" cy="312" rx="140" ry="42"/><ellipse cx="280" cy="342" rx="190" ry="56"/><ellipse cx="190" cy="294" rx="80" ry="30" opacity=".8"/></g><path d="M400 214L150 176l-34 10 284 92z" fill="#e6ebf0"/><path d="M400 246L116 186l284 92z" fill="#a9b6c4"/><path d="M150 176l-30-42-18 2 14 50z" fill="#d9431e"/>',
  home: sky('#a7d3df', '#fbeed3') + '<path d="M0 300q200-46 400 0v100H0z" fill="#7fa65a"/><circle cx="66" cy="222" r="58" fill="#4f7f4a"/><rect x="60" y="250" width="13" height="66" fill="#6b4a33"/><path d="M118 180h196v142H118z" fill="#fffaf0"/><path d="M216 180h98v142h-98z" fill="#eee3d0"/><path d="M96 188L216 92l120 96z" fill="#c2492d"/><path d="M216 92l120 96H216z" fill="#9f3821"/><rect x="194" y="236" width="48" height="86" rx="24" fill="#2d5f6d"/><rect x="138" y="212" width="38" height="42" fill="#f7c65b"/><rect x="262" y="212" width="38" height="42" fill="#f7c65b"/><path d="M190 322h56l40 78H150z" fill="#e9d9b8"/>',
  books: sky('#efd9c0', '#e2b995') + '<rect y="296" width="400" height="104" fill="#8d5b3c"/><g><rect x="88" y="256" width="220" height="40" fill="#24545c"/><rect x="104" y="218" width="190" height="38" fill="#d9593a"/><rect x="80" y="180" width="204" height="38" fill="#efb945"/><path d="M280 262h28v28h-28zM264 224h30v26h-30zM256 186h28v26h-28z" fill="#fff6e4"/></g><path d="M150 180q-2-60 6-62h52q8 2 6 62z" fill="#fff"/><path d="M212 132q34-4 32 18t-34 20" fill="none" stroke="#fff" stroke-width="9"/><path d="M170 104q-12-18 2-34M192 104q-12-18 2-34" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".8"/>',
  plant: sky('#f3e4d4', '#e5c8b0') + '<rect y="330" width="400" height="70" fill="#c99873"/><g fill="#2e6b4d"><path d="M200 270Q80 250 74 130q104 22 126 140z"/><path d="M204 270q4-140 122-164 6 130-122 164z"/></g><g fill="#4b8e63"><path d="M200 272Q138 160 194 60q62 96 6 212z"/><path d="M206 272q40-74 142-66-34 76-142 66z"/></g><path d="M140 262h124l-16 96h-92z" fill="#cf6240"/><path d="M204 262h60l-16 96h-36z" fill="#aa4a2d"/><rect x="132" y="252" width="140" height="24" fill="#e07a55"/>',
  road: sky('#f08a5d', '#fde2a7') + '<circle cx="204" cy="190" r="58" fill="#fff4cd"/><path d="M0 222q90-60 180-14t220-24v216H0z" fill="#9a4c5c"/><path d="M0 252q130-30 400-4v152H0z" fill="#5d3350"/><path d="M188 246h28l110 154H74z" fill="#2c2438"/><path d="M200 262h5l5 24h-12zM197 304h15l6 36h-26zM190 358h30l9 42h-47z" fill="#fde2a7"/>',
  city: sky('#1b2350', '#c4607c') + '<circle cx="300" cy="86" r="26" fill="#fdf0cf"/><path d="M0 230h50v-50h52v70h40V150h60v80h50v-70h64v60h84v180H0z" fill="#4a3b72"/><path d="M20 400V262h70V196h64v80h56V226h72v60h44v-46h60v160z" fill="#181a3d"/><g fill="#ffd36e">' + [[36, 284], [58, 284], [104, 220], [126, 220], [104, 252], [126, 288], [226, 250], [250, 250], [226, 286], [340, 268], [362, 300], [170, 300], [58, 330], [104, 330], [250, 330], [300, 316], [340, 340]].map(([x, y]) => `<rect x="${x}" y="${y}" width="11" height="15"/>`).join('') + '</g>',
};
const scene = k => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">${SCENES[k]}</svg>`);
const SAMPLES = new Set(Object.keys(SCENES).map(scene));
const isSample = it => it.type === 'pic' && SAMPLES.has(it.src);
