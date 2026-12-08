/* =========================================================
   Dadi 3D realistici (three.js): D6, D8, D10, D12, D20
   Animazione "scriptata": il risultato è deciso prima, poi il dado
   vola, rimbalza, rotola e si ferma con la faccia giusta in alto.
   ========================================================= */

import * as T from '../vendor/three-lite.js';

const IVORY = '#f5f0e6';
const INK = '#1d1b26';
const RED = '#c8102e';
const CELL = 256; // px per faccia nella texture

const rand = (a, b) => Math.random() * (b - a) + a;
const easeOutCubic = (t) => 1 - (1 - t) ** 3;
const easeOutQuart = (t) => 1 - (1 - t) ** 4;
const UP = new T.Vector3(0, 1, 0);

/** Etichetta di una faccia: dal D10 in su i numeri 1–9 hanno lo 0 davanti. */
export function formatValue(v, sides) {
  return sides >= 10 && v < 10 ? `0${v}` : String(v);
}

/* ---------------- Geometrie ---------------- */

/** Raggruppa i triangoli di una geometria three.js in facce piane. */
function facesFromGeometry(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.attributes.position;
  const faces = [];
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    const n = new T.Vector3().subVectors(b, a).cross(new T.Vector3().subVectors(c, a)).normalize();
    let f = faces.find((f) => f.normal.dot(n) > 0.999);
    if (!f) faces.push((f = { normal: n, verts: [] }));
    for (const v of [a, b, c]) if (!f.verts.some((w) => w.distanceTo(v) < 1e-4)) f.verts.push(v.clone());
  }
  return faces.map((f) => f.verts);
}

/** D10: trapezoedro pentagonale (10 facce a "aquilone"). */
function d10Faces() {
  const a = 0.1056; // con apice a 1 le facce risultano piane
  const ring = (k, up) => {
    const ang = ((72 * k + (up ? 0 : 36)) * Math.PI) / 180;
    return new T.Vector3(Math.cos(ang), up ? a : -a, Math.sin(ang));
  };
  const top = new T.Vector3(0, 1, 0);
  const bot = new T.Vector3(0, -1, 0);
  const faces = [];
  for (let k = 0; k < 5; k++) {
    faces.push([top.clone(), ring(k, true), ring(k, false), ring(k + 1, true)]);
    faces.push([bot.clone(), ring(k, false), ring(k + 1, true), ring(k + 1, false)]);
  }
  return faces;
}

const SPECS = {
  6: { faces: () => facesFromGeometry(new T.BoxGeometry(1, 1, 1)), up: 'edge', scale: 1, font: 0 },
  8: { faces: () => facesFromGeometry(new T.OctahedronGeometry(1, 0)), up: 'vertex', scale: 0.78, font: 0.46 },
  10: { faces: d10Faces, up: 'apex', scale: 0.7, font: 0.34 },
  12: { faces: () => facesFromGeometry(new T.DodecahedronGeometry(1, 0)), up: 'vertex', scale: 0.68, font: 0.42 },
  20: { faces: () => facesFromGeometry(new T.IcosahedronGeometry(1, 0)), up: 'vertex', scale: 0.68, font: 0.36 },
};

// Posizione dei puntini del D6 (coordinate faccia da -1 a 1)
const PIPS = {
  1: [[0, 0]],
  2: [[-0.5, 0.5], [0.5, -0.5]],
  3: [[-0.5, 0.5], [0, 0], [0.5, -0.5]],
  4: [[-0.5, 0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, -0.5]],
  5: [[-0.5, 0.5], [0.5, 0.5], [0, 0], [-0.5, -0.5], [0.5, -0.5]],
  6: [[-0.5, 0.55], [0.5, 0.55], [-0.5, 0], [0.5, 0], [-0.5, -0.55], [0.5, -0.55]],
};

const modelCache = new Map();

