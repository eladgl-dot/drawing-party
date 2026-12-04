// Phase 4 effects shared by the TV and the tablet: confetti, a big text burst, and short sounds.
// Sounds are made with WebAudio (no files to download). Every sound played is also written to
// `log` so the browser tests can check them without speakers.

/** Confetti over `parent` for `ms` milliseconds. Returns a stop function. */
export function confetti(parent = document.body, ms = 6000) {
  const cv = document.createElement("canvas");
  cv.className = "fx-confetti";
  cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:60";
  parent.append(cv);
  const ctx = cv.getContext("2d");
  const W = (cv.width = innerWidth), H = (cv.height = innerHeight);
  const colors = ["#ff5a5f", "#2d9cff", "#22b573", "#ff9f1c", "#9b84ff", "#ffd166"];
  const size = Math.max(8, H / 70);
  const bits = Array.from({ length: 160 }, () => ({
    x: Math.random() * W, y: -Math.random() * H * 0.6, vx: (Math.random() - 0.5) * W / 300,
    vy: H / 300 + Math.random() * H / 250, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
    c: colors[(Math.random() * colors.length) | 0], w: size * (0.6 + Math.random() * 0.8),
  }));
  const t0 = performance.now();
  let raf = 0;
  const frame = (now) => {
    const t = now - t0;
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = t > ms - 800 ? Math.max(0, (ms - t) / 800) : 1;
    for (const b of bits) {
      b.x += b.vx + Math.sin((t / 400) + b.r) * 0.6; b.y += b.vy; b.r += b.vr;
      if (b.y > H + 20 && t < ms - 1500) { b.y = -20; b.x = Math.random() * W; }
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.fillStyle = b.c;
      ctx.fillRect(-b.w / 2, -b.w / 4, b.w, b.w / 2); ctx.restore();
    }
    if (t < ms) raf = requestAnimationFrame(frame); else cv.remove();
  };
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); cv.remove(); };
}

/** A big word that pops in the middle of the screen and fades (e.g. "✔ ניחשו!"). */
export function burst(text, { parent = document.body, color = "#22b573", size = "18vh", ms = 1600 } = {}) {
  const el = document.createElement("div");
  el.className = "fx-burst";
  el.textContent = text;
  el.style.cssText = `position:fixed;left:50%;top:50%;z-index:59;pointer-events:none;font-family:inherit;font-weight:800;white-space:nowrap;
    font-size:${size};color:#fff;background:${color};border-radius:.25em;padding:.08em .4em;box-shadow:0 .1em .4em #0005`;
  el.animate([
    { opacity: 0, transform: "translate(-50%,-50%) scale(.3) rotate(-6deg)" },
    { opacity: 1, transform: "translate(-50%,-50%) scale(1.12) rotate(2deg)", offset: 0.2 },
    { opacity: 1, transform: "translate(-50%,-50%) scale(1) rotate(0)", offset: 0.75 },
    { opacity: 0, transform: "translate(-50%,-50%) scale(1.05)" },
  ], { duration: ms, easing: "ease-out", fill: "forwards" });
  parent.append(el);
  setTimeout(() => el.remove(), ms + 50);
  return el;
}

/** Short game sounds. `enabled()` is asked before each sound (the "sounds" setting). */
export function createSounds(enabled = () => true) {
  let ac = null;
  const log = [];
  const ctx = () => {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
    if (ac.state === "suspended") ac.resume().catch(() => {});
    return ac;
  };
  // one note: frequency (Hz), start offset (s), length (s), wave, volume, optional slide to freq2
  const note = (a, f, at, len, type = "sine", vol = 0.2, f2 = 0) => {
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(a.destination);
    o.start(t); o.stop(t + len + 0.02);
  };
  const SOUNDS = {
    tick: (a) => note(a, 1100, 0, 0.07, "square", 0.08),
    tickLast: (a) => note(a, 1500, 0, 0.1, "square", 0.12),
    buzzer: (a) => { note(a, 180, 0, 0.7, "sawtooth", 0.18, 120); note(a, 186, 0, 0.7, "square", 0.08, 125); },
    cheer: (a) => [523, 659, 784, 1047].forEach((f, i) => note(a, f, i * 0.09, 0.35, "triangle", 0.18)),
    fanfare: (a) => [[523, 0], [659, 0.15], [784, 0.3], [1047, 0.45], [784, 0.65], [1047, 0.8]]
      .forEach(([f, at], i) => note(a, f, at, i === 5 ? 0.9 : 0.25, "triangle", 0.2)),
    hot: (a) => note(a, 400, 0, 0.25, "sine", 0.15, 900),
    cold: (a) => note(a, 900, 0, 0.25, "sine", 0.15, 380),
    sim: (a) => { note(a, 660, 0, 0.16, "triangle", 0.14, 700); note(a, 660, 0.17, 0.22, "triangle", 0.14, 620); },   // round 11: ≈ similar word – "almost" wobble
    go: (a) => note(a, 880, 0, 0.3, "triangle", 0.2),
    // round 8: golden word – a sparkly rising run; wiper – a short "swish" of filtered noise
    golden: (a) => {
      [784, 988, 1175, 1568, 1976, 2349].forEach((f, i) => note(a, f, i * 0.07, 0.5, "triangle", 0.14));
      note(a, 2637, 0.45, 0.9, "sine", 0.1, 3136);
    },
    swish: (a) => {
      const len = 0.55, buf = a.createBuffer(1, Math.round(a.sampleRate * len), a.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = a.createBufferSource(), bp = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime;
      src.buffer = buf; bp.type = "bandpass"; bp.Q.value = 1.2;
      bp.frequency.setValueAtTime(2600, t); bp.frequency.exponentialRampToValueAtTime(500, t + len);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      src.connect(bp).connect(g).connect(a.destination);
      src.start(t); src.stop(t + len + 0.02);
    },
  };
  return {
    log,
    /** Call from a tap: browsers only allow sound after the user touched the page once. */
    unlock() { ctx(); },
    get state() { return ac ? ac.state : "none"; },
    play(name) {
      if (!enabled() || !SOUNDS[name]) return;
      log.push(name);
      if (log.length > 100) log.shift();
      const a = ctx();
      if (a) { try { SOUNDS[name](a); } catch {} }
    },
  };
}
