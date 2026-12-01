// Synthesised sound: every effect is an oscillator or a burst of filtered noise made by
// WebAudio, so the game ships no audio files. Audio starts on the first user gesture.
export function createAudio() {
  let ctx = null;
  let master = null;
  let wind = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.35;
      master.connect(ctx.destination);
      startWind();
      return true;
    } catch {
      return false;
    }
  }

  /** A low looping wind bed: brown noise through a slow-wandering low-pass filter. */
  function startWind() {
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    wind = ctx.createGain();
    wind.gain.value = 0.05;
    source.connect(filter).connect(wind).connect(master);
    source.start();
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 120;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();
  }

  function tone({ type = 'sine', from = 440, to = null, dur = 0.12, vol = 0.5, when = 0 }) {
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise({ dur = 0.1, vol = 0.4, freq = 1200, when = 0 }) {
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    source.connect(filter).connect(gain).connect(master);
    source.start(t0);
  }

  return {
    unlock() {
      ensure();
    },
    setNight(isNight) {
      if (wind) wind.gain.linearRampToValueAtTime(isNight ? 0.09 : 0.04, ctx.currentTime + 2);
    },
    chop() { noise({ dur: 0.08, vol: 0.5, freq: 900 }); tone({ type: 'square', from: 180, to: 90, dur: 0.08, vol: 0.25 }); },
    pickup() { tone({ from: 620, to: 940, dur: 0.09, vol: 0.35 }); },
    craft() { tone({ from: 440, dur: 0.1, vol: 0.4 }); tone({ from: 660, dur: 0.14, vol: 0.4, when: 0.09 }); },
    denied() { tone({ type: 'square', from: 160, to: 110, dur: 0.15, vol: 0.3 }); },
    swing() { noise({ dur: 0.12, vol: 0.25, freq: 2400 }); },
    hit() { noise({ dur: 0.1, vol: 0.5, freq: 500 }); tone({ type: 'triangle', from: 220, to: 70, dur: 0.12, vol: 0.4 }); },
    hurt() { tone({ type: 'sawtooth', from: 220, to: 60, dur: 0.25, vol: 0.4 }); },
    growl() { tone({ type: 'sawtooth', from: 90, to: 70, dur: 0.5, vol: 0.22 }); tone({ type: 'sawtooth', from: 95, to: 65, dur: 0.5, vol: 0.18, when: 0.12 }); },
    eat() { tone({ from: 500, to: 700, dur: 0.07, vol: 0.35 }); tone({ from: 700, to: 900, dur: 0.07, vol: 0.3, when: 0.08 }); },
    fire() { noise({ dur: 0.35, vol: 0.2, freq: 400 }); tone({ from: 300, to: 520, dur: 0.2, vol: 0.2, when: 0.05 }); },
    dawn() { tone({ from: 523, dur: 0.18, vol: 0.35 }); tone({ from: 659, dur: 0.18, vol: 0.35, when: 0.16 }); tone({ from: 784, dur: 0.3, vol: 0.35, when: 0.32 }); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone({ from: f, dur: 0.25, vol: 0.4, when: i * 0.16 })); },
    lose() { [392, 330, 262, 196].forEach((f, i) => tone({ type: 'triangle', from: f, dur: 0.3, vol: 0.35, when: i * 0.2 })); },
  };
}
