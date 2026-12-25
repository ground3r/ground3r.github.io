import {setupApps} from './apps.js?v=20261225c';
import {icon} from './icons.js?v=20261211';
import {setupMethod} from './method.js?v=20261225c';
import {setupMore} from './more.js?v=20261225c';
import {applyHighlights, CompareViewer, loadScene, prefetchScene, setBoxLoading, StreamViewer} from './viewer.js?v=20261211';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const pad = (i) => String(i).padStart(3, '0');
const EXPR_COLORS = ['#0071e3', '#d98200', '#8e44ad', '#d64541', '#00a573', '#c2185b', '#16a085', '#5d6d7e'];
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function highlightText(text, label, color) {
  const i = text.toLowerCase().indexOf(label.toLowerCase());
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  if (i < 0) return esc(text);
  return `${esc(text.slice(0, i))}<b style="color:${color}">${esc(text.slice(i, i + label.length))}</b>${esc(text.slice(i + label.length))}`;
}

/* ------------------------------------------------------------------ live streaming demo */
const SCENES = [
  {name: 'lounge', label: 'Lounge'},
  {name: 'bedroom', label: 'Bedroom'},
  {name: 'bathroom', label: 'Bathroom'},
  {name: 'kitchen', label: 'Kitchen'},
  {name: 'hotel', label: 'Hotel room'},
  {name: 'classroom', label: 'Classroom'},
  {name: 'dorm', label: 'Dorm room'},
  {name: 'office', label: 'Meeting room'},
];

