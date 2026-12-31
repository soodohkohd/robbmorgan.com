import { speaker } from '../screen';
import { SEA_T0, SWELL_S, onOpenAir, openAir } from '../open-air';

/**
 * Distant thunder for the storm's lightning (Robb, Dec 21 2026): a low rolling rumble a second or two after each
 * strike (sooner and louder when the bolt is seen: see thunder()), as heard from indoors. Synthesized live with Web Audio, nothing is loaded: brown noise
 * through a low-pass that closes as it rolls away, under an envelope of a soft first clap and a few uneven swells
 * dying out over 3-5 s; panned a little toward the strike. Kept quiet (LEVEL; 0 = off) and limited, so a barrage of
 * strikes is one long growl, not a pile-up. Browsers only allow sound after the visitor has clicked or typed.
 */
// (2.2: the first version, 0.55 with everything under ~230 Hz, could not be heard at all on laptop speakers. Robb)
const LEVEL = 3.2;   // (raised with the muffling: a low-passed rumble carries far less level)
/** The OPEN DOORS' path (open-air.ts): the top end the walls and glass keep out. Silent while they are shut. */
let outdoors: GainNode | undefined;
let ctx: AudioContext | undefined, bus: AudioNode | undefined, noise: AudioBuffer | undefined, armed = false, lastAt = 0;

/** Every sound here goes out through this one (silent while a phone is held upright: screen.ts). */
let out1: AudioNode | undefined;
const outlet = (c: AudioContext): AudioNode => (out1 ??= speaker(c));

function wake(): void {
  if (!LEVEL || typeof AudioContext === 'undefined') return;
  if (!ctx) {
    ctx = new AudioContext();
    const out0 = outlet(ctx), limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -9; limit.ratio.value = 4; limit.attack.value = 0.01; limit.release.value = 0.5;
    const g = ctx.createGain(); g.gain.value = LEVEL;
    // (a second, hard limiter last: a close strike is pushed loud, and must flatten out, not distort)
    const wallLimit = ctx.createDynamicsCompressor();
    wallLimit.threshold.value = -6; wallLimit.knee.value = 0; wallLimit.ratio.value = 20; wallLimit.attack.value = 0.001; wallLimit.release.value = 0.25;
    g.connect(limit).connect(wallLimit).connect(out0); bus = g;
    // (its own path past the thunder's limiter, with a soft one of its own: sharp sounds must not duck the roll)
    const out = ctx.createGain(), soft = ctx.createDynamicsCompressor(); out.gain.value = 0;
    soft.threshold.value = -12; soft.ratio.value = 6; soft.attack.value = 0.002; soft.release.value = 0.2;
    out.connect(soft).connect(out0); outdoors = out;
    onOpenAir((v, s) => { if (ctx) out.gain.setTargetAtTime(v, ctx.currentTime, s / 3); });
    onOpenAir(() => surf());
    // 4 s of brown noise (each sample a small step from the last: all low end)
    const n = ctx.sampleRate * 4, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    let v = 0;
    for (let i = 0; i < n; i++) { v = (v + (Math.random() * 2 - 1) * 0.02) / 1.02; d[i] = v * 3.5; }
    noise = buf;
  }
  if (ctx.state === 'suspended') void ctx.resume().then(() => { applyRain(); applyWind(); surf(); }); else { applyRain(); applyWind(); }
}

/** Listen for the visitor's first click / key, after which thunder can be heard. */
export function armThunder(): void {
  if (armed || typeof window === 'undefined') return;
  armed = true;
  // (in the CAPTURE phase, and on every kind of gesture: a control that stops its own click from bubbling, the scene
  //  picker for one, would otherwise never wake the sound; Safari only counts click / touchend / keydown as a gesture)
  for (const ev of ['pointerdown', 'pointerup', 'click', 'touchend', 'keydown']) addEventListener(ev, wake, { capture: true, passive: true });
  // ... and TRY AT ONCE, with no gesture (Robb: the sound should start with the scene). Browsers decide: where the
  // visitor has allowed sound for the site, or has played media on it often enough (Chrome), it starts right away;
  // where they refuse, the context waits, suspended, and the first click / tap / key starts it. Nothing a page can
  // do overrides that refusal.
  try { wake(); } catch { /* refused: the first gesture will do it */ }
}

