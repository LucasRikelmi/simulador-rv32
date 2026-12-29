// Cenário do passeio, em projeção isométrica. Recebe a história pronta e um instante; não guarda estado.
import { fase, recorte, comprimento, suave, voo } from "../placa/cinematica";
import type { Ponto, Quadro } from "../placa/cinematica";
import type { Instante } from "../placa/linha-do-tempo";
import { COR, Pincel } from "../placa/pincel";
import type { Tela } from "../placa/pincel";
import { CORES } from "./historia";
import type { Ato } from "./historia";

export type Lugar = "cpu" | "cache" | "ram" | "dma" | "tela";
interface Laje { x: number; y: number; w: number; d: number; h: number; nome: string; cor: string }

const ALTO = 16, CORREDOR = 395, MEIA = 45; // eixo e meia largura do corredor
export const LUGARES: Record<Lugar, Laje> = {
  cpu: { x: 60, y: 90, w: 210, d: 190, h: ALTO, nome: "Processador", cor: COR.cpu },
  cache: { x: 380, y: 110, w: 190, d: 150, h: ALTO, nome: "Cache", cor: COR.cache },
  ram: { x: 690, y: 20, w: 290, d: 270, h: ALTO, nome: "RAM", cor: COR.ram },
  tela: { x: 60, y: 510, w: 260, d: 230, h: ALTO, nome: "Tela", cor: COR.texto },
  dma: { x: 640, y: 520, w: 190, d: 150, h: ALTO, nome: "DMA", cor: COR.dma },
};

/** Onde o bloco entra e sai de cada lugar, no plano do chão. */
const PORTA: Record<Lugar, Ponto> = {
  cpu: { x: 165, y: 185 }, cache: { x: 475, y: 185 }, ram: { x: 835, y: 155 }, tela: { x: 190, y: 625 }, dma: { x: 735, y: 595 },
};

/** Caminho no chão: CPU e cache são vizinhas; o resto passa pelo corredor. */
export function caminho(rota: readonly Lugar[]): Ponto[] {
  const pts: Ponto[] = [PORTA[rota[0]]];
  for (let i = 1; i < rota.length; i++) {
    const a = PORTA[rota[i - 1]], b = PORTA[rota[i]];
    const vizinhas = [rota[i - 1], rota[i]].every((l) => l === "cpu" || l === "cache");
    if (!vizinhas) pts.push({ x: a.x, y: CORREDOR }, { x: b.x, y: CORREDOR });
    pts.push(b);
  }
  return pts;
}

const CX = Math.cos(Math.PI / 6), SX = 0.5;
/** Do chão (x, y) e da altura z para o plano da tela. */
export const iso = (x: number, y: number, z = 0): Ponto => ({ x: (x - y) * CX, y: (x + y) * SX - z });

const LADO = 34, VAO = 62; // lado do bloco e distância entre dois blocos do mesmo grupo

/** Distância percorrida pelo primeiro bloco do grupo. */
export function frente(pts: readonly Ponto[], quantos: number, p: number): number {
  return suave(fase(p, 0.12, 0.92)) * (comprimento(pts) + (quantos - 1) * VAO);
}
function noCaminho(pts: readonly Ponto[], s: number): Ponto {
  return s <= 0 ? pts[0] : recorte(pts, 0, Math.min(s, comprimento(pts))).at(-1)!;
}

