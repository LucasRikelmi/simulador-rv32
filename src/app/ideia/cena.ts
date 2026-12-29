// Motor dos passeios. Um passeio é uma lista de atos, e cada ato diz só o que se move.
// O quadro é função do instante: o que está parado em cada vaga sai da soma dos atos anteriores.
// Regra de continuidade: um bloco parado e o mesmo bloco no fim da viagem têm a mesma forma, no mesmo lugar.
import { fase, suave, voo } from "../placa/cinematica";
import type { Ponto, Quadro } from "../placa/cinematica";
import type { Instante } from "../placa/linha-do-tempo";
import { COR } from "../placa/pincel";
import type { Tela } from "../placa/pincel";
import { ALTO, CORREDOR, LUGARES, MEIA, Maquete, PORTA, TECLAS, Trilho, VAGAS_RAM, caminho, forma, iso, lugarDe, tom } from "./maquete";
import type { Forma, Lugar, Vaga } from "./maquete";

export type Peca = "cpu" | "cache" | "barramento" | "ram" | "dma" | "aviso";

/** Sem cor é um pedido: um bloco vazio, que vai buscar conteúdo. */
export interface Bloco { cor: string | null; texto?: string }

export interface Viagem {
  bloco: Bloco;
  de: Vaga;
  para: Vaga;
  sai: number;        // segundos desde o começo do ato
  dura: number;
  porDma?: boolean;
  leva?: boolean;     // a vaga de origem fica vazia; sem isso, é uma cópia
  funde?: boolean;    // some ao chegar, porque vira outra coisa no destino
}
export interface Ato {
  titulo: string;
  texto: string;
  peca: Peca | Lugar | null;                          // peça apresentada neste ato
  foco: Lugar | readonly Lugar[] | "tudo" | "viagem"; // para onde a câmera olha
  viagens?: readonly Viagem[];
  nasce?: readonly { vaga: Vaga; bloco: Bloco; em: number }[];
  some?: readonly { vaga: Vaga; em: number }[];
  destaca?: readonly Vaga[];
  aperta?: { vaga: Vaga; em: number };
  sinal?: { de: Lugar; nome: string };                // aviso que corre até o processador
}
export type AtoPronto = Ato & { segundos: number };
export interface Arranjo { vagasCache: 4 | 8; inicio: ReadonlyMap<Vaga, Bloco> }
export interface Cena extends Arranjo { atos: readonly AtoPronto[]; antes: readonly ReadonlyMap<Vaga, Bloco>[] }

const TROCA = 0.45; // duração de surgir, sumir e acender

/** Tempo do ato: o bastante para o movimento acabar e para ler o texto com calma. */
function duracao(a: Ato): number {
  const fim = Math.max(0, ...(a.viagens ?? []).map((v) => v.sai + v.dura), ...(a.nasce ?? []).map((n) => n.em + TROCA), a.sinal ? 2.6 : 0);
  const leitura = 1.2 + `${a.titulo} ${a.texto}`.split(/\s+/).length / 4;
  return Math.round(Math.max(fim + 0.9, leitura) * 10) / 10;
}

type Evento = { t: number; vaga: Vaga; bloco: Bloco | null; suave: boolean };
/** Tudo o que muda nas vagas durante um ato, na ordem em que acontece. Bloco nulo esvazia a vaga. */
function eventos(a: Ato): Evento[] {
  const l: Evento[] = [];
  for (const v of a.viagens ?? []) {
    if (v.leva) l.push({ t: v.sai, vaga: v.de, bloco: null, suave: false });
    if (!v.funde) l.push({ t: v.sai + v.dura, vaga: v.para, bloco: v.bloco, suave: false });
  }
  for (const s of a.some ?? []) l.push({ t: s.em, vaga: s.vaga, bloco: null, suave: true });
  for (const n of a.nasce ?? []) l.push({ t: n.em, vaga: n.vaga, bloco: n.bloco, suave: true });
  return l.sort((x, y) => x.t - y.t);
}

export function montar(atos: readonly Ato[], arranjo: Arranjo): Cena {
  const antes: ReadonlyMap<Vaga, Bloco>[] = [];
  let agora: ReadonlyMap<Vaga, Bloco> = arranjo.inicio;
  for (const a of atos) {
    antes.push(agora);
    const depois = new Map(agora);
    for (const e of eventos(a)) if (e.bloco) depois.set(e.vaga, e.bloco); else depois.delete(e.vaga);
    agora = depois;
  }
  return { ...arranjo, antes, atos: atos.map((a) => ({ ...a, segundos: duracao(a) })) };
}