function setupDemo() {
  const root = $('#demo');
  if (!root) return;
  const canvasBox = $('#demo-canvas');
  const rgb = $('#demo-rgb');
  const mask = $('#demo-mask');
  const status = $('#demo-status');
  const track = $('#demo-track');
  const slider = $('#demo-slider');
  const playBtn = $('#demo-play');
  const resetBtn = $('#demo-reset');
  const exprBox = $('#demo-exprs');
  const textBox = $('#demo-text');
  const counter = $('#demo-counter');
  let sc = null;
  let expr = 0;
  let lastFrame = -1;

  resetBtn.innerHTML = icon('expand');
  playBtn.innerHTML = `${icon('play')}<span>Play</span>`;

  const viewer = new StreamViewer(canvasBox, {
    autoRotate: false,
    onFrame: (i, s) => {
      if (!sc) return;
      slider.value = s;
      if (i === lastFrame) return;
      lastFrame = i;
      const T = sc.meta.T;
      rgb.src = `${sc.base}/rgb/${pad(i)}.jpg`;
      const vis = sc.meta.exprs[expr].visible[i];
      mask.style.visibility = vis ? 'visible' : 'hidden';
      if (vis) {
        const url = `url(${sc.base}/mask/${expr}/${pad(i)}.png)`;
        mask.style.webkitMaskImage = url;
        mask.style.maskImage = url;
        mask.style.backgroundColor = EXPR_COLORS[expr];
      }
      counter.textContent = `frame ${i + 1} / ${T}`;
      status.innerHTML = vis
        ? `<span class="dot" style="background:${EXPR_COLORS[expr]}"></span>Target in view · mask output`
        : `<span class="dot hollow"></span>Target out of view · <b>empty mask</b>`;
      $$('.tick', track).forEach((t, j) => {
        t.classList.toggle('arrived', j <= i);
        t.classList.toggle('current', j === i);
      });
    },
  });
  viewer.onEnd = () => (playBtn.innerHTML = `${icon('redo')}<span>Replay</span>`);

  function renderTrack() {
    const vis = sc.meta.exprs[expr].visible;
    track.innerHTML = vis.map((v) => `<span class="tick ${v ? 'on' : ''}" style="--c:${EXPR_COLORS[expr]}"></span>`).join('');
  }

  function selectExpr(k) {
    expr = k;
    const e = sc.meta.exprs[k];
    viewer.setBit(k, EXPR_COLORS[k]);
    $$('.chip', exprBox).forEach((c, j) => c.classList.toggle('active', j === k));
    textBox.innerHTML = `“${highlightText(e.text, e.label, EXPR_COLORS[k])}”`;
    renderTrack();
    lastFrame = -1;
    viewer.setStream(viewer.stream);
  }

  const rooms = $('#demo-scenes');
  const roomSelect = $('#room-select');
  roomSelect.innerHTML = SCENES.map((s) => `<option value="${s.name}">${s.label}</option>`).join('');
  roomSelect.addEventListener('change', () => selectScene(roomSelect.value));
  let requested = null;
  async function selectScene(name) {
    requested = name;
    roomSelect.value = name;
    setBoxLoading(canvasBox, true);
    viewer.pause();
    $$('.room', rooms).forEach((c) => {
      const active = c.dataset.name === name;
      c.classList.toggle('active', active);
      c.setAttribute('aria-pressed', String(active));
      if (active) rooms.scrollLeft = c.offsetLeft - rooms.offsetLeft - (rooms.clientWidth - c.offsetWidth) / 2;
    });
    try {
      await loadScene(name, {onProgress: (progress) => {
        if (requested === name) setBoxLoading(canvasBox, true, progress);
      }});
      if (requested !== name) return;
      sc = null;
      sc = await viewer.load(name);
    } catch (error) {
      console.error(error);
      if (requested === name) setBoxLoading(canvasBox, true, 0, 'Scene unavailable. Try another room or reload the page.');
      return;
    }
    slider.max = sc.meta.T - 1 + 0.999;
    exprBox.innerHTML = sc.meta.exprs
      .map((e, k) => `<button class="chip expr" type="button" data-k="${k}" style="--c:${EXPR_COLORS[k]}"><span class="sw"></span>${e.label}</button>`)
      .join('');
    $$('.chip', exprBox).forEach((c) => c.addEventListener('click', () => selectExpr(+c.dataset.k)));
    if (reduceMotion.matches) viewer.setStream(+slider.max);
    selectExpr(0);
    if (reduceMotion.matches) {
      playBtn.innerHTML = `${icon('redo')}<span>Replay</span>`;
    } else {
      viewer.play();
      playBtn.innerHTML = `${icon('pause')}<span>Pause</span>`;
    }
  }

  rooms.innerHTML = SCENES.map((s) => `<button class="room" type="button" data-name="${s.name}">${s.label}</button>`).join('');
  $$('.room', rooms).forEach((c) => {
    c.addEventListener('click', () => selectScene(c.dataset.name));
    c.addEventListener('pointerenter', () => prefetchScene(c.dataset.name), {once: true});
  });
  function moveRoom(delta) {
    const index = SCENES.findIndex((s) => s.name === requested);
    selectScene(SCENES[(index + delta + SCENES.length) % SCENES.length].name);
  }
  $('#prev-room').addEventListener('click', () => moveRoom(-1));
  $('#next-room').addEventListener('click', () => moveRoom(1));

  playBtn.addEventListener('click', () => {
    if (viewer.playing) {
      viewer.pause();
      playBtn.innerHTML = `${icon('play')}<span>Play</span>`;
    } else {
      viewer.play();
      playBtn.innerHTML = `${icon('pause')}<span>Pause</span>`;
    }
  });
  slider.addEventListener('input', () => {
    viewer.pause();
    playBtn.innerHTML = `${icon('play')}<span>Play</span>`;
    viewer.setStream(+slider.value);
  });
  resetBtn.addEventListener('click', () => viewer.resetView());
  $('#demo-speed').addEventListener('change', (e) => (viewer.speed = +e.target.value));

  selectScene('lounge');
}

/* ------------------------------------------------------------------ qualitative comparison */
const CASES = [
  ['chair', 'Wooden chair', 1.12], ['sofa', 'Sofa', 1.23], ['cabinet', 'Kitchen cabinet', 1.05],
  ['monitor', 'Monitor', 1.32], ['door', 'Door', 1.18], ['white', 'White cabinet', 1.1], ['black', 'Black cabinet', 1.1],
].map(([id, label, r]) => ({name: 'cmp_v6_' + id, label, view: {az: 0, el: 0, r}}));
const PANELS = [
  {bit: 2, color: '#a020c4', label: '2D-Lift (OnlineRefer)'},
  {bit: 1, color: '#e53935', label: 'MVGGT-streaming'},
  {bit: 0, color: '#0071e3', label: 'Ground3R (ours)'},
  {bit: 3, color: '#00a573', label: 'Ground truth'},
];

