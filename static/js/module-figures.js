// Module figures: inputs, mechanism and live result composed on one canvas per module.
// The data flow follows Sec. 4 and Fig. 2 of the camera-ready paper. Existing result nodes are
// moved into the figures with their ids and listeners intact; nothing is cloned.

const FIG1 = 'static/data/fig1';
const CAB = 'static/data/cmp_v6_white';
const NARROW = 360; // design width of the stacked layout
const WIDE = 1080;

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const pad = (i) => String(i).padStart(3, '0');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// Proposal-group colours, identical to the query explorer in method.js.
function groupColor(k) {
  if (k < 0) return '#c3cad1';
  const h = (k * 0.618034) % 1;
  const s = 0.55;
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const [p, q, t] = [1 - s, 1 - f * s, 1 - (1 - f) * s];
  const rgb = [[1, t, p], [q, 1, p], [p, 1, t], [p, q, 1], [t, p, 1], [1, p, q]][i % 6];
  return `rgb(${rgb.map((v) => Math.round(Math.round(v * 255) * 0.72)).join(',')})`;
}

let data = null;
const getData = () => (data ??= fetch(`${FIG1}/method.json`).then((r) => {
  if (!r.ok) throw new Error(`method.json: ${r.status}`);
  return r.json();
}));

/* ------------------------------------------------------------------ SVG vocabulary */
// Every mark takes `d`, its position (0-1) in the one-shot reading order.

/** Text with `_{sub}` and `^{sup}` markup. */
function label(x, y, str, {cls = '', anchor = 'middle', d = 0} = {}) {
  let shift = 0;
  const body = str
    .split(/([_^]\{[^}]*\})/)
    .filter(Boolean)
    .map((part) => {
      const m = part.match(/^([_^])\{(.*)\}$/);
      const to = m ? (m[1] === '_' ? 3.5 : -5) : 0;
      const dy = to - shift;
      shift = to;
      return `<tspan${dy ? ` dy="${dy}"` : ''}${m ? ' class="ss"' : ''}>${m ? m[2] : part}</tspan>`;
    })
    .join('');
  return `<text class="el ${cls}" style="--d:${d}" x="${x}" y="${y}" text-anchor="${anchor}">${body}</text>`;
}

const lines = (x, y, arr, opt = {}) => arr.map((s, i) => label(x, y + i * 15, s, opt)).join('');

/** Orthogonal connector with softened corners; a short dash travels along it once. */
function wire(pts, kind = 'q', d = 0, {head = true, dash = false, over = false} = {}) {
  let path = `M${pts[0]}`;
  for (let i = 1; i < pts.length; i++) {
    const [p, a, b] = [pts[i - 1], pts[i], pts[i + 1]];
    if (!b) {
      path += `L${a}`;
      continue;
    }
    const toward = (o) => {
      const l = Math.hypot(o[0] - a[0], o[1] - a[1]);
      const r = Math.min(5, l / 2) / l;
      return [a[0] + (o[0] - a[0]) * r, a[1] + (o[1] - a[1]) * r];
    };
    path += `L${toward(p)}Q${a} ${toward(b)}`;
  }
  const [a, b] = pts.slice(-2);
  const ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  return `<g class="wire ${kind}${dash ? ' dash' : ''}" style="--d:${d}">${over ? `<path class="halo" d="${path}"/>` : ''}<path class="line" d="${path}"/><path class="run" pathLength="1" d="${path}"/>${head ? `<path class="head" d="M-6.5,-3.4L0,0L-6.5,3.4Z" transform="translate(${b}) rotate(${ang})"/>` : ''}</g>`;
}

/** Operator block centred on (cx, cy). `v` rotates the title for tall attention blocks. */
function block(cx, cy, w, h, title, sub, kind, d, {v = false} = {}) {
  const t = [].concat(title);
  const s = sub ? [].concat(sub) : [];
  const n = t.length + s.length;
  const y0 = cy - ((n - 1) * 15) / 2 + 4.5;
  const text = [...t.map((x, i) => `<text class="bt" x="${cx}" y="${y0 + i * 15}" text-anchor="middle">${x}</text>`), ...s.map((x, i) => `<text class="bs" x="${cx}" y="${y0 + (t.length + i) * 15}" text-anchor="middle">${x}</text>`)].join('');
  return `<g class="el block ${kind}" style="--d:${d}"><rect x="${cx - w / 2}" y="${cy - h / 2}" width="${w}" height="${h}" rx="4"/><g${v ? ` transform="rotate(-90 ${cx} ${cy})"` : ''}>${text}</g></g>`;
}

