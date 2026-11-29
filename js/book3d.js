// The 3D book. Pages, cover and page-block edges are real DOM elements placed in
// 3D with Three.js' CSS3DRenderer (so text stays crisp and links stay clickable);
// a WebGL layer underneath draws the contact shadow and drifting dust.

import * as THREE from 'three';
import { CSS3DRenderer, CSS3DObject } from '../vendor/CSS3DRenderer.js';

export const PW = 640;     // page width  (px == world units)
export const PH = 860;     // page height
const M = 16;              // board overhang
const BT = 9;              // board thickness
const TMIN = 3;            // thinnest page block
const TMAX = 30;           // full page block

const ease = {
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  out: (t) => 1 - Math.pow(1 - t, 3),
  inOutQuart: (t) => (t < 0.5 ? 8 * t ** 4 : 1 - Math.pow(-2 * t + 2, 4) / 2),
};
const lerp = (a, b, t) => a + (b - a) * t;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

function el(cls, w, h) {
  const d = document.createElement('div');
  d.className = cls;
  d.style.width = `${w}px`;
  d.style.height = `${h}px`;
  return d;
}

function makePage(cls = '') {
  const d = el(`page ${cls}`, PW, PH);
  d.innerHTML = '<div class="page__inner"></div><div class="page__shade"></div>';
  return d;
}

