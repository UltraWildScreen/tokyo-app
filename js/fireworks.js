/* Fuochi d'artificio a tutto schermo (canvas 2D). */

const COLORS = ['#ff3b5c', '#ffc247', '#4d9fff', '#3ee0a0', '#a78bfa', '#ff7a45', '#f472b6', '#ffffff', '#22d3ee'];
const rand = (a, b) => Math.random() * (b - a) + a;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

let canvas = null;
let ctx = null;
let running = false;
let rockets = [];
let sparks = [];
let launchUntil = 0;
let nextLaunch = 0;
let onBurst = null;
let dpr = 1;

function setup() {
  if (canvas) return;
  canvas = document.createElement('canvas');
  canvas.className = 'fireworks';
  document.body.appendChild(canvas);
  ctx = canvas.getContext('2d');
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
  };
  addEventListener('resize', resize);
  resize();
}

function launch() {
  const W = innerWidth, H = innerHeight;
  const x = rand(W * 0.1, W * 0.9);
  const ty = rand(H * 0.12, H * 0.6); // altezza di esplosione: ovunque sullo schermo
  rockets.push({ x, y: H + 10, tx: x + rand(-60, 60), ty, vy: -rand(11, 15), color: pick(COLORS) });
}

function burst(r) {
  const n = Math.floor(rand(60, 95));
  const c2 = Math.random() < 0.4 ? pick(COLORS) : r.color;
  const power = rand(3.2, 6);
  const ring = Math.random() < 0.3; // a volte un anello perfetto
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand(-0.05, 0.05);
    const s = ring ? power : power * Math.sqrt(Math.random());
    sparks.push({
      x: r.x,
      y: r.y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: 1,
      decay: rand(0.011, 0.02),
      color: i % 3 === 0 ? c2 : r.color,
      size: rand(1.4, 2.6),
      twinkle: Math.random() < 0.3,
    });
  }
  onBurst?.();
}

function frame(now) {
  const W = innerWidth, H = innerHeight;
  if (now < launchUntil && now > nextLaunch) {
    launch();
    if (Math.random() < 0.45) launch(); // spesso due alla volta
    nextLaunch = now + rand(160, 360);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // scia: cancella lasciando un po' di traccia
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'lighter';

  rockets = rockets.filter((r) => {
    r.y += r.vy;
    r.x += (r.tx - r.x) * 0.03;
    r.vy *= 0.985;
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(r.x, r.y, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,200,120,0.5)';
    ctx.fillRect(r.x - 1, r.y + 2, 2, 10);
    if (r.y <= r.ty || r.vy > -2) {
      burst(r);
      return false;
    }
    return true;
  });

  sparks = sparks.filter((p) => {
    p.vx *= 0.975;
    p.vy = p.vy * 0.975 + 0.06; // gravità
    p.x += p.vx;
    p.y += p.vy;
    p.life -= p.decay;
    if (p.life <= 0) return false;
    const alpha = p.twinkle ? p.life * (0.4 + 0.6 * Math.random()) : p.life;
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.5 + p.life * 0.5), 0, Math.PI * 2);
    ctx.fill();
    return true;
  });
  ctx.globalAlpha = 1;

  if (rockets.length || sparks.length || now < launchUntil) requestAnimationFrame(frame);
  else {
    running = false;
    ctx.clearRect(0, 0, W, H);
    canvas.classList.remove('on');
  }
}

/** Fa partire i fuochi per `duration` ms. */
export function fireworks(duration = 4500, { onBurst: cb } = {}) {
  setup();
  onBurst = cb;
  canvas.classList.add('on');
  launchUntil = performance.now() + duration;
  nextLaunch = 0;
  for (let i = 0; i < 4; i++) launch(); // partenza esplosiva
  if (!running) {
    running = true;
    requestAnimationFrame(frame);
  }
}