/** Tapered block (pooling / decoding): left height h0, right height h1. */
function taper(x, cy, w, h0, h1, title, kind, d) {
  const t = [].concat(title);
  return `<g class="el block ${kind}" style="--d:${d}"><path d="M${x},${cy - h0 / 2}L${x + w},${cy - h1 / 2}V${cy + h1 / 2}L${x},${cy + h0 / 2}Z"/>${t.map((s, i) => `<text class="bt" x="${x + w / 2}" y="${cy + 4.5 + (i - (t.length - 1) / 2) * 15}" text-anchor="middle">${s}</text>`).join('')}</g>`;
}

/** Feature map / state drawn as a small token grid; `hot` maps cell index to a class. */
function tokens(cx, cy, cols, rows, kind, d, hot = {}, c = 10) {
  let s = '';
  for (let i = 0; i < cols * rows; i++) {
    const shade = 0.22 + 0.5 * (((i * 7 + 3) % 5) / 4);
    s += `<rect class="${hot[i] ?? ''}" x="${cx - (cols * c) / 2 + (i % cols) * c + 0.75}" y="${cy - (rows * c) / 2 + Math.floor(i / cols) * c + 0.75}" width="${c - 1.5}" height="${c - 1.5}" rx="1.2" style="--a:${shade}"/>`;
  }
  return `<g class="el tokens ${kind}" style="--d:${d}">${s}</g>`;
}

const op = (x, y, sym, d, kind = '') =>
  `<g class="el op ${kind}" style="--d:${d}"><circle cx="${x}" cy="${y}" r="10"/>${sym === '+' ? `<path d="M${x - 5},${y}H${x + 5}M${x},${y - 5}V${y + 5}"/>` : `<circle class="dot" cx="${x}" cy="${y}" r="2.4"/>`}</g>`;

/** The 100 queries in their image-grid order. */
function queryGrid(x, y, step, cls, d) {
  let s = '';
  for (let q = 0; q < 100; q++) s += `<circle data-q="${q}" cx="${x + (q % 10) * step + step / 2}" cy="${y + Math.floor(q / 10) * step + step / 2}" r="${step * 0.34}"/>`;
  return `<g class="el queries ${cls}" style="--d:${d}">${s}</g>`;
}

const dot = (x, y, cls, d) => `<g class="el qdot" style="--d:${d}"><circle class="${cls}" cx="${x}" cy="${y}" r="6.5"/>${cls === 'nul' ? `<text x="${x}" y="${y + 4}" text-anchor="middle">∅</text>` : ''}</g>`;

/* ------------------------------------------------------------------ composition */
const el = (tag, cls, html = '') => {
  const e = document.createElement(tag);
  e.className = cls;
  e.innerHTML = html;
  return e;
};

/** `slots`: [node, class, [x, y, w] in the wide layout, [x, y, w] in the stacked layout]. */
function compose(name, alt, {wide, narrow, slots}) {
  const fig = el('figure', `mf mf-${name}`);
  fig.setAttribute('aria-label', alt);
  const stage = el('div', 'mf-stage');
  const svg = (cls, w, [h, body]) => `<svg class="${cls}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${body}</svg>`;
  stage.innerHTML = svg('mf-w', WIDE, wide) + svg('mf-n', NARROW, narrow);
  for (const [node, cls, a, b] of slots) {
    const s = el('div', `mf-slot ${cls}`);
    [...a, ...b].forEach((v, i) => s.style.setProperty(`--${'xyw'[i % 3]}${i < 3 ? 'w' : 'n'}`, v));
    s.append(...[].concat(node));
    stage.append(s);
  }
  fig.append(stage);
  return fig;
}

/** Runs once when the figure is on screen. The unanimated state is the finished figure. */
function animate(fig) {
  let timer = 0;
  const play = () => {
    clearTimeout(timer);
    fig.classList.remove('mf-wait', 'mf-play');
    if (reduced.matches) return;
    void fig.offsetWidth;
    fig.classList.add('mf-play');
    fig.dispatchEvent(new CustomEvent('mf:play', {bubbles: true}));
    timer = setTimeout(() => {
      fig.classList.remove('mf-play');
      fig.dispatchEvent(new CustomEvent('mf:done', {bubbles: true}));
    }, 3200);
  };
  if (!reduced.matches) {
    fig.classList.add('mf-wait');
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      play();
    }, {rootMargin: '0px 0px -28% 0px'});
    io.observe(fig);
  }
  return play;
}

/** Re-run `fn` whenever existing controls change their state. */
function follow(node, fn, opts) {
  if (!node) return;
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      fn();
    });
  }).observe(node, opts);
  fn();
}
const CLASSES = {subtree: true, childList: true, attributes: true, attributeFilter: ['class']};

