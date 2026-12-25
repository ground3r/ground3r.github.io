// Module illustrations and examples using model outputs from tools/export_method.py.
import {setupModuleFigures} from './module-figures.js?v=20261225e';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {LineMaterial} from 'three/addons/lines/LineMaterial.js';
import {LineSegments2} from 'three/addons/lines/LineSegments2.js';
import {LineSegmentsGeometry} from 'three/addons/lines/LineSegmentsGeometry.js';
import {icon} from './icons.js?v=20261211';
import {applyHighlights, Frustum, loadScene, makeMaterial, orbitPose, pad, setBoxLoading, StreamViewer, THREE, unproject} from './viewer.js?v=20261211';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const OURS = '#0071e3';
const REF = '#d98200';
const FIG1 = 'static/data/fig1';
let methodData = null;
const getMethod = () => (methodData ??= fetch(`${FIG1}/method.json`).then((r) => r.json()));
const onVisible = (el, fn, margin = '300px') => {
  const io = new IntersectionObserver((es) => {
    if (es[0].isIntersecting) {
      io.disconnect();
      fn();
    }
  }, {rootMargin: margin});
  io.observe(el);
};
// Load data near the viewport, but only start a demonstration when the result is visible.
function playOnEntry(el, play) {
  if (reducedMotion.matches) return;
  const observer = new IntersectionObserver((entries) => {
    if (entries.some(e => e.intersectionRatio >= 0.45)) {
      observer.disconnect();
      if (!reducedMotion.matches) play();
    }
  }, {threshold: 0.45});
  observer.observe(el);
}

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const easeOut = (t) => 1 - Math.pow(1 - clamp01(t), 3);
const hash = (n) => {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};
// proposal-group colours (same palette as the promo's proposal figure)
const groupColor = (k) => {
  const h = (k * 0.618034) % 1;
  const s = 0.55;
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = 1 - s;
  const q = 1 - f * s;
  const t = 1 - (1 - f) * s;
  const [r, g, b] = [[1, t, p], [q, 1, p], [p, 1, t], [p, q, 1], [t, p, 1], [1, p, q]][i % 6];
  return `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`;
};
const darker = (c) => c.replace(/rgb\((\d+),(\d+),(\d+)\)/, (_, r, g, b) => `rgb(${Math.round(r * 0.72)},${Math.round(g * 0.72)},${Math.round(b * 0.72)})`);

/* ================================================================== module 1: multimodal memory branch */
/** Cabinet case: the trash can named in the expression is seen first and remembered. */
function setupMemoryExample() {
  const box = $('#mmb-canvas');
  if (!box) return;
  const slider = $('#mmb-slider');
  const counter = $('#mmb-counter');
  const playBtn = $('#mmb-play');
  const cards = $$('#mmb-frames .fcard');
  let sc = null;
  let manual = false;
  const viewer = new StreamViewer(box, {
    autoRotate: false,
    onFrame: (i, s) => {
      if (!sc) return;
      slider.value = s;
      counter.textContent = `frame ${i + 1} / ${sc.meta.T}`;
      cards.forEach((c) => c.classList.toggle('current', +c.dataset.i === i));
    },
  });
  viewer.speed = 2;
  viewer.setHighlights([
    {bit: 0, color: OURS},
    {bit: 4, color: REF},
  ]);
  playBtn.innerHTML = icon('play');
  viewer.onEnd = () => {
    playBtn.innerHTML = icon('redo');
    playBtn.setAttribute('aria-label', 'Replay memory example');
  };
  const setPlay = (on) => {
    if (on) viewer.play();
    else viewer.pause();
    playBtn.innerHTML = on ? icon('pause') : icon('play');
    playBtn.setAttribute('aria-label', on ? 'Pause memory example' : 'Play memory example');
  };
  playBtn.addEventListener('click', () => {
    manual = true;
    setPlay(!viewer.playing);
  });
  slider.addEventListener('input', () => {
    manual = true;
    setPlay(false);
    viewer.setStream(+slider.value);
  });
  cards.forEach((c) =>
    c.addEventListener('click', () => {
      manual = true;
      setPlay(false);
      viewer.setStream(+c.dataset.i + 0.999);
    }),
  );
  onVisible(box, async () => {
    sc = await viewer.load('cmp_v6_white');
    // Fit the full sweep while keeping the cabinet and trash can in the foreground.
    const target = sc.bitCentroid[0].clone().lerp(sc.bitCentroid[4], 0.5);
    const bounds = new THREE.Vector3(...sc.meta.rlo).lerp(new THREE.Vector3(...sc.meta.rhi), 0.5);
    target.lerp(bounds, 0.75);
    target.y = bounds.y + 0.05;
    const fit = () => {
      if (!box.clientWidth || viewer.userMoved) return;
      const r = Math.max(0.95, 1.42 * box.clientHeight / box.clientWidth);
      viewer.homePose = orbitPose(sc, {az: 0, el: 12, r, target});
      viewer.setPose(viewer.homePose);
    };
    fit();
    new ResizeObserver(fit).observe(box);
    slider.max = sc.meta.T - 1 + 0.999;
    viewer.setStream(reducedMotion.matches ? 4.999 : 0.999);
    playOnEntry(box, () => {
      if (!manual) setPlay(true);
    });
  });
}

