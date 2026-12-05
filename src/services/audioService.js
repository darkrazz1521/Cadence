let sharedAudioCtx = null;

const ambientEngine = {
  mode: 'off',
  volume: 0.45,
  masterGain: null,
  nodes: [],
  cleanupTimer: null,
};

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

/**
 * Unlocks/resumes the Web Audio context during a direct user gesture
 * (e.g., clicking Start Focus or toggling audio) so chimes and ambient soundscapes
 * play reliably even after long idle sessions.
 */
export function unlockAudio() {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  } catch {
    // Graceful no-op if audio hardware or policy blocks AudioContext
  }
}

/**
 * Plays a gentle 3-note ascending sine chime when a countdown reaches zero (FR-15).
 */
export function playCompletionChime() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const notes = [
      { freq: 698.46, delay: 0, duration: 0.9, peak: 0.12 },
      { freq: 880.0, delay: 0.16, duration: 1.0, peak: 0.11 },
      { freq: 1046.5, delay: 0.34, duration: 1.35, peak: 0.13 },
    ];

    notes.forEach(({ freq, delay, duration, peak }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + delay);

      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.exponentialRampToValueAtTime(peak, now + delay + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + delay);
      osc.stop(now + delay + duration + 0.05);
    });

    return true;
  } catch {
    return false;
  }
}

/**
 * Plays a soft 2-note transition chime between Focus and Break phases (Phase 6).
 */
export function playPhaseTransitionChime(nextPhase = 'break') {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const notes =
      nextPhase === 'break'
        ? [
            { freq: 783.99, delay: 0, duration: 0.75, peak: 0.1 }, // G5 -> E5 descending calm cue
            { freq: 659.25, delay: 0.15, duration: 0.95, peak: 0.1 },
          ]
        : [
            { freq: 587.33, delay: 0, duration: 0.7, peak: 0.1 }, // D5 -> A5 ascending focus cue
            { freq: 880.0, delay: 0.14, duration: 0.95, peak: 0.11 },
          ];

    notes.forEach(({ freq, delay, duration, peak }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + delay);

      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.exponentialRampToValueAtTime(peak, now + delay + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + delay);
      osc.stop(now + delay + duration + 0.04);
    });

    return true;
  } catch {
    return false;
  }
}

function getEffectiveGainForMode(mode, volume) {
  const clampedVol = Math.max(0, Math.min(1, Number(volume) || 0));
  switch (mode) {
    case 'brown':
      return clampedVol * 0.28;
    case 'white':
      return clampedVol * 0.085;
    case 'rain':
      return clampedVol * 0.16;
    default:
      return 0;
  }
}

function createNoiseBuffer(ctx, type = 'white', seconds = 4) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  if (type === 'brown') {
    let lastOut = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = Math.max(-1, Math.min(1, lastOut * 3.4));
    }
  } else if (type === 'pink') {
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11));
      b6 = white * 0.115926;
    }
  } else {
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
  }

  // Smooth loop boundary crossfade to avoid clicks when buffer loops
  const fadeSamples = Math.min(1024, Math.floor(length * 0.02));
  for (let i = 0; i < fadeSamples; i += 1) {
    const t = i / fadeSamples;
    data[i] = data[i] * t + data[length - fadeSamples + i] * (1 - t);
  }

  return buffer;
}

function teardownAmbientNodesImmediate() {
  if (ambientEngine.cleanupTimer) {
    window.clearTimeout(ambientEngine.cleanupTimer);
    ambientEngine.cleanupTimer = null;
  }
  for (const node of ambientEngine.nodes) {
    try {
      if (typeof node.stop === 'function') {
        node.stop();
      }
      node.disconnect();
    } catch {
      // Ignore already-stopped nodes
    }
  }
  ambientEngine.nodes = [];
  if (ambientEngine.masterGain) {
    try {
      ambientEngine.masterGain.disconnect();
    } catch {
      // Ignore
    }
    ambientEngine.masterGain = null;
  }
}

/**
 * Starts synthesizing an ambient focus soundscape ('brown' | 'white' | 'rain').
 * Calling with mode='off' stops playback cleanly.
 */