function setupCompare() {
  const root = $('#compare');
  if (!root) return;
  const box = $('#cmp-canvas');
  const slider = $('#cmp-slider');
  const playBtn = $('#cmp-play');
  const rgb = $('#cmp-rgb');
  const counter = $('#cmp-counter');
  const text = $('#cmp-text');
  let sc = null;
  let last = -1;

  playBtn.innerHTML = `${icon('play')}<span>Play</span>`;

  const viewer = new CompareViewer(box, PANELS, {
    onFrame: (i, s) => {
      if (!sc) return;
      slider.value = s;
      if (i === last) return;
      last = i;
      rgb.src = `${sc.base}/rgb/${pad(i)}.jpg`;
      counter.textContent = `frame ${i + 1} / ${sc.meta.T}`;
    },
  });
  viewer.onEnd = () => (playBtn.innerHTML = `${icon('redo')}<span>Replay</span>`);
  $('#cmp-labels').innerHTML = PANELS.map((p) => `<div class="cmp-label" style="color:${p.color}">${p.label}</div>`).join('');

  const online = PANELS[0];
  const twoStage = {bit: 5, color: '#5855d5', label: 'Two-Stage (CUT3R+MTU3D)'};
  $('#cmp-two-stage').addEventListener('change', (event) => {
    const first = event.target.checked ? twoStage : online;
    PANELS[0] = first;
    const label = $('#cmp-labels .cmp-label');
    label.textContent = first.label;
    label.style.color = first.color;
    if (viewer.mats) applyHighlights(viewer.mats[0], [first]);
  });

  async function select(k) {
    const c = CASES[k];
    $$('#cmp-cases .chip').forEach((b, j) => b.classList.toggle('active', j === k));
    viewer.pause();
    sc = await viewer.load(c.name, c.view);
    // Keep the paper camera until the reader rotates the views.
    viewer.controls.autoRotate = false;
    viewer.speed = Math.min(2.2, sc.meta.T / 3);
    slider.max = sc.meta.T - 1 + 0.999;
    text.innerHTML = `“${highlightText(sc.meta.text, sc.meta.label, '#0071e3')}”`;
    last = -1;
    viewer.setStream(reduceMotion.matches ? +slider.max : 0);
    if (reduceMotion.matches) viewer.onEnd();
    else {
      viewer.play();
      playBtn.innerHTML = `${icon('pause')}<span>Pause</span>`;
    }
  }

  $('#cmp-cases').innerHTML = CASES.map((c, k) => `<button class="chip" type="button" data-k="${k}">${c.label}</button>`).join('');
  $$('#cmp-cases .chip').forEach((b) => {
    b.addEventListener('click', () => select(+b.dataset.k));
    b.addEventListener('pointerenter', () => prefetchScene(CASES[+b.dataset.k].name), {once: true});
  });

  playBtn.addEventListener('click', () => {
    if (viewer.playing) {
      viewer.pause();
      playBtn.innerHTML = `${icon('play')}<span>Play</span>`;
    } else {
      viewer.play();
      playBtn.innerHTML = `${icon('pause')}<span>Pause</span>`;
    }
  });
  slider.addEventListener('input', () => {
    viewer.pause();
    playBtn.innerHTML = `${icon('play')}<span>Play</span>`;
    viewer.setStream(+slider.value);
  });

  const io = new IntersectionObserver(
    (es) => {
      if (es[0].isIntersecting) {
        io.disconnect();
        select(0);
      }
    },
    {rootMargin: '400px'},
  );
  io.observe(root);
}