const image = (src, alt) => {
  const im = el('img', '');
  im.alt = alt;
  im.decoding = 'async';
  if (src) im.src = src;
  return im;
};

/* ------------------------------------------------------------------ 1 · multimodal memory (Eqs. 3-5) */
function memoryFigure() {
  const root = $('#mod-mmb .example');
  const frames = $('#mmb-frames');
  const out = $('#mod-mmb .ex-3d');
  if (!root || !frames || !out) return null;
  const [first, target] = $$('.fcard', frames);
  const now = el('div', 'mf-shot', '<span>t = 5 · current view</span>');
  now.prepend(image(`${CAB}/rgb/004.jpg`, 'Frame 5, the current input view'));

  // State and image features enter each stage together: both update and readout use the incoming state.
  const core = (c) => {
    const {hx, px, bx, bw, ox, sy, fy, r, w, end} = c;
    const l = bx - bw / 2;
    const mid = (sy + fy) / 2;
    return [
      `<rect class="stage" x="${c.sx}" y="${sy - 42}" width="${bx + bw / 2 + 11 - c.sx}" height="${fy - sy + 84}" rx="5"/>`,
      label(bx + bw / 2 + 4, fy + 57, '× 4 stages', {anchor: 'end', cls: 'dim'}),
      wire([[ox, sy - 18], [ox, sy - 58], [hx, sy - 58], [hx, sy - 18]], 'geo', 0.86, {dash: true}),
      label((ox + hx) / 2, sy - 64, 'carried to the next frame', {cls: 'geo', d: 0.86}),
      wire([[hx + 17, sy], [l, sy]], 'geo', 0.2),
      wire([[r, sy], [r, mid + 14], [bx + 16, mid + 14], [bx + 16, fy - 28]], 'geo', 0.5),
      wire([[px + 11, fy], [l, fy]], 'txt', 0.42),
      wire([[w, fy], [w, mid - 14], [bx - 16, mid - 14], [bx - 16, sy + 28]], 'txt', 0.42, {over: true}),
      label(bx - 22, mid - 20, 'write', {anchor: 'end', cls: 'txt', d: 0.42}),
      label(bx + 22, mid + 32, 'read', {anchor: 'start', cls: 'geo', d: 0.5}),
      `<circle class="join geo" cx="${r}" cy="${sy}" r="2.2"/><circle class="join txt" cx="${w}" cy="${fy}" r="2.2"/>`,
      tokens(hx, sy, 3, 3, 'geo', 0.12, {4: 'ref'}),
      block(bx, sy, bw, 54, 'State update', null, 'geo', 0.46),
      wire([[bx + bw / 2, sy], [ox - 18, sy]], 'geo', 0.66),
      tokens(ox, sy, 3, 3, 'geo', 0.74, {4: 'ref', 1: 'tgt'}),
      op(px, fy, '+', 0.34, 'txt'),
      block(bx, fy, bw, 54, 'State readout', null, 'vis', 0.56),
      wire([[bx + bw / 2, fy], [end - 18, fy]], 'vis', 0.66),
      tokens(end, fy, 3, 3, 'vis', 0.74, {3: 'tgt', 4: 'tgt', 6: 'tgt', 7: 'tgt'}),
    ].join('');
  };

  const wide = [424, [
    wire([[157, 88], [170, 88]], 'geo', 0.02),
    lines(188, 120, ['memory', 'H_{t−1}'], {cls: 'geo', d: 0.12}),
    wire([[157, 264], [170, 264]], 'geo', 0.02),
    tokens(188, 264, 3, 3, 'geo', 0.1),
    lines(188, 296, ['image', 'features'], {cls: 'geo', d: 0.1}),
    wire([[205, 264], [227, 264]], 'geo', 0.24),
    core({sx: 217, hx: 188, px: 238, bx: 350, bw: 104, ox: 453, end: 453, sy: 88, fy: 264, r: 262, w: 276}),
    lines(453, 120, ['H_{t}'], {cls: 'geo', d: 0.74}),
    lines(455, 296, ['multimodal', 'features'], {cls: 'vis', d: 0.74}),
    tokens(238, 350, 8, 1, 'txt', 0.1, {2: 'tgt', 3: 'tgt', 5: 'ref', 6: 'ref'}, 11),
    label(290, 354, 'description, word by word', {anchor: 'start', cls: 'txt', d: 0.1}),
    wire([[238, 342], [238, 276]], 'txt', 0.24),
    label(232, 328, 'attend', {anchor: 'end', cls: 'txt', d: 0.24}),
    wire([[470, 264], [489, 264]], 'vis', 0.78),
    block(512, 264, 44, 54, 'SQLR', null, 'qry', 0.8),
    wire([[535, 264], [551, 264]], 'qry', 0.84),
    wire([[680, 264], [708, 264]], 'geo', 0.92),
    lines(694, 236, ['lift', 'to 3D'], {cls: 'geo', d: 0.92}),
  ].join('')];

  const narrow = [560, [
    wire([[107, 112], [120, 112]], 'geo', 0.02),
    lines(138, 143, ['memory'], {cls: 'geo', d: 0.12}),
    wire([[107, 252], [171, 252]], 'geo', 0.1),
    core({sx: 152, hx: 138, px: 182, bx: 266, bw: 88, ox: 340, end: 340, sy: 112, fy: 252, r: 202, w: 212}),
    tokens(182, 322, 6, 1, 'txt', 0.1, {1: 'tgt', 2: 'tgt', 4: 'ref'}, 10),
    wire([[182, 315], [182, 264]], 'txt', 0.24),
    label(144, 326, 'words', {anchor: 'end', cls: 'txt', d: 0.1}),
    wire([[340, 269], [340, 319]], 'vis', 0.78),
    block(329, 336, 62, 32, 'SQLR', null, 'qry', 0.8),
    wire([[329, 353], [329, 370]], 'qry', 0.84),
    wire([[290, 516], [290, 546]], 'geo', 0.92),
    label(280, 536, 'lift to 3D', {anchor: 'end', cls: 'geo', d: 0.92}),
  ].join('')];

  const quote = $('#mod-mmb .quote');
  const note = $('#mod-mmb .note');
  const fig = compose('memory', 'Image features attend to the description, update the recurrent state and read earlier context from it. The grounded mask is lifted to 3D.', {
    wide,
    narrow,
    slots: [
      [frames, 'mf-frames', [0, 29.5, 156], [0, 73, 106]],
      [now, '', [0, 205.5, 156], [0, 212, 106]],
      [quote, 'mf-quote', [0, 372, 700], [0, 352, 212]],
      [target, 'mf-target', [552, 217.5, 126], [230, 374, 130]],
      [out, 'mf-result', [712, 0, 368], [0, 552, 360]],
    ],
  });
  frames.replaceChildren(first);
  root.replaceChildren(fig, ...(note ? [note] : []));
  return fig;
}