// ── Posição de cada bloco ──
export interface Desenhavel { bloco: Bloco; forma: Forma; alfa: number; voando: number; vaga?: Vaga }

const trilhos = new WeakMap<Viagem, Trilho>();
function trilho(v: Viagem): Trilho {
  let t = trilhos.get(v);
  if (!t) { t = new Trilho(caminho(v.de, v.para, v.porDma)); trilhos.set(v, t); }
  return t;
}
const mistura = (a: number, b: number, t: number): number => a + (b - a) * t;
const VOO = 38; // altura de cruzeiro, acima das lajes e dos chips

/** Forma do bloco `t` segundos depois do começo do ato. */
export function emViagem(v: Viagem, t: number): { forma: Forma; voando: number } {
  const tr = trilho(v), u = suave((t - v.sai) / v.dura), s = u * tr.total, p = tr.em(s), a = forma(v.de), b = forma(v.para);
  const rampa = Math.min(80, tr.total / 2.5), ar = suave(s / rampa) * suave((tr.total - s) / rampa);
  const m = (k: "z" | "w" | "d" | "h", cruzeiro: number) => mistura(mistura(a[k], b[k], u), cruzeiro, ar);
  return { voando: ar, forma: { x: p.x, y: p.y, z: m("z", VOO), w: m("w", 34), d: m("d", 34), h: m("h", 34) } };
}

/** Tudo o que existe na cena num instante, parado ou em movimento. */
export function blocos(c: Cena, i: Instante): Desenhavel[] {
  const ato = c.atos[i.passo], t = i.p * ato.segundos, vagas = new Map(c.antes[i.passo]), lista: Desenhavel[] = [], nascendo = new Map<Vaga, number>();
  const apagar = (bloco: Bloco, vaga: Vaga, em: number) => { const alfa = 1 - suave((t - em) / TROCA); if (alfa > 0) lista.push({ bloco, forma: forma(vaga), alfa, voando: 0 }); };
  for (const e of eventos(ato)) {
    if (e.t > t) break;
    const velho = vagas.get(e.vaga);
    if (velho && e.suave) apagar(velho, e.vaga, e.t);
    if (e.bloco) vagas.set(e.vaga, e.bloco); else vagas.delete(e.vaga);
    if (e.bloco && e.suave) nascendo.set(e.vaga, suave((t - e.t) / TROCA)); else nascendo.delete(e.vaga);
  }
  for (const v of ato.viagens ?? []) {
    if (t >= v.sai && t < v.sai + v.dura) lista.push({ bloco: v.bloco, ...emViagem(v, t), alfa: 1 });
    else if (v.funde && t >= v.sai + v.dura) apagar(v.bloco, v.para, v.sai + v.dura);
  }
  for (const [vaga, bloco] of vagas) {
    const f = forma(vaga), k = nascendo.get(vaga) ?? 1, a = ato.aperta;
    const toque = a?.vaga === vaga ? suave(fase(t, a.em, a.em + 0.15)) * (1 - suave(fase(t, a.em + 0.35, a.em + 0.65))) : 0;
    lista.push({ bloco, vaga, alfa: k, voando: 0, forma: { ...f, h: f.h * (0.4 + 0.6 * k) * (1 - 0.75 * toque) } });
  }
  return lista;
}

// ── Câmera ──
function enquadra(lugares: readonly Lugar[], aspecto: number, folga: number): Quadro {
  const cantos = lugares.flatMap((l) => { const s = LUGARES[l]; return [iso(s.x, s.y, 60), iso(s.x + s.w, s.y, 60), iso(s.x, s.y + s.d), iso(s.x + s.w, s.y + s.d)]; });
  const xs = cantos.map((p) => p.x), ys = cantos.map((p) => p.y), e = Math.min(...xs), d = Math.max(...xs), a = Math.min(...ys), b = Math.max(...ys);
  return { cx: (e + d) / 2, cy: (a + b) / 2, w: Math.max(d - e, (b - a) * aspecto) * folga };
}
function alvo(ato: AtoPronto, t: number, aspecto: number): Quadro {
  if (ato.foco === "tudo") return enquadra(Object.keys(LUGARES) as Lugar[], aspecto, 1.04);
  if (ato.foco === "viagem" && ato.viagens?.length) {
    // Centro de todas as viagens do ato, inclusive as que ainda não saíram: não há salto quando uma começa ou acaba.
    let x = 0, y = 0, ar = 0;
    for (const v of ato.viagens) { const e = emViagem(v, t), q = iso(e.forma.x, e.forma.y, 20); x += q.x; y += q.y; ar += e.voando * Math.min(1, trilho(v).total / 900); }
    const n = ato.viagens.length;
    return { cx: x / n, cy: y / n, w: (aspecto < 1 ? 400 : 780) * (1 + (0.35 * ar) / n) };
  }
  return enquadra(typeof ato.foco === "string" ? [ato.foco as Lugar] : ato.foco, aspecto, 1.3);
}
export function camera(c: Cena, i: Instante, aspecto: number): Quadro {
  const ato = c.atos[i.passo], t = i.p * ato.segundos, agora = alvo(ato, t, aspecto);
  if (i.passo === 0) return agora;
  const a = c.atos[i.passo - 1];
  return voo(alvo(a, a.segundos, aspecto), agora, suave(t / 1.7));
}