export function startAmbientSound(mode, volume = 0.45) {
  if (!mode || mode === 'off') {
    stopAmbientSound();
    return false;
  }

  try {
    const ctx = getAudioContext();
    if (!ctx) return false;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    teardownAmbientNodesImmediate();

    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.linearRampToValueAtTime(
      Math.max(0.0001, getEffectiveGainForMode(mode, volume)),
      now + 0.35
    );
    masterGain.connect(ctx.destination);

    const createdNodes = [];

    if (mode === 'brown') {
      const source = ctx.createBufferSource();
      source.buffer = createNoiseBuffer(ctx, 'brown', 4);
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(380, now);
      filter.Q.setValueAtTime(0.7, now);

      source.connect(filter);
      filter.connect(masterGain);
      source.start(now);
      createdNodes.push(source, filter);
    } else if (mode === 'white') {
      const source = ctx.createBufferSource();
      source.buffer = createNoiseBuffer(ctx, 'white', 4);
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(4200, now);
      filter.Q.setValueAtTime(0.5, now);

      source.connect(filter);
      filter.connect(masterGain);
      source.start(now);
      createdNodes.push(source, filter);
    } else if (mode === 'rain') {
      // Warm rainfall body (pink noise through gentle bandpass)
      const bodySrc = ctx.createBufferSource();
      bodySrc.buffer = createNoiseBuffer(ctx, 'pink', 5);
      bodySrc.loop = true;

      const bodyFilter = ctx.createBiquadFilter();
      bodyFilter.type = 'bandpass';
      bodyFilter.frequency.setValueAtTime(780, now);
      bodyFilter.Q.setValueAtTime(0.55, now);

      const bodyGain = ctx.createGain();
      bodyGain.gain.setValueAtTime(0.8, now);

      // Gentle rain shimmer layer modulated by slow LFO
      const shimmerSrc = ctx.createBufferSource();
      shimmerSrc.buffer = createNoiseBuffer(ctx, 'white', 4);
      shimmerSrc.loop = true;

      const shimmerHighpass = ctx.createBiquadFilter();
      shimmerHighpass.type = 'highpass';
      shimmerHighpass.frequency.setValueAtTime(1900, now);

      const shimmerLowpass = ctx.createBiquadFilter();
      shimmerLowpass.type = 'lowpass';
      shimmerLowpass.frequency.setValueAtTime(5200, now);

      const shimmerGain = ctx.createGain();
      shimmerGain.gain.setValueAtTime(0.24, now);

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.16, now);

      const lfoDepth = ctx.createGain();
      lfoDepth.gain.setValueAtTime(0.06, now);

      lfo.connect(lfoDepth);
      lfoDepth.connect(shimmerGain.gain);

      bodySrc.connect(bodyFilter);
      bodyFilter.connect(bodyGain);
      bodyGain.connect(masterGain);

      shimmerSrc.connect(shimmerHighpass);
      shimmerHighpass.connect(shimmerLowpass);
      shimmerLowpass.connect(shimmerGain);
      shimmerGain.connect(masterGain);

      bodySrc.start(now);
      shimmerSrc.start(now);
      lfo.start(now);

      createdNodes.push(
        bodySrc,
        bodyFilter,
        bodyGain,
        shimmerSrc,
        shimmerHighpass,
        shimmerLowpass,
        shimmerGain,
        lfo,
        lfoDepth
      );
    }

    ambientEngine.mode = mode;
    ambientEngine.volume = volume;
    ambientEngine.masterGain = masterGain;
    ambientEngine.nodes = createdNodes;
    return true;
  } catch {
    return false;
  }
}

export function setAmbientVolume(volume) {
  ambientEngine.volume = volume;
  if (!ambientEngine.masterGain || ambientEngine.mode === 'off') return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    ambientEngine.masterGain.gain.setTargetAtTime(
      Math.max(0.0001, getEffectiveGainForMode(ambientEngine.mode, volume)),
      ctx.currentTime,
      0.08
    );
  } catch {
    // Ignore
  }
}

export function stopAmbientSound() {
  if (!ambientEngine.masterGain && ambientEngine.nodes.length === 0) {
    ambientEngine.mode = 'off';
    return;
  }

  ambientEngine.mode = 'off';
  try {
    const ctx = getAudioContext();
    if (ctx && ambientEngine.masterGain) {
      const now = ctx.currentTime;
      ambientEngine.masterGain.gain.cancelScheduledValues(now);
      ambientEngine.masterGain.gain.setValueAtTime(
        Math.max(0.0001, ambientEngine.masterGain.gain.value),
        now
      );
      ambientEngine.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.16);
      ambientEngine.cleanupTimer = window.setTimeout(() => {
        teardownAmbientNodesImmediate();
      }, 190);
      return;
    }
  } catch {
    // Fallback to immediate teardown
  }
  teardownAmbientNodesImmediate();
}