// ── Câmera ──
function mundo(aspecto: number): Quadro {
  // Extremos do cenário já projetados.
  const e = iso(1000, 10).x, o = iso(50, 750).x, topo = iso(50, 10).y - 40, base = iso(840, 750).y + 20;
  return { cx: (e + o) / 2, cy: (topo + base) / 2, w: Math.max(e - o, (base - topo) * aspecto) * 1.02 };
}
function alvo(ato: Ato, p: number, aspecto: number): Quadro {
  if (ato.foco === "tudo") return mundo(aspecto);
  const perto = aspecto < 1 ? 380 : 760;
  if (ato.foco === "bloco" && ato.viagem) {
    const pts = caminho(ato.viagem.rota), n = ato.viagem.blocos.length;
    // Segue o meio do grupo.
    const c = noCaminho(pts, frente(pts, n, p) - (Math.min(n, 4) - 1) * VAO * 0.5), q = iso(c.x, c.y, 20);
    return { cx: q.x, cy: q.y, w: perto };
  }
  const l = LUGARES[ato.foco as Lugar], c = iso(l.x + l.w / 2, l.y + l.d / 2, l.h);
  return { cx: c.x, cy: c.y, w: Math.max((l.w + l.d) * CX * 1.25, (l.w + l.d) * SX * aspecto * 1.35) };
}
export function camera(atos: readonly Ato[], i: Instante, aspecto: number): Quadro {
  const ato = atos[i.passo], agora = alvo(ato, i.p, aspecto);
  const antes = i.passo === 0 ? mundo(aspecto) : alvo(atos[i.passo - 1], 1, aspecto);
  return voo(antes, agora, suave(fase(i.p, 0, Math.min(1, 1.8 / ato.segundos))));
}

// ── Desenho ──
/** Clareia ou escurece uma cor hexadecimal. */
export function tom(cor: string, f: number): string {
  const n = parseInt(cor.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255];
  return `rgb(${c.map((v) => Math.round(f < 1 ? v * f : v + (255 - v) * (f - 1))).join(" ")})`;
}

class Maquete extends Pincel {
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
  /** Texto deitado sobre o piso, alinhado ao eixo x. */
  deitado(s: string, x: number, y: number, z: number, tam: number, cor: string): void {
    const px = Math.max(9, tam * this.escala); // na vista geral do celular, o nome ainda se lê
    const { ctx } = this.t, p = iso(x, y, z);
    ctx.save();
    ctx.transform(CX, SX, -CX, SX, this.x(p.x), this.y(p.y));
    ctx.font = `750 ${px}px Archivo, system-ui, sans-serif`;
    ctx.fillStyle = cor;
    ctx.fillText(s, 0, 0);
    ctx.restore();
  }
}

function laje(b: Maquete, l: Lugar, aceso: boolean): Laje {
  const s = LUGARES[l];
  b.caixa(s.x, s.y, 0, s.w, s.d, s.h, COR.chip, aceso ? s.cor : COR.borda, aceso ? 3 : 1.25);
  b.deitado(s.nome, s.x + 16, s.y + s.d - 14, s.h, 26, s.cor);
  return s;
}

function bloco(b: Maquete, x: number, y: number, z: number, cor: string | null, lado = LADO): void {
  const x0 = x - lado / 2, y0 = y - lado / 2;
  if (cor) { b.caixa(x0, y0, z, lado, lado, lado, cor, tom(cor, 1.45), 1.25); return; }
  // Pedido: um bloco vazio, só com arestas.
  b.opaco(0.22, () => { b.caixa(x0, y0, z, lado, lado, lado, COR.texto); });
  b.piso(x0, y0, lado, lado, z + lado, null, COR.texto, 2);
  b.poligono([iso(x0, y0 + lado, z), iso(x0 + lado, y0 + lado, z), iso(x0 + lado, y0 + lado, z + lado), iso(x0, y0 + lado, z + lado)], null, COR.texto, 2);
  b.poligono([iso(x0 + lado, y0, z), iso(x0 + lado, y0 + lado, z), iso(x0 + lado, y0 + lado, z + lado), iso(x0 + lado, y0, z + lado)], null, COR.texto, 2);
}

/** Posição de cada vaga da RAM: 6 × 5, com a foto ocupando 16 vagas seguidas. */
const COLUNAS_RAM = 6, INICIO_FOTO = 8;
const vagaRam = (i: number): Ponto => ({ x: LUGARES.ram.x + 34 + (i % COLUNAS_RAM) * 44, y: LUGARES.ram.y + 32 + Math.floor(i / COLUNAS_RAM) * 42 });
const vagaCache = (i: number): Ponto => ({ x: LUGARES.cache.x + 32 + i * 42, y: LUGARES.cache.y + 40 });
const vagaTela = (i: number): Ponto => ({ x: LUGARES.tela.x + 28 + (i % 4) * 51, y: LUGARES.tela.y + 12 + Math.floor(i / 4) * 42 });

