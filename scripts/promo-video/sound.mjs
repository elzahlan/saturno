// The promo video's sound effects, made from noise and sine waves: no samples, no music.
// Takes the cue list from stage.html, [{ t, kind, pan, gain }], and returns a stereo WAV file.
const RATE = 48000;

/** Repeatable noise, so the same cues always give the same file. */
function noise(seed) {
  let s = seed;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return s / 2147483648; };
}

/** Band-pass filter whose centre can move from sample to sample. */
function bandpass(q) {
  let low = 0, band = 0;
  return (x, hz) => {
    const f = 2 * Math.sin((Math.PI * Math.min(hz, RATE / 7)) / RATE);
    low += f * band;
    band += f * (x - low - band / q);
    return band / q;
  };
}

const tone = (t, hz, decay) => Math.sin(2 * Math.PI * hz * t) * Math.exp(-t / decay);

/** Each kind: how long it lasts, how far its loudest point is from its start, and its samples. */
const KINDS = {
  // A soft key: a felted tap with a little body under it.
  key(random) {
    const tap = bandpass(1.1);
    return { length: 0.12, lead: 0, sample: (t) => 1.5 * tap(random(), 2300) * Math.exp(-t / 0.007) + 0.42 * tone(t, 175, 0.02) + 0.1 * tone(t, 620, 0.009) };
  },
  keyup(random) {
    const tap = bandpass(1.3);
    return { length: 0.07, lead: 0, sample: (t) => 0.7 * tap(random(), 3300) * Math.exp(-t / 0.005) + 0.08 * tone(t, 300, 0.01) };
  },
  mouse(random) {
    const tap = bandpass(2);
    return { length: 0.07, lead: 0, sample: (t) => 1.6 * tap(random(), 3000) * Math.exp(-t / 0.004) + 0.2 * tone(t, 340, 0.008) };
  },
  // Air moving past: noise that swells while its pitch rises and falls.
  whoosh(random) {
    const air = bandpass(0.9), soft = bandpass(0.7);
    const length = 0.8, lead = 0.3;
    return { length, lead, sample: (t) => {
      const swell = t < lead ? (t / lead) ** 2.2 : Math.exp(-(t - lead) / 0.13) * (1 - (t - lead) / (length - lead));
      const hz = 260 + 1100 * Math.exp(-(((t - lead) / 0.2) ** 2));
      return soft(air(random(), hz), hz * 1.2) * swell * 1.3;
    } };
  },
  // A rounded blip for things that appear.
  pop() {
    let phase = 0;
    return { length: 0.14, lead: 0, sample: (t) => { phase += (2 * Math.PI * (430 + 330 * (1 - Math.exp(-t / 0.018)))) / RATE; return 0.4 * Math.sin(phase) * Math.min(1, t / 0.004) * Math.exp(-t / 0.028); } };
  },
};

export function makeSound(cues, seconds) {
  const total = Math.ceil(seconds * RATE);
  const left = new Float64Array(total), right = new Float64Array(total);
  cues.forEach(({ t, kind, pan = 0, gain = 1 }, n) => {
    const { length, lead, sample } = KINDS[kind](noise(7919 * (n + 1)));
    const first = Math.round((t - lead) * RATE);
    const angle = ((pan + 1) * Math.PI) / 4;
    const l = gain * Math.cos(angle) * Math.SQRT2, r = gain * Math.sin(angle) * Math.SQRT2;
    for (let i = 0; i < length * RATE; i++) {
      const fade = Math.min(1, (length - i / RATE) / 0.01);
      const value = sample(i / RATE) * fade;
      const at = first + i;
      if (at >= 0 && at < total) { left[at] += value * l; right[at] += value * r; }
    }
  });

  // Peak at -5 dB: clear, with room to spare.
  let peak = 0;
  for (let i = 0; i < total; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  const level = peak ? 10 ** (-5 / 20) / peak : 0;
  const wav = Buffer.alloc(44 + total * 4);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + total * 4, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(RATE, 24); wav.writeUInt32LE(RATE * 4, 28); wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34);
  wav.write('data', 36); wav.writeUInt32LE(total * 4, 40);
  for (let i = 0; i < total; i++) {
    wav.writeInt16LE(Math.round(left[i] * level * 32767), 44 + i * 4);
    wav.writeInt16LE(Math.round(right[i] * level * 32767), 46 + i * 4);
  }
  return wav;
}