/* ------------------------------------------------------------------ 2 · object proposals (Eqs. 6-7) */
function proposalFigure() {
  const qx = $('#qx');
  if (!qx) return null;
  const host = qx.parentElement;
  const input = el('div', 'mf-shot mf-grid10');
  const img = image('', 'Current input view divided into a 10 by 10 grid');
  input.append(img);

  const wide = [372, [
    wire([[191, 150], [211, 150]], 'vis', 0.04),
    taper(213, 150, 62, 96, 58, ['Grid', 'pooling'], 'vis', 0.12),
    wire([[276, 150], [294, 150]], 'qry', 0.2),
    queryGrid(297, 110, 8, 'roi', 0.26),
    lines(337, 210, ['100 spatial', 'queries'], {d: 0.26}),
    wire([[380, 150], [395, 150]], 'qry', 0.34),
    wire([[407, 78], [407, 138]], 'txt', 0.34, {dash: true}),
    lines(407, 52, ['matched queries', 'from view t−1'], {cls: 'txt', d: 0.3}),
    op(407, 150, '+', 0.38),
    wire([[418, 150], [436, 150]], 'qry', 0.42),
    block(490, 150, 106, 84, ['Object', 'decoder'], ['4 layers,', 'masked attention'], 'qry', 0.5),
    wire([[544, 150], [562, 150]], 'qry', 0.58),
    queryGrid(565, 110, 8, 'obj', 0.64),
    lines(605, 210, ['object', 'queries'], {d: 0.64}),
    wire([[648, 150], [663, 150]], 'qry', 0.72),
    wire([[95, 219], [95, 286], [211, 286]], 'vis', 0.1),
    block(275, 286, 126, 44, 'Feature decoder', 'no text input', 'vis', 0.3),
    wire([[490, 286], [490, 194]], 'vis', 0.46),
    wire([[339, 286], [675, 286], [675, 162]], 'vis', 0.5),
    '<circle class="join vis" cx="490" cy="286" r="2.2"/>',
    label(582, 304, 'pixel features F^{obj}', {cls: 'vis', d: 0.5}),
    op(675, 150, '·', 0.76),
    wire([[686, 150], [706, 150]], 'qry', 0.8),
    label(95, 72, 'current view'),
  ].join('')];

  const narrow = [396, [
    label(75, 12, 'current view'),
    wire([[151, 74], [166, 74]], 'vis', 0.04),
    taper(168, 74, 62, 90, 58, ['Grid', 'pooling'], 'vis', 0.12),
    wire([[231, 74], [257, 74]], 'qry', 0.2),
    queryGrid(262, 34, 8, 'roi', 0.26),
    label(302, 24, '100 queries', {d: 0.26}),
    wire([[302, 116], [302, 167]], 'qry', 0.34),
    op(302, 179, '+', 0.38),
    wire([[302, 232], [302, 191]], 'txt', 0.34, {dash: true}),
    lines(302, 248, ['matched queries', 'from view t−1'], {cls: 'txt', d: 0.3}),
    wire([[291, 179], [257, 179]], 'qry', 0.42),
    block(202, 179, 106, 58, ['Object decoder'], ['4 layers,', 'masked attn.'], 'qry', 0.5),
    wire([[58, 129], [58, 155]], 'vis', 0.1),
    block(58, 179, 112, 46, 'Feature decoder', 'no text input', 'vis', 0.3),
    wire([[115, 179], [147, 179]], 'vis', 0.46),
    wire([[202, 209], [202, 229]], 'qry', 0.58),
    queryGrid(162, 233, 8, 'obj', 0.64),
    lines(152, 268, ['object', 'queries'], {anchor: 'end', d: 0.64}),
    wire([[202, 315], [202, 335]], 'qry', 0.72),
    wire([[58, 203], [58, 347], [190, 347]], 'vis', 0.5),
    label(66, 364, 'pixel features F^{obj}', {anchor: 'start', cls: 'vis', d: 0.5}),
    op(202, 347, '·', 0.76),
    wire([[202, 358], [202, 382]], 'qry', 0.8),
  ].join('')];

  const fig = compose('proposals', 'A 10 by 10 grid of image features and matched previous queries initializes 100 queries. The object decoder turns them into object masks without reading the description.', {
    wide,
    narrow,
    slots: [
      [input, '', [0, 82, 190], [0, 20, 150]],
      [qx, 'mf-result', [710, 0, 370], [0, 390, 360]],
    ],
  });
  host.append(fig);

  let shown = -1;
  const sync = () => {
    const chip = $('.qx-frames .chip.active', qx);
    const on = $('.anc.on', qx)?.dataset.q;
    $$('.queries circle', fig).forEach((c) => c.classList.toggle('on', c.dataset.q === on));
    fig.classList.toggle('mf-pick', on !== undefined);
    const t = chip ? +chip.dataset.t : 2;
    if (t === shown) return;
    shown = t;
    img.src = `${FIG1}/rgb/${pad(t)}.jpg`;
    getData().then((d) => {
      if (shown === t) $$('.queries.obj circle', fig).forEach((c) => (c.style.fill = groupColor(d.frames[t].groups[+c.dataset.q])));
    }).catch(() => {});
  };
  follow($('.qx-frames', qx), sync, CLASSES);
  follow($('.qx-anchors', qx), sync, CLASSES);
  return fig;
}

