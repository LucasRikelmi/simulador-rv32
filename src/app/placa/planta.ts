// Onde fica cada peça da placa, em unidades próprias (a câmera converte para pixels).
// Duas plantas: deitada para telas largas e em pé para o celular.
import type { Ponto } from "./cinematica";

export interface Ret { x: number; y: number; w: number; h: number }
export type Peca = "cpu" | "l1i" | "l1d" | "ram" | "dma" | "timer" | "console" | "led" | "pic";
export const PERIFERICOS = ["timer", "console", "led", "pic"] as const;

export interface Planta {
  w: number;
  h: number;
  bus: Ret;
  pecas: Record<Peca, Ret>;
  /** Onde a ligação de cada peça desce (ou sobe) até o barramento. */
  porta: Record<Peca, number>;
  irq: Ponto[];
}

export const TRILHAS = 32, PASSO = 2.4;
/** Deslocamento da trilha do bit `i` em relação ao centro da fita. */
export const desvio = (bit: number): number => (15.5 - bit) * PASSO;

const L = 350, A = 330, C = 155, P = 150; // largura comum; alturas de chip, cache e periférico

function montar(colunas: number[], w: number, h: number, chips: Record<"cpu" | "l1" | "ram" | "dma", [number, number]>, perif: [number, number][]): Planta {
  const [x, y] = chips.l1;
  const pecas = {
    cpu: { x: chips.cpu[0], y: chips.cpu[1], w: L, h: A },
    l1i: { x, y, w: L, h: C }, l1d: { x, y: y + A - C, w: L, h: C },
    ram: { x: chips.ram[0], y: chips.ram[1], w: L, h: A },
    dma: { x: chips.dma[0], y: chips.dma[1], w: L, h: A },
  } as Record<Peca, Ret>;
  PERIFERICOS.forEach((n, i) => { pecas[n] = { x: perif[i][0], y: perif[i][1], w: L, h: P }; });
  const em = (n: Peca, f: number) => pecas[n].x + pecas[n].w * f;
  const base = y + A + 90, pic = pecas.pic;
  return {
    w, h, pecas, bus: { x: colunas[0], y: base - 42, w: w - 2 * colunas[0], h: 84 },
    porta: {
      cpu: em("cpu", 0.5), l1i: em("l1i", 0.24), l1d: em("l1d", 0.74), ram: em("ram", 0.5), dma: em("dma", 0.5),
      timer: em("timer", 0.2), console: em("console", 0.2), led: em("led", 0.8), pic: em("pic", 0.8),
    },
    irq: [
      { x: pic.x, y: pic.y + P / 2 }, { x: pic.x - 15, y: pic.y + P / 2 }, { x: pic.x - 15, y: base + 60 },
      { x: 8, y: base + 60 }, { x: 8, y: pecas.cpu.y + A / 2 }, { x: pecas.cpu.x, y: pecas.cpu.y + A / 2 },
    ],
  };
}

export const DEITADA = montar([20, 430, 840, 1250], 1620, 710,
  { cpu: [20, 20], l1: [430, 20], ram: [840, 20], dma: [1250, 20] },
  [[20, 535], [430, 535], [840, 535], [1250, 535]]);
export const EM_PE = montar([20, 400], 770, 1290,
  { cpu: [20, 20], l1: [400, 20], ram: [20, 535], dma: [400, 535] },
  [[20, 925], [400, 925], [20, 1115], [400, 1115]]);

/** Caminho entre duas peças. CPU e cache se ligam direto; o resto passa pelo barramento. */
export function rota(p: Planta, de: Peca, ate: Peca): Ponto[] {
  const a = p.pecas[de], b = p.pecas[ate];
  if (de === "cpu" && ate.startsWith("l1")) { const y = b.y + b.h / 2; return [{ x: a.x + a.w, y }, { x: b.x, y }]; }
  if (ate === "cpu" && de.startsWith("l1")) return rota(p, ate, de).reverse();
  const y = p.bus.y + p.bus.h / 2;
  const borda = (r: Ret) => (r.y < y ? r.y + r.h : r.y);
  return [{ x: p.porta[de], y: borda(a) }, { x: p.porta[de], y }, { x: p.porta[ate], y }, { x: p.porta[ate], y: borda(b) }];
}

/** A trilha de um bit dentro da fita: cada trecho reto se desloca para o lado, sem mudar de comprimento nos chips. */
export function trilha(pts: readonly Ponto[], bit: number): Ponto[] {
  const o = desvio(bit);
  return pts.map((pt, i) => {
    const vizinhos = [pts[i - 1], pts[i + 1]].filter(Boolean);
    const horizontal = vizinhos.some((v) => v.y === pt.y), vertical = vizinhos.some((v) => v.x === pt.x);
    return { x: pt.x + (vertical ? o : 0), y: pt.y + (horizontal ? o : 0) };
  });
}

// ── Dentro da cache ──
export const JANELA = 32; // conjuntos visíveis de uma vez, em 8 colunas por 4 linhas

/** Célula de um conjunto. Com mais de 32 conjuntos, a peça mostra a janela em que ele está. */
export function celulaConjunto(chip: Ret, conjunto: number): Ret {
  const i = conjunto % JANELA, w = (chip.w - 16) / 8, h = (chip.h - 42) / 4;
  return { x: chip.x + 8 + (i % 8) * w, y: chip.y + 35 + Math.floor(i / 8) * h, w: w - 2, h: h - 2 };
}
const TOPO = 2.6; // altura do nome do conjunto dentro da célula
export function celulaVia(cel: Ret, via: number, vias: number): Ret {
  const h = (cel.h - TOPO - 0.6) / vias;
  return { x: cel.x + 0.6, y: cel.y + TOPO + via * h, w: cel.w - 1.2, h: h * 0.94 };
}
export const LARGURA_TAG = 8;
export function palavraNaVia(v: Ret, i: number, total: number): Ret {
  const colunas = Math.min(4, total), linhas = Math.ceil(total / colunas);
  const w = (v.w - LARGURA_TAG) / colunas, h = v.h / linhas;
  return { x: v.x + LARGURA_TAG + (i % colunas) * w, y: v.y + Math.floor(i / colunas) * h, w: w * 0.96, h: h * 0.92 };
}

// ── Dentro da RAM: 64 blocos de 1 KB, cada um com 16 × 16 palavras ──
export const LADO_BLOCO = 35;
export function bloco(chip: Ret, i: number): Ret {
  return { x: chip.x + (chip.w - 8 * LADO_BLOCO) / 2 + (i % 8) * LADO_BLOCO, y: chip.y + 42 + Math.floor(i / 8) * LADO_BLOCO, w: LADO_BLOCO - 3, h: LADO_BLOCO - 3 };
}
export function palavraNaRam(chip: Ret, addr: number): Ret {
  const b = bloco(chip, addr >>> 10), i = (addr & 1023) >>> 2, l = b.w / 16;
  return { x: b.x + (i % 16) * l, y: b.y + Math.floor(i / 16) * l, w: l * 0.95, h: l * 0.9 };
}

/** Quadro da câmera que contém um retângulo com folga. */
export function enquadrar(r: Ret, aspecto: number, folga = 1.12): { cx: number; cy: number; w: number } {
  return { cx: r.x + r.w / 2, cy: r.y + r.h / 2, w: Math.max(r.w, r.h * aspecto) * folga };
}
