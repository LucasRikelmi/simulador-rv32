// A maquete do computador em projeção isométrica: onde fica cada peça, cada vaga e cada caminho.
import { comprimento } from "../placa/cinematica";
import type { Ponto } from "../placa/cinematica";
import { COR, Pincel } from "../placa/pincel";

export type Lugar = "cpu" | "cache" | "ram" | "dma" | "tela" | "teclado";
interface Laje { x: number; y: number; w: number; d: number; nome: string; cor: string }

export const ALTO = 16;                  // altura das lajes
export const CORREDOR = 395, MEIA = 45;  // eixo e meia largura do barramento
export const LUGARES: Record<Lugar, Laje> = {
  cpu: { x: 60, y: 90, w: 210, d: 190, nome: "Processador", cor: COR.cpu },
  cache: { x: 380, y: 110, w: 190, d: 150, nome: "Cache", cor: COR.cache },
  ram: { x: 690, y: 20, w: 290, d: 270, nome: "RAM", cor: COR.ram },
  tela: { x: 60, y: 510, w: 260, d: 230, nome: "Tela", cor: COR.texto },
  teclado: { x: 375, y: 510, w: 210, d: 130, nome: "Teclado", cor: COR.texto2 },
  dma: { x: 640, y: 520, w: 190, d: 150, nome: "DMA", cor: COR.dma },
};
/** Onde o acesso ao barramento encosta em cada peça. */
export const PORTA: Record<Lugar, number> = { cpu: 165, cache: 475, ram: 835, tela: 190, teclado: 480, dma: 735 };

const CX = Math.cos(Math.PI / 6), SX = 0.5;
/** Do chão (x, y) e da altura z para o plano da tela. */
export const iso = (x: number, y: number, z = 0): Ponto => ({ x: (x - y) * CX, y: (x + y) * SX - z });

// ── Vagas: todo lugar em que um bloco pode ficar parado ──
/** Área e altura de um bloco. `x` e `y` são o centro; `z`, a base. */
export interface Forma { x: number; y: number; z: number; w: number; d: number; h: number }
/** "ram:8", "cache:0", "cpu:1"… A segunda parte é o número da vaga ou o nome de um ponto de espera. */
export type Vaga = `${Lugar}:${number | string}`;
export const lugarDe = (v: Vaga): Lugar => v.slice(0, v.indexOf(":")) as Lugar;

const cubo = (x: number, y: number, z = 34): Forma => ({ x, y, z, w: 34, d: 34, h: 34 });
const ESPERAS: Record<string, Forma> = {
  "cpu:a": { x: 102, y: 128, z: 30, w: 30, d: 30, h: 20 },
  "cpu:b": { x: 188, y: 128, z: 30, w: 30, d: 30, h: 20 },
  "cpu:conta": { x: 145, y: 128, z: 30, w: 34, d: 34, h: 24 },
  "cache:espera": cubo(528, 226),
  "cache:porta": cubo(475, 304),
  "ram:espera": cubo(835, 262),
  "tela:letra": { x: 190, y: 600, z: ALTO, w: 130, d: 110, h: 3 },
};
export const VAGAS_RAM = 30, TECLAS = 8;

export function forma(v: Vaga): Forma {
  if (v in ESPERAS) return ESPERAS[v];
  const lugar = lugarDe(v), i = Number(v.slice(v.indexOf(":") + 1)), l = LUGARES[lugar];
  if (!Number.isInteger(i)) throw new Error(`vaga desconhecida: ${v}`);
  switch (lugar) {
    case "ram": return { x: l.x + 34 + (i % 6) * 44, y: l.y + 32 + Math.floor(i / 6) * 42, z: ALTO, w: 30, d: 30, h: 14 };
    case "cache": return { x: l.x + 32 + (i % 4) * 42, y: l.y + 28 + Math.floor(i / 4) * 40, z: ALTO, w: 32, d: 32, h: 18 };
    case "cpu": return { x: l.x + 33 + i * 48, y: l.y + 122, z: ALTO, w: 32, d: 32, h: 18 };
    case "tela": return { x: l.x + 30 + (i % 4) * 51, y: l.y + 24 + Math.floor(i / 4) * 42, z: ALTO, w: 49, d: 40, h: 2 };
    case "teclado": return { x: l.x + 34 + (i % 4) * 46, y: l.y + 26 + Math.floor(i / 4) * 38, z: ALTO, w: 34, d: 30, h: 10 };
    case "dma": return cubo(l.x + l.w / 2, l.y + 56);
  }
}

// ── Caminhos ──
const RAIO = 60;
/** Arredonda as esquinas: um bloco não dobra em ângulo reto. */
function arredondar(pts: readonly Ponto[]): Ponto[] {
  const saida = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], b = pts[i], c = pts[i + 1], ab = Math.hypot(a.x - b.x, a.y - b.y), bc = Math.hypot(c.x - b.x, c.y - b.y);
    const r = Math.min(RAIO, ab / 2, bc / 2);
    if (r < 0.5) continue;
    const p = { x: b.x + ((a.x - b.x) * r) / ab, y: b.y + ((a.y - b.y) * r) / ab }, q = { x: b.x + ((c.x - b.x) * r) / bc, y: b.y + ((c.y - b.y) * r) / bc };
    for (let k = 0; k <= 10; k++) {
      const t = k / 10, u = 1 - t;
      saida.push({ x: u * u * p.x + 2 * u * t * b.x + t * t * q.x, y: u * u * p.y + 2 * u * t * b.y + t * t * q.y });
    }
  }
  saida.push(pts.at(-1)!);
  return saida;
}
function saidaPara(l: Lugar): Ponto[] {
  const s = LUGARES[l], x = PORTA[l];
  return [{ x, y: s.y < CORREDOR ? s.y + s.d : s.y }, { x, y: CORREDOR }];
}