/* ------------------------------------------------------------------ 3 · 3D query matching (Eq. 6) */
function matchingFigure() {
  const out = $('.inh-3d');
  if (!out) return null;
  const host = out.parentElement;
  const view = (cls) => {
    const v = el('div', `mf-shot mf-anchor ${cls}`, '<i></i><span></span>');
    v.prepend(image('', cls === 'prev' ? 'Previous view with its matched query' : 'Current view with its query'));
    return v;
  };
  const [prev, cur] = [view('prev'), view('cur')];

  // Neighbourhood drawn to scale: the ring is rho, the gap between the two centres is the real distance.
  const ball = (cx, cy, r) => `<g class="el ball" style="--d:.42" data-r="${r}" data-cx="${cx}" data-cy="${cy}">
    <circle class="ring" cx="${cx}" cy="${cy}" r="${r}"/>
    <path class="radius" d="M${cx},${cy}L${cx + r * 0.707},${cy + r * 0.707}"/>
    ${[[-1.2, -0.62], [1.22, -0.5], [1.04, 1.02], [-0.98, 1.06]].map(([a, b]) => `<circle class="far" cx="${cx + a * r}" cy="${cy + b * r}" r="4"/>`).join('')}
    <path class="gap" d="M${cx},${cy}l0,0"/><circle class="p" cx="${cx}" cy="${cy}" r="5.5"/><circle class="c" cx="${cx}" cy="${cy}" r="5.5"/>
    <text x="${cx + r * 0.42 + 4}" y="${cy + r * 0.42 - 3}">ρ</text></g>`;

  const wide = [372, [
    label(78, 12, 'previous view t−1', {cls: 'prv'}),
    label(78, 330, 'current view t'),
    wire([[157, 104], [186, 104]], 'geo', 0.06),
    wire([[157, 232], [186, 232]], 'geo', 0.06),
    block(229, 168, 84, 164, ['3D centers'], ['median of', 'nearby points', 'per anchor'], 'geo', 0.18),
    wire([[272, 168], [298, 168]], 'geo', 0.3),
    ball(370, 168, 56),
    label(370, 262, '', {cls: 'dist', d: 0.46}),
    wire([[157, 44], [464, 44]], 'prv', 0.5),
    label(166, 36, 'its object query q^{obj}_{t−1}', {anchor: 'start', cls: 'prv', d: 0.4}),
    wire([[370, 110], [370, 50]], 'geo', 0.48, {dash: true}),
    label(378, 72, 'nearest match', {anchor: 'start', cls: 'geo', d: 0.48}),
    block(506, 44, 82, 36, 'Projection', null, 'txt', 0.62),
    wire([[548, 44], [588, 44], [588, 156]], 'txt', 0.7),
    op(588, 168, '+', 0.78),
    wire([[157, 296], [588, 296], [588, 180]], 'qry', 0.56),
    label(166, 314, 'its pooled query q^{ROI}_{t}', {anchor: 'start', d: 0.4}),
    wire([[599, 168], [609, 168]], 'qry', 0.82, {head: false}),
    block(625, 168, 32, 116, 'Object decoder', null, 'qry', 0.86, {v: true}),
    wire([[642, 168], [660, 168]], 'qry', 0.92),
  ].join('')];

  const narrow = [406, [
    label(0, 12, 'previous view t−1', {anchor: 'start', cls: 'prv'}),
    label(0, 288, 'current view t', {anchor: 'start'}),
    wire([[127, 88], [145, 88]], 'geo', 0.06),
    wire([[127, 206], [145, 206]], 'geo', 0.06),
    block(178, 147, 64, 136, ['3D', 'centers'], ['median of', 'nearby', 'points'], 'geo', 0.18),
    wire([[211, 147], [229, 147]], 'geo', 0.3),
    ball(275, 147, 36),
    label(275, 210, '', {cls: 'dist short', d: 0.46}),
    wire([[127, 36], [345, 36], [345, 244]], 'prv', 0.5),
    label(134, 28, 'object query q^{obj}_{t−1}', {anchor: 'start', cls: 'prv', d: 0.4}),
    wire([[275, 109], [275, 42]], 'geo', 0.48, {dash: true}),
    label(268, 66, 'nearest', {anchor: 'end', cls: 'geo', d: 0.48}),
    block(318, 262, 84, 32, 'Projection', null, 'txt', 0.62),
    wire([[318, 279], [318, 314]], 'txt', 0.7),
    op(318, 326, '+', 0.78),
    wire([[63, 294], [63, 326], [306, 326]], 'qry', 0.56),
    label(74, 344, 'pooled query q^{ROI}_{t}', {anchor: 'start', d: 0.4}),
    wire([[318, 337], [318, 352]], 'qry', 0.82),
    block(300, 368, 116, 30, 'Object decoder', null, 'qry', 0.86),
    wire([[300, 384], [300, 402]], 'qry', 0.92),
  ].join('')];

  const fig = compose('matching', 'Query centers from the previous and current views are matched in 3D. A match within radius rho passes its projected object query to the current query.', {
    wide,
    narrow,
    slots: [
      [prev, '', [0, 20, 156], [0, 20, 126]],
      [cur, '', [0, 202, 156], [0, 182, 126]],
      [out, 'mf-result', [662, 0, 418], [0, 408, 360]],
    ],
  });
  host.append(fig);

  const sync = async () => {
    const pair = +($('#inh-pairs .chip.active')?.dataset.p ?? 1);
    if (fig.dataset.pair === String(pair)) return;
    fig.dataset.pair = pair;
    const d = await getData();
    if (fig.dataset.pair !== String(pair)) return;
    [[prev, pair], [cur, pair + 1]].forEach(([v, t]) => {
      const q = d.chain[t][1];
      $('img', v).src = `${FIG1}/rgb/${pad(t)}.jpg`;
      $('i', v).style.cssText = `left:${d.anchors[q][0] * 100}%;top:${d.anchors[q][1] * 100}%`;
      $('span', v).textContent = `t = ${t + 1}`;
    });
    const gap = d.frames[pair + 1].dist[d.chain[pair + 1][1]];
    $$('.ball', fig).forEach((b) => {
      const [r, cx, cy] = [+b.dataset.r, +b.dataset.cx, +b.dataset.cy];
      const k = ((gap / d.rho) * r) / Math.SQRT2;
      const p = $('.p', b);
      p.setAttribute('cx', cx - k);
      p.setAttribute('cy', cy - k);
      $('.gap', b).setAttribute('d', `M${cx},${cy}L${cx - k},${cy - k}`);
    });
    $$('.dist', fig).forEach((l) => (l.textContent = l.classList.contains('short') ? `${(gap * 100).toFixed(0)} cm apart` : `${(gap * 100).toFixed(0)} cm apart, within ρ = ${d.rho * 100} cm`));
  };
  follow($('#inh-pairs'), () => sync().catch(() => {}), CLASSES);
  return fig;
}