/* ------------------------------------------------------------------ online vs. offline timeline */
function setupTimeline() {
  const root = $('#online-timeline');
  if (!root) return;
  const N = 8;
  const rows = [
    {key: 'offline', title: 'Offline 3D-RES', sub: 'waits for the complete scan'},
    {key: 'causal', title: 'Causal re-processing', sub: 'e.g. MVGGT-causal: recomputes all frames seen so far'},
    {key: 'ours', title: 'Ground3R (online)', sub: 'one constant-size update per frame, memory carried forward'},
  ];
  root.innerHTML = `
    <div class="tl-head"><div></div>${Array.from({length: N}, (_, i) => `<div class="tl-frame">t=${i + 1}</div>`).join('')}</div>
    ${rows
      .map(
        (r) => `<div class="tl-row ${r.key}">
          <div class="tl-name"><b>${r.title}</b><span>${r.sub}</span></div>
          ${Array.from({length: N}, (_, i) => `<div class="tl-cell" data-i="${i}"><div class="work"></div><div class="out"></div></div>`).join('')}
        </div>`,
      )
      .join('')}`;
  let timer;
  const draw = (cur) => {
    rows.forEach((r) => {
      $$(`.tl-row.${r.key} .tl-cell`, root).forEach((cell, i) => {
        const arrived = i <= cur;
        cell.classList.toggle('arrived', arrived);
        const work = cell.querySelector('.work');
        const out = cell.querySelector('.out');
        let w = 0;
        let o = false;
        if (r.key === 'offline') {
          w = cur >= N ? 1 : 0;
          o = cur >= N;
        } else if (r.key === 'causal') {
          w = i <= cur && cur < N ? 1 : 0;
          o = i <= Math.min(cur, N - 1);
        } else {
          w = i === cur ? 1 : 0;
          o = i <= Math.min(cur, N - 1);
        }
        work.classList.toggle('on', !!w);
        out.classList.toggle('on', o);
      });
    });
  };
  draw(N - 1);
  $('#timeline-replay').addEventListener('click', () => {
    clearTimeout(timer);
    const step = (i) => {
      draw(i);
      if (i < N) timer = setTimeout(() => step(i + 1), 750);
    };
    step(0);
  });
}

function setupLatency() {
  const root = $('#latency');
  if (!root) return;
  const lanes = [
    {name: 'Ground3R', ms: 128.0, ours: true},
    {name: '2D-Lift (OnlineRefer)', ms: 174.3},
    {name: 'MVGGT-streaming', ms: 217.3},
    {name: '2D-Lift (StreamingRVOS-1B)', ms: 622.7},
    {name: 'Two-Stage (CUT3R+MTU3D)', ms: 661.7},
    {name: 'Causal prefix re-processing', ms: 3112.3},
  ];
  root.innerHTML = lanes
    .map(
      (l) => `<div class="lane ${l.ours ? 'ours' : ''}">
        <div class="lane-name">${l.name}</div>
        <div class="lane-bar"><div class="fill"></div></div>
        <div class="lane-ms">${l.ms.toFixed(1)} ms</div>
      </div>`,
    )
    .join('');
  const fills = $$('.fill', root);
  const max = Math.max(...lanes.map((l) => l.ms));
  lanes.forEach((lane, i) => {
    fills[i].style.width = `${100 * lane.ms / max}%`;
  });
}