/**
 * One peal (Robb's rule). A strike you SEE (`bolt`): IMMEDIATE and much louder, with a deep rumble under it that is
 * almost felt. One you do not see (sheet lightning behind the cloud): softer, duller
 * and later, about 2 s after. `x`: where the strike was across the view, 0..100.
 */
export function thunder(bolt: boolean, x: number, near = false): void {
  if (!ctx || !bus || !noise || ctx.state !== 'running') return;
  const now = ctx.currentTime, lag = bolt ? 0.02 + Math.random() * 0.05 : 1.8 + Math.random() * 0.5;   // (seen: IMMEDIATE. Robb)
  let power = bolt ? 1.9 : 0.42;   // (seen: much louder; the limiter above keeps it from distorting)
  // NEAR (one strike of each barrage): right next to us. Driven far harder into the limiter (so it holds at full level
  // for longer), brighter at its start (less of it is lost on the way), longer, with more of the deep rumble; and it
  // is never turned down for coming close on another strike. The others in the barrage sound further off beside it.
  if (near) power = 3.4;
  else if (now + lag - lastAt < 0.5) power *= 0.5;                                // strikes close together: the later ones only add to the roll
  lastAt = now + lag;
  const t0 = now + lag, dur = (near ? 5.5 : bolt ? 3.4 : 2.8) + Math.random() * 2;
  const pan = ctx.createStereoPanner(); pan.pan.value = Math.max(-0.5, Math.min(0.5, (x - 50) / 100));
  pan.connect(bus);
  // the roll
  const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true; src.playbackRate.value = (bolt ? 0.8 : 0.65) + Math.random() * 0.3;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5;
  lp.frequency.setValueAtTime(near ? 850 : bolt ? 420 : 240, t0); lp.frequency.exponentialRampToValueAtTime(bolt ? 95 : 80, t0 + dur);   // (MUFFLED, Robb: heard through the walls. Was 1500 / 520)
  const g = ctx.createGain(), N = 48, curve = new Float32Array(N);
  const p1 = Math.random() * 6.283, p2 = Math.random() * 6.283, w1 = 2.2 + Math.random() * 2, w2 = 5 + Math.random() * 3;
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1), attack = Math.min(1, u / (bolt ? 0.02 : 0.1));
    const roll = 0.6 + 0.28 * Math.sin(u * w1 * 6.283 + p1) + 0.12 * Math.sin(u * w2 * 6.283 + p2);
    curve[i] = attack * Math.exp(-3 * u) * roll * power * (i === N - 1 ? 0 : 1);
  }
  g.gain.setValueAtTime(0, now); g.gain.setValueCurveAtTime(curve, t0, dur);
  src.connect(lp).connect(g).connect(pan);
  src.start(t0, Math.random() * 3); src.stop(t0 + dur + 0.1);
  // DOORS OPEN: the same peal with its upper half back: the roll itself up to a few kHz (most of it at the start, as the
  // near air lets it through), torn by its own quick unevenness. No separate crack (Robb had one removed): only clearer.
  if (outdoors) {
    const s2 = ctx.createBufferSource(); s2.buffer = noise; s2.loop = true; s2.playbackRate.value = 1.5 + Math.random() * 0.3;
    const h2 = ctx.createBiquadFilter(); h2.type = 'highpass'; h2.frequency.value = 260;
    const l2 = ctx.createBiquadFilter(); l2.type = 'lowpass'; l2.frequency.setValueAtTime(near ? 5200 : bolt ? 3200 : 900, t0); l2.frequency.exponentialRampToValueAtTime(bolt ? 420 : 300, t0 + dur * 0.8);
    const g2 = ctx.createGain(), torn = curve.map((v, i) => v * (0.55 + 0.45 * Math.abs(Math.sin(i * 1.9 + p2))) * (near ? 5 : bolt ? 4.4 : 5));
    g2.gain.setValueAtTime(0, now); g2.gain.setValueCurveAtTime(torn, t0, dur);
    const pan2 = ctx.createStereoPanner(); pan2.pan.value = pan.pan.value * 1.4;
    s2.connect(h2).connect(l2).connect(g2).connect(pan2).connect(outdoors); s2.start(t0, Math.random() * 3); s2.stop(t0 + dur + 0.1);
  }
  if (bolt) {
    // ... and a rumble that is almost FELT (Robb): two very low tones under the roll, sinking in pitch, shaken by the
    // same uneven swells, plus a band of noise round 90 Hz that small speakers can still move. Only for a strike seen.
    for (const [f0, f1, lvl] of [[48, 36, 1], [74, 58, 0.55]] as const) {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
      const og = ctx.createGain(); og.gain.setValueAtTime(0, now); og.gain.setValueCurveAtTime(curve.map(v => v * lvl * 0.9), t0, dur);
      o.connect(og).connect(pan); o.start(t0); o.stop(t0 + dur + 0.1);
    }
    const b = ctx.createBufferSource(); b.buffer = noise; b.loop = true; b.playbackRate.value = 0.5;
    const bq = ctx.createBiquadFilter(); bq.type = 'bandpass'; bq.frequency.value = 92; bq.Q.value = 1.1;
    const bgn = ctx.createGain(); bgn.gain.setValueAtTime(0, now); bgn.gain.setValueCurveAtTime(curve.map(v => v * 2.2), t0, dur);
    b.connect(bq).connect(bgn).connect(pan); b.start(t0, Math.random() * 3); b.stop(t0 + dur + 0.1);
  }
  // (no crack: a crackling opening for close strikes, and a single thump before it, were both removed at Robb's word,
  //  Dec 21. A close strike is the same rolling rumble as a distant one, only sooner and louder.)
}