export function desenhar(t: Tela, atos: readonly Ato[], i: Instante, q: Quadro): void {
  const b = new Maquete(t, q), { ctx } = t, ato = atos[i.passo], antes = atos[i.passo - 1];
  ctx.fillStyle = COR.fundo;
  ctx.fillRect(0, 0, t.w, t.h);

  // Corredor e acessos
  const noCorredor = ato.peca === "barramento";
  b.piso(40, CORREDOR - MEIA, 950, MEIA * 2, 0, "#131c2c", noCorredor ? COR.parado : COR.borda, noCorredor ? 3 : 1.25);
  for (const l of ["cache", "ram", "dma", "tela", "cpu"] as const) {
    const s = LUGARES[l], p = PORTA[l], acima = s.y < CORREDOR, y0 = acima ? s.y + s.d : CORREDOR + MEIA;
    b.piso(p.x - 26, y0, 52, acima ? CORREDOR - MEIA - y0 : s.y - y0, 0, "#131c2c");
  }
  b.piso(270, 159, 110, 52, 0, "#131c2c");
  for (let x = 70; x < 970; x += 60) b.piso(x, CORREDOR - 2, 30, 4, 0, COR.borda);
  b.deitado("Barramento", 60, CORREDOR + 34, 0, 24, COR.parado);

  const v = ato.viagem, pts = v ? caminho(v.rota) : null, f = pts && v ? frente(pts, v.blocos.length, i.p) : 0, total = pts ? comprimento(pts) : 0;
  const onde = (k: number) => f - k * VAO;                       // distância do bloco k do grupo
  const aceso = (l: Lugar) => ato.peca === l || (!!v && (v.rota[0] === l ? i.p < 0.3 : v.rota.at(-1) === l && i.p > 0.75));

  // Fundo para a frente, para um cobrir o outro do jeito certo.
  const ram = laje(b, "ram", aceso("ram"));
  for (let k = 0; k < 30; k++) {
    const p = vagaRam(k), n = k - INICIO_FOTO, daFoto = n >= 0 && n < 16;
    if (daFoto) b.caixa(p.x - 15, p.y - 15, ram.h, 30, 30, 14, CORES[n]);
    else b.caixa(p.x - 15, p.y - 15, ram.h, 30, 30, 6, COR.dados);
  }

  const cpu = laje(b, "cpu", aceso("cpu"));
  b.caixa(cpu.x + 55, cpu.y + 32, cpu.h, 100, 90, 16, tomHex(COR.cpu, 0.45), COR.cpu, 1.5);

  const cache = laje(b, "cache", aceso("cache"));
  const chegaram = (alvo: Lugar) => (v && v.rota.at(-1) === alvo ? v.blocos.filter((_, k) => onde(k) >= total).length : 0);
  const naCache = v && v.rota[0] === "ram" && v.rota.at(-1) === "cache" ? chegaram("cache") : ato.naCache;
  for (let k = 0; k < 4; k++) {
    const p = vagaCache(k);
    if (k < naCache) b.caixa(p.x - 16, p.y - 16, cache.h, 32, 32, 18, CORES[k]);
    else b.piso(p.x - 16, p.y - 16, 32, 32, cache.h, null, COR.cache, 1.25);
  }

  const dma = laje(b, "dma", aceso("dma"));
  b.caixa(dma.x + 30, dma.y + 26, dma.h, 130, 60, 14, tomHex(COR.dma, 0.45), COR.dma, 1.5);

  const tela = laje(b, "tela", aceso("tela"));
  const jaTela = antes?.naTela ?? 0, naTela = v && v.rota.at(-1) === "tela" ? jaTela + chegaram("tela") : ato.naTela;
  for (let k = 0; k < 16; k++) {
    const p = vagaTela(k);
    b.piso(p.x - 22, p.y - 8, 49, 40, tela.h, k < naTela ? CORES[k] : COR.interno, COR.fundo, 1);
  }

  // Blocos em viagem: os de trás primeiro.
  if (v && pts) {
    const visiveis = v.blocos.map((c, k) => ({ c, s: onde(k), k })).filter((o) => o.s >= 0 && (o.s < total || (o.c === null && o.k === 0)))
      .map((o) => ({ ...o, p: noCaminho(pts, o.s) })).sort((a, z) => a.p.x + a.p.y - z.p.x - z.p.y);
    for (const o of visiveis) {
      const pulo = ALTO + 4 + 5 * Math.abs(Math.sin(o.s / 26)); // anda aos pulinhos, sempre acima das lajes
      const sombra = iso(o.p.x, o.p.y, 0);
      b.opaco(0.35, () => { ctx.beginPath(); ctx.ellipse(b.x(sombra.x), b.y(sombra.y), 24 * b.escala, 12 * b.escala, 0, 0, 7); ctx.fillStyle = "#000"; ctx.fill(); });
      bloco(b, o.p.x, o.p.y, pulo, o.c === null ? null : CORES[o.c]);
    }
    const guia = visiveis.at(-1);
    if (guia && v.blocos[0] === null) { const p = iso(guia.p.x, guia.p.y, ALTO + LADO + 34); etiqueta(b, "pedido", p); }
  } else if (ato.peca === "ram" || (ato.peca === "cache" && ato.foco === "cache")) {
    // O pedido espera enquanto a peça é apresentada; na RAM, acende os quatro que vão sair.
    const p = PORTA[ato.foco as Lugar];
    if (ato.peca === "ram") {
      const pulso = suave(fase(i.p, 0.35, 0.6));
      for (let k = 0; k < 4; k++) { const vaga = vagaRam(INICIO_FOTO + k); b.opaco(pulso, () => { b.caixa(vaga.x - 15, vaga.y - 15, ALTO, 30, 30, 14 + 12 * pulso, CORES[k], COR.texto, 2.5); }); }
    } else { bloco(b, p.x, p.y + 25, ALTO + 2, null); etiqueta(b, "pedido", iso(p.x, p.y + 25, ALTO + LADO + 32)); }
  }

  if (ato.aviso) {
    const rota = caminho(["dma", "cache"]).slice(0, 2).concat([{ x: PORTA.cpu.x, y: CORREDOR }, PORTA.cpu]), l = comprimento(rota), s = suave(fase(i.p, 0.15, 0.7)) * l;
    b.linha(recorte(rota, Math.max(0, s - 260), s).map((p) => iso(p.x, p.y, 2)), COR.erro, 7 * b.escala);
    if (s > 0 && s < l) { const c = noCaminho(rota, s), p = iso(c.x, c.y, 2); ctx.beginPath(); ctx.arc(b.x(p.x), b.y(p.y), 9 * b.escala, 0, 7); ctx.fillStyle = COR.erro; ctx.fill(); }
    if (i.p > 0.7) { b.piso(cpu.x, cpu.y, cpu.w, cpu.d, cpu.h, null, COR.erro, 4); etiqueta(b, "terminou", iso(PORTA.cpu.x, PORTA.cpu.y - 20, 90)); }
  }
}

/** Mesma conta de `tom`, em hexadecimal, para poder sombrear de novo. */
function tomHex(cor: string, f: number): string {
  const n = parseInt(cor.slice(1), 16);
  return "#" + [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v * f).toString(16).padStart(2, "0")).join("");
}

function etiqueta(b: Maquete, s: string, p: Ponto): void {
  const { ctx } = b.t, px = 14, x = b.x(p.x), y = b.y(p.y);
  ctx.font = `650 ${px}px Archivo, system-ui, sans-serif`;
  const w = ctx.measureText(s).width + 18;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - 15, w, 22, 6);
  ctx.fillStyle = COR.texto; ctx.fill();
  ctx.fillStyle = COR.escuro; ctx.textAlign = "center"; ctx.fillText(s, x, y + 1); ctx.textAlign = "left";
}
