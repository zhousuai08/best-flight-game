// Synthesised sound only: an engine hum whose pitch follows the throttle, wind
// that rises with speed, and short chimes for rings, landings and crashes.
// No audio files, no network. Created on the first user gesture, as browsers ask.
export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineGain = null;
  let windGain = null;
  let windSource = null;
  let started = false;

  function ensure() {
    if (started) return true;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return false;
      context = new Ctor();
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(context.destination);
      engineOsc.start();

      const length = context.sampleRate * 2;
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      windSource = context.createBufferSource();
      windSource.buffer = buffer;
      windSource.loop = true;
      const windFilter = context.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 700;
      windGain = context.createGain();
      windGain.gain.value = 0;
      windSource.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(context.destination);
      windSource.start();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  function blip(frequency, seconds, type, volume) {
    if (!started) return;
    try {
      const osc = context.createOscillator();
      osc.type = type;
      osc.frequency.value = frequency;
      const gain = context.createGain();
      gain.gain.setValueAtTime(volume, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + seconds);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start();
      osc.stop(context.currentTime + seconds);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  return {
    /** Call on the first gesture so the browser lets sound start. */
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    /** Called every frame while flying: throttle 0..1, speed in knots. */
    update(throttle, speed, flying) {
      if (!started) return;
      try {
        const target = flying ? 0.05 + throttle * 0.06 : 0;
        engineGain.gain.setTargetAtTime(target, context.currentTime, 0.1);
        engineOsc.frequency.setTargetAtTime(48 + throttle * 70 + speed * 0.12, context.currentTime, 0.1);
        windGain.gain.setTargetAtTime(flying ? Math.min(0.09, speed * 0.0004) : 0, context.currentTime, 0.2);
      } catch {
        // See above.
      }
    },
    ring() {
      blip(880, 0.35, 'sine', 0.22);
      setTimeout(() => blip(1318, 0.4, 'sine', 0.18), 90);
    },
    land() {
      blip(523, 0.3, 'triangle', 0.2);
      setTimeout(() => blip(784, 0.5, 'triangle', 0.2), 120);
    },
    crash() {
      blip(110, 0.6, 'sawtooth', 0.25);
    },
    click() {
      blip(660, 0.08, 'sine', 0.12);
    },
  };
}