/* ================================================================== module 2a: proposals from spatial queries */
/** Hover any of the 100 spatial queries to see its language-independent proposal. */
class QueryExplorer {
  constructor(root) {
    this.root = root;
    this.t = 2;
    this.mode = 'props';
    this.hover = -1;
    this.pinned = false;
    this.view = $('.qx-view', root);
    this.rgb = $('.qx-rgb', root);
    this.groups = $('.qx-groups', root);
    this.mask = $('.qx-mask', root);
    this.svg = $('.qx-anchors', root);
    this.info = $('.qx-info', root);
    this.frames = $('.qx-frames', root);
    this.modes = $('.qx-modes', root);
    onVisible(root, () => this.init());
  }
  async init() {
    this.d = await getMethod();
    const {anchors, W, H} = this.d;
    this.svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    this.svg.innerHTML = anchors
      .map(([x, y], i) => `<g class="anc" data-q="${i}"><circle class="hit" cx="${x * W}" cy="${y * H}" r="19"/><circle class="pt" cx="${x * W}" cy="${y * H}" r="5.5"/></g>`)
      .join('');
    this.dots = $$('.anc', this.svg);
    this.dots.forEach((g) => {
      const q = +g.dataset.q;
      g.addEventListener('pointerenter', () => {
        if (this.pinned) return;
        this.show(q);
      });
      g.addEventListener('click', () => {
        this.pinned = !(this.pinned && this.hover === q);
        this.show(q);
      });
    });
    this.svg.addEventListener('pointerleave', () => {
      if (!this.pinned) this.show(-1);
    });
    this.frames.innerHTML = this.d.frames.map((_, t) => `<button class="chip" data-t="${t}" aria-label="Frame ${t + 1}">${t + 1}</button>`).join('');
    $$('.chip', this.frames).forEach((c) =>
      c.addEventListener('click', () => {
        this.setFrame(+c.dataset.t);
      }),
    );
    this.modes.innerHTML = `<button class="chip" data-m="anchors">Anchors</button><button class="chip" data-m="props">Proposals</button>`;
    $$('.chip', this.modes).forEach((c) =>
      c.addEventListener('click', () => {
        this.setMode(c.dataset.m);
      }),
    );
    this.setFrame(this.t);
    this.setMode(this.mode);
  }
  setFrame(t) {
    this.t = t;
    this.rgb.src = `${FIG1}/rgb/${pad(t)}.jpg`;
    this.groups.src = `${FIG1}/groups/${pad(t)}.png`;
    const url = `url(${FIG1}/props/${pad(t)}.png)`;
    this.mask.style.webkitMaskImage = url;
    this.mask.style.maskImage = url;
    $$('.chip', this.frames).forEach((c) => c.classList.toggle('active', +c.dataset.t === t));
    const f = this.d.frames[t];
    this.dots.forEach((g) => {
      const q = +g.dataset.q;
      g.style.setProperty('--gc', f.groups[q] >= 0 ? darker(groupColor(f.groups[q])) : '#9aa0a6');
      g.classList.toggle('empty', f.groups[q] < 0);
    });
    this.show(this.pinned ? this.hover : -1);
  }
  setMode(m) {
    this.mode = m;
    this.root.classList.toggle('mode-props', m === 'props');
    $$('.chip', this.modes).forEach((c) => c.classList.toggle('active', c.dataset.m === m));
    this.show(this.hover);
  }
  show(q) {
    this.hover = q;
    const f = this.d.frames[this.t];
    this.dots.forEach((g) => g.classList.toggle('on', +g.dataset.q === q));
    if (q < 0) {
      this.mask.style.opacity = 0;
      this.info.innerHTML =
        this.mode === 'props'
          ? `All 100 proposals of view t = ${this.t + 1}, grouped by overlap (${new Set(f.groups.filter((g) => g >= 0)).size} objects). None of them has read the expression yet.`
          : `<span class="hint">${icon('pointer')} Hover or tap an anchor to see that query's proposal.</span>`;
      return;
    }
    const [r, c] = [Math.floor(q / 10), q % 10];
    this.mask.style.webkitMaskPosition = `${(c / 9) * 100}% ${(r / 9) * 100}%`;
    this.mask.style.maskPosition = `${(c / 9) * 100}% ${(r / 9) * 100}%`;
    const g = f.groups[q];
    this.mask.style.backgroundColor = g >= 0 ? darker(groupColor(g)) : '#9aa0a6';
    this.mask.style.opacity = g >= 0 ? 0.78 : 0;
    const area = (f.area[q] / (184 * 256)) * 100;
    this.info.innerHTML =
      g >= 0
        ? `<b>query ${q}</b> · objectness <b>${f.obj[q].toFixed(2)}</b> · covers ${area.toFixed(1)}% of the view${this.sameGroup(q)}`
        : `<b>query ${q}</b> · no object here (empty proposal, objectness ${f.obj[q].toFixed(2)})`;
  }
  sameGroup(q) {
    const f = this.d.frames[this.t];
    const n = f.groups.filter((g) => g === f.groups[q]).length - 1;
    return n > 0 ? ` · ${n} other ${n === 1 ? 'query covers' : 'queries cover'} the same object` : '';
  }
}