/* ------------------------------------------------------------------ 4 · language-guided refinement (Eqs. 8-10) */
function refinementFigure() {
  const rx = $('#rx');
  if (!rx) return null;
  const quote = $('.quote', rx);
  const grid = $('.rx-grid', rx);
  const [shot, bars, strip] = grid.children;
  shot.classList.add('mf-rx-shot');
  bars.classList.add('mf-rx-bars');
  strip.classList.add('mf-rx-strip');
  const cands = [0, 1, 2, 3].map((i) => {
    const c = el('div', `mf-shot mf-cand${i === 3 ? ' nul' : ''}`, i < 3 ? '<i></i>' : '');
    c.prepend(image('', i < 3 ? 'Object proposal' : 'Full view, seen by the no-target query'));
    return c;
  });

  const Y = [98, 180, 262, 344]; // candidate rows (wide)
  const wide = [424, [
    ...Y.map((y, i) => wire([[107, y], [122, y]], i < 3 ? 'qry' : 'dimw', 0.04 + i * 0.02, {head: false}) + dot(130, y, i < 3 ? `c${i}` : 'nul', 0.08 + i * 0.03)),
    ...Y.map((y) => wire([[138, y], [152, y], [152, 221], [164, 221]], 'qry', 0.18, {head: y === Y[0]})),
    lines(130, 367, ['no', 'target'], {cls: 'dim', d: 0.14}),
    '<rect class="stage" x="159" y="96" width="222" height="262" rx="5"/>',
    label(376, 90, '× 4 layers', {anchor: 'end', cls: 'dim'}),
    block(187, 221, 44, 176, 'Text attention', null, 'txt', 0.3, {v: true}),
    wire([[187, 30], [187, 131]], 'txt', 0.2),
    wire([[210, 221], [234, 221]], 'qry', 0.38),
    block(263, 221, 56, 176, ['Mask-guided', 'image attention'], null, 'vis', 0.46, {v: true}),
    tokens(276, 384, 3, 3, 'vis', 0.24, {3: 'tgt', 4: 'tgt'}),
    label(298, 388, 'memory features', {anchor: 'start', cls: 'vis', d: 0.24}),
    wire([[276, 367], [276, 311]], 'vis', 0.36),
    wire([[53, 383], [53, 402], [250, 402], [250, 311]], 'qry', 0.36, {dash: true}),
    label(152, 418, 'proposal masks guide attention', {cls: 'dim', d: 0.36}),
    wire([[292, 221], [315, 221]], 'qry', 0.54),
    block(346, 221, 56, 176, ['Self-attention', 'with “no target”'], null, 'qry', 0.6, {v: true}),
    wire([[375, 221], [400, 221], [400, 124], [414, 124]], 'qry', 0.68),
    wire([[400, 221], [414, 221]], 'qry', 0.68),
    block(450, 124, 70, 46, ['Relevance', 'head'], null, 'qry', 0.74),
    block(450, 221, 70, 46, ['Mask', 'head'], null, 'vis', 0.74),
    wire([[450, 314], [450, 246]], 'vis', 0.62),
    lines(450, 330, ['fused pixel', 'features'], {cls: 'vis', d: 0.6}),
    wire([[486, 124], [508, 124]], 'qry', 0.8),
    wire([[760, 124], [794, 124]], 'qry', 0.88),
    label(776, 114, 'select', {d: 0.88}),
    wire([[486, 221], [776, 221], [776, 178], [794, 178]], 'vis', 0.84),
  ].join('')];

  const X = [39, 133, 227, 321];
  const narrow = [474, [
    ...X.map((x, i) => wire([[x, 122], [x, 132]], i < 3 ? 'qry' : 'dimw', 0.04 + i * 0.02, {head: false}) + dot(x, 140, i < 3 ? `c${i}` : 'nul', 0.08 + i * 0.03)),
    ...X.map((x, i) => wire([[x, 148], [x, 158], [180, 158], [180, 172]], 'qry', 0.18, {head: !i})),
    '<rect class="stage" x="84" y="166" width="192" height="158" rx="5"/>',
    label(282, 320, '× 4 layers', {anchor: 'start', cls: 'dim'}),
    block(180, 190, 176, 32, 'Text attention', null, 'txt', 0.3),
    tokens(36, 190, 5, 1, 'txt', 0.1, {2: 'tgt', 3: 'tgt'}),
    label(36, 208, 'words', {cls: 'txt', d: 0.1}),
    wire([[63, 190], [90, 190]], 'txt', 0.2),
    wire([[180, 207], [180, 226]], 'qry', 0.38),
    block(180, 244, 176, 32, 'Mask-guided attention', null, 'vis', 0.46),
    tokens(36, 244, 3, 3, 'vis', 0.24, {3: 'tgt', 4: 'tgt'}),
    lines(36, 274, ['memory', 'features'], {cls: 'vis', d: 0.24}),
    wire([[54, 244], [90, 244]], 'vis', 0.36),
    wire([[346, 122], [346, 244], [270, 244]], 'qry', 0.36, {dash: true}),
    lines(340, 262, ['proposal', 'masks'], {anchor: 'end', cls: 'dim', d: 0.36}),
    wire([[180, 261], [180, 280]], 'qry', 0.54),
    block(180, 298, 176, 32, 'Query self-attention', null, 'qry', 0.6),
    wire([[180, 315], [180, 342], [90, 342], [90, 362]], 'qry', 0.68),
    wire([[180, 342], [270, 342], [270, 362]], 'qry', 0.68),
    block(90, 380, 124, 32, 'Relevance head', null, 'qry', 0.74),
    block(270, 380, 124, 32, 'Mask head', null, 'vis', 0.74),
    wire([[90, 397], [90, 422]], 'qry', 0.8),
    label(270, 416, 'refined mask', {cls: 'vis', d: 0.8}),
  ].join('')];

  const fig = compose('refinement', 'Object queries and a no-target query attend to the description, to memory features inside their proposals and to each other. Relevance scores select the mask or an empty output.', {
    wide,
    narrow,
    slots: [
      ...cands.map((c, i) => [c, '', [0, Y[i] - 38, 106], [i * 94, 66, 78]]),
      [quote, 'mf-quote', [0, 0, 480], [0, 0, 360]],
      [grid, 'mf-result', [514, 0, 566], [0, 432, 360]],
    ],
  });
  rx.replaceChildren(fig);

  let shown = -1;
  const sync = async () => {
    const t = +($('.pt.active', strip)?.dataset.t ?? 2);
    if (t === shown) return;
    shown = t;
    const d = await getData();
    if (shown !== t) return;
    const f = d.frames[t];
    // the best-scoring query of each of the three most relevant objects
    const seen = new Set();
    const top = f.score
      .map((s, q) => [s, q])
      .sort((a, b) => b[0] - a[0])
      .filter(([, q]) => f.groups[q] >= 0 && !seen.has(f.groups[q]) && seen.add(f.groups[q]))
      .slice(0, 3);
    cands.forEach((c, i) => {
      $('img', c).src = `${FIG1}/rgb/${pad(t)}.jpg`;
      if (i === 3) return;
      const q = top[i]?.[1];
      const m = $('i', c);
      const col = q === undefined ? 'transparent' : groupColor(f.groups[q]);
      if (q !== undefined) {
        const url = `url(${FIG1}/props/${pad(t)}.png)`;
        const pos = `${((q % 10) / 9) * 100}% ${(Math.floor(q / 10) / 9) * 100}%`;
        Object.assign(m.style, {webkitMaskImage: url, maskImage: url, webkitMaskPosition: pos, maskPosition: pos});
      }
      m.style.background = col;
      $$(`.qdot .c${i}`, fig).forEach((o) => (o.style.fill = col));
    });
  };
  follow(strip, () => sync().catch(() => {}), CLASSES);
  return fig;
}

/**
 * Builds the four figures. Call once, after the existing viewers have been set up.
 * Returns {memory, proposals, matching, refinement}, each {el, replay()} or null.
 */
export function setupModuleFigures() {
  if ($('.mf')) return null;
  $('#mod-sqlr .query-grid')?.classList.add('mf-stack');
  const make = (build) => {
    const fig = build();
    return fig && {el: fig, replay: animate(fig)};
  };
  return {
    memory: make(memoryFigure),
    proposals: make(proposalFigure),
    matching: make(matchingFigure),
    refinement: make(refinementFigure),
  };
}