/** Caminho no chão entre duas vagas. CPU e cache são vizinhas; o resto passa pelo barramento. */
export function caminho(de: Vaga, para: Vaga, porDma = false): Ponto[] {
  const a = lugarDe(de), b = lugarDe(para), pa = forma(de), pb = forma(para), ini = { x: pa.x, y: pa.y }, fim = { x: pb.x, y: pb.y };
  if (a === b) return [ini, fim];
  const vizinhas = [a, b].every((l) => l === "cpu" || l === "cache");
  if (vizinhas) {
    const y = 185, ida = [{ x: 262, y }, { x: 388, y }];
    return arredondar([ini, ...(a === "cpu" ? ida : ida.reverse()), fim]);
  }
  // Pelo DMA, os blocos entram por um lado e saem pelo outro.
  const volta = porDma ? [{ x: 795, y: CORREDOR }, { x: 795, y: 590 }, { x: 675, y: 590 }, { x: 675, y: CORREDOR }] : [];
  const ida = saidaPara(a), vinda = saidaPara(b).reverse();
  // Portas quase frente a frente: atravessa reto, sem um zigue-zague apertado no meio.
  if (!porDma && Math.abs(PORTA[a] - PORTA[b]) < RAIO) return arredondar([ini, ida[0], vinda[1], fim]);
  return arredondar([ini, ...ida, ...volta, ...vinda, fim]);
}

/** Ponto a uma distância do começo, por busca nas distâncias acumuladas. */
export class Trilho {
  readonly total: number;
  private readonly pts: readonly Ponto[];
  private readonly acum: number[] = [0];
  constructor(pts: readonly Ponto[]) {
    this.pts = pts;
    for (let i = 1; i < pts.length; i++) this.acum.push(this.acum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    this.total = comprimento(pts);
  }
  em(s: number): Ponto {
    let i = 1;
    while (i < this.pts.length - 1 && this.acum[i] < s) i++;
    const a = this.pts[i - 1], b = this.pts[i], l = this.acum[i] - this.acum[i - 1], t = l ? Math.min(1, Math.max(0, (s - this.acum[i - 1]) / l)) : 0;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }
}

// ── Desenho ──
/** Clareia (f > 1) ou escurece uma cor hexadecimal. */
export function tom(cor: string, f: number): string {
  const n = parseInt(cor.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255];
  return "#" + c.map((v) => Math.min(255, Math.round(f < 1 ? v * f : v + (255 - v) * (f - 1))).toString(16).padStart(2, "0")).join("");
}

export class Maquete extends Pincel {
  poligono(pts: readonly Ponto[], cor: string | null, borda?: string, grossura = 1.5): void {
    const { ctx } = this.t;
    ctx.beginPath();
    pts.forEach((p, i) => { if (i) ctx.lineTo(this.x(p.x), this.y(p.y)); else ctx.moveTo(this.x(p.x), this.y(p.y)); });
    ctx.closePath();
    if (cor) { ctx.fillStyle = cor; ctx.fill(); }
    if (borda) { ctx.strokeStyle = borda; ctx.lineWidth = grossura; ctx.lineJoin = "round"; ctx.stroke(); }
  }
  piso(x: number, y: number, w: number, d: number, z: number, cor: string | null, borda?: string, grossura?: number): void {
    this.poligono([iso(x, y, z), iso(x + w, y, z), iso(x + w, y + d, z), iso(x, y + d, z)], cor, borda, grossura);
  }
  caixa(x: number, y: number, z: number, w: number, d: number, h: number, cor: string, borda?: string, grossura?: number): void {
    this.poligono([iso(x, y + d, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x, y + d, z + h)], tom(cor, 0.62));
    this.poligono([iso(x + w, y, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x + w, y, z + h)], tom(cor, 0.8));
    this.piso(x, y, w, d, z + h, cor, borda, grossura);
  }
  arestas(x: number, y: number, z: number, w: number, d: number, h: number, cor: string): void {
    this.piso(x, y, w, d, z + h, null, cor, 2);
    this.poligono([iso(x, y + d, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x, y + d, z + h)], null, cor, 2);
    this.poligono([iso(x + w, y, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x + w, y, z + h)], null, cor, 2);
  }
  /** Texto deitado sobre o piso, alinhado ao eixo x. */
  deitado(s: string, x: number, y: number, z: number, tam: number, cor: string, o: { meio?: boolean; minimo?: number } = {}): void {
    const px = Math.max(o.minimo ?? 9, tam * this.escala); // na vista geral do celular, o nome ainda se lê
    if (px < 4) return;
    const { ctx } = this.t, p = iso(x, y, z);
    ctx.save();
    ctx.transform(CX, SX, -CX, SX, this.x(p.x), this.y(p.y));
    ctx.font = `750 ${px}px Archivo, system-ui, sans-serif`;
    if (o.meio) { ctx.textAlign = "center"; ctx.textBaseline = "middle"; }
    ctx.fillStyle = cor;
    ctx.fillText(s, 0, 0);
    ctx.restore();
  }
  /** Rótulo em pé, preso a um ponto do mundo. */
  etiqueta(s: string, p: Ponto): void {
    const { ctx } = this.t, x = this.x(p.x), y = this.y(p.y);
    ctx.font = "650 14px Archivo, system-ui, sans-serif";
    const w = ctx.measureText(s).width + 18;
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - 15, w, 22, 6);
    ctx.fillStyle = COR.texto; ctx.fill();
    ctx.fillStyle = COR.escuro; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.fillText(s, x, y + 1); ctx.textAlign = "left";
  }
}
