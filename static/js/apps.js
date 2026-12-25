// Applications: smart glasses (scene + people + targets) and embodied AI (simulated approach, real grasp),
// replayed from recordings with the model's saved outputs (see media/apps/README.md for provenance).
import {icon} from './icons.js?v=20261211';
import {Beacon, BODY_COLORS, BodyLayer, causalCentroids, pad, StreamViewer, THREE} from './viewer.js?v=20261211';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const OURS = '#0071e3';
const TCOL = ['#0071e3', '#d98200', '#8e44ad'];
const PERSON = '#e8927c';
const onVisible = (el, fn, margin = '300px') => {
  const io = new IntersectionObserver((es) => {
    if (es[0].isIntersecting) {
      io.disconnect();
      fn();
    }
  }, {rootMargin: margin});
  io.observe(el);
};
const bindPlayer = (viewer, play, slider) => {
  const set = (on) => {
    if (on) viewer.play();
    else viewer.pause();
    play.innerHTML = on ? icon('pause') : icon('play');
  };
  play.innerHTML = icon('play');
  viewer.onEnd = () => (play.innerHTML = icon('redo'));
  play.addEventListener('click', () => set(!viewer.playing));
  slider.addEventListener('input', () => {
    set(false);
    viewer.setStream(+slider.value);
  });
  return set;
};
const setMask = (el, url, color) => {
  el.style.webkitMaskImage = url;
  el.style.maskImage = url;
  el.style.backgroundColor = color;
};
/** Camera on a sphere around `target` (azimuth / elevation in degrees, distance in model units). */
const sphere = (target, az, el, dist) => {
  const a = (az * Math.PI) / 180;
  const e = (el * Math.PI) / 180;
  return {pos: new THREE.Vector3(target.x + dist * Math.cos(e) * Math.sin(a), target.y + dist * Math.sin(e), target.z + dist * Math.cos(e) * Math.cos(a)), target: target.clone()};
};

/* ================================================================== smart glasses */
const GLASSES = [
  {name: 'app_walk', label: 'Walk-through · coffee table', az: 32, el: 42, dist: 7.4, lead: 'The wearer walks around the room; the coffee table stays grounded while people move around it.'},
  {name: 'app_multi', label: 'One stream · three questions', az: -10, el: 42, dist: 7.6, lead: 'Three expressions over the same frames. Each is its own streaming pass; the reconstruction and the people are identical.'},
];

function setupGlasses() {
  const box = $('#gl-canvas');
  if (!box) return;
  const slider = $('#gl-slider');
  const counter = $('#gl-counter');
  const rgb = $('#gl-rgb');
  const masks = $('#gl-masks');
  const legend = $('#gl-legend');
  let sc = null;
  const viewer = new StreamViewer(box, {
    onFrame: (i, s) => {
      if (!sc) return;
      slider.value = s;
      counter.textContent = `frame ${i + 1} / ${sc.meta.T}`;
      rgb.src = `${sc.base}/rgb/${pad(i)}.jpg`;
      $$('.mask', masks).forEach((m, k) => {
        const on = sc.meta.exprs[k].visible[i];
        m.style.visibility = on ? 'visible' : 'hidden';
        if (on) setMask(m, `url(${sc.base}/mask/${k}/${pad(i)}.png)`, TCOL[k]);
      });
    },
  });
  viewer.speed = 5;
  viewer.gizmo.visible = true;
  const bodies = new BodyLayer(viewer.scene3);
  viewer.beforeRender = (v) => bodies.update(v.stream);
  const setPlay = bindPlayer(viewer, $('#gl-play'), slider);
  const select = async (k) => {
    const c = GLASSES[k];
    $$('#gl-scenes .chip').forEach((b, j) => b.classList.toggle('active', j === k));
    viewer.pause();
    const s = await viewer.load(c.name);
    await bodies.load(s, {color: PERSON});
    bodies.crop = viewer.crop;
    sc = s;
    viewer.setHighlights(sc.meta.exprs.map((_, b) => ({bit: b, color: TCOL[b]})));
    viewer.homePose = sphere(viewer.focus || sc.center, c.az, c.el, c.dist);
    viewer.setPose(viewer.homePose);
    slider.max = sc.meta.T - 1 + 0.999;
    masks.innerHTML = sc.meta.exprs.map(() => '<div class="mask"></div>').join('');
    $('#gl-lead').textContent = c.lead;
    legend.innerHTML =
      sc.meta.exprs.map((e, b) => `<span><i class="sq" style="background:${TCOL[b]}"></i><em>“the <b style="color:${TCOL[b]}">${e.label}</b>”</em></span>`).join('') +
      `<span><i class="dot" style="background:${PERSON}"></i>people · body meshes</span><span><i class="sq room"></i>the room · points</span>`;
    viewer.setStream(0);
    setPlay(true);
  };
  $('#gl-scenes').innerHTML = GLASSES.map((c, k) => `<button class="chip" data-k="${k}">${c.label}</button>`).join('');
  $$('#gl-scenes .chip').forEach((b) => b.addEventListener('click', () => select(+b.dataset.k)));
  const glReset = $('#gl-reset');
  glReset.innerHTML = icon('expand');
  glReset.addEventListener('click', () => viewer.resetView());
  onVisible(box, () => select(0));
}