/* ---------- rain on the window (rain and storm; Robb, Dec 21) ----------
   Two layers, both made live: a steady soft hiss (the rain outside, heard through the glass: white noise between
   ~500 Hz and ~4.5 kHz) and the PATTER of drops on the pane (short, bright ticks at random moments, pitches and
   strengths). A storm has more of both. It fades in and out over ~1.5 s, goes straight to the output (not through
   the thunder's limiter, which would duck it at every peal), and is silent until the visitor has clicked or typed. */
// (heard from INSIDE the house, Robb: quieter, and everything goes through one low-pass at 900 Hz, the wall and the
//  glass: no hiss, no bright ticks, a soft dull patter. 1.7 unmuffled was too loud and sounded like rain in the room.)
const RAIN_LEVEL = 0.8;
let rainWant = 0, rainOn = 0, rainBus: AudioNode | undefined, hiss: GainNode | undefined, white: AudioBuffer | undefined;
let hissOpen: GainNode | undefined, dropsOpen: GainNode | undefined;
let pane: GainNode | undefined, pane2: GainNode | undefined;

/** 0 = none, 1 = rain, 2 = storm. */
export function setRain(level: number): void {
  rainWant = level;
  applyRain();
}

function applyRain(): void {
  if (!ctx || ctx.state !== 'running' || rainOn === rainWant) return;
  const c = ctx, now = c.currentTime;
  if (!white) {
    const n = c.sampleRate * 2; white = c.createBuffer(1, n, c.sampleRate);
    const d = white.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }
  if (!rainBus) {
    const wall = c.createBiquadFilter(); wall.type = 'lowpass'; wall.frequency.value = 900; wall.Q.value = 0.3;
    wall.connect(outlet(c)); rainBus = wall;
  }
  if (!hiss) {
    const src = c.createBufferSource(); src.buffer = white; src.loop = true;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 180;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
    hiss = c.createGain(); hiss.gain.value = 0;
    src.connect(hp).connect(lp).connect(hiss).connect(rainBus); src.start();
  }
  // DOORS OPEN: the rain out there as it is: the airy top of the hiss, and drops landing on the deck and the leaves
  if (!hissOpen && outdoors) {
    const src = c.createBufferSource(); src.buffer = white; src.loop = true;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7500; lp.Q.value = 0.2;
    hissOpen = c.createGain(); hissOpen.gain.value = 0; src.connect(hp).connect(lp).connect(hissOpen).connect(outdoors); src.start();
    const d = c.createBufferSource(); d.buffer = paneBuffer(c); d.loop = true; d.playbackRate.value = 1.7;
    const dh = c.createBiquadFilter(); dh.type = 'highpass'; dh.frequency.value = 700;
    dropsOpen = c.createGain(); dropsOpen.gain.value = 0; d.connect(dh).connect(dropsOpen).connect(outdoors); d.start();
  }
  rainOn = rainWant;
  hissOpen?.gain.cancelScheduledValues(now); hissOpen?.gain.setTargetAtTime([0, 0.014, 0.034][rainOn], now, 0.5);
  dropsOpen?.gain.cancelScheduledValues(now); dropsOpen?.gain.setTargetAtTime([0, 0.07, 0.15][rainOn], now, 0.5);
  hiss.gain.cancelScheduledValues(now); hiss.gain.setTargetAtTime(RAIN_LEVEL * [0, 0.03, 0.085][rainOn], now, 0.5);   // (rain mode softened again, Robb; the storm's left as it is)
  // RAIN HITTING THE WINDOW (Robb, second try; the first, a few bright ticks a second, each a ringing band of noise,
  // 'sounded like shit' and was removed). Rain on glass is not separate ticks: it is a DENSE patter, ~90 soft
  // impacts a second, most of them barely there and a few heavier, so close together that they fuse into a texture.
  // So six seconds of it are rendered once into a stereo buffer (paneBuffer) and looped: each drop a few
  // milliseconds of dull noise dying away at once (no ring), the heavier ones with a short low 'thup' of the pane
  // under them. A storm plays a second copy on top, a little faster and out of step: twice as dense.
  if (!pane) {
    const mk = (rate: number, at: number) => {
      const srcP = c.createBufferSource(); srcP.buffer = paneBuffer(c); srcP.loop = true; srcP.playbackRate.value = rate;
      const soft = c.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 1900;
      const gP = c.createGain(); gP.gain.value = 0;
      srcP.connect(soft).connect(gP).connect(outlet(c)); srcP.start(0, at);
      return gP;
    };
    pane = mk(1, 0); pane2 = mk(1.12, 2.7);
  }
  pane.gain.cancelScheduledValues(now); // (Robb: the amount first set for rain, 0.12, is the STORM's; rain itself has well under half of it. No second layer.)
  pane.gain.setTargetAtTime(RAIN_LEVEL * [0, 0.03, 0.12][rainOn], now, 0.6);
  pane2!.gain.cancelScheduledValues(now); pane2!.gain.setTargetAtTime(0, now, 0.6);
}

