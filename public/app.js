import { GOLD, MOTIFS, YARNS as WOOL } from './pattern.js';

const YARNS = { ...WOOL, [GOLD[0]]: GOLD[1] };

const S = 8, COLS = 100, YOKE = 34, BAND = 12, L = 20, R = 80; // stitch size, sweater grid, body columns
const ACCENT = '#ffc900', SLEEVE_END = 118;
const LETTERS = {
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'], A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'], K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'], S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
};
const word = (w) => Array.from({ length: 7 }, (_, r) => [...w].map((c) => LETTERS[c][r]).join('.'));
const TITLE = [[word('NANI'), 13], [word('KNITS'), 23]];

const $ = (q) => document.querySelector(q);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
const day = (d) => new Date(d).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

function stitchAt(rows, r, c) {
  const end = YOKE + rows.length * BAND;
  const inBody = c >= L && c < R && r < end + 4;
  const neck = ((c - 49.5) / 13) ** 2 + (r / 9) ** 2 < 1;
  if (neck) return null;
  if (r < 14 && (c < 34 - r * 2.4 || c > 65 + r * 2.4)) return null; // shoulders
  if (!inBody) {
    if (r > SLEEVE_END || (r > 24 && (c === L - 1 || c === L - 2 || c === R || c === R + 1))) return null;
    if (r > SLEEVE_END - 6) return c % 2 ? '#6f2dbd' : '#ffc900'; // cuffs
    const row = rows[(r >> 3) % rows.length];
    return YARNS[(r + (c >> 1)) % 4 < 2 ? row.yarn_a : row.yarn_b];
  }
  if (r >= end) return c % 2 ? '#d3122a' : '#1f6b3a'; // hem
  if (r < YOKE) {
    if (((c - 49.5) / 16) ** 2 + (r / 12) ** 2 < 1) return c % 2 ? '#d3122a' : '#fff3d6'; // collar
    for (const [w, top] of TITLE) {
      if (w[r - top]?.[c - Math.round((COLS - w[0].length) / 2)] === '#') return '#fff3d6';
    }
    return (r + c) % 9 === 0 ? '#ffc900' : '#1f6b3a';
  }
  const row = rows[Math.floor((r - YOKE) / BAND)];
  const at = (r - YOKE) % BAND; // 1 plain, 7 motif, 1 plain, 3 trim for the ornaments
  if (at > 8) return YARNS[(c + at) % 4 < 2 ? row.yarn_a : row.yarn_b];
  const line = MOTIFS[row.motif][at - 1];
  if (!line) return YARNS[row.yarn_a];
  const ch = line[(c - L) % line.length];
  if (ch === ' ') return null;
  if (ch === 'r') return WOOL['tinsel red'];
  return ch === 'o' ? ACCENT : YARNS[ch === '#' ? row.yarn_b : row.yarn_a];
}

function draw(rows) {
  const height = Math.max(YOKE + rows.length * BAND + 4, SLEEVE_END + 1);
  const canvas = $('canvas');
  canvas.width = COLS * S; // shortcut: 1x pixels, a browser caps canvas height near 16,000px (about 160 nights); split into tiles before then
  canvas.height = height * S + S;
  const g = canvas.getContext('2d');
  g.lineCap = 'round';
  for (let r = 0; r < height; r++) for (let c = 0; c < COLS; c++) {
    const colour = stitchAt(rows, r, c);
    if (!colour) continue;
    const x = c * S, y = r * S;
    g.fillStyle = colour;
    g.fillRect(x, y, S, S);
    for (const [stroke, w] of [['#0004', 5], [colour, 3.4]]) {
      g.strokeStyle = stroke; g.lineWidth = w;
      g.beginPath(); g.moveTo(x + 1.4, y); g.lineTo(x + 4, y + 7); g.lineTo(x + 6.6, y); g.stroke();
    }
    g.strokeStyle = '#fff5'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x + 1.4, y + 1); g.lineTo(x + 3, y + 5); g.stroke();
  }
  return height + 1;
}

const BITS = { 'googly eyes': ['googly', 6], pompoms: ['pompoms', 5], bells: ['bells', 6], 'fairy lights': ['lights', 12], tinsel: ['tinsel', 0] };
const BRIGHT = ['#ff2e93', '#a6e312', '#ff6a13', '#11b5b0', '#ffc900'];

function show(row, notebook) {
  document.querySelectorAll('.band').forEach((b) => b.setAttribute('aria-pressed', b.dataset.night === row.night));
  const facts = el('dl');
  const add = (k, v) => v && facts.append(el('dt', { textContent: k }), el('dd', { textContent: v }));
  const p = row.promise;
  add('You promised', p && `“${p.words}”`);
  add(p?.verdict === 'kept' ? 'Kept' : 'Broken', p?.proof);
  add('Excuse', p?.excuse && `“${p.excuse}”`);
  add(`Why ${row.motif}`, row.why);
  add('Where', row.repos.join(', '));
  add('What Nani did', row.steps?.map((s) => s.replaceAll('_', ' ')).join(', then '));
  add('In her notebook', notebook.filter((n) => n.night === row.night).map((n) => n.line).join(' '));
  add('Her brain', row.model);
  $('#note').replaceChildren(
    el('h2', { textContent: day(row.night) }),
    el('p', row.note ? { className: 'said', textContent: row.note } : { textContent: 'No note. This row was knitted by her pattern book, without the AI model.' }),
    facts,
  );
}

try {
  const res = await fetch('sweater.json');
  if (!res.ok) throw 0;
  const { rows, notebook, user, promises = [] } = await res.json();
  $('#intro').textContent = `Every night, Nani reads what ${user} did on GitHub and knits one more row of this sweater. ${rows.length} nights so far. Keep a promise and she knits gold. Break one and it is clowns, forever.`;
  const count = (v) => rows.filter((r) => r.promise?.verdict === v).length;
  $('#score').replaceChildren(el('b', { textContent: `Kept: ${count('kept')}` }), el('b', { textContent: `Broken: ${count('broken')}` }));
  const open = promises.at(-1);
  if (open) $('#score').append(el('span', { textContent: `She is watching: “${open.words}”` }));
  const height = draw(rows);
  rows.forEach((row, i) => {
    const [cls, n] = BITS[row.ornament];
    const bits = el('span', { className: `bits ${cls}` }, ...Array.from({ length: n }, (_, k) => {
      const bit = el('i');
      bit.style.setProperty('--c', BRIGHT[(k + i) % 5]);
      return bit;
    }));
    const band = el('button', { className: `band ${row.promise?.verdict ?? ''}`, onclick: () => show(row, notebook) }, bits);
    band.dataset.night = row.night;
    band.setAttribute('aria-label', `${day(row.night)}: ${row.motif}, with ${row.ornament}`);
    band.style.top = `${(YOKE + i * BAND) / height * 100}%`;
    band.style.height = `${BAND / height * 100}%`;
    if (i === rows.length - 1) band.id = 'latest';
    $('#bands').append(band);
  });
  show(rows.at(-1), notebook);
  addEventListener('pointermove', (e) => document.querySelectorAll('.googly i').forEach((eye) => {
    const b = eye.getBoundingClientRect();
    const a = Math.atan2(e.clientY - b.y - b.height / 2, e.clientX - b.x - b.width / 2);
    eye.style.setProperty('--x', `${Math.cos(a) * 40}%`);
    eye.style.setProperty('--y', `${Math.sin(a) * 40}%`);
  }));
} catch {
  $('#note').replaceChildren(el('p', { textContent: 'Nani has not knitted anything yet, or the sweater could not be loaded. Try again in a minute.' }));
}