// ── Luz: quanto cada peça está acesa ──
type Aceso = Lugar | "barramento";
function acesa(ato: AtoPronto, l: Aceso, t: number): number {
  let luz = ato.peca === l ? 1 : 0;
  for (const v of ato.viagens ?? []) {
    if (lugarDe(v.de) === l) luz = Math.max(luz, 1 - suave(fase(t, v.sai + v.dura * 0.3, v.sai + v.dura * 0.6)));
    if (lugarDe(v.para) === l) luz = Math.max(luz, suave(fase(t, v.sai + v.dura * 0.55, v.sai + v.dura * 0.85)));
  }
  return luz;
}
export function luz(c: Cena, i: Instante, l: Aceso): number {
  const ato = c.atos[i.passo], t = i.p * ato.segundos, a = c.atos[i.passo - 1];
  return a ? mistura(acesa(a, l, a.segundos), acesa(ato, l, t), suave(t / TROCA)) : acesa(ato, l, t);
}

// ── Quadro ──
const PISO = "#131c2c";

export function desenhar(tela: Tela, c: Cena, i: Instante, q: Quadro): void {
  const b = new Maquete(tela, q), { ctx } = tela, ato = c.atos[i.passo], t = i.p * ato.segundos;
  ctx.fillStyle = COR.fundo;
  ctx.fillRect(0, 0, tela.w, tela.h);

  // Barramento e acessos
  b.piso(40, CORREDOR - MEIA, 950, MEIA * 2, 0, PISO, COR.borda, 1.25);
  const noCorredor = luz(c, i, "barramento");
  if (noCorredor > 0) b.opaco(noCorredor, () => { b.piso(40, CORREDOR - MEIA, 950, MEIA * 2, 0, null, COR.parado, 3); });
  for (const l of Object.keys(LUGARES) as Lugar[]) {
    const s = LUGARES[l], acima = s.y < CORREDOR, y0 = acima ? s.y + s.d : CORREDOR + MEIA;
    b.piso(PORTA[l] - 26, y0, 52, acima ? CORREDOR - MEIA - y0 : s.y - y0, 0, PISO);
  }
  b.piso(270, 159, 110, 52, 0, PISO);
  for (let x = 70; x < 970; x += 60) b.piso(x, CORREDOR - 2, 30, 4, 0, COR.borda);
  b.deitado("Barramento", 60, CORREDOR + 34, 0, 24, COR.parado);

  // Lajes, das de trás para as da frente, com o que é fixo em cada uma
  for (const l of ["ram", "cache", "cpu", "dma", "teclado", "tela"] as const) {
    const s = LUGARES[l], k = luz(c, i, l);
    b.caixa(s.x, s.y, 0, s.w, s.d, ALTO, COR.chip, COR.borda, 1.25);
    if (k > 0) b.opaco(k, () => { b.piso(s.x, s.y, s.w, s.d, ALTO, null, s.cor, 3); });
    b.deitado(s.nome, s.x + 16, s.y + s.d - 14, ALTO, 26, s.cor);
    const marca = (v: Vaga, cor: string) => { const f = forma(v); b.piso(f.x - f.w / 2, f.y - f.d / 2, f.w, f.d, ALTO, null, cor, 1.25); };
    if (l === "cpu") { b.caixa(s.x + 20, s.y + 12, ALTO, 130, 52, 14, tom(COR.cpu, 0.4), COR.cpu, 1.5); for (let n = 0; n < 4; n++) marca(`cpu:${n}`, tom(COR.cpu, 0.6)); }
    if (l === "dma") b.caixa(s.x + 30, s.y + 26, ALTO, 130, 60, 14, tom(COR.dma, 0.45), COR.dma, 1.5);
    if (l === "cache") for (let n = 0; n < c.vagasCache; n++) marca(`cache:${n}`, COR.cache);
    if (l === "tela") b.piso(s.x + 5, s.y + 3, 204, 168, ALTO, COR.interno);
  }

  sinais(b, c, i);

  // Blocos parados e em viagem na mesma fila: os do fundo primeiro, para um cobrir o outro do jeito certo.
  const lista: Desenhavel[] = [];
  for (let n = 0; n < VAGAS_RAM; n++) if (!c.antes[i.passo].has(`ram:${n}`)) lista.push({ bloco: { cor: COR.dados }, forma: { ...forma(`ram:${n}`), h: 6 }, alfa: 1, voando: 0 });
  for (let n = 0; n < TECLAS; n++) if (!c.antes[i.passo].has(`teclado:${n}`)) lista.push({ bloco: { cor: COR.interno }, forma: forma(`teclado:${n}`), alfa: 1, voando: 0 });
  lista.push(...blocos(c, i));
  lista.sort((m, n) => m.forma.x + m.forma.y - n.forma.x - n.forma.y || m.forma.z - n.forma.z);
  for (const o of lista) if (o.voando > 0) {
    const p = iso(o.forma.x, o.forma.y);
    b.opaco(0.35 * o.voando, () => { ctx.beginPath(); ctx.ellipse(b.x(p.x), b.y(p.y), 24 * b.escala, 12 * b.escala, 0, 0, 7); ctx.fillStyle = "#000"; ctx.fill(); });
  }
  const destaque = suave(fase(t, 0.4, 1.1)) * (1 - suave(fase(t, ato.segundos - TROCA, ato.segundos)));
  for (const o of lista) b.opaco(o.alfa, () => { cuboDe(b, o, o.vaga && ato.destaca?.includes(o.vaga) ? destaque : 0); });
  for (const o of lista) if (!o.bloco.cor) b.opaco(o.alfa, () => { b.etiqueta("pedido", iso(o.forma.x, o.forma.y, o.forma.z + o.forma.h + 28)); });
}