/* ---------- wind (wind and storm; Robb, Dec 21) ----------
   A FAINT wind heard from indoors: noise through a band-pass whose pitch and strength wander every second or two, so
   it rises and falls in gusts, never a steady hiss; then through a low-pass (the walls). A storm's is a little
   stronger and gustier. Fades in and out; silent until the visitor has clicked or typed. WIND_LEVEL 0 = off. */
const WIND_LEVEL = 0.5;
let windOpen: GainNode | undefined, windOpenBand: BiquadFilterNode | undefined;
let windWant = 0, windOn = 0, windGain: GainNode | undefined, windBand: BiquadFilterNode | undefined, gusts = 0;

/** 0 = none, 1 = wind, 2 = storm. */
export function setWind(level: number): void {
  windWant = level;
  applyWind();
}

function applyWind(): void {
  if (!ctx || ctx.state !== 'running' || windOn === windWant) return;
  const c = ctx;
  if (!windGain) {
    const n = c.sampleRate * 3, buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    windBand = c.createBiquadFilter(); windBand.type = 'bandpass'; windBand.frequency.value = 380; windBand.Q.value = 1.3;
    const wall = c.createBiquadFilter(); wall.type = 'lowpass'; wall.frequency.value = 1100;
    windGain = c.createGain(); windGain.gain.value = 0;
    src.connect(windBand).connect(wall).connect(windGain).connect(outlet(c)); src.start();
    if (outdoors) {      // doors open: the same gusts, with the air in them, and the palms' dry rustle on top
      windOpenBand = c.createBiquadFilter(); windOpenBand.type = 'bandpass'; windOpenBand.frequency.value = 900; windOpenBand.Q.value = 0.6;
      windOpen = c.createGain(); windOpen.gain.value = 0; src.connect(windOpenBand).connect(windOpen).connect(outdoors);
      const rustle = c.createBiquadFilter(), rg = c.createGain(); rustle.type = 'highpass'; rustle.frequency.value = 3200; rg.gain.value = 0.16; src.connect(rustle).connect(rg).connect(windOpen);
    }
  }
  windOn = windWant;
  clearInterval(gusts);
  const gust = () => {
    if (!ctx || !windGain || !windBand) return;
    const t = ctx.currentTime, storm = windOn === 2, r = Math.random();
    // (a windy DAY is a CONSTANT wind, Robb: its level holds within ~10% and its pitch only drifts a little; with deep
    //  gusts it kept dying away. The storm's still comes in gusts.)
    windBand.frequency.setTargetAtTime(storm ? 260 + r * 520 : 340 + r * 110, t, storm ? 0.9 : 1.6);
    const lvl = storm ? 0.16 * (0.35 + 0.9 * r * r + 0.25 * Math.random()) : 0.15 * (0.92 + 0.1 * r);
    windGain.gain.setTargetAtTime(windOn ? WIND_LEVEL * lvl : 0, t, windOn ? 1.1 : 0.6);
    windOpenBand?.frequency.setTargetAtTime(storm ? 620 + r * 1100 : 780 + r * 260, t, storm ? 0.9 : 1.6);
    windOpen?.gain.setTargetAtTime(windOn ? WIND_LEVEL * lvl * 0.75 : 0, t, windOn ? 1.1 : 0.6);
  };
  gust();
  if (windOn) gusts = window.setInterval(gust, 1700);
}

