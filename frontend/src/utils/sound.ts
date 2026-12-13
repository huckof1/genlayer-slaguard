// One quiet mix shared by the docked and full-screen globes.
let mix: { audio: AudioContext; master: GainNode } | null = null;
let lastPulse = -1;

function updateVisibility() {
  if (!mix) return;
  const { audio } = mix;
  void (document.hidden ? audio.suspend() : audio.resume()).catch(() => {});
}

export function setAudioEnabled(enabled: boolean) {
  if (!enabled && mix) {
    const { audio, master } = mix;
    mix = null;
    document.removeEventListener('visibilitychange', updateVisibility);
    master.gain.setTargetAtTime(0, audio.currentTime, 0.016);
    window.setTimeout(() => void audio.close(), 120);
  }
  if (!enabled || mix) return enabled;

  // Create and resume inside the user's click, never from a network event.
  try {
    const audio = new AudioContext();
    const master = audio.createGain();
    master.gain.value = 0.62;
    master.connect(audio.destination);
    mix = { audio, master };
    document.addEventListener('visibilitychange', updateVisibility);
    updateVisibility();
    const bed = audio.createGain();
    bed.gain.value = 0;
    bed.gain.setTargetAtTime(1, audio.currentTime, 0.85);
    bed.connect(master);

    // Slowly shifting open fifths above a low, filtered wash of air.
    for (const [hz, level, rate] of [[98,.014,.037],[146.83,.009,.061],[196.14,.005,.023]]) {
      const tone = audio.createOscillator();
      const breath = audio.createOscillator();
      const depth = audio.createGain();
      const volume = audio.createGain();
      tone.frequency.value = hz;
      breath.frequency.value = rate;
      volume.gain.value = level;
      depth.gain.value = level * .48;
      breath.connect(depth).connect(volume.gain);
      tone.connect(volume).connect(bed);
      breath.start();
      tone.start();
    }
    const noise = audio.createBufferSource();
    noise.buffer = audio.createBuffer(1, audio.sampleRate * 5, audio.sampleRate);
    const data = noise.buffer.getChannelData(0);
    for (let i=0; i<data.length; i++) data[i] = (Math.random() - .5) * .105;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 460;
    noise.loop = true;
    noise.connect(filter).connect(bed);
    noise.start();
    lastPulse = -1;
    playPulse();
    return true;
  } catch {
    return setAudioEnabled(false);
  }
}

export function playPulse() {
  if (!mix || document.hidden) return;
  const { audio, master } = mix;
  const now = audio.currentTime;
  if (now - lastPulse < .18) return;
  lastPulse = now;
  for (const [hz, delay, volume] of [[392,0,.052],[587.33,.09,.014]]) {
    const start = now + delay;
    const tone = audio.createOscillator();
    const envelope = audio.createGain();
    tone.frequency.setValueAtTime(hz, start);
    tone.frequency.exponentialRampToValueAtTime(hz * .5, start + .52);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(volume, start + .024);
    envelope.gain.exponentialRampToValueAtTime(.00001, start + .72);
    tone.connect(envelope).connect(master);
    tone.start(start);
    tone.stop(start + .73);
  }
}

export function playTick(enabled: boolean, pitch: 'soft' | 'confirm' | 'alert' = 'soft') {
  if (!enabled || !mix || document.hidden) return;
  const { audio, master } = mix;

  const now = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();

  osc.type = pitch === 'alert' ? 'triangle' : 'sine';

  if (pitch === 'soft') {
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.032);
    gain.gain.setValueAtTime(0.03, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
  } else if (pitch === 'confirm') {
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
  } else {
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.09);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
  }

  osc.connect(gain);
  gain.connect(master);
  osc.start(now);
  osc.stop(now + 0.12);
}