/* ================================================================== embodied: replayed episodes */
const ROBOT = [
  {
    name: 'nav_living',
    label: 'Living room · the round table',
    badge: {text: 'REAL ROBOT', sub: 'Galaxea Open-World recording, replayed in real time', cls: 'real'},
    steps: [
      {from: 0, verb: 'Turn away from the sofa — the target is not in view yet', text: ''},
      {from: -1, verb: 'Find and approach', text: 'the small round table by the window'},
    ],
    follow: {back: 1.9, up: 1.5, look: 1.6},
    beacon: {height: 0.55, radius: 0.18},
    note: 'A 24-second run of a mobile manipulator in a real apartment. The mask stays empty until the table comes into view, then the goal appears in the map the robot is building.',
  },
  {
    name: 'nav_store',
    label: 'Store · the table by the window',
    badge: {text: 'REAL ROBOT', sub: 'Galaxea Open-World recording, replayed in real time', cls: 'real'},
    steps: [
      {from: 0, verb: 'Walk in from the shelves — the target is not in view yet', text: ''},
      {from: -1, verb: 'Find and approach', text: 'the table with bar stools by the window'},
    ],
    follow: {back: 2.2, up: 1.7, look: 1.8},
    beacon: {height: 0.6, radius: 0.2},
    note: 'A 21-second run through a convenience store. The same pass reconstructs the person at the desk as a body mesh (faded once out of view). The table first appears about 3.5 model units away, across the store; the mask stays empty until then.',
  },

];

