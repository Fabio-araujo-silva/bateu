// Sons sintetizados na hora (WebAudio), nada de arquivo.

let ctx = null;
let ligado = true;

export function somLigado(v) {
  if (v !== undefined) ligado = !!v;
  return ligado;
}

function audio() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function nota(freq, inicio, dur, { tipo = 'triangle', vol = 0.18, deslize = 0 } = {}) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + inicio;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = tipo;
  o.frequency.setValueAtTime(freq, t);
  if (deslize) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq * deslize), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

const NOTAS = { C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5, E6: 1318.5, G6: 1568, G4: 392, C4: 261.63, E4: 329.63 };

export function tocar(nome) {
  if (!ligado) return;
  switch (nome) {
    case 'clique':
      nota(NOTAS.G5, 0, 0.06, { tipo: 'sine', vol: 0.08 });
      break;
    case 'sobe':
      [NOTAS.C5, NOTAS.E5, NOTAS.G5, NOTAS.C6].forEach((f, i) => nota(f, i * 0.06, 0.16));
      break;
    case 'desce':
      nota(NOTAS.G4, 0, 0.18, { tipo: 'sawtooth', vol: 0.07, deslize: 0.8 });
      nota(NOTAS.E4, 0.16, 0.32, { tipo: 'sawtooth', vol: 0.07, deslize: 0.7 });
      break;
    case 'marco':
      [NOTAS.G5, NOTAS.C6, NOTAS.E6, NOTAS.G6].forEach((f, i) => nota(f, i * 0.07, 0.22, { vol: 0.16 }));
      nota(NOTAS.C6, 0.32, 0.45, { tipo: 'square', vol: 0.06 });
      break;
    case 'vitoria': {
      // fanfarra curtinha subindo
      const t = [0, 0.13, 0.26, 0.42, 0.62, 0.82, 1.02];
      [NOTAS.C5, NOTAS.E5, NOTAS.G5, NOTAS.C6, NOTAS.G5, NOTAS.C6, NOTAS.E6].forEach((f, i) =>
        nota(f, t[i], i === 6 ? 0.9 : 0.18, { tipo: 'square', vol: 0.07 }));
      [NOTAS.C4, NOTAS.G4, NOTAS.C5].forEach((f, i) => nota(f, 1.02 + i * 0.01, 0.9, { tipo: 'triangle', vol: 0.12 }));
      break;
    }
  }
}
