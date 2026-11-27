// Generated ambient sound (rain, café, waves) built from looping noise and short grains.

function noiseBuf(ctx, type, secs) {
  // Seamless loop: generate 2 s extra and equal-power crossfade the tail into the head.
  const xf = ctx.sampleRate * 2, len = Math.floor(ctx.sampleRate * (secs || 23)), buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = new Float32Array(len + xf); let last = 0, b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len + xf; i++) {
      const w = Math.random() * 2 - 1;
      if (type === 'white') d[i] = w * 0.5;
      else if (type === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else { b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926; }
    }
    const o = buf.getChannelData(c);
    for (let i = 0; i < len; i++) {
      if (i < xf) { const g = i / xf; o[i] = d[i] * Math.sqrt(g) + d[len + i] * Math.sqrt(1 - g); }
      else o[i] = d[i];
    }
  }
  return buf;
}

const level = volume => (volume / 100) * 0.7;

export class Ambient {
  ac = null;
  snd = null;

  setVolume(volume) {
    if (this.snd && this.ac) this.snd.out.gain.setTargetAtTime(level(volume), this.ac.currentTime, 0.1);
  }

  start(kind, volume) {
    this.stop();
    if (kind === 'off') return;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ctx = this.ac || (this.ac = new AC()); ctx.resume();
    const out = ctx.createGain(), now = ctx.currentTime;
    out.gain.setValueAtTime(0, now); out.gain.linearRampToValueAtTime(level(volume), now + 1.5); out.connect(ctx.destination);
    const nodes = [out], timers = [];
    const src = (type, secs) => { const s = ctx.createBufferSource(); s.buffer = noiseBuf(ctx, type, secs); s.loop = true; s.start(0, Math.random() * 10); nodes.push(s); return s; };
    const rnd = (a, b) => a + Math.random() * (b - a);
    // Timers only fire while this sound session is still the active one.
    const alive = () => this.snd && this.snd.nodes === nodes;
    const later = (fn, ms) => timers.push(setTimeout(() => { if (alive()) fn(); }, ms));
    const drift = (param, lo, hi, minS, maxS) => { const step = () => { const d = rnd(minS, maxS); param.setTargetAtTime(rnd(lo, hi), ctx.currentTime, d / 3); later(step, d * 1000); }; step(); };
    const burst = (buf, f, q, peak, att, dec, pan) => {
      const t = ctx.currentTime, s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), e = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      s.buffer = buf; bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(peak, t + att); e.gain.exponentialRampToValueAtTime(0.0001, t + att + dec);
      s.connect(bp); bp.connect(e); if (p) { p.pan.value = pan; e.connect(p); p.connect(out); } else e.connect(out);
      s.start(t, Math.random() * 3); s.stop(t + att + dec + 0.05);
    };
    const filt = (type, f, q) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; if (q) n.Q.value = q; nodes.push(n); return n; };
    const gain = v => { const g = ctx.createGain(); g.gain.value = v; nodes.push(g); return g; };
    const chain = (...ns) => { for (let i = 0; i < ns.length - 1; i++) ns[i].connect(ns[i + 1]); };
    this.snd = { out, nodes, timers };

    if (kind === 'rain') {
      const g = gain(0.45), hp = filt('highpass', 900), lp = filt('lowpass', 6500);
      chain(src('white', 19), hp, lp, g, out);
      const bg = gain(0.55), blp = filt('lowpass', 380); chain(src('brown', 27), blp, bg, out);
      const pg = gain(0.18); chain(src('pink', 31), filt('bandpass', 2600, 0.5), pg, out);
      drift(g.gain, 0.3, 0.6, 6, 18); drift(lp.frequency, 4800, 8000, 8, 20); drift(bg.gain, 0.4, 0.7, 10, 25); drift(pg.gain, 0.08, 0.26, 5, 14);
      const gust = () => { const t = ctx.currentTime, d = rnd(5, 11); g.gain.setTargetAtTime(rnd(0.7, 0.9), t, d / 4); g.gain.setTargetAtTime(rnd(0.35, 0.5), t + d / 2, d / 3); later(gust, rnd(25, 70) * 1000); };
      later(gust, rnd(15, 35) * 1000);
      const dropBuf = noiseBuf(ctx, 'white', 4);
      const drop = () => { burst(dropBuf, rnd(1800, 5200), rnd(4, 12), rnd(0.03, 0.12), 0.002, rnd(0.03, 0.09), rnd(-0.9, 0.9)); later(drop, Math.random() < 0.15 ? rnd(20, 60) : rnd(90, 650)); };
      later(drop, 400);
    } else if (kind === 'cafe') {
      const g = gain(0.85), bp = filt('bandpass', 450, 0.7); chain(src('pink', 29), bp, g, out);
      const rg = gain(0.25); chain(src('brown', 23), filt('lowpass', 260), rg, out);
      drift(g.gain, 0.6, 1.05, 3, 11); drift(bp.frequency, 360, 560, 6, 16); drift(rg.gain, 0.15, 0.35, 8, 20);
      const vBuf = noiseBuf(ctx, 'pink', 5);
      const voice = () => {
        const f = rnd(280, 900), n = Math.floor(rnd(2, 7)), pan = rnd(-0.8, 0.8), pk = rnd(0.12, 0.35);
        for (let i = 0; i < n; i++) later(() => burst(vBuf, f * rnd(0.85, 1.2), rnd(5, 9), pk * rnd(0.6, 1), rnd(0.04, 0.09), rnd(0.12, 0.3), pan), i * rnd(140, 260));
        later(voice, rnd(700, 4200));
      };
      later(voice, 800);
      const clink = () => {
        const t = ctx.currentTime, e = ctx.createGain(), base = rnd(2200, 4600), pk = rnd(0.012, 0.045);
        e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(pk, t + 0.004); e.gain.exponentialRampToValueAtTime(0.0001, t + rnd(0.25, 0.6));
        e.connect(out);
        [1, 2.76, 5.4].forEach((m, i) => { const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.value = base * m * rnd(0.99, 1.01); og.gain.value = [1, 0.4, 0.15][i]; o.connect(og); og.connect(e); o.start(t); o.stop(t + 0.7); });
        if (Math.random() < 0.3) later(clink, rnd(120, 400)); else later(clink, rnd(2500, 11000));
      };
      later(clink, rnd(1500, 4000));
    } else if (kind === 'waves') {
      const g = gain(0.08), lp = filt('lowpass', 400); chain(src('brown', 29), lp, g, out);
      const fg = gain(0.04), fhp = filt('highpass', 1200), flp = filt('lowpass', 3000); chain(src('white', 17), fhp, flp, fg, out);
      const bed = gain(0.12); chain(src('brown', 37), filt('lowpass', 180), bed, out);
      drift(bed.gain, 0.08, 0.18, 10, 30);
      const wave = () => {
        const t = ctx.currentTime, rise = rnd(2.2, 4.5), fall = rnd(3.5, 7), pk = rnd(0.45, 0.95), fpk = pk * rnd(0.15, 0.35);
        g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(pk, t, rise / 2.5); g.gain.setTargetAtTime(rnd(0.05, 0.14), t + rise, fall / 3);
        lp.frequency.cancelScheduledValues(t); lp.frequency.setTargetAtTime(rnd(900, 1600), t, rise / 2.5); lp.frequency.setTargetAtTime(rnd(300, 500), t + rise, fall / 2.5);
        fg.gain.cancelScheduledValues(t); fg.gain.setTargetAtTime(0.01, t, rise / 3); fg.gain.setTargetAtTime(fpk, t + rise * 0.9, 0.4); fg.gain.setTargetAtTime(0.02, t + rise + 0.8, fall / 3);
        later(wave, (rise + fall * rnd(0.55, 1.1)) * 1000);
      };
      wave();
    }
  }

  stop() {
    const s = this.snd; if (!s) return; this.snd = null;
    s.timers.forEach(clearTimeout);
    const t = this.ac.currentTime;
    s.out.gain.cancelScheduledValues(t); s.out.gain.setValueAtTime(s.out.gain.value, t); s.out.gain.linearRampToValueAtTime(0, t + 0.5);
    setTimeout(() => s.nodes.forEach(n => { try { if (n.stop) n.stop(); } catch {} try { n.disconnect(); } catch {} }), 600);
  }
}