/* ================================================================== module 2b: 3D query inheritance */
const PREV = '#e69100';
const CUR = '#202124';
const CHAIN_COL = '#0a2f6b';
const PLANE = 0.32;

class InheritViewer {
  constructor(el, labels) {
    this.el = el;
    this.labels = labels;
    this.step = 4;
    this.pair = 1; // views (pair, pair + 1), zero-based
    this.renderer = null;
    this.scene3 = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(46, 1, 0.02, 100);
    this.visible = false;
    this.ready = false;
    this.rafId = 0;
    this.tStep = null;
    new ResizeObserver(() => this.resize()).observe(el);
    new IntersectionObserver((e) => {
      const vis = e[0].isIntersecting;
      if (vis === this.visible) return;
      this.visible = vis;
      if (vis) this.kick();
      else if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
    }).observe(el);
  }
  kick() {
    if (!this.rafId && this.visible && this.ready && this.renderer) {
      this.rafId = requestAnimationFrame(() => this.loop());
    }
  }
  async init() {
    setBoxLoading(this.el, true, 0.15, 'Loading query scene…');
    const [sc, d] = await Promise.all([
      loadScene('fig1', {onProgress: (p) => setBoxLoading(this.el, true, p, `Loading query scene · ${Math.round(p * 100)}%`)}),
      getMethod(),
    ]);
    this.renderer = new THREE.WebGLRenderer({antialias: true, alpha: true, powerPreference: 'high-performance'});
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0xffffff, 0);
    this.el.appendChild(this.renderer.domElement);
    this.sc = sc;
    this.d = d;
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.renderer.domElement.addEventListener('pointerdown', () => (this.userMoved = true));
    this.renderer.domElement.addEventListener('wheel', () => (this.userMoved = true), {passive: true});
    this.mat = makeMaterial(sc);
    this.mat.uniforms.uSize.value = 0.014;
    applyHighlights(this.mat, [{bit: 0, color: OURS, amount: 0}]);
    this.points = new THREE.Points(sc.geometry, this.mat);
    this.points.frustumCulled = false;
    this.scene3.add(this.points);
    this.tex = [];
    const loader = new THREE.TextureLoader();
    sc.meta.cams.forEach((_, i) =>
      loader.load(`${sc.base}/rgb/${pad(i)}.jpg`, (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        this.tex[i] = t;
      }),
    );
    this.fa = new Frustum(this.scene3, new THREE.Color(PREV));
    this.fb = new Frustum(this.scene3, new THREE.Color(CUR));
    // query centroids of both views
    this.dotGeo = new THREE.BufferGeometry();
    this.dotGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(200 * 3), 3));
    this.dotGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(200 * 3), 3));
    const disc = document.createElement('canvas');
    disc.width = disc.height = 64;
    const g2 = disc.getContext('2d');
    g2.fillStyle = '#fff';
    g2.beginPath();
    g2.arc(32, 32, 29, 0, Math.PI * 2);
    g2.fill();
    this.dotMat = new THREE.PointsMaterial({size: 8, sizeAttenuation: false, vertexColors: true, transparent: true, depthTest: false, map: new THREE.CanvasTexture(disc), alphaTest: 0.5});
    this.dots = new THREE.Points(this.dotGeo, this.dotMat);
    this.dots.renderOrder = 3;
    this.scene3.add(this.dots);
    const lm = (color, width) => {
      const m = new LineMaterial({color, linewidth: width, transparent: true, depthTest: false});
      return m;
    };
    this.matchMat = lm(0x1f6fb8, 2.4);
    this.match = new LineSegments2(new LineSegmentsGeometry(), this.matchMat);
    this.match.renderOrder = 5;
    this.chainMat = lm(new THREE.Color(CHAIN_COL).getHex(), 7);
    this.chain = new LineSegments2(new LineSegmentsGeometry(), this.chainMat);
    this.chain.renderOrder = 6;
    this.match.geometry._maxInstanceCount = Infinity;
    this.chain.geometry._maxInstanceCount = Infinity;
    this.scene3.add(this.match, this.chain);
    this.nodes = [0, 1, 2, 3].map(() => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.03, 20, 12), new THREE.MeshBasicMaterial({color: CHAIN_COL, depthTest: false, transparent: true}));
      m.renderOrder = 7;
      this.scene3.add(m);
      return m;
    });
    this.rhoFill = new THREE.Mesh(new THREE.SphereGeometry(d.rho, 40, 24), new THREE.MeshBasicMaterial({color: OURS, transparent: true, opacity: 0.08, depthWrite: false}));
    this.rhoWire = new THREE.Mesh(new THREE.SphereGeometry(d.rho, 24, 12), new THREE.MeshBasicMaterial({color: OURS, wireframe: true, transparent: true, opacity: 0.22, depthWrite: false}));
    this.packet = new THREE.Mesh(new THREE.SphereGeometry(0.026, 16, 10), new THREE.MeshBasicMaterial({color: 0xffffff, depthTest: false}));
    this.packet.renderOrder = 8;
    this.scene3.add(this.rhoFill, this.rhoWire, this.packet);
    this.ready = true;
    this.resize();
    this.flyHome(true);
    setBoxLoading(this.el, false);
    this.kick();
  }
  resize() {
    if (!this.renderer) return;
    const w = this.el.clientWidth;
    const h = this.el.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(h, 1);
    this.camera.updateProjectionMatrix();
    if (this.mat) {
      const dpr = this.renderer.getPixelRatio();
      this.mat.uniforms.uScale.value = h * dpr / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
      this.mat.uniforms.uPixelRatio.value = dpr;
    }
    [this.matchMat, this.chainMat].forEach((m) => m && m.resolution.set(w, h));
  }
  cen(t, q) {
    const c = this.d.frames[t].centroids[q];
    return new THREE.Vector3(c[0], c[1], c[2]);
  }
  /** Camera pose that frames the given points from direction `dir`. */
  frame(pts, dir, margin = 1.12) {
    const box = new THREE.Box3().setFromPoints(pts);
    const c = box.getCenter(new THREE.Vector3());
    const r = box.getBoundingSphere(new THREE.Sphere()).radius;
    const f = (this.camera.fov * Math.PI) / 180;
    const fh = 2 * Math.atan(Math.tan(f / 2) * Math.min(1, this.camera.aspect));
    const dist = (r / Math.sin(fh / 2)) * margin;
    return {pos: c.clone().addScaledVector(dir.clone().normalize(), dist), target: c};
  }
  pose() {
    const [a, b] = [this.pair, this.pair + 1];
    const ch = this.d.chain;
    const nodes = ch.map(([t, q]) => this.cen(t, q));
    const around = (p, r) => [p.clone().addScalar(r), p.clone().addScalar(-r)];
    if (this.step === 3) return this.frame([...around(nodes[a], 0.25), ...around(nodes[b], this.d.rho)], new THREE.Vector3(1.71, 1.25, 0.9), 1.55);
    if (this.step === 4) return this.frame(nodes.flatMap((n) => around(n, 0.22)), new THREE.Vector3(1.71, 1.25, 0.9), 1.7);
    // both frustums and the bulk (10th-90th percentile) of both views' query centroids
    const cs = [...this.d.frames[a].centroids, ...this.d.frames[b].centroids];
    const q = (k, lo) => {
      const v = cs.map((c) => c[k]).sort((x, y) => x - y);
      return v[Math.floor((lo ? 0.1 : 0.9) * (v.length - 1))];
    };
    const pts = [new THREE.Vector3(q(0, 1), q(1, 1), q(2, 1)), new THREE.Vector3(q(0, 0), q(1, 0), q(2, 0))];
    const {img_w: W, img_h: H} = this.sc.meta;
    for (const t of [a, b]) {
      pts.push(this.sc.centers[t]);
      [[0, 0], [W, 0], [0, H], [W, H]].forEach(([u, v]) => pts.push(unproject(this.sc.meta.cams[t], u, v, PLANE)));
    }
    return this.frame(pts, new THREE.Vector3(2.3, 1.63, 1.5), 0.68);
  }
  flyHome(instant = false) {
    const p = this.pose();
    if (instant || reducedMotion.matches) {
      this.camera.position.copy(p.pos);
      this.controls.target.copy(p.target);
      this.controls.update();
      this.tween = null;
      return;
    }
    this.tween = {p0: this.camera.position.clone(), t0: this.controls.target.clone(), p1: p.pos, t1: p.target, start: performance.now()};
  }
  setStep(k) {
    this.step = k;
    this.tStep = performance.now();
    if (this.sc && !this.userMoved) this.flyHome();
  }
  setPair(p) {
    this.pair = p;
    this.tStep = performance.now();
    if (this.sc) this.flyHome();
  }
  resetView() {
    this.userMoved = false;
    this.flyHome();
  }
  loop() {
    this.rafId = 0;
    if (!this.visible || !this.ready || !this.renderer) return;
    this.rafId = requestAnimationFrame(() => this.loop());
    const now = performance.now();
    const el = reducedMotion.matches ? 10 : this.tStep === null ? 0 : (now - this.tStep) / 1000;
    const chainFrame = Math.min(3.999, 0.85 + el * 1.2);
    const k = this.step;
    if (k === 4) {
      // Show the two input views and centroid distance for the active link.
      const pair = Math.max(0, Math.floor(chainFrame) - 1);
      if (pair !== this.pair) {
        this.pair = pair;
        this.onPairChange();
      }
    }
    const [a, b] = [this.pair, this.pair + 1];
    const ch = this.d.chain;
    const tq = ch[b][1];
    const pq = ch[a][1];
    const fa = this.d.frames[a];
    const fb = this.d.frames[b];
    // points: stream in view a, then view b; the chain step shows views 1-4
    let stream;
    let fmin = a;
    if (k === 0) stream = a - 0.01 + clamp01(el / 1.6);
    else if (k === 4) {
      fmin = 0;
      stream = chainFrame;
    } else stream = k === 1 ? b - 0.01 + clamp01(el / 1.6) : b + 0.99;
    const focus = k >= 3 ? clamp01(el / 0.6) : 0;
    this.mat.uniforms.uStream.value = stream;
    this.mat.uniforms.uFmin.value = fmin;
    this.mat.uniforms.uDim.value = k >= 3 ? 0.35 * focus + (k === 4 ? 0.35 : 0) : 0;
    this.mat.uniforms.uEn.value[0] = k >= 3 ? 0.55 * (k === 4 ? 1 : focus) : 0;
    this.mat.uniforms.uTime.value = Math.min(el, 3);
    this.sc.geometry.setDrawRange(0, this.sc.meta.offsets[Math.min(this.sc.meta.T, Math.floor(stream) + 1)]);
    // frustums
    const showA = k <= 2;
    const showB = k >= 1 && k <= 2;
    this.fa.update(this.sc, a, this.tex[a], PLANE, showA ? 1 : 0, showA ? 0.95 * (k === 0 ? 1 - 0.7 * clamp01((el - 0.8) / 1.2) : 0.3) : 0);
    this.fb.update(this.sc, b, this.tex[b], PLANE, showB ? 1 : 0, showB ? 0.95 * (k === 1 ? 1 - 0.7 * clamp01((el - 0.8) / 1.2) : 0.3) : 0);
    // anchors fly from the image plane to their 3D centroids
    const {img_w: W, img_h: H} = this.sc.meta;
    const pos = this.dotGeo.getAttribute('position');
    const col = this.dotGeo.getAttribute('color');
    const cPrev = new THREE.Color(PREV);
    const cCur = new THREE.Color(CUR);
    let n = 0;
    const lift = (t, fr, start, color) => {
      this.d.anchors.forEach(([ax, ay], i) => {
        const kk = easeOut((el - start - hash(i + t * 101) * 0.8) / 0.9);
        const p0 = unproject(this.sc.meta.cams[t], ax * (W - 1), ay * (H - 1), PLANE);
        const c = fr.centroids[i];
        const p = start < 0 ? new THREE.Vector3(c[0], c[1], c[2]) : p0.lerp(new THREE.Vector3(c[0], c[1], c[2]), kk);
        pos.setXYZ(n, p.x, p.y, p.z);
        col.setXYZ(n, color.r, color.g, color.b);
        n++;
      });
    };
    if (k <= 3) {
      lift(a, fa, k === 0 ? 0.2 : -1, cPrev);
      if (k >= 1) lift(b, fb, k === 1 ? 0.2 : -1, cCur);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    this.dotGeo.setDrawRange(0, n);
    this.dotMat.opacity = k === 3 ? 1 - 0.85 * focus : k === 2 ? 0.75 : 1;
    this.dots.visible = n > 0;
    // matches (grey) from view b to its nearest centroid in view a
    const lp = [];
    if (k === 2 || k === 3) {
      fb.centroids.forEach((c, i) => {
        if (!fb.accept[i] || i === tq) return;
        const kk = k === 2 ? clamp01((el - 0.2 - hash(i) * 1.2) / 0.7) : 1;
        if (kk <= 0) return;
        const p1 = new THREE.Vector3(...c);
        const p0 = this.cen(a, fb.match[i]);
        const e = p1.clone().lerp(p0, kk);
        lp.push(p1.x, p1.y, p1.z, e.x, e.y, e.z);
      });
    }
    this.match.visible = lp.length > 0;
    if (lp.length) this.match.geometry.setPositions(lp);
    this.matchMat.opacity = k === 3 ? 0.9 * (1 - focus) : 0.9;
    // target chain
    const nodes = ch.map(([t, q]) => this.cen(t, q));
    const cp = [];
    const seg = (i, j, kk) => {
      if (kk <= 0) return;
      const e = nodes[i].clone().lerp(nodes[j], kk);
      cp.push(nodes[i].x, nodes[i].y, nodes[i].z, e.x, e.y, e.z);
    };
    if (k === 3) seg(a, b, clamp01((el - 0.2) / 0.6));
    if (k === 4) {
      for (let j = 1; j < nodes.length; j++) seg(j - 1, j, clamp01((chainFrame - j) / 0.8));
    }
    this.chain.visible = cp.length > 0;
    if (cp.length) this.chain.geometry.setPositions(cp);
    this.nodes.forEach((m, i) => {
      const on = k === 3 ? i === a || i === b : k === 4 ? clamp01((chainFrame - i - 0.5) / 0.3) : 0;
      m.visible = on > 0;
      m.position.copy(nodes[i]);
      m.scale.setScalar(Math.max(0.01, +on));
    });
    const rk = k === 3 ? easeOut(el / 0.6) : 0;
    [this.rhoFill, this.rhoWire].forEach((m) => {
      m.visible = rk > 0;
      m.position.copy(nodes[b]);
      m.scale.setScalar(Math.max(0.01, rk));
    });
    this.packet.visible = !reducedMotion.matches && k === 3 && el > 0.8 && el < 2.1;
    if (this.packet.visible) {
      const pk = ((el - 0.8) % 1.3) / 1.3;
      this.packet.position.copy(nodes[a]).lerp(nodes[b], pk < 0.5 ? 4 * pk * pk * pk : 1 - Math.pow(-2 * pk + 2, 3) / 2);
    }
    // camera
    if (this.tween) {
      const tw = this.tween;
      const kk = clamp01((now - tw.start) / 1300);
      const e = kk < 0.5 ? 4 * kk * kk * kk : 1 - Math.pow(-2 * kk + 2, 3) / 2;
      this.camera.position.lerpVectors(tw.p0, tw.p1, e);
      this.controls.target.lerpVectors(tw.t0, tw.t1, e);
      if (kk >= 1) this.tween = null;
    }
    this.controls.update();
    this.renderer.render(this.scene3, this.camera);
    // labels
    const L = this.labels;
    const place = (el_, p, show, dx = 0, dy = 0) => {
      const s = p.clone().project(this.camera);
      el_.style.opacity = show && s.z < 1 ? 1 : 0;
      el_.style.transform = `translate(${((s.x + 1) / 2) * this.el.clientWidth + dx}px, ${((1 - s.y) / 2) * this.el.clientHeight + dy}px)`;
    };
    place(L.a, unproject(this.sc.meta.cams[a], 0, 0, PLANE), showA, -8, -30);
    place(L.b, unproject(this.sc.meta.cams[b], 0, 0, PLANE), showB, -8, -30);
    place(L.q, nodes[b], k === 3 && el > 0.4, 18, -48);
    place(L.p, nodes[a], k === 3 && el > 0.5, -90, 14);
    L.a.innerHTML = `view ${a + 1}`;
    L.b.innerHTML = `view ${b + 1}`;
    L.q.innerHTML = `query ${tq} · view ${b + 1}<br><small>ball of radius ρ = ${this.d.rho} m</small>`;
    L.p.innerHTML = `query ${pq} · view ${a + 1}`;
    const scr = nodes.map((n) => n.clone().project(this.camera));
    const mx = scr.reduce((acc, p) => acc + p.x, 0) / 4;
    const my = scr.reduce((acc, p) => acc + p.y, 0) / 4;
    const angs = scr.map((p, i) => {
      const dx = (p.x - mx) * this.camera.aspect;
      const dy = -(p.y - my);
      return Math.hypot(dx, dy) < 0.02 ? (i * Math.PI) / 2 : Math.atan2(dy, dx);
    });
    // keep at least ~75 degrees between neighbouring labels
    const order = angs.map((a, i) => [a, i]).sort((x, y) => x[0] - y[0]);
    for (let j = 1; j < order.length; j++) if (order[j][0] - order[j - 1][0] < 1.3) order[j][0] = order[j - 1][0] + 1.3;
    order.forEach(([a, i]) => (angs[i] = a));
    L.chain.forEach((l, i) => place(l, nodes[i], k === 4 && chainFrame > i + 0.75, Math.cos(angs[i]) * 52 - 24, Math.sin(angs[i]) * 40 - 10));
    // readout
    if (this.readout && (this.lastK !== k || this.lastPair !== this.pair)) {
      this.lastK = k;
      this.lastPair = this.pair;
      const na = fb.accept.filter(Boolean).length;
      this.readout.innerHTML = [
        `100 queries of view ${a + 1} lifted to 3D centroids.`,
        `100 queries of view ${b + 1}, in the same 3D frame.`,
        `${na} of 100 queries in view ${b + 1} find a previous centroid within ρ = ${this.d.rho} m and inherit it.`,
        `Target query ${tq} (view ${b + 1}) ← query ${pq} (view ${a + 1}): ${(fb.dist[tq] * 100).toFixed(0)} cm apart, accepted.`,
        `Target chain: query ${ch.map((c) => c[1]).join(' → ')} over views 1–4, all on the armchair.`,
      ][k];
    }
  }
}

