// sound.js —  synthesized blips only: no audio files, no network.
// WebAudio 振荡器现拼的短音：播种、浇水、收获、卖钱、过天。

let ctx = null;
let muted = false;

export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }

function ac() {
  if (!ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function blip(freq, dur, type = 'sine', vol = 0.08, slideTo = null) {
  if (muted) return;
  const a = ac();
  if (!a) return;
  try {
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, a.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, a.currentTime + dur);
    g.gain.setValueAtTime(vol, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
    o.connect(g);
    g.connect(a.destination);
    o.start();
    o.stop(a.currentTime + dur);
  } catch {
    // 没声音也不影响玩
  }
}

export const sfx = {
  plant() { blip(520, 0.09, 'triangle', 0.07, 380); },
  water() { blip(900, 0.16, 'sine', 0.05, 420); },
  harvest() { blip(660, 0.1, 'triangle', 0.08, 990); },
  coin() { blip(880, 0.07, 'square', 0.04, 1320); setTimeout(() => blip(1320, 0.09, 'square', 0.04), 70); },
  till() { blip(180, 0.08, 'sawtooth', 0.04, 120); },
  day() { blip(392, 0.12, 'sine', 0.06, 523); },
  pest() { blip(220, 0.12, 'sawtooth', 0.05, 160); },
  win() { [523, 659, 784].forEach((f, i) => setTimeout(() => blip(f, 0.16, 'triangle', 0.07), i * 110)); },
};
