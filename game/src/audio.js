// Every sound in Emberfall Wilds, generated with WebAudio — no audio files.
// Short synthesized effects for chopping, gathering, eating, crafting and wolf bites,
// a soft dawn chorus, a low night sting, and quiet wind underneath it all.

export function createAudio() {
  let ctx = null;
  let master = null;
  let windStarted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      startWind();
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    env.gain.setValueAtTime(gain, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(env).connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function noise(dur, gain, filterFreq, type) {
    if (!ctx) return;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type || 'lowpass';
    filter.frequency.value = filterFreq;
    const env = ctx.createGain();
    const now = ctx.currentTime;
    env.gain.setValueAtTime(gain, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter).connect(env).connect(master);
    src.start(now);
  }

  function startWind() {
    if (windStarted || !ctx) return;
    windStarted = true;
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i += 1) {
      last = last * 0.98 + (Math.random() * 2 - 1) * 0.02;
      data[i] = last * 3;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.value = 0.05;
    src.connect(filter).connect(gain).connect(master);
    src.start();
  }

  return {
    /** Call from a user gesture (click / key) so the browser lets audio start. */
    unlock() {
      ensure();
    },
    swing() { if (ensure()) noise(0.09, 0.12, 1800, 'bandpass'); },
    chop() { if (ensure()) { noise(0.08, 0.3, 700); tone(110, 0.09, 'sine', 0.25, 60); } },
    pickup() { if (ensure()) tone(660, 0.1, 'sine', 0.18, 990); },
    eat() { if (ensure()) { tone(300, 0.12, 'sine', 0.2, 180); noise(0.1, 0.1, 900); } },
    craft() { if (ensure()) { tone(523, 0.12, 'triangle', 0.2); setTimeout(() => tone(784, 0.16, 'triangle', 0.2), 90); } },
    hurt() { if (ensure()) { tone(160, 0.2, 'sawtooth', 0.25, 70); noise(0.15, 0.2, 500); } },
    wolfDown() { if (ensure()) tone(400, 0.35, 'sawtooth', 0.18, 90); },
    nightfall() { if (ensure()) tone(196, 0.8, 'sine', 0.22, 98); },
    dawn() {
      if (!ensure()) return;
      tone(880, 0.12, 'sine', 0.12, 1174);
      setTimeout(() => tone(1046, 0.14, 'sine', 0.1, 1318), 140);
      setTimeout(() => tone(1174, 0.18, 'sine', 0.09, 1568), 300);
    },
    gameOver() { if (ensure()) { tone(392, 0.4, 'triangle', 0.22, 196); setTimeout(() => tone(262, 0.7, 'triangle', 0.2, 130), 250); } },
  };
}
