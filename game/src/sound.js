// Every sound is synthesised with Web Audio at run time: cannon, surf, timber, bell and a fiddle shanty. No audio files.

let ac = null;
let master = null;
let seaGain = null;
let noise = null;
let music = null;

export function unlockAudio() {
  if (ac) {
    if (ac.state === 'suspended') ac.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  master = ac.createGain();
  master.gain.value = 0.55;
  master.connect(ac.destination);
  noise = makeNoise(2);
  startSurf();
}

function makeNoise(seconds) {
  const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * seconds), ac.sampleRate);
  const d = buf.getChannelData(0);
  let s = 2463534242;
  for (let i = 0; i < d.length; i++) {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    d[i] = ((s >>> 0) / 4294967296) * 2 - 1;
  }
  return buf;
}

function noiseBurst(time, dur, freq, q, gain, type = 'lowpass') {
  const src = ac.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, time);
  g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  src.connect(f).connect(g).connect(master);
  src.start(time, (time * 7.31) % 1.5);
  src.stop(time + dur + 0.05);
  return f;
}

function tone(time, freq, dur, gain, type = 'sine', slideTo = 0) {
  const o = ac.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, time);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, time + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, time);
  g.gain.exponentialRampToValueAtTime(gain, time + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  o.connect(g).connect(master);
  o.start(time);
  o.stop(time + dur + 0.05);
}

/** A cannon: a low thump that drops in pitch under a roar of smoke; quieter far away. */
export function playCannon(distance = 0, delay = 0) {
  if (!ac) return;
  const t = ac.currentTime + delay;
  const near = Math.max(0.12, 1 - distance / 900);
  tone(t, 95, 0.55, 0.9 * near, 'sine', 32);
  noiseBurst(t, 0.9, 700 * near + 200, 0.7, 0.75 * near);
  noiseBurst(t + 0.02, 0.25, 2400, 0.5, 0.25 * near, 'bandpass');
}

export function playSplash(distance = 0) {
  if (!ac) return;
  const t = ac.currentTime;
  noiseBurst(t, 0.45, 1500, 1.2, 0.22 * Math.max(0.15, 1 - distance / 700), 'bandpass');
}

export function playTimberCrack() {
  if (!ac) return;
  const t = ac.currentTime;
  noiseBurst(t, 0.18, 900, 4, 0.6, 'bandpass');
  tone(t, 160, 0.2, 0.25, 'square', 70);
}

export function playBell(times = 2) {
  if (!ac) return;
  for (let i = 0; i < times; i++) {
    const t = ac.currentTime + i * 0.42;
    [1, 2.76, 5.4].forEach((m, k) => tone(t, 523 * m, 1.6 - k * 0.4, 0.16 / (k + 1)));
  }
}

export function playClick() {
  if (!ac) return;
  tone(ac.currentTime, 880, 0.06, 0.08, 'triangle', 660);
}

/** Rising fiddle run for a prize, falling one for a loss. */
export function playFanfare(win = true) {
  if (!ac) return;
  const notes = win ? [62, 66, 69, 74, 78, 81] : [69, 65, 62, 57, 53];
  notes.forEach((n, i) => fiddle(ac.currentTime + i * 0.13, n, 0.32, 0.12));
}

function fiddle(time, midi, dur, gain) {
  const f = 440 * Math.pow(2, (midi - 69) / 12);
  const o = ac.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(f, time);
  const vib = ac.createOscillator();
  vib.frequency.value = 5.5;
  const vg = ac.createGain();
  vg.gain.value = f * 0.008;
  vib.connect(vg).connect(o.frequency);
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 2200;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, time);
  g.gain.exponentialRampToValueAtTime(gain, time + 0.04);
  g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  o.connect(lp).connect(g).connect(master);
  o.start(time);
  vib.start(time);
  o.stop(time + dur + 0.05);
  vib.stop(time + dur + 0.05);
}

/** The surf bed: looped noise whose loudness follows the wind. */
function startSurf() {
  const src = ac.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const f = ac.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 420;
  seaGain = ac.createGain();
  seaGain.gain.value = 0.08;
  src.connect(f).connect(seaGain).connect(master);
  src.start();
}

export function setSeaLevel(windKnots, storm) {
  if (!ac || !seaGain) return;
  seaGain.gain.setTargetAtTime(0.05 + Math.min(0.25, windKnots / 140) + (storm ? 0.12 : 0), ac.currentTime, 0.5);
}

// "The Lantern Keeper's Reel": an original tune in D dorian, played on the chart and in port.
const REEL = [62, 64, 65, 69, 67, 65, 64, 62, 60, 62, 64, 65, 67, 69, 72, 69, 70, 69, 67, 65, 64, 65, 67, 64, 62, 64, 65, 62, 60, 57, 60, 62];

export function setMusic(on) {
  if (!ac) return;
  if (on && !music) {
    let step = 0;
    const beat = 0.24;
    let next = ac.currentTime + 0.1;
    music = setInterval(() => {
      while (next < ac.currentTime + 0.5) {
        const n = REEL[step % REEL.length];
        fiddle(next, n, beat * 1.6, 0.05);
        if (step % 4 === 0) tone(next, 440 * Math.pow(2, (38 + (step % 16 < 8 ? 0 : -2) - 69) / 12), beat * 3.5, 0.06, 'triangle');
        step++;
        next += beat;
      }
    }, 120);
  } else if (!on && music) {
    clearInterval(music);
    music = null;
  }
}