function setupInherit() {
  const box = $('#inh-canvas');
  if (!box) return;
  const labels = {a: $('#inh-la'), b: $('#inh-lb'), q: $('#inh-lq'), p: $('#inh-lp'), chain: $$('.inh-lc')};
  const v = new InheritViewer(box, labels);
  v.readout = $('#inh-readout');
  const pairs = $('#inh-pairs');
  pairs.innerHTML = [0, 1, 2].map((p) => `<button class="chip" data-p="${p}">views ${p + 1} → ${p + 2}</button>`).join('');
  const markPair = () => $$('.chip', pairs).forEach((c) => c.classList.toggle('active', +c.dataset.p === v.pair));
  $$('.chip', pairs).forEach((c) =>
    c.addEventListener('click', () => {
      v.setPair(+c.dataset.p);
      markPair();
    }),
  );
  v.onPairChange = markPair;
  markPair();
  const inhReset = $('#inh-reset');
  inhReset.innerHTML = icon('expand');
  inhReset.addEventListener('click', () => v.resetView());
  onVisible(box, async () => {
    await v.init();
    playOnEntry(box, () => {
      if (v.tStep === null) v.tStep = performance.now();
    });
    const mode = $('#inh-mode');
    const inspect = () => {
      pairs.hidden = mode.value === '4';
      v.setStep(Number(mode.value));
    };
    mode.addEventListener('change', inspect);
    if (Number(mode.value) !== v.step) inspect();
  });
}