/** Six seconds of rain on a window pane, stereo, seamless when looped (drops near the end wrap round to the start). */
function paneBuffer(c: AudioContext): AudioBuffer {
  const sr = c.sampleRate, n = sr * 6, buf = c.createBuffer(2, n, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    // (SUBTLE, Robb: the first render, ~90 drops a second with a few heavy ones that had a low 'thup' under them,
    //  sounded like popcorn. Now ~260 a second, all of them light and nearly alike, very short and dull, no 'thup':
    //  no single drop is heard, only a soft, even patter.)
    for (let k = 0; k < 1560; k++) {
      const at = Math.floor(Math.random() * n);
      const amp = 0.55 + 0.45 * Math.random();
      const tau = (0.0016 + 0.0042 * Math.random()) * sr, len = Math.floor(tau * 6);
      const a = Math.exp(-2 * Math.PI * (500 + 1200 * Math.random()) / sr);   // how dull this drop is
      let y = 0;
      for (let i = 0; i < len; i++) {
        y = (1 - a) * (Math.random() * 2 - 1) + a * y;
        d[(at + i) % n] += amp * y * Math.min(1, i / (0.0006 * sr)) * Math.exp(-i / tau);
      }
    }
    let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
    for (let i = 0; i < n; i++) d[i] /= peak || 1;
  }
  return buf;
}

