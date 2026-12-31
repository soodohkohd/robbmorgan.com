let audio: AudioContext | undefined;

/** A knuckle knock on window glass, synthesized: a low thud, a short
 *  bright click, and a faint glassy ring. Every window in the apartment has it
 *  (Robb): the desk's (seagull.ts) and the other rooms' (GLASS in rooms.data.ts). */
export function knock(): void {
  try {
    audio ??= new AudioContext();
    const ctx = audio;
    if (ctx.state === 'suspended') void ctx.resume();
    const t = ctx.currentTime + 0.005;
    const out = ctx.createGain();
    out.gain.value = 0.55;
    out.connect(ctx.destination);

    const thud = ctx.createOscillator();
    const tg = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(190, t);
    thud.frequency.exponentialRampToValueAtTime(85, t + 0.07);
    tg.gain.setValueAtTime(0.9, t);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    thud.connect(tg).connect(out);
    thud.start(t); thud.stop(t + 0.1);

    const len = Math.floor(ctx.sampleRate * 0.012);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const click = ctx.createBufferSource();
    click.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 1.2;
    const cg = ctx.createGain();
    cg.gain.value = 0.7;
    click.connect(bp).connect(cg).connect(out);
    click.start(t);

    for (const [f, g] of [[1730, 0.05], [2890, 0.03]] as const) {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.frequency.value = f;
      og.gain.setValueAtTime(g, t);
      og.gain.exponentialRampToValueAtTime(0.0005, t + 0.18);
      o.connect(og).connect(out);
      o.start(t); o.stop(t + 0.2);
    }
  } catch { /* no audio: the tap still works */ }
}
