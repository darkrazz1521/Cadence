let sharedAudioCtx = null;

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
 * (e.g., clicking Start Focus or toggling audio) so completion chimes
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
    // Gentle F major 9-ish soft bell intervals (F5, A5, C6)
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
