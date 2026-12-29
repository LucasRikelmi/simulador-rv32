// Movimento da câmera e dos dados. Funções puras do tempo: o mesmo instante dá sempre o
// mesmo quadro, e por isso dá para pausar, voltar e arrastar a linha do tempo.

export interface Ponto { x: number; y: number }
/** O que a câmera enxerga: centro e largura, em unidades da placa. A altura vem da proporção da tela. */
export interface Quadro { cx: number; cy: number; w: number }

/** Posição entre 0 e 1 com aceleração e velocidade nulas nas pontas (mínimo jerk: 10p³ − 15p⁴ + 6p⁵). */
export function suave(p: number): number {
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  return p * p * p * (10 + p * (6 * p - 15));
}
/** Recorta o trecho [de, ate] de p e o leva para 0 a 1. */
export const fase = (p: number, de: number, ate: number): number => Math.min(1, Math.max(0, (p - de) / (ate - de)));

const RO = 1.35; // quanto a câmera se afasta no meio do caminho

/** Voo entre dois quadros com velocidade percebida constante: afasta, viaja e aproxima.
    Van Wijk e Nuij, "Smooth and efficient zooming and panning" (2003). */
export function voo(a: Quadro, b: Quadro, p: number): Quadro {
  if (p <= 0) return a;
  if (p >= 1) return b;
  const dx = b.cx - a.cx, dy = b.cy - a.cy, d = Math.hypot(dx, dy), r2 = RO * RO;
  if (d < 1e-6) return { cx: b.cx, cy: b.cy, w: a.w * Math.pow(b.w / a.w, p) };
  const b0 = (b.w * b.w - a.w * a.w + r2 * r2 * d * d) / (2 * a.w * r2 * d);
  const b1 = (b.w * b.w - a.w * a.w - r2 * r2 * d * d) / (2 * b.w * r2 * d);
  const r0 = -Math.asinh(b0), r1 = -Math.asinh(b1);
  const s = r0 + p * (r1 - r0);
  const u = (a.w / (r2 * d)) * (Math.cosh(r0) * Math.tanh(s) - Math.sinh(r0));
  return { cx: a.cx + u * dx, cy: a.cy + u * dy, w: (a.w * Math.cosh(r0)) / Math.cosh(s) };
}

export function comprimento(pts: readonly Ponto[]): number {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return l;
}

/** Parte de uma linha quebrada entre as distâncias `de` e `ate`, com os cantos no caminho. */
export function recorte(pts: readonly Ponto[], de: number, ate: number): Ponto[] {
  const saida: Ponto[] = [];
  let andado = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.y - a.y);
    const s0 = Math.max(0, de - andado), s1 = Math.min(l, ate - andado);
    if (l > 0 && s1 >= s0) {
      const em = (s: number): Ponto => ({ x: a.x + ((b.x - a.x) * s) / l, y: a.y + ((b.y - a.y) * s) / l });
      if (!saida.length) saida.push(em(s0));
      saida.push(em(s1));
    }
    andado += l;
  }
  return saida;
}