/* ------------------------------------------------------------------ results explorer */
const METHODS = [
  {name: '2D-Lift (ReferDINO)', offline: true, v: [34.5, 34.3, 32.5, 24.7, 24.6, 23.6, 18.5, 20.2, 21.9, 28.4, 34.3, 29.6], all: 26.5},
  {name: '2D-Lift (SSA)', offline: true, v: [24.9, 24.0, 22.2, 18.8, 17.4, 20.9, 17.9, 17.8, 17.1, 16.4, 22.8, 22.8], all: 20.0},
  {name: 'MVGGT (offline)', offline: true, v: [41.4, 45.5, 43.2, 35.1, 46.2, 53.1, 59.4, 55.3, 53.0, 32.2, 41.7, 34.5], all: 47.4},
  {name: '2D-Lift (OnlineRefer)', v: [32.3, 31.8, 30.4, 21.0, 23.1, 25.1, 21.6, 24.1, 24.3, 20.0, 26.7, 24.4], all: 25.5},
  {name: '2D-Lift (StreamingRVOS-1B)', v: [32.6, 31.9, 31.6, 23.4, 24.0, 23.6, 20.3, 21.2, 21.5, 21.9, 31.2, 26.5], all: 25.6},
  {name: 'Two-Stage (CUT3R+MTU3D)', v: [28.4, 32.1, 28.7, 19.2, 21.4, 22.7, 30.5, 29.2, 29.1, 18.2, 30.0, 26.0], all: 27.0},
  {name: 'MVGGT-streaming', v: [43.2, 40.6, 36.7, 35.3, 32.6, 31.1, 36.4, 40.0, 36.9, 31.9, 38.7, 32.0], all: 37.0},
  {name: 'Ground3R (ours)', ours: true, v: [42.3, 48.2, 48.6, 37.3, 40.2, 36.3, 32.3, 41.3, 44.2, 35.9, 44.7, 36.9], all: 41.5},
];
const COUNTS = [[418, 990, 329], [366, 1323, 455], [540, 1551, 485], [243, 837, 298]];
const PATTERNS = ['Overall', 'Persistent', 'Emerging', 'Disappearing', 'Intermittent'];

function setupResults() {
  const root = $('#results-chart');
  if (!root) return;
  let pat = 0;
  let len = 3;
  let showOffline = false;
  const value = (m) => {
    if (pat === 0) return m.all;
    const p = pat - 1;
    if (len < 3) return m.v[p * 3 + len];
    const w = COUNTS[p];
    return (m.v[p * 3] * w[0] + m.v[p * 3 + 1] * w[1] + m.v[p * 3 + 2] * w[2]) / (w[0] + w[1] + w[2]);
  };
  const draw = () => {
    const ms = METHODS.filter((m) => showOffline || !m.offline);
    const vals = ms.map(value);
    const max = Math.max(60, ...vals);
    root.innerHTML = ms
      .map(
        (m, i) => `<div class="bar-row ${m.ours ? 'ours' : ''} ${m.offline ? 'offline' : ''}">
          <div class="bar-name">${m.name}${m.offline ? '<span class="tag">(offline)</span>' : ''}</div>
          <div class="bar-track"><div class="bar" style="width:${(vals[i] / max) * 100}%"></div></div>
          <div class="bar-val">${vals[i].toFixed(1)}</div>
        </div>`,
      )
      .join('');
    $$('#res-pattern .chip').forEach((c, i) => c.classList.toggle('active', i === pat));
    $$('#res-length .chip').forEach((c, i) => {
      c.classList.toggle('active', i === len);
      c.disabled = pat === 0 && i < 3;
    });
    $('#res-note').textContent =
      pat === 0
        ? 'Overall Global mIoU on StreamRefer (Table 1).'
        : len < 3
          ? `${PATTERNS[pat]} episodes, ${[8, 16, 32][len]} frames (Table 1).`
          : `${PATTERNS[pat]} episodes, all lengths (expression-weighted mean of the 8/16/32-frame cells in Table 1).`;
  };
  $('#res-pattern').innerHTML = PATTERNS.map((p, i) => `<button class="chip" type="button" data-i="${i}">${p}</button>`).join('');
  $('#res-length').innerHTML = ['8 frames', '16 frames', '32 frames', 'All lengths'].map((p, i) => `<button class="chip" type="button" data-i="${i}">${p}</button>`).join('');
  $$('#res-pattern .chip').forEach((c) =>
    c.addEventListener('click', () => {
      pat = +c.dataset.i;
      if (pat === 0) len = 3;
      draw();
    }),
  );
  $$('#res-length .chip').forEach((c) =>
    c.addEventListener('click', () => {
      len = +c.dataset.i;
      draw();
    }),
  );
  $('#res-offline').addEventListener('change', (e) => {
    showOffline = e.target.checked;
    draw();
  });
  draw();
}

