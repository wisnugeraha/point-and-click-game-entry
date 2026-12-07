// Synthesized sound only: no audio files, no network. Everything is a WebAudio oscillator
// or a short burst of filtered noise, built on the first user gesture (browsers block audio
// before one). Mute with M; the choice is kept for the visit.

export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;
  let wind = null;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      context = new AC();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);
      startWind();
      return true;
    } catch {
      return false;
    }
  }

  /** A quiet looping wind: brown-ish noise through a low-pass filter, swaying slowly. */
  function startWind() {
    const length = context.sampleRate * 2;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let index = 0; index < length; index += 1) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      data[index] = last * 3;
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    const gain = context.createGain();
    gain.gain.value = 0.05;
    const lfo = context.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = context.createGain();
    lfoGain.gain.value = 0.02;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
    lfo.start();
    wind = { source, gain };
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (!context || muted) return;
    const t0 = context.currentTime + when;
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  return {
    /** Call on any user gesture: creates the context the browser allows after one. */
    unlock() {
      ensure();
    },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    isMuted() {
      return muted;
    },
    click() {
      if (!ensure()) return;
      tone(660, 0.07, 'triangle', 0.25);
    },
    pickup() {
      if (!ensure()) return;
      tone(523, 0.12, 'sine', 0.3);
      tone(784, 0.18, 'sine', 0.3, 0.09);
    },
    unlockDoor() {
      if (!ensure()) return;
      tone(180, 0.12, 'square', 0.22);
      tone(120, 0.2, 'square', 0.22, 0.1);
      tone(392, 0.15, 'triangle', 0.25, 0.2);
    },
    pour() {
      if (!ensure()) return;
      tone(300, 0.4, 'sine', 0.18, 0, 140);
    },
    gull() {
      if (!ensure()) return;
      tone(1400, 0.16, 'sine', 0.14, 0, 900);
      tone(1500, 0.14, 'sine', 0.12, 0.18, 1000);
    },
    win() {
      if (!ensure()) return;
      [523, 659, 784, 1047].forEach((freq, index) => tone(freq, 0.5, 'triangle', 0.28, index * 0.13));
      tone(1319, 0.9, 'sine', 0.2, 0.55);
    },
    lose() {
      if (!ensure()) return;
      tone(220, 0.8, 'sawtooth', 0.16, 0, 110);
      tone(165, 1.2, 'sawtooth', 0.14, 0.3, 82);
    },
  };
}
