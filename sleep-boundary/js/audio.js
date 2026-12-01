// Web Audio 합성 사운드 — 낮의 풍부한 환경음, 꿈에서는 '빠진 소리'
(function () {
  'use strict';
  const SB = (window.SB = window.SB || {});
  let ctx = null, master, noiseBuf, amb = null, tickMode = 'none', tickTimer = null, lastTick = 0, tickN = 0;
  let heart = 0, heartTimer = null, whisper = null;

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; return; }
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = (b + 0.02 * w) / 1.02; d[i] = w * 0.5 + b * 3; }
    tickTimer = setInterval(tickLoop, 50);
    heartTimer = setInterval(heartLoop, 60);
  }
  const now = () => ctx.currentTime;
  function noiseSrc(loop) { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = !!loop; return s; }
  function env(g, t, a, peak, dcy) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy); }

  function burst(freq, q, peak, dcy, type) {
    if (!ctx) return;
    const t = now(), s = noiseSrc(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    env(g, t, 0.004, peak, dcy);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + dcy + 0.05);
  }
  function tone(freq, peak, dcy, type, at) {
    if (!ctx) return;
    const t = now() + (at || 0), o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq; env(g, t, 0.01, peak, dcy);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dcy + 0.05);
  }

  function setAmbience(kind) {
    if (!ctx) return;
    if (amb) { const a = amb; a.g.gain.setTargetAtTime(0.0001, now(), 0.4); setTimeout(() => a.nodes.forEach((n) => { try { n.stop(); } catch (e) {} }), 1500); amb = null; }
    if (kind === 'none') return;
    const g = ctx.createGain(); g.gain.value = 0.0001; g.connect(master);
    const nodes = [];
    if (kind === 'room') {
      const s = noiseSrc(true), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260;
      const sg = ctx.createGain(); sg.gain.value = 0.12; s.connect(f); f.connect(sg); sg.connect(g); s.start(); nodes.push(s);
      const o = ctx.createOscillator(); o.frequency.value = 60; const og = ctx.createGain(); og.gain.value = 0.012; o.connect(og); og.connect(g); o.start(); nodes.push(o);
      g.gain.setTargetAtTime(0.5, now(), 0.8);
    } else if (kind === 'dream') {
      [43.6, 44.1, 65.4].forEach((fq, i) => {
        const o = ctx.createOscillator(); o.type = i === 2 ? 'triangle' : 'sawtooth'; o.frequency.value = fq;
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 240;
        const og = ctx.createGain(); og.gain.value = i === 2 ? 0.03 : 0.06; o.connect(f); f.connect(og); og.connect(g); o.start(); nodes.push(o);
      });
      const s = noiseSrc(true), f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.6;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07; const lg = ctx.createGain(); lg.gain.value = 0.05;
      const sg = ctx.createGain(); sg.gain.value = 0.06; lfo.connect(lg); lg.connect(sg.gain);
      s.connect(f); f.connect(sg); sg.connect(g); s.start(); lfo.start(); nodes.push(s, lfo);
      g.gain.setTargetAtTime(0.55, now(), 1.2);
    } else if (kind === 'fake') {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 220;
      const og = ctx.createGain(); og.gain.value = 0.015; o.connect(og); og.connect(g); o.start(); nodes.push(o);
      o.frequency.setTargetAtTime(110, now() + 10, 6);
      og.gain.setTargetAtTime(0.06, now() + 12, 4);
      g.gain.setTargetAtTime(0.6, now(), 2);
    }
    amb = { g, nodes };
  }

  // 시계 초침: normal 또박또박 / irregular 가끔 빠지거나 두 번 / none 소리 없음
  function setTick(mode) { tickMode = mode; }
  function tickLoop() {
    if (!ctx || tickMode === 'none') return;
    const t = performance.now();
    let interval = 1000;
    if (tickMode === 'irregular') interval = [1000, 1000, 1000, 1700, 420][tickN % 5];
    if (t - lastTick >= interval) {
      lastTick = t; tickN++;
      burst(tickN % 2 ? 3200 : 2600, 9, 0.05, 0.03);
    }
  }

  function setHeart(v) { heart = Math.max(0, Math.min(1, v)); }
  let lastBeat = 0;
  function heartLoop() {
    if (!ctx || heart <= 0.02) return;
    const t = performance.now(), period = 1100 - heart * 650;
    if (t - lastBeat > period) {
      lastBeat = t;
      tone(52, 0.35 * heart + 0.05, 0.18, 'sine');
      tone(48, 0.25 * heart + 0.03, 0.16, 'sine', 0.17);
    }
  }

  function setWhisper(on) {
    if (!ctx) return;
    if (on && !whisper) {
      const s = noiseSrc(true), f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 3;
      const g = ctx.createGain(); g.gain.value = 0.0001;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 6; const lg = ctx.createGain(); lg.gain.value = 0.04;
      lfo.connect(lg); lg.connect(g.gain);
      s.connect(f); f.connect(g); g.connect(master); s.start(); lfo.start();
      g.gain.setTargetAtTime(0.06, now(), 0.2);
      whisper = { s, lfo, g };
    } else if (!on && whisper) {
      const w = whisper; whisper = null;
      w.g.gain.setTargetAtTime(0.0001, now(), 0.15);
      setTimeout(() => { try { w.s.stop(); w.lfo.stop(); } catch (e) {} }, 600);
    }
  }

  const A = {
    init, setAmbience, setTick, setHeart, setWhisper,
    step: () => burst(380 + Math.random() * 120, 1.2, 0.16, 0.09, 'lowpass'),
    shutter: () => { burst(5000, 2, 0.3, 0.03); setTimeout(() => burst(2200, 2, 0.2, 0.05), 70); },
    blip: () => tone(660, 0.05, 0.08, 'sine'),
    mark: () => { tone(330, 0.06, 0.12, 'triangle'); },
    unmark: () => tone(220, 0.05, 0.1, 'triangle'),
    chime: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.06, 1.2, 'sine', i * 0.12)),
    sting: () => { [97, 103, 138, 146].forEach((f) => tone(f, 0.12, 2.2, 'sawtooth')); burst(800, 0.5, 0.3, 1.2); },
    rumble: () => { if (!ctx) return; burst(90, 0.7, 0.8, 2.4, 'lowpass'); tone(38, 0.4, 2.4, 'sine'); },
    breath: (held) => { burst(900, 0.8, held ? 0.04 : 0.12, 0.9); if (!held) setTimeout(() => burst(700, 0.8, 0.1, 1.0), 1100); },
    check: () => burst(1500, 1, 0.08, 0.25),
    scare: () => { burst(1400, 0.6, 0.9, 0.5); [880, 932, 1245].forEach((f) => tone(f, 0.12, 0.6, 'sawtooth')); tone(55, 0.5, 0.8, 'square'); },
    caught: () => { burst(300, 0.3, 1, 1.6); tone(41, 0.6, 1.6, 'square'); },
    door: () => { burst(250, 1, 0.3, 0.5, 'lowpass'); tone(180, 0.06, 0.6, 'triangle'); },
    voice: () => { tone(300 + Math.random() * 80, 0.02, 0.15, 'triangle'); },
  };
  SB.Audio = A;
})();