/* ------------------------------------------------------------------ StreamRefer visibility patterns */
function setupPatterns() {
  const root = $('#patterns');
  if (!root) return;
  const P = [
    {name: 'Persistent', share: '22.2%', vis: '################........', d: 'Visible from the first view for at least half of the episode'},
    {name: 'Emerging', share: '27.4%', vis: '.........###############', d: 'Appears after an initial absence'},
    {name: 'Disappearing', share: '32.9%', vis: '#######.................', d: 'Visible first, then leaves for most of the episode'},
    {name: 'Intermittent', share: '17.6%', vis: '#####......####....#####', d: 'Several separate visible intervals'},
  ];
  root.innerHTML = P.map(
    (p) => `<div class="pat">
      <div class="pat-name"><b>${p.name}</b><span>${p.share}</span></div>
      <div class="pat-cells">${[...p.vis].map((c, j) => `<i class="${c === '#' ? 'on' : ''}" style="--d:${j * 36}ms"></i>`).join('')}</div>
      <div class="pat-desc">${p.d}</div>
    </div>`,
  ).join('');
  new IntersectionObserver((es) => es[0].isIntersecting && root.classList.add('play'), {threshold: 0.25}).observe(root);
}

/* ------------------------------------------------------------------ Video, contents and BibTeX */
function setupChrome() {
  // Video big play button
  const vid = $('#main-video');
  const big = $('#big-play');
  if (vid && big) {
    big.addEventListener('click', () => vid.play());
    vid.addEventListener('play', () => big.classList.add('hide'));
    vid.addEventListener('pause', () => {
      if (vid.currentTime === 0) big.classList.remove('hide');
    });
    vid.addEventListener('ended', () => big.classList.remove('hide'));
  }

  // Table of contents
  const expBtn = $('#exploreBtn');
  const expMenu = $('#exploreMenu');
  if (expBtn && expMenu) {
    const closeMenu = () => {
      expMenu.hidden = true;
      expBtn.setAttribute('aria-expanded', 'false');
    };
    expBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = expMenu.hidden;
      expMenu.hidden = !open;
      expBtn.setAttribute('aria-expanded', String(open));
    });
    expMenu.querySelectorAll('a').forEach((a) => a.addEventListener('click', closeMenu));
    document.addEventListener('click', (e) => {
      if (!expMenu.hidden && !expMenu.contains(e.target) && e.target !== expBtn) closeMenu();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !expMenu.hidden) {
        closeMenu();
        expBtn.focus();
      }
    });
  }

  const topBtn = $('#scrollTopBtn');
  const updateTop = () => topBtn.classList.toggle('visible', window.scrollY > 420);
  window.addEventListener('scroll', updateTop, {passive: true});
  updateTop();
  topBtn.addEventListener('click', () => window.scrollTo({top: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth'}));
  const openSection = () => {
    if (location.hash === '#abstract') $('.paper-abstract').open = true;
    if (['#mod-mmb', '#mod-sqlr'].includes(location.hash)) $(location.hash).open = true;
  };
  $('#exploreMenu a[href="#abstract"]').addEventListener('click', () => { $('.paper-abstract').open = true; });
  window.addEventListener('hashchange', openSection);
  openSection();

  // BibTeX copy
  const copyBtn = $('#copyBibBtn');
  const bibCode = $('#bibtex-code');
  if (copyBtn && bibCode) {
    copyBtn.addEventListener('click', async () => {
      const txt = bibCode.textContent;
      try {
        await navigator.clipboard.writeText(txt);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = txt;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      copyBtn.classList.add('copied');
      copyBtn.textContent = 'Copied';
      setTimeout(() => {
        copyBtn.classList.remove('copied');
        copyBtn.textContent = 'Copy';
      }, 1800);
    });
  }
}

setupChrome();
setupDemo();
setupCompare();
setupTimeline();
setupLatency();
setupResults();
setupPatterns();
setupMethod();
setupMore();
setupApps();
