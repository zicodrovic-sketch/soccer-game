// Synthesised WebAudio sounds for Teak Garden Cup — no audio files at all.
// One file, one job: whistle, kick, crowd cheer and UI blips from oscillators
// and filtered noise, created lazily on the first user gesture.

export function createSoundBank() {
  let ctx = null;
  let master = null;
  let enabled = true;

  function ensureContext() {
    if (ctx) return ctx;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
    }
    return ctx;
  }

  /** Unlock audio on a real gesture; browsers block sound before one. */
  function unlock() {
    const c = ensureContext();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    const c = ensureContext();
    if (!c || !enabled) return;
    try {
      const t0 = c.currentTime + when;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    } catch {
      // Sound is garnish; a failure here must never break the game.
    }
  }

  function noiseBurst(dur, vol, filterFreq, when = 0) {
    const c = ensureContext();
    if (!c || !enabled) return;
    try {
      const t0 = c.currentTime + when;
      const len = Math.max(1, Math.floor(c.sampleRate * dur));
      const buffer = c.createBuffer(1, len, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = c.createBufferSource();
      src.buffer = buffer;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq;
      filter.Q.value = 0.8;
      const gain = c.createGain();
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(vol, t0 + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(t0);
      src.stop(t0 + dur);
    } catch {
      // Sound is garnish; a failure here must never break the game.
    }
  }

  return {
    unlock,
    /** Two short referee blasts, like a kick-off whistle. */
    whistle(long = false) {
      tone(2350, long ? 0.9 : 0.22, 'square', 0.16);
      if (!long) tone(2350, 0.3, 'square', 0.16, 0.3);
      else tone(2350, 0.5, 'square', 0.16, 1.0);
    },
    /** A low thump for a kick: a sine dropping fast in pitch. */
    kick(power = 1) {
      tone(150, 0.12, 'sine', 0.35 * power, 0, 55);
      noiseBurst(0.06, 0.12 * power, 900);
    },
    /** The crowd rising: filtered noise swelling, then a long happy tail. */
    cheer(big = false) {
      noiseBurst(big ? 2.4 : 1.2, big ? 0.5 : 0.28, 1100);
      noiseBurst(big ? 2.0 : 0.9, 0.22, 2400, 0.15);
      tone(660, 0.5, 'triangle', 0.05, 0.1, 880);
    },
    /** A soft blip for menus and the full-time whistle's third blast. */
    blip() {
      tone(880, 0.09, 'triangle', 0.12);
    },
    toggle() {
      enabled = !enabled;
      return enabled;
    },
  };
}
