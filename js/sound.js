/* Suono dei dadi sul tavolo, sintetizzato (nessun file audio). */

const KEY = 'tokyo-sound';
let ctx = null;
let noise = null;

export const sound = {
  get enabled() {
    return localStorage.getItem(KEY) !== 'off';
  },
  set enabled(on) {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  },

  /** Da chiamare dentro un gesto dell'utente (es. il doppio tap). */
  unlock() {
    if (!this.enabled) return;
    try {
      ctx ||= new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      if (!noise) {
        noise = ctx.createBuffer(1, ctx.sampleRate * 0.12, ctx.sampleRate);
        const ch = noise.getChannelData(0);
        for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / ch.length) ** 2;
      }
    } catch {
      ctx = null;
    }
  },

  /** "Toc" del dado che colpisce il tavolo; strength 0–1. */
  clack(strength = 1) {
    if (!this.enabled || !ctx || !noise) return;
    const t = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.value = 0.55 * strength;
    out.connect(ctx.destination);

    // click secco della plastica
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.playbackRate.value = 0.9 + Math.random() * 0.4;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2200 + Math.random() * 1800;
    bp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(1, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    src.connect(bp).connect(g).connect(out);
    src.start(t);
    src.stop(t + 0.08);

    // corpo sordo del tavolo
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190 + Math.random() * 40, t);
    osc.frequency.exponentialRampToValueAtTime(90, t + 0.08);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.5, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(og).connect(out);
    osc.start(t);
    osc.stop(t + 0.1);
  },
};