/* ---------- the surf (Robb: with the balcony's doors open one should hear the ocean, slightly) ----------
   Only through the open doors, in any weather. Each wave is heard as it breaks on the beach in the picture (SEA_T0,
   SWELL_S: the sea's own clock): a low roar building over a second or two, the break, and the wash hissing out up the sand
   until the next one. No two alike in weight, length or place along the beach. SURF: how loud, by the sea's state. */
const SURF = { calm: 0.05, fog: 0.036, rough: 0.085 };
let sea: keyof typeof SURF = 'calm', seaClock: ReturnType<typeof setTimeout> | undefined;
export function setSea(state: keyof typeof SURF): void { sea = state; }

function surf(): void {
  if (seaClock !== undefined || !ctx || !outdoors || ctx.state !== 'running' || !openAir()) return;
  const next = () => {
    seaClock = undefined;
    if (!ctx || !openAir()) return;
    // the next wave to break, by the picture's clock; it is begun 2 s ahead, while it is still building
    const t = (performance.now() - SEA_T0) / 1000, at = Math.ceil((t + 2.05) / SWELL_S) * SWELL_S, wait = at - 2 - t;
    seaClock = setTimeout(() => { if (!document.hidden) breaker(); next(); }, wait * 1000);
  };
  // (the doors have just opened: the last wave's wash is still going out)
  breaker(true); next();
}
function breaker(late = false): void {
  if (!ctx || !outdoors) return;
  if (!white) {
    const n = ctx.sampleRate * 2; white = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = white.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }
  const now = ctx.currentTime + 0.02, size = SURF[sea] * (0.7 + 0.6 * Math.random()), len = 7.2 + Math.random() * 1.6, side = -0.5 + Math.random() * 0.8, N = 64;
  const layer = (type: BiquadFilterType, f0: number, f1: number, q: number, level: number, shape: (s: number) => number, pan: number) => {
    const src = ctx!.createBufferSource(), flt = ctx!.createBiquadFilter(), g = ctx!.createGain(), p = ctx!.createStereoPanner();
    src.buffer = white!; src.loop = true; src.playbackRate.value = 0.9 + Math.random() * 0.2; flt.type = type; flt.Q.value = q; p.pan.value = pan;
    flt.frequency.setValueAtTime(f0, now); flt.frequency.linearRampToValueAtTime(f1, now + len);
    const curve = Float32Array.from({ length: N }, (_, i) => { const s = i / (N - 1) * len; return Math.max(0, shape(late ? s + 2.6 : s)) * level * size * Math.min(1, (len - s) / 1.2) * Math.min(1, s / 0.25); });
    g.gain.setValueAtTime(0, now); g.gain.setValueCurveAtTime(curve, now, len);
    src.connect(flt).connect(g).connect(p).connect(outdoors!); src.start(now, Math.random() * 1.5); src.stop(now + len + 0.1);
  };
  // (s: seconds from its start; it breaks at s = 2)
  const swell = (s: number) => (s < 2 ? (s / 2) ** 2.2 : Math.exp(-(s - 2) / 1.5));
  const wash = (s: number) => (s < 1.7 ? 0.08 * (s / 1.7) ** 2 : s < 2.5 ? 0.08 + 0.92 * ((s - 1.7) / 0.8) : Math.exp(-(s - 2.5) / 2.1));
  layer('lowpass', 420, 260, 0.4, 1.6, swell, side * 0.5);
  layer('bandpass', 900, 620, 0.5, 1, s => 0.5 * swell(s) + 0.5 * wash(s), side);
  layer('bandpass', 3000, 4600, 0.4, 0.34, wash, side + 0.25);
}
