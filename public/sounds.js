// Synthesized Chess.com-style sound effects using Web Audio API (zero external files)

let audioCtx = null;

function getCtx() {
  if (!audioCtx && typeof window !== 'undefined') {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function tone(freq, startOffset, duration, type = 'sine', gainVal = 0.18, endFreq = null) {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
  }

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(gainVal, now + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.01);
}

export function playMoveSound() {
  // Crisp wooden tap
  tone(210, 0, 0.065, 'triangle', 0.22, 95);
  tone(420, 0, 0.03, 'sine', 0.08, 180);
}

export function playCaptureSound() {
  // Punchier capture thud + snap
  tone(175, 0, 0.085, 'sawtooth', 0.16, 70);
  tone(520, 0, 0.04, 'triangle', 0.14, 190);
}

export function playCastleSound() {
  // Double tap for King + Rook
  tone(210, 0, 0.055, 'triangle', 0.2, 100);
  tone(240, 0.09, 0.06, 'triangle', 0.2, 110);
}

export function playCheckSound() {
  // Sharp check alert
  tone(660, 0, 0.14, 'triangle', 0.2, 580);
  tone(880, 0.04, 0.18, 'sine', 0.15, 740);
}

export function playCheckmateSound() {
  // Dramatic game-over cadence
  tone(523.25, 0, 0.16, 'triangle', 0.22);
  tone(659.25, 0.12, 0.16, 'triangle', 0.22);
  tone(783.99, 0.24, 0.32, 'triangle', 0.25);
}

export function playDrawSound() {
  tone(440, 0, 0.15, 'sine', 0.16);
  tone(392, 0.14, 0.22, 'sine', 0.16);
}

export function playSoundForMoveState({ isCheckmate, isDraw, inCheck, isCapture, isCastle }) {
  if (isCheckmate) {
    playCheckmateSound();
  } else if (isDraw) {
    playDrawSound();
  } else if (inCheck) {
    playCheckSound();
  } else if (isCastle) {
    playCastleSound();
  } else if (isCapture) {
    playCaptureSound();
  } else {
    playMoveSound();
  }
}