function setupRobot() {
  const box = $('#rb-canvas');
  if (!box) return;
  const slider = $('#rb-slider');
  const counter = $('#rb-counter');
  const rgb = $('#rb-rgb');
  const mask = $('#rb-mask');
  const steps = $('#rb-steps');
  const dist = $('#rb-dist');
  const badge = $('#rb-badge');
  const followBtn = $('#rb-follow');
  followBtn.innerHTML = `${icon('video')}<span>Follow</span>`;
  let sc = null;
  let cfg = null;
  let goals = [];
  let step = -1;
  const stepAt = (s) => cfg.steps.reduce((k, st, j) => (s >= st.from ? j : k), 0);
  const viewer = new StreamViewer(box, {
    autoRotate: false,
    onFrame: (i, s) => {
      if (!sc) return;
      slider.value = s;
      counter.textContent = `frame ${i + 1} / ${sc.meta.T}`;
      rgb.src = `${sc.base}/rgb/${pad(i)}.jpg`;
      const k = stepAt(s);
      if (k !== step) {
        step = k;
        $$('.rstep', steps).forEach((el, j) => {
          el.classList.toggle('on', j === k);
          el.classList.toggle('done', j < k);
        });
      }
      const on = sc.meta.exprs[0].visible[i];
      mask.style.visibility = on ? 'visible' : 'hidden';
      if (on) setMask(mask, `url(${sc.base}/mask/0/${pad(i)}.png)`, OURS);
      const g = goals[i];
      dist.innerHTML = g
        ? `<b style="color:${OURS}">${sc.centers[i].distanceTo(g).toFixed(2)}</b> <span class="muted">model units${on ? '' : ' · out of view'}</span>`
        : '<span class="muted">not seen yet</span>';
    },
  });
  viewer.gizmo.visible = true;
  const beacon = new Beacon(viewer.scene3);
  const people = new BodyLayer(viewer.scene3);
  people.hold = 0.45; // a seated person who leaves the view keeps their last mesh, faded
  viewer.beforeRender = (v) => {
    if (!sc) return;
    const i = Math.floor(v.stream);
    beacon.update(goals[i], sc.meta.exprs[0].visible[i] ? sc.centers[i] : null, OURS, v.clock.elapsedTime, cfg.beacon);
    people.update(v.stream);
  };
  const setPlay = bindPlayer(viewer, $('#rb-play'), slider);
  const setFollow = (on) => {
    viewer.follow = on && cfg.follow ? cfg.follow : null;
    followBtn.classList.toggle('active', !!viewer.follow);
  };
  viewer.onFollowEnd = () => followBtn.classList.remove('active');
  followBtn.addEventListener('click', () => setFollow(!viewer.follow));
  const select = async (k) => {
    cfg = ROBOT[k];
    $$('#rb-scenes .chip').forEach((b, j) => b.classList.toggle('active', j === k));
    viewer.pause();
    sc = await viewer.load(cfg.name);
    await people.load(sc, {color: BODY_COLORS[0]});
    goals = causalCentroids(sc, 0);
    const firstSeen = Math.max(0, sc.meta.exprs[0].visible.indexOf(1));
    cfg.steps.forEach((st) => {
      if (st.from < 0) st.from = firstSeen;
    });
    viewer.speed = sc.meta.model_hz || 5; // model frames per second: real time
    rgb.parentElement.style.aspectRatio = `${sc.meta.frame_w} / ${sc.meta.frame_h}`; // robot head camera is 16:9; keep frame and mask aligned
    if (cfg.orbit) {
      const t = sc.bitCentroid[0];
      const c0 = sc.centers[0];
      const az0 = (Math.atan2(c0.x - t.x, c0.z - t.z) * 180) / Math.PI;
      viewer.homePose = sphere(t, az0 + cfg.orbit.az, cfg.orbit.el, c0.distanceTo(t) * cfg.orbit.dist);
      viewer.setPose(viewer.homePose);
    }
    viewer.controls.autoRotate = false; // keep the chosen front view of the workspace
    followBtn.style.display = cfg.follow ? '' : 'none';
    slider.max = sc.meta.T - 1 + 0.999;
    step = -1;
    badge.className = `rbadge ${cfg.badge.cls}`;
    badge.innerHTML = `<b>${cfg.badge.text}</b><span>${cfg.badge.sub}</span>`;
    steps.innerHTML = cfg.steps
      .map((s, j) => `<div class="rstep"><span class="n" style="--c:${OURS}">${j + 1}</span><span>${s.verb}${s.text ? ` <b style="color:${OURS}">“${s.text}”</b>` : ''}</span></div>`)
      .join('');
    $('#rb-note').textContent = cfg.note;
    setFollow(true);
    viewer.setStream(0);
    setPlay(true);
  };
  $('#rb-scenes').innerHTML = ROBOT.map((c, k) => `<button class="chip" data-k="${k}">${c.label}</button>`).join('');
  $$('#rb-scenes .chip').forEach((b) => b.addEventListener('click', () => select(+b.dataset.k)));
  onVisible(box, () => select(0));
}

export function setupApps() {
  setupGlasses();
  setupRobot();
}