export class Book3D {
  constructor({ stage, gl }) {
    this.stage = stage;
    this.glHost = gl;
    this.single = false;
    this.open = 0;        // 0 closed → 1 open
    this.progress = 0;    // 0 first page → 1 last page
    this.tilt = 0.2;
    this.flat = false;
    this.mouse = { x: 0, y: 0, sx: 0, sy: 0 };
    this.time = 0;
    this.anims = new Set();

    this.camera = new THREE.PerspectiveCamera(26, 1, 10, 30000);
    this.scene = new THREE.Scene();
    this.glScene = new THREE.Scene();

    this.css = new CSS3DRenderer();
    stage.appendChild(this.css.domElement);
    this.css.domElement.classList.add('css3d');

    this.gl = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 2));
    gl.appendChild(this.gl.domElement);

    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.glRoot = new THREE.Group();
    this.glScene.add(this.glRoot);

    this.#buildGL();
    this.#buildBook();
    this.pose = this.#heroPose();
    this.#applyPose(this.pose);

    addEventListener('resize', () => this.resize());
    addEventListener('pointermove', (e) => {
      this.mouse.x = (e.clientX / innerWidth) * 2 - 1;
      this.mouse.y = (e.clientY / innerHeight) * 2 - 1;
    });
    this.resize();
    this.gl.setAnimationLoop((t) => this.#frame(t));
  }

  /* ------------------------------------------------------------ build */

  #add(element, { x = 0, y = 0, z = 0, rx = 0, ry = 0 } = {}, parent = this.root) {
    const o = new CSS3DObject(element);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, 0);
    parent.add(o);
    return o;
  }

  #buildBook() {
    // static pages
    this.pageL = this.#add(makePage('page--left'), { x: -PW / 2, z: 0 });
    this.pageR = this.#add(makePage('page--right'), { x: PW / 2, z: 0 });

    // page-block edges (per side): bottom, top, fore-edge
    const mkEdges = (side) => ({
      bottom: this.#add(el('edge edge--paper edge--h', PW, 10), { rx: Math.PI / 2 }),
      top: this.#add(el('edge edge--paper edge--h', PW, 10), { rx: -Math.PI / 2 }),
      fore: this.#add(el('edge edge--paper edge--v', 10, PH), { ry: side * Math.PI / 2 }),
      side,
    });
    this.edgesR = mkEdges(1);
    this.edgesL = mkEdges(-1);

    // back board (right)
    const bw = PW + M, bh = PH + 2 * M;
    this.boardR = {
      top: this.#add(el('board board--inner', bw, bh)),
      bottom: this.#add(el('edge edge--board', bw, BT), { rx: Math.PI / 2 }),
      topEdge: this.#add(el('edge edge--board', bw, BT), { rx: -Math.PI / 2 }),
      fore: this.#add(el('edge edge--board', BT, bh), { ry: Math.PI / 2 }),
      under: this.#add(el('board board--outer', bw, bh), { ry: Math.PI }),
    };

    // front cover: pivots on the spine
    this.coverPivot = new THREE.Group();
    this.root.add(this.coverPivot);
    const cover = el('board board--cover', bw, bh);
    cover.innerHTML = `<div class="cover">
      <span class="cover__vol mono">VOL. 01</span>
      <span class="cover__title">Taste<em>book</em></span>
      <span class="cover__tag mono">An open library of good taste</span>
      <span class="cover__foot mono">LAUNCH FILMS · LANDING PAGES · TYPE · IMAGE</span>
    </div>`;
    this.cover = {
      outside: this.#add(cover, { x: bw / 2, z: BT }, this.coverPivot),
      inside: this.#add(el('board board--inside', bw, bh), { x: bw / 2, z: 0, ry: Math.PI }, this.coverPivot),
      fore: this.#add(el('edge edge--board edge--cover', BT, bh), { x: bw, z: BT / 2, ry: Math.PI / 2 }, this.coverPivot),
      bottom: this.#add(el('edge edge--board edge--cover', bw, BT), { x: bw / 2, y: -bh / 2, z: BT / 2, rx: Math.PI / 2 }, this.coverPivot),
      top: this.#add(el('edge edge--board edge--cover', bw, BT), { x: bw / 2, y: bh / 2, z: BT / 2, rx: -Math.PI / 2 }, this.coverPivot),
    };

    // spine (visible when closed)
    const spine = el('spine', 10, bh);
    spine.innerHTML = '<span class="spine__t">Tastebook</span><span class="spine__v mono">01</span>';
    this.spine = this.#add(spine, { ry: -Math.PI / 2 });

    // ribbon bookmark hanging out of the bottom
    const rib = el('ribbon', 20, 120);
    this.ribbon = this.#add(rib, { x: 24, y: -PH / 2 - 10, z: 0.6 });

    // the turning leaf
    this.leaf = new THREE.Group();
    this.root.add(this.leaf);
    this.leafFront = this.#add(makePage('page--leaf'), { x: PW / 2 }, this.leaf);
    this.leafBack = this.#add(makePage('page--leaf page--leafback'), { x: PW / 2, ry: Math.PI }, this.leaf);
    this.leaf.visible = false;

    // a few blank leaves that fan past during long jumps
    this.ghosts = Array.from({ length: 3 }, () => {
      const g = new THREE.Group();
      this.root.add(g);
      this.#add(makePage('page--ghost'), { x: PW / 2 }, g);
      this.#add(makePage('page--ghost'), { x: PW / 2, ry: Math.PI }, g);
      g.visible = false;
      return g;
    });

    this.slots = {
      L: this.pageL.element.firstChild,
      R: this.pageR.element.firstChild,
      F: this.leafFront.element.firstChild,
      B: this.leafBack.element.firstChild,
    };
    this.#layout();
  }

  #buildGL() {
    // soft contact shadow
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(128, 128, 8, 128, 128, 128);
    grd.addColorStop(0, 'rgba(0,0,0,0.75)');
    grd.addColorStop(0.55, 'rgba(0,0,0,0.32)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
    );
    this.glRoot.add(this.shadow);

    // warm glow pooled under the book
    const c2 = document.createElement('canvas');
    c2.width = c2.height = 256;
    const g2 = c2.getContext('2d');
    const grd2 = g2.createRadialGradient(128, 128, 0, 128, 128, 128);
    grd2.addColorStop(0, 'rgba(255,150,110,0.16)');
    grd2.addColorStop(1, 'rgba(255,150,110,0)');
    g2.fillStyle = grd2;
    g2.fillRect(0, 0, 256, 256);
    this.glow = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.glow.scale.set(5200, 4200, 1);
    this.glow.position.z = -120;
    this.glRoot.add(this.glow);

    // dust motes in the light
    const N = 420;
    const pos = new Float32Array(N * 3);
    this.dustSeed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 4200;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 2800;
      pos[i * 3 + 2] = (Math.random() - 0.3) * 1600;
      this.dustSeed[i] = Math.random() * 1000;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dot = document.createElement('canvas');
    dot.width = dot.height = 32;
    const dg = dot.getContext('2d');
    const dgr = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
    dgr.addColorStop(0, 'rgba(255,236,210,1)');
    dgr.addColorStop(1, 'rgba(255,236,210,0)');
    dg.fillStyle = dgr;
    dg.fillRect(0, 0, 32, 32);
    this.dust = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 5, map: new THREE.CanvasTexture(dot), transparent: true, opacity: 0.55,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
    }));
    this.glScene.add(this.dust);
  }

  /* ------------------------------------------------------------ layout */

  // Position page-block edges, boards and cover for the current thickness.
  #layout() {
    const tR = this.open < 0.001 ? TMAX : lerp(TMIN, TMAX, 1 - this.progress);
    const tL = lerp(TMIN, TMAX, this.progress);
    const bw = PW + M, bh = PH + 2 * M;

    const placeEdges = (E, t, sx) => {
      E.bottom.element.style.height = `${t}px`;
      E.bottom.position.set(sx * PW / 2, -PH / 2, -t / 2);
      E.top.element.style.height = `${t}px`;
      E.top.position.set(sx * PW / 2, PH / 2, -t / 2);
      E.fore.element.style.width = `${t}px`;
      E.fore.position.set(sx * PW, 0, -t / 2);
    };
    placeEdges(this.edgesR, tR, 1);
    placeEdges(this.edgesL, tL, -1);

    const B = this.boardR;
    B.top.position.set(bw / 2, 0, -tR);
    B.under.position.set(bw / 2, 0, -tR - BT);
    B.bottom.position.set(bw / 2, -bh / 2, -tR - BT / 2);
    B.topEdge.position.set(bw / 2, bh / 2, -tR - BT / 2);
    B.fore.position.set(bw, 0, -tR - BT / 2);

    // cover: closed lies on the right block; open lies under the left block
    const o = this.open;
    const a = ease.inOut(Math.min(1, o));
    this.coverPivot.rotation.y = -Math.PI * a;
    this.coverPivot.position.z = lerp(0.4, -tL, a);

    const sp = this.spine;
    sp.element.style.width = `${tR + 2 * BT}px`;
    sp.position.set(0, 0, (BT - tR - BT) / 2);
    sp.visible = o < 0.5;

    const showL = o > 0.92;
    this.pageL.visible = showL;
    this.edgesL.bottom.visible = this.edgesL.top.visible = this.edgesL.fore.visible = o > 0.6;
    this.ribbon.visible = o > 0.95;
    this.tR = tR; this.tL = tL;

    // shadow follows the book's footprint
    const wide = lerp(bw, bw * 2, a);
    this.shadow.scale.set(wide * 1.18, bh * 1.16, 1);
    this.shadow.position.set(lerp(bw / 2, 0, a), -14, -tR - BT - 6);
  }

  setProgress(p) {
    this.progress = Math.max(0, Math.min(1, p));
    this.#layout();
  }

  /* ------------------------------------------------------------ poses */

  #fitDistance(w, h) {
    const vh = innerHeight, vw = innerWidth;
    const usableH = Math.max(200, vh - (vw < 700 ? 150 : 170));
    const usableW = Math.max(200, vw - (vw < 700 ? 24 : 120));
    const f = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const dH = (h / 2) / Math.tan(f) * (vh / usableH);
    const dW = (w / 2) / (Math.tan(f) * (vw / vh)) * (vw / usableW);
    return Math.max(dH, dW);
  }

  #heroPose() {
    const narrow = innerWidth < 900;
    const bw = PW + M, bh = PH + 2 * M;
    const d = this.#fitDistance(bw * (narrow ? 1.5 : 2.3), bh * (narrow ? 2.5 : 1.25));
    return {
      rx: -0.42, ry: narrow ? -0.32 : -0.5, rz: narrow ? 0.06 : 0.1,
      x: narrow ? -bw / 2 : -bw * 0.05, y: narrow ? bh * 0.42 : 0,
      dist: d, cx: 0, cy: 0,
    };
  }

  #readPose() {
    const bw = PW + M, bh = PH + 2 * M;
    this.single = innerWidth / innerHeight < 0.9;
    const w = this.single ? bw + 30 : bw * 2 + 40;
    const d = this.#fitDistance(w, bh + 60) * (this.flat ? 1 : 1.02);
    const offY = innerWidth < 700 ? 0 : -12;
    return {
      rx: this.flat ? 0 : -this.tilt, ry: 0, rz: 0,
      x: this.single ? -PW / 2 : 0, y: offY,
      dist: d, cx: 0, cy: this.flat ? 0 : -bh * 0.035,
    };
  }

  #applyPose(p) {
    const { mouse } = this;
    const par = this.open > 0.5 ? 0.025 : 0.08;
    const float = this.open > 0.5 ? 0 : Math.sin(this.time * 0.0009) * 0.035;
    this.root.rotation.set(p.rx + mouse.sy * par + float * 0.6, p.ry + mouse.sx * par * 1.4, p.rz + float * 0.4);
    this.root.position.set(p.x, p.y + (this.open > 0.5 ? 0 : Math.sin(this.time * 0.0011) * 14), 0);
    this.camera.position.set(p.cx, p.cy, p.dist);
    this.camera.lookAt(p.cx, p.cy, 0);
    this.glRoot.position.copy(this.root.position);
    this.glRoot.rotation.copy(this.root.rotation);
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.single = w / h < 0.9;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.css.setSize(w, h);
    this.gl.setSize(w, h);
    if (!this.posing) this.pose = this.open > 0.5 ? this.#readPose() : this.#heroPose();
    this.onResize && this.onResize(this.single);
  }

  /* ------------------------------------------------------------ animation */

  #tween(ms, fn) {
    return new Promise((resolve) => {
      if (reduced) ms = Math.min(ms, 1);
      const a = { start: performance.now(), ms, fn, resolve };
      this.anims.add(a);
    });
  }

  #frame(t) {
    this.time = t;
    for (const a of [...this.anims]) {
      const k = Math.min(1, (t - a.start) / a.ms);
      a.fn(k);
      if (k >= 1) { this.anims.delete(a); a.resolve(); }
    }
    this.mouse.sx += (this.mouse.x - this.mouse.sx) * 0.05;
    this.mouse.sy += (this.mouse.y - this.mouse.sy) * 0.05;
    this.#applyPose(this.pose);

    const p = this.dust.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const s = this.dustSeed[i];
      p.array[i * 3 + 1] += 0.18 + Math.sin(t * 0.0004 + s) * 0.12;
      p.array[i * 3] += Math.cos(t * 0.0003 + s) * 0.15;
      if (p.array[i * 3 + 1] > 1400) p.array[i * 3 + 1] = -1400;
    }
    p.needsUpdate = true;

    this.gl.render(this.glScene, this.camera);
    this.css.render(this.scene, this.camera);
  }

  async openBook() {
    if (this.open >= 1 || this.posing) return;
    this.posing = true;
    const from = { ...this.pose };
    const to = this.#readPose();
    await this.#tween(1900, (k) => {
      const e = ease.inOutQuart(k);
      this.open = k;
      for (const key of Object.keys(to)) this.pose[key] = lerp(from[key], to[key], e);
      this.#layout();
    });
    this.open = 1;
    this.posing = false;
    this.pose = this.#readPose();
    this.#layout();
  }

  async closeBook() {
    if (this.open <= 0 || this.posing) return;
    this.posing = true;
    const from = { ...this.pose };
    const to = this.#heroPose();
    const p0 = this.progress;
    await this.#tween(1500, (k) => {
      const e = ease.inOutQuart(k);
      this.open = 1 - k;
      this.progress = lerp(p0, 0, e);
      for (const key of Object.keys(to)) this.pose[key] = lerp(from[key], to[key], e);
      this.#layout();
    });
    this.open = 0;
    this.posing = false;
    this.pose = this.#heroPose();
    this.#layout();
  }

  setFlat(flat) {
    this.flat = flat;
    if (this.open < 1) return;
    const from = { ...this.pose };
    const to = this.#readPose();
    this.#tween(700, (k) => {
      const e = ease.inOut(k);
      for (const key of Object.keys(to)) this.pose[key] = lerp(from[key], to[key], e);
    });
  }

  /* ------------------------------------------------------------ pages */

  fill(slot, page) {
    const node = this.slots[slot];
    const host = node.parentNode;
    host.dataset.kind = page ? page.kind : 'blank';
    node.innerHTML = page ? page.html : '';
    host.classList.toggle('is-blank', !page);
  }

  setPages(left, right) {
    this.fill('L', left);
    this.fill('R', right);
  }

  // Turn one leaf. dir = 1 forward (right → left), -1 back.
  // {front, back} are the leaf's two faces; onMid swaps static pages.
  async turn(dir, { front, back, under, landed, progressTo, ghosts = 0, ms = 980 }) {
    if (this.turning) return;
    this.turning = true;
    this.fill('F', front);
    this.fill('B', back);
    const p0 = this.progress;

    // static page beneath the lifting leaf
    if (dir > 0) this.fill('R', under); else this.fill('L', under);

    this.leaf.visible = true;
    this.leaf.position.z = 0.8;
    const shadeF = this.leafFront.element.lastChild;
    const shadeB = this.leafBack.element.lastChild;
    const shadeL = this.pageL.element.lastChild;
    const shadeR = this.pageR.element.lastChild;

    const ghostRun = this.ghosts.slice(0, ghosts).map((g, i) => {
      g.visible = true;
      g.position.z = 0.5;
      g.rotation.y = dir > 0 ? 0 : -Math.PI;
      const delay = i * 0.12;
      return { g, delay };
    });

    await this.#tween(ms + ghosts * 90, (k) => {
      const kk = Math.min(1, k * (ms + ghosts * 90) / ms);
      const leafK = Math.max(0, Math.min(1, (k * (ms + ghosts * 90) - ghosts * 90) / ms));
      const e = ease.inOut(leafK);
      const ang = dir > 0 ? -Math.PI * e : -Math.PI * (1 - e);
      this.leaf.rotation.y = ang;
      // slight lift so the leaf clears the block, plus a hint of bow
      this.leaf.position.z = 0.8 + Math.sin(e * Math.PI) * 14;
      const s = Math.sin(-ang);
      shadeF.style.opacity = (Math.max(0, -Math.cos(ang)) * 0.15 + s * 0.22).toFixed(3);
      shadeB.style.opacity = (Math.max(0, Math.cos(ang)) * 0.15 + s * 0.22).toFixed(3);
      // shadow cast on the page being revealed
      const cast = Math.sin(e * Math.PI) * 0.35;
      (dir > 0 ? shadeR : shadeL).style.opacity = cast.toFixed(3);

      for (const { g, delay } of ghostRun) {
        const gk = Math.max(0, Math.min(1, (kk - delay) / 0.75));
        const ge = ease.inOut(gk);
        g.rotation.y = dir > 0 ? -Math.PI * ge : -Math.PI * (1 - ge);
        g.position.z = 0.5 + Math.sin(ge * Math.PI) * 10;
        g.visible = gk > 0 && gk < 1;
      }

      this.progress = lerp(p0, progressTo, ease.inOut(k));
      this.#layout();
    });

    if (dir > 0) this.fill('L', landed); else this.fill('R', landed);
    shadeL.style.opacity = shadeR.style.opacity = 0;
    this.leaf.visible = false;
    ghostRun.forEach(({ g }) => (g.visible = false));
    this.turning = false;
  }
}