/** Costruisce geometria + texture + dati delle facce per un tipo di dado. */
function buildModel(sides, maxAniso) {
  if (modelCache.has(sides)) return modelCache.get(sides);
  const spec = SPECS[sides];
  const raw = spec.faces().map((vs) => vs.map((v) => v.clone().multiplyScalar(spec.scale)));
  const n = raw.length;
  const cols = Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);

  const pos = [], nor = [], uv = [];
  const faces = [];
  const allVerts = [];

  raw.forEach((verts, i) => {
    const c = verts.reduce((s, v) => s.add(v), new T.Vector3()).divideScalar(verts.length);
    // normale verso l'esterno
    let N = new T.Vector3().subVectors(verts[1], verts[0]).cross(new T.Vector3().subVectors(verts[2], verts[0])).normalize();
    if (N.dot(c) < 0) N.negate();
    // ordina i vertici in senso antiorario visti da fuori
    const A = new T.Vector3().subVectors(verts[0], c).normalize();
    const B = new T.Vector3().crossVectors(N, A);
    verts.sort((p, q) => {
      const dp = new T.Vector3().subVectors(p, c), dq = new T.Vector3().subVectors(q, c);
      return Math.atan2(dp.dot(B), dp.dot(A)) - Math.atan2(dq.dot(B), dq.dot(A));
    });
    // direzione "su" del numero sulla faccia
    let U;
    if (spec.up === 'edge') U = verts[0].clone().add(verts[1]).multiplyScalar(0.5).sub(c);
    else if (spec.up === 'apex') {
      const apex = verts.reduce((m, v) => (v.distanceTo(c) > m.distanceTo(c) ? v : m));
      U = apex.clone().sub(c);
    } else U = verts[0].clone().sub(c);
    U.addScaledVector(N, -U.dot(N)).normalize();
    const R = new T.Vector3().crossVectors(U, N);

    const loc = (p) => {
      const d = new T.Vector3().subVectors(p, c);
      return [d.dot(R), d.dot(U)];
    };
    const s = Math.max(...verts.map((v) => Math.max(...loc(v).map(Math.abs)))) * 1.02;
    const col = i % cols, row = Math.floor(i / cols);
    const toUV = ([x, y]) => [(col + 0.5 + 0.5 * (x / s)) / cols, 1 - (row + 0.5 - 0.5 * (y / s)) / rows];

    for (let k = 0; k < verts.length; k++) {
      const tri = [c, verts[k], verts[(k + 1) % verts.length]];
      for (const p of tri) {
        pos.push(p.x, p.y, p.z);
        nor.push(N.x, N.y, N.z);
        uv.push(...toUV(loc(p)));
      }
    }
    verts.forEach((v) => allVerts.push(v));
    faces.push({ value: i + 1, normal: N, up: U, right: R, centroid: c, col, row, s });
  });

  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));

  // ---- texture con numeri / puntini ----
  const cvs = document.createElement('canvas');
  cvs.width = cols * CELL;
  cvs.height = rows * CELL;
  const ctx = cvs.getContext('2d');
  ctx.fillStyle = IVORY;
  ctx.fillRect(0, 0, cvs.width, cvs.height);
  // leggerissima grana per un effetto resina
  for (let k = 0; k < cvs.width * cvs.height * 0.004; k++) {
    ctx.fillStyle = `rgba(120,100,70,${Math.random() * 0.05})`;
    ctx.fillRect(Math.random() * cvs.width, Math.random() * cvs.height, 2, 2);
  }
  faces.forEach((f) => {
    const cx = (f.col + 0.5) * CELL, cy = (f.row + 0.5) * CELL;
    const unit = (CELL / 2) * 0.98; // 1 unità faccia in px
    if (sides === 6) {
      PIPS[f.value].forEach(([x, y]) => {
        const big = f.value === 1;
        const r = unit * (big ? 0.3 : 0.15);
        const px = cx + x * unit, py = cy - y * unit;
        const g = ctx.createRadialGradient(px - r * 0.3, py - r * 0.3, r * 0.1, px, py, r);
        g.addColorStop(0, big ? '#7a0518' : '#000');
        g.addColorStop(0.75, big ? RED : '#2a2733');
        g.addColorStop(1, big ? '#e8455f' : '#57525f');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      });
    } else {
      const label = formatValue(f.value, sides);
      const fs = CELL * spec.font * (label.length > 1 ? 0.82 : 1);
      ctx.font = `800 ${fs}px Outfit, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // numero "inciso": ombra chiara sotto, inchiostro sopra
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillText(label, cx + 1.5, cy + fs * 0.04 + 2);
      ctx.fillStyle = INK;
      ctx.fillText(label, cx, cy + fs * 0.04);
    }
  });
  const tex = new T.CanvasTexture(cvs);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = maxAniso;

  const mat = new T.MeshPhysicalMaterial({
    map: tex,
    roughness: 0.38,
    metalness: 0,
    clearcoat: 0.7,
    clearcoatRoughness: 0.18,
    sheen: 0.2,
  });

  const rest = Math.abs(faces[0].centroid.dot(faces[0].normal)); // distanza centro–faccia
  const radius = Math.max(...allVerts.map((v) => v.length()));
  const model = { sides, geo, mat, faces, verts: allVerts, rest, radius };
  modelCache.set(sides, model);
  return model;
}

/** Orientamento che porta la faccia `value` in alto con il numero dritto. */
function restingQuaternion(model, value, yaw = 0) {
  const f = model.faces.find((x) => x.value === value);
  const L = new T.Matrix4().makeBasis(f.right, f.up, f.normal);
  const Uw = new T.Vector3(0, 0, -1).applyAxisAngle(UP, yaw);
  const Rw = new T.Vector3().crossVectors(Uw, UP);
  const W = new T.Matrix4().makeBasis(Rw, Uw, UP);
  const M = W.multiply(L.transpose());
  return new T.Quaternion().setFromRotationMatrix(M);
}

/* ---------------- Scena ---------------- */

export class DiceScene {
  /**
   * @param {HTMLElement} container
   * @param {{viewHeight?:number, minViewWidth?:number, tilt?:number}} opts
   */
  constructor(container, opts = {}) {
    this.container = container;
    this.opts = { viewHeight: 3.4, minViewWidth: 4.6, tilt: 14, ...opts };
    this.dice = [];
    this.anims = [];
    this.shaking = false;
    this.running = false;
    this.onImpact = null;

    const r = (this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true }));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = T.PCFSoftShadowMap;
    r.toneMapping = T.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.outputColorSpace = T.SRGBColorSpace;
    r.domElement.className = 'dice-canvas';
    container.appendChild(r.domElement);
    this.maxAniso = r.capabilities.getMaxAnisotropy();

    const scene = (this.scene = new T.Scene());
    const pmrem = new T.PMREMGenerator(r);
    scene.environment = pmrem.fromScene(new T.RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.55;

    this.camera = new T.PerspectiveCamera(30, 1, 0.1, 100);

    scene.add(new T.HemisphereLight(0xffffff, 0x2a2440, 0.7));
    const key = (this.key = new T.DirectionalLight(0xfff4e6, 2.4));
    key.position.set(-3.5, 9, 3);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    scene.add(key);
    const rim = new T.DirectionalLight(0xb9c4ff, 0.6);
    rim.position.set(4, 5, -4);
    scene.add(rim);

    const ground = new T.Mesh(new T.PlaneGeometry(80, 80), new T.ShadowMaterial({ opacity: 0.42 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    this.resize = this.resize.bind(this);
    new ResizeObserver(this.resize).observe(container);
    this.resize();
  }

  /** Larghezza/altezza del tavolo visibile (unità mondo). */
  get view() {
    return this._view;
  }

  resize() {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    const cam = this.camera;
    cam.aspect = w / h;
    const Hv = Math.max(this.opts.viewHeight, this.opts.minViewWidth / cam.aspect);
    const dist = Hv / 2 / Math.tan(T.MathUtils.degToRad(cam.fov / 2));
    const tilt = T.MathUtils.degToRad(this.opts.tilt);
    cam.position.set(0, Math.cos(tilt) * dist, Math.sin(tilt) * dist);
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
    this._view = { w: Hv * cam.aspect, h: Hv };
    const s = Math.max(Hv * cam.aspect, Hv) * 0.7 + 2;
    Object.assign(this.key.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 0.5, far: 30 });
    this.key.shadow.camera.updateProjectionMatrix();
    this.render();
  }

  /** Imposta tipo e numero di dadi. */
  setDice(sides, count, { keepPositions = false } = {}) {
    // eventuali animazioni in corso sui vecchi dadi si chiudono subito
    this.anims.forEach((a) => a.resolve());
    this.anims = [];
    const old = this.dice;
    old.forEach((d) => this.scene.remove(d.mesh));
    const model = (this.model = buildModel(sides, this.maxAniso));
    this.dice = Array.from({ length: count }, (_, i) => {
      const mesh = new T.Mesh(model.geo, model.mat);
      mesh.castShadow = true;
      this.scene.add(mesh);
      const pos = keepPositions && old[i] ? old[i].pos.clone() : this.slot(i, count);
      pos.y = model.rest;
      const v = 1 + Math.floor(Math.random() * sides);
      const q = restingQuaternion(model, v, rand(-0.4, 0.4));
      mesh.position.copy(pos);
      mesh.quaternion.copy(q);
      return { mesh, pos, q, value: v };
    });
    this.render();
  }

  /**
   * "Raccoglie" i dadi: si sollevano girando velocissimi ed escono dal fondo
   * del tavolo, così il tiro precedente non si può più leggere.
   */
  gather(duration = 500) {
    const promises = this.dice.map((d, i) => {
      const from = d.mesh.position.clone();
      // bassi e veloci verso il fondo del tavolo (non verso la telecamera)
      const to = new T.Vector3(from.x * 0.6, 0.9, this._view.h * 0.75 + 1.5);
      const axis = new T.Vector3(rand(-1, 1), rand(-0.3, 0.3), rand(-1, 1)).normalize();
      const q0 = d.mesh.quaternion.clone();
      return new Promise((resolve) => {
        this.anims.push({ kind: 'gather', d, from, to, axis, q0, duration, start: performance.now() + i * 40, resolve });
        this.start();
      });
    });
    return Promise.all(promises);
  }

  /** Posizione di riposo dell'i-esimo dado (in fila, centrati). */
  slot(i, count) {
    const gap = 1.55;
    return new T.Vector3((i - (count - 1) / 2) * gap, 0, this.opts.slotZ ?? 0);
  }

  /** Mostra subito i valori, senza animazione. */
  show(values) {
    values.forEach((v, i) => {
      const d = this.dice[i];
      if (!d) return;
      d.value = v;
      d.q = restingQuaternion(this.model, v, rand(-0.15, 0.15));
      d.pos = this.slot(i, this.dice.length);
      d.pos.y = this.model.rest;
      d.mesh.position.copy(d.pos);
      d.mesh.quaternion.copy(d.q);
    });
    this.render();
  }

  /** Altezza minima del dado ruotato (per non entrare nel tavolo). */
  lowest(q) {
    let min = Infinity;
    const v = new T.Vector3();
    for (const p of this.model.verts) {
      v.copy(p).applyQuaternion(q);
      if (v.y < min) min = v.y;
    }
    return -min;
  }

  /**
   * Lancia i dadi.
   * @param {number[]} values  risultato di ogni dado
   * @param {{targets?:T.Vector3[], from?:T.Vector3[], duration?:number}} opts
   */
  roll(values, opts = {}) {
    const promises = values.map((v, i) => {
      const d = this.dice[i];
      const to = opts.targets?.[i]?.clone() ?? this.slot(i, this.dice.length);
      to.y = 0;
      const from =
        opts.from?.[i]?.clone() ??
        new T.Vector3(to.x * 0.55 + rand(-0.4, 0.4), 0, to.z + this._view.h * 0.75 + rand(0, 0.6));
      const H = opts.height ?? rand(2.2, 2.9);
      const dir = new T.Vector3(to.x - from.x, 0, to.z - from.z);
      if (dir.lengthSq() < 1e-6) dir.set(rand(-1, 1), 0, -1);
      dir.normalize();
      const axis = new T.Vector3().crossVectors(dir, UP).add(new T.Vector3(rand(-0.35, 0.35), rand(-0.3, 0.3), rand(-0.35, 0.35))).normalize();
      const turns = rand(2.2, 3.4) * Math.PI * 2;
      const wobbleAxis = new T.Vector3(rand(-1, 1), 0, rand(-1, 1)).normalize();
      const qf = restingQuaternion(this.model, v, rand(-0.2, 0.2));
      d.mesh.visible = true;
      const duration = opts.duration ?? rand(1350, 1650);
      d.value = v;
      return new Promise((resolve) => {
        this.anims.push({ d, from, to, H, axis, turns, wobbleAxis, qf, duration, start: performance.now() + (opts.delay?.[i] ?? i * 70), impacts: [0.34, 0.6, 0.76, 0.86], hit: 0, hop: !!opts.hop, resolve });
        this.start();
      });
    });
    return Promise.all(promises);
  }

  /** Piccolo tremolio prima del lancio. */
  setShake(on) {
    this.shaking = on;
    if (on) this.start();
    else {
      this.dice.forEach((d) => {
        d.mesh.position.copy(d.pos);
        d.mesh.quaternion.copy(d.q);
      });
      this.render();
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    const tick = (now) => {
      this.step(now);
      this.render();
      if (this.anims.length || this.shaking) requestAnimationFrame(tick);
      else this.running = false;
    };
    requestAnimationFrame(tick);
  }

  step(now) {
    const qTmp = new T.Quaternion();
    // rimbalzi: caduta + 3 rimbalzi sempre più bassi
    const seg = [
      [0, 0.34, 1],
      [0.34, 0.6, 0.26],
      [0.6, 0.76, 0.09],
      [0.76, 0.86, 0.025],
    ];
    this.anims = this.anims.filter((a) => {
      if (now < a.start) return true; // non ancora partito (ritardo tra un dado e l'altro)
      const t = Math.min(1, (now - a.start) / a.duration);
      const { d } = a;
      if (a.kind === 'gather') {
        // accelera verso l'alto e fuori dal tavolo, ruotando sempre più veloce
        const e = t * t;
        d.mesh.position.lerpVectors(a.from, a.to, e);
        d.mesh.position.y = a.from.y + (a.to.y - a.from.y) * Math.sin((t * Math.PI) / 2);
        d.mesh.quaternion.copy(a.q0).premultiply(new T.Quaternion().setFromAxisAngle(a.axis, (0.6 + 6 * e) * Math.PI * t));
        if (t >= 1) {
          d.mesh.visible = false;
          a.resolve();
          return false;
        }
        return true;
      }
      // rotazione: tanti giri che rallentano fino alla faccia finale
      const k = easeOutCubic(Math.min(1, t / 0.88));
      qTmp.setFromAxisAngle(a.axis, a.turns * (1 - k));
      const q = qTmp.clone().multiply(a.qf);
      // assestamento finale (piccolo dondolio)
      if (t > 0.8) {
        const u = (t - 0.8) / 0.2;
        q.premultiply(new T.Quaternion().setFromAxisAngle(a.wobbleAxis, 0.09 * Math.sin(u * Math.PI * 3) * (1 - u)));
      }
      // posizione orizzontale
      const m = easeOutQuart(Math.min(1, t / 0.9));
      const x = a.from.x + (a.to.x - a.from.x) * m;
      const z = a.from.z + (a.to.z - a.from.z) * m;
      // altezza
      let y = 0;
      if (t < seg[0][1]) {
        const u = t / seg[0][1];
        // lancio dall'alto (entra nel tavolo) oppure salto da fermo (sfondo)
        y = a.hop ? 4 * a.H * u * (1 - u) : a.H * (1 - u * u);
      } else {
        for (const [s0, s1, h] of seg.slice(1)) {
          if (t >= s0 && t < s1) {
            const u = (t - s0) / (s1 - s0);
            y = 4 * a.H * h * u * (1 - u);
          }
        }
      }
      // impatti → suono / vibrazione
      while (a.hit < a.impacts.length && t >= a.impacts[a.hit]) {
        this.onImpact?.([1, 0.5, 0.25, 0.1][a.hit]);
        a.hit++;
      }
      d.mesh.quaternion.copy(q);
      d.mesh.position.set(x, y + this.lowest(q), z);
      if (t >= 1) {
        d.q = a.qf.clone();
        d.pos = new T.Vector3(a.to.x, this.model.rest, a.to.z);
        d.mesh.quaternion.copy(d.q);
        d.mesh.position.copy(d.pos);
        a.resolve();
        return false;
      }
      return true;
    });
    if (this.shaking) {
      this.dice.forEach((d) => {
        const j = new T.Quaternion().setFromAxisAngle(new T.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), rand(0.02, 0.07));
        d.mesh.quaternion.copy(d.q).premultiply(j);
        d.mesh.position.set(d.pos.x + rand(-0.03, 0.03), d.pos.y + Math.abs(Math.sin(now / 60)) * 0.06, d.pos.z + rand(-0.03, 0.03));
      });
    }
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  /** Posizione a schermo (px, relativa al contenitore) sotto ogni dado. */
  labelPositions() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    return this.dice.map((d) => {
      const p = new T.Vector3(d.pos.x, 0, d.pos.z + this.model.radius * 0.95).project(this.camera);
      return { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h };
    });
  }

  /** Punto casuale sul tavolo visibile, con un margine. */
  randomPoint(minX, maxX, margin = 0.9, topFree = 0) {
    const v = this._view;
    return new T.Vector3(
      rand(Math.max(minX, -v.w / 2 + margin), Math.min(maxX, v.w / 2 - margin)),
      0,
      // topFree: quota dell'altezza in alto da lasciare libera (es. il titolo)
      rand(-v.h / 2 + Math.max(margin, v.h * topFree), v.h / 2 - margin),
    );
  }
}

export { T as THREE };