function cuboDe(b: Maquete, { bloco, forma: f }: Desenhavel, destaque: number): void {
  const x = f.x - f.w / 2, y = f.y - f.d / 2, h = f.h + 14 * destaque;
  if (!bloco.cor) {
    b.opaco(0.22, () => { b.caixa(x, y, f.z, f.w, f.d, h, COR.texto); });
    b.arestas(x, y, f.z, f.w, f.d, h, COR.texto);
    return;
  }
  b.caixa(x, y, f.z, f.w, f.d, h, bloco.cor, destaque > 0 ? COR.texto : tom(bloco.cor, 1.3), 1.25 + 1.25 * destaque);
  if (bloco.texto) b.deitado(bloco.texto, f.x, f.y, f.z + h, Math.min(f.w, f.d) * (bloco.texto.length > 1 ? 0.56 : 0.68), COR.escuro, { meio: true, minimo: 0 });
}

/** O aviso corre pelo barramento até o processador e se apaga no começo do ato seguinte. */
function sinais(b: Maquete, c: Cena, i: Instante): void {
  const pintar = (ato: AtoPronto, t: number, alfa: number) => {
    if (!ato.sinal || alfa <= 0) return;
    const { ctx } = b.t, cpu = LUGARES.cpu, tr = new Trilho(caminho(`${ato.sinal.de}:0`, "cpu:1").slice(1, -1));
    const s = suave(fase(t, 0.5, 2.1)) * tr.total, chegou = suave(fase(t, 2, 2.4)), pts: Ponto[] = [];
    for (let k = 0; k <= 24; k++) { const p = tr.em(Math.max(0, s - 280 * (1 - k / 24))); pts.push(iso(p.x, p.y, 2)); }
    b.opaco(alfa * (1 - chegou), () => {
      b.linha(pts, COR.erro, 7 * b.escala);
      const p = pts.at(-1)!;
      ctx.beginPath(); ctx.arc(b.x(p.x), b.y(p.y), 9 * b.escala, 0, 7); ctx.fillStyle = COR.erro; ctx.fill();
    });
    b.opaco(alfa * chegou, () => { b.piso(cpu.x, cpu.y, cpu.w, cpu.d, ALTO, null, COR.erro, 4); b.etiqueta(ato.sinal!.nome, iso(cpu.x + 105, cpu.y + 40, 95)); });
  };
  const ato = c.atos[i.passo], t = i.p * ato.segundos, a = c.atos[i.passo - 1];
  if (a) pintar(a, a.segundos, 1 - suave(t / TROCA));
  pintar(ato, t, 1);
}
