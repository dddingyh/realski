// Wind and edge noise, synthesised.
export function makeSound() {
  let c, wind, edge, wf, ef;
  const start = () => { if (c) { c.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; c = new A();
    const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ch = (type, f, q) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(c.destination); s.start(); return [g, fl]; };
    [wind, wf] = ch('bandpass', 300, 0.6); [edge, ef] = ch('bandpass', 1800, 0.7); };
  const update = (s, on) => { if (!c) return; const t = c.currentTime, v = s.speed, k = (p, x) => p.setTargetAtTime(x, t, 0.06);
    k(wind.gain, on ? Math.min(0.22, v * v / 1800) : 0); k(wf.frequency, 200 + v * 28);
    k(edge.gain, on && !s.air ? Math.min(0.3, v * 0.004 + s.out.spray * 0.006) : 0); k(ef.frequency, s.mode() === 'carve' ? 2600 : 1000 + v * 30); };
  return { start, update };
}