/* ================================================================== module 2c: language-guided refinement */
function setupRefineExample() {
  const root = $('#rx');
  if (!root) return;
  const img = $('.rx-rgb', root);
  const topk = $('.rx-topk', root);
  const mask = $('.rx-mask', root);
  const nul = $('.rx-null', root);
  const cap = $('.rx-cap', root);
  const bars = $('.rx-bars', root);
  const verdict = $('.rx-verdict', root);
  const strip = $('.rx-strip', root);
  let d = null;
  let t = 2;
  let phase = null;
  const render = (tt, stage) => {
    t = tt;
    const f = d.frames[t];
    const vis = f.presence >= 0.5;
    img.src = `${FIG1}/rgb/${pad(t)}.jpg`;
    topk.src = `${FIG1}/topk/${pad(t)}.png`;
    const url = `url(${FIG1}/mask/0/${pad(t)}.png)`;
    mask.style.webkitMaskImage = url;
    mask.style.maskImage = url;
    const refined = stage === 'final';
    topk.style.opacity = refined ? 0 : 1;
    mask.style.opacity = refined && vis ? 1 : 0;
    nul.classList.toggle('show', refined && !vis);
    cap.innerHTML = `t = ${t + 1} · ${refined ? (vis ? 'refined mask of the top query' : 'target not visible — empty mask') : 'top-5 candidates (union of their proposals)'}`;
    // relevance bars: top-5 candidates and NULL
    const order = [...f.score.keys()].sort((a, b) => f.score[b] - f.score[a]).slice(0, 5);
    const rows = [...order.map((q) => ({label: `query ${q}`, v: f.score[q], isNull: false})), {label: '∅ NULL', v: f.null.score, isNull: true}];
    const lo = Math.min(...rows.map((r) => r.v)) - 0.8;
    const hi = Math.max(...rows.map((r) => r.v));
    const win = vis ? 0 : rows.length - 1;
    bars.innerHTML = rows
      .map(
        (r, i) => `<div class="rb ${r.isNull ? 'null' : ''} ${i === win ? 'win' : ''}"><span class="lb">${r.label}</span><span class="tr"><i style="--w:${((r.v - lo) / (hi - lo)) * 100}%;--i:${i}"></i></span><span class="v">${r.v.toFixed(2)}</span></div>`,
      )
      .join('');
    requestAnimationFrame(() => bars.classList.add('grow'));
    bars.classList.remove('grow');
    verdict.innerHTML = `p<sub>t</sub> = ${f.presence.toFixed(2)} → ${vis ? '<b class="c-ours">output the mask</b>' : '<b>empty mask</b>'}`;
    verdict.classList.toggle('show', refined);
    $$('.pt', strip).forEach((b, i) => b.classList.toggle('active', i === t));
  };
  onVisible(root, async () => {
    d = await getMethod();
    strip.innerHTML =
      `<div class="thr"><span>0.5</span></div>` +
      d.frames
        .map((f, i) => `<button class="pt ${f.presence >= 0.5 ? 'vis' : ''}" data-t="${i}"><span class="bar" style="--h:${f.presence}"></span><span class="val">${f.presence.toFixed(2)}</span><span class="tt">t=${i + 1}</span></button>`)
        .join('');
    $$('.pt', strip).forEach((b) =>
      b.addEventListener('click', () => {
        clearTimeout(phase);
        if (reducedMotion.matches) return render(+b.dataset.t, 'final');
        render(+b.dataset.t, 'topk');
        phase = setTimeout(() => render(+b.dataset.t, 'final'), 900);
      }),
    );
    render(t, 'final');
  });
}

export function setupMethod() {
  setupMemoryExample();
  new QueryExplorer($('#qx'));
  setupInherit();
  setupRefineExample();
  setupModuleFigures();
}
