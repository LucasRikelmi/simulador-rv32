// Desenho da placa em canvas. Recebe tudo pronto (planta, câmera, estado) e não guarda nada.
// A cena fica escura nos dois temas, por isso as cores moram aqui e não nos tokens da página.
import { disasm } from "../../core/assembler.ts";
import type { Cache } from "../../core/cache.ts";
import type { AcessoCpu, Trecho } from "../../core/rastro.ts";
import { hex, inteiro } from "../formato";
import { comprimento, fase, recorte, suave, voo } from "./cinematica";
import type { Ponto, Quadro } from "./cinematica";
import { JANELA, LADO_BLOCO, LARGURA_TAG, PERIFERICOS, TRILHAS, bloco, celulaConjunto, celulaVia, enquadrar, palavraNaRam, palavraNaVia, rota, trilha } from "./planta";
import type { Peca, Planta, Ret } from "./planta";
import { custo, operandos, pecaCache } from "./roteiro";
import type { Cena, Passo } from "./roteiro";
import type { vista } from "./vista";

type Vivo = ReturnType<typeof vista>;

export const COR = {
  fundo: "#070d18", chip: "#13213a", interno: "#213556", borda: "#3a5684", cobre: "#22375a",
  texto: "#e9f0fa", texto2: "#9db0cb", apagado: "#4a6085",
  cpu: "#56acff", dma: "#5fe0b0", parado: "#ffc342", erro: "#ff6f61", codigo: "#2c5f96", dados: "#3f5b8a",
} as const;
const TEXTO = "Archivo, system-ui, sans-serif", CODIGO = '"JetBrains Mono", ui-monospace, monospace';

export interface Tela { ctx: CanvasRenderingContext2D; w: number; h: number }
export interface Memorias { l1i: Cache; l1d: Cache; separada: boolean; agora: number; ram32(addr: number): number; uso: readonly string[] }
export interface Viagem { trecho: Trecho; passos: readonly Passo[]; passo: number; p: number; ocupante: readonly number[] }

/** Converte unidades da placa em pixels. Textos são desenhados já no tamanho final: ampliar uma fonte
    minúscula com a transformação do canvas deforma o espaçamento. */
class Pincel {
  readonly escala: number;
  private readonly ox: number;
  private readonly oy: number;
  readonly t: Tela;
  constructor(t: Tela, q: Quadro) {
    this.t = t;
    this.escala = t.w / q.w;
    this.ox = t.w / 2 - q.cx * this.escala;
    this.oy = t.h / 2 - q.cy * this.escala;
  }
  x(v: number): number { return v * this.escala + this.ox; }
  y(v: number): number { return v * this.escala + this.oy; }
  visivel(r: Ret): boolean {
    return this.x(r.x + r.w) > 0 && this.x(r.x) < this.t.w && this.y(r.y + r.h) > 0 && this.y(r.y) < this.t.h;
  }
  ret(r: Ret, cor: string | null, borda?: string, grossura = 1.5, raio = 0): void {
    if (!this.visivel(r)) return;
    const { ctx } = this.t, e = this.escala;
    ctx.beginPath();
    if (raio) ctx.roundRect(this.x(r.x), this.y(r.y), r.w * e, r.h * e, raio * e); else ctx.rect(this.x(r.x), this.y(r.y), r.w * e, r.h * e);
    if (cor) { ctx.fillStyle = cor; ctx.fill(); }
    if (borda) { ctx.strokeStyle = borda; ctx.lineWidth = grossura; ctx.stroke(); }
  }
  /** Some quando ficaria ilegível e também quando a câmera chega tão perto que o texto viraria um borrão gigante. */
  texto(s: string, x: number, y: number, tam: number, cor: string, o: { cod?: boolean; peso?: number; fim?: boolean; meio?: boolean; max?: number } = {}): void {
    const px = tam * this.escala;
    if (px < 6.5 || px > 84) return;
    const X = this.x(x), Y = this.y(y);
    if (Y < -px || Y > this.t.h + px || X < -this.t.w || X > this.t.w * 2) return;
    const { ctx } = this.t, antes = ctx.globalAlpha;
    ctx.globalAlpha = antes * Math.min(1, (px - 5.5) / 2, (84 - px) / 26);
    ctx.font = `${o.peso ?? (o.cod ? 500 : 400)} ${px}px ${o.cod ? CODIGO : TEXTO}`;
    ctx.textAlign = o.fim ? "right" : o.meio ? "center" : "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = cor;
    ctx.fillText(s, X, Y, o.max ? o.max * this.escala : undefined);
    ctx.globalAlpha = antes;
  }
  linha(pts: readonly Ponto[], cor: string, grossura: number): void {
    if (pts.length < 2) return;
    const { ctx } = this.t;
    ctx.beginPath();
    pts.forEach((pt, i) => { if (i) ctx.lineTo(this.x(pt.x), this.y(pt.y)); else ctx.moveTo(this.x(pt.x), this.y(pt.y)); });
    ctx.strokeStyle = cor;
    ctx.lineWidth = grossura;
    ctx.stroke();
  }
  opaco<T>(alfa: number, f: () => T): T {
    const { ctx } = this.t, antes = ctx.globalAlpha;
    ctx.globalAlpha = antes * alfa;
    const r = f();
    ctx.globalAlpha = antes;
    return r;
  }
}

// ── Câmera ──
const COLA = 130, VAO_PALAVRA = 170;

function cabeca(pts: readonly Ponto[], palavras: number, p: number): number {
  return suave(p) * (comprimento(pts) + COLA + (palavras - 1) * VAO_PALAVRA);
}

function focoCache(planta: Planta, t: AcessoCpu, aspecto: number): Quadro {
  return enquadrar(celulaConjunto(planta.pecas[pecaCache(t)], t.conjunto), aspecto, 1.25);
}
function focoRam(planta: Planta, addr: number, palavras: number, aspecto: number): Quadro {
  const a = palavraNaRam(planta.pecas.ram, addr), n = Math.min(palavras, aspecto < 1 ? 2 : 4);
  return enquadrar({ x: a.x, y: a.y - a.h * 0.4, w: a.w * n * 1.05, h: a.h * 1.8 }, aspecto, 1.25);
}

function alvo(planta: Planta, v: Viagem, cena: Cena, p: number, aspecto: number): Quadro {
  const t = v.trecho, dona: Peca = t.tipo === "dma" ? "dma" : "cpu";
  const tudo = enquadrar({ x: 0, y: 0, w: planta.w, h: planta.h }, aspecto, 1.01);
  switch (cena.tipo) {
    case "origem": return enquadrar(planta.pecas[dona], aspecto);
    case "campos": { const c = planta.pecas.cpu; return enquadrar({ x: c.x, y: c.y + 205, w: c.w, h: 110 }, aspecto, 1.08); }
    case "consulta": case "instala": return focoCache(planta, t as AcessoCpu, aspecto);
    case "espera": return enquadrar({ x: planta.bus.x, y: planta.bus.y - 60, w: planta.bus.w, h: planta.bus.h + 120 }, aspecto, 1);
    case "pulso": {
      const pts = rota(planta, cena.de, cena.ate), total = comprimento(pts);
      const fila = recorte(pts, 0, Math.min(total, Math.max(0.01, cabeca(pts, 1, p) - COLA / 2))).at(-1)!;
      return { cx: fila.x, cy: fila.y, w: aspecto < 1 ? 380 : 640 };
    }
    case "ram": {
      const b = bloco(planta.pecas.ram, cena.addr >>> 10);
      return voo(enquadrar(b, aspecto, 2.2), focoRam(planta, cena.addr, cena.palavras.length, aspecto), suave(fase(p, 0.35, 0.72)));
    }
    case "efeito": return enquadrar(planta.pecas[cena.peca], aspecto, 1.3);
    case "fim": return voo(enquadrar(planta.pecas[dona], aspecto), tudo, suave(fase(p, 0.45, 1)));
  }
}

export function camera(planta: Planta, v: Viagem | null, aspecto: number): Quadro {
  const tudo = enquadrar({ x: 0, y: 0, w: planta.w, h: planta.h }, aspecto, 1.01);
  if (!v) return tudo;
  const passo = v.passos[v.passo], agora = alvo(planta, v, passo.cena, v.p, aspecto);
  const antes = v.passo === 0 ? tudo : alvo(planta, v, v.passos[v.passo - 1].cena, 1, aspecto);
  const chegada = Math.min(1, 1.3 / passo.segundos) * 0.8; // a câmera chega antes de a ação terminar
  return voo(antes, agora, suave(fase(v.p, 0, chegada)));
}

// ── Pulsos: 32 bits lado a lado, um por trilha ──
function pulso(b: Pincel, pts: readonly Ponto[], palavras: readonly number[], p: number, cor: string): void {
  const frente = cabeca(pts, palavras.length, p), { ctx } = b.t;
  const fino = Math.max(1, 1.1 * b.escala);
  ctx.lineCap = "round";
  for (let bit = 0; bit < TRILHAS; bit++) {
    const caminho = trilha(pts, bit), total = comprimento(caminho);
    palavras.forEach((w, k) => {
      const f = frente - k * VAO_PALAVRA;
      if (f <= 0 || f - COLA >= total) return;
      const aceso = (w >>> bit) & 1, corpo = recorte(caminho, Math.max(0, f - COLA), Math.min(total, f));
      if (!aceso) { b.opaco(0.28, () => { b.linha(corpo, cor, fino * 0.8); }); return; }
      b.opaco(0.18, () => { b.linha(corpo, cor, fino * 3.2); });
      b.linha(corpo, cor, fino);
      if (f < total) b.linha(recorte(caminho, Math.max(0, f - 10), f), COR.texto, fino * 1.2);
    });
  }
  ctx.lineCap = "butt";
}

// ── Peças ──
function moldura(b: Pincel, r: Ret, nome: string, acesa: string | null, situacao = ""): void {
  b.ret(r, COR.chip, acesa ?? COR.borda, acesa ? 2.5 : 1.25, 14);
  b.texto(nome, r.x + 16, r.y + 27, 21, COR.texto, { peso: 750 });
  if (situacao) b.texto(situacao, r.x + r.w - 16, r.y + 27, 16, COR.texto2, { fim: true });
}
function campo(b: Pincel, r: Ret, i: number, rotulo: string, valor: string, cor: string = COR.texto): void {
  const y = r.y + 112 + i * 27;
  b.texto(rotulo, r.x + 16, y, 16, COR.texto2);
  b.texto(valor, r.x + r.w - 16, y, 16, cor, { cod: true, fim: true });
}

export interface Campos { offsetBits: number; indexBits: number }
type NomeCampo = "tag" | "conjunto" | "byte";
export function campoDoBit(bit: number, c: Campos): NomeCampo {
  return bit < c.offsetBits ? "byte" : bit < c.offsetBits + c.indexBits ? "conjunto" : "tag";
}
const COR_CAMPO: Record<NomeCampo, string> = { tag: COR.texto, conjunto: COR.cpu, byte: COR.parado };

/** O endereço em 32 casas, com os campos separados quando `abre` vai de 0 a 1. */
function bits(b: Pincel, r: Ret, valor: number, c: Campos | null, abre: number): void {
  const casa = (r.w - 32) / 33.5, y = r.y + 252;
  const vao = (bit: number) => (c ? ((bit < c.offsetBits ? 1 : 0) + (bit < c.offsetBits + c.indexBits ? 1 : 0)) * casa * 0.7 * abre : 0);
  const x = (bit: number) => r.x + 16 + (31 - bit) * casa + vao(bit);
  for (let bit = 31; bit >= 0; bit--) {
    const um = (valor >>> bit) & 1, cor = c && abre > 0.02 ? COR_CAMPO[campoDoBit(bit, c)] : COR.cpu;
    b.opaco(um ? 1 : 0.55, () => { b.ret({ x: x(bit), y, w: casa * 0.86, h: 22 }, um ? cor : COR.interno); });
    b.texto(String(um), x(bit) + casa * 0.43, y + 15.5, 11, um ? "#04101f" : COR.texto2, { cod: true, meio: true });
  }
  if (!c || abre < 0.05) return;
  b.opaco(abre, () => {
    const faixa = (nome: NomeCampo, alto: number, baixo: number, v: number) => {
      if (alto < baixo) return;
      const x0 = x(alto), x1 = x(baixo) + casa * 0.86, meio = (x0 + x1) / 2;
      b.ret({ x: x0, y: y + 27, w: x1 - x0, h: 1.2 }, COR_CAMPO[nome]);
      // No meio do campo, mas sem sair do chip nem encostar no vizinho.
      b.texto(nome, meio, y + 40, 10.5, COR.texto2, { meio: true });
      b.texto(nome === "tag" ? hex(v, 1) : String(v), meio, y + 53, 12, COR_CAMPO[nome], { cod: true, meio: true });
    };
    const { offsetBits: o, indexBits: i } = c;
    faixa("tag", 31, o + i, valor >>> (o + i));
    faixa("conjunto", o + i - 1, o, (valor >>> o) & ((1 << i) - 1));
    faixa("byte", o - 1, 0, valor & ((1 << o) - 1));
  });
}

function cpuNaViagem(b: Pincel, r: Ret, v: Viagem, t: AcessoCpu, c: Campos): void {
  const cena = v.passos[v.passo].cena, fim = cena.tipo === "fim", noInicio = v.passo === 0;
  const surge = (n: number) => (noInicio ? suave(fase(v.p, 0.25 + n * 0.15, 0.4 + n * 0.15)) : 1);
  moldura(b, r, "CPU", COR.cpu, fim ? "segue adiante" : v.passo > 1 ? "parada, esperando" : "");
  if (t.tipo === "busca") {
    b.texto("buscar instrução", r.x + 16, r.y + 76, 24, COR.cpu, { peso: 600 });
    b.opaco(surge(0), () => { campo(b, r, 0, "PC", hex(t.pc)); });
    if (fim) b.opaco(suave(fase(v.p, 0, 0.2)), () => { campo(b, r, 2, "IR recebe", hex(t.valor), COR.cpu); b.texto(desmonta(t), r.x + 16, r.y + 222, 20, COR.texto, { cod: true }); });
  } else {
    const o = operandos(t);
    b.texto(desmonta(t), r.x + 16, r.y + 76, 24, COR.cpu, { cod: true });
    b.opaco(surge(0), () => { campo(b, r, 0, `${o.base} (base)`, hex(o.valorBase)); });
    b.opaco(surge(1), () => { campo(b, r, 1, "deslocamento", `${o.imm < 0 ? "−" : "+"} ${Math.abs(o.imm)}`); });
    b.opaco(surge(2), () => { campo(b, r, 2, "endereço", hex(t.addr), COR.cpu); });
    if (t.escrita) b.opaco(surge(3), () => { campo(b, r, 3, `${o.reg} (valor)`, hex(t.valor)); });
    else if (fim) b.opaco(suave(fase(v.p, 0, 0.2)), () => { campo(b, r, 3, `${o.reg} recebe`, hex(t.valor), COR.cpu); });
    b.ret({ x: r.x + 16, y: r.y + 236, w: r.w - 32, h: 0.8 }, COR.borda);
  }
  const abre = t.tipo === "periferico" || v.passo === 0 ? 0 : v.passo === 1 ? suave(fase(v.p, 0.35, 0.65)) : 1;
  b.opaco(surge(2), () => { bits(b, r, t.addr, t.tipo === "periferico" ? null : c, abre); });
  if (t.tipo === "periferico" && v.passo >= 1) b.texto("bit 28 ligado: fora da RAM", r.x + 16, r.y + 296, 13, COR.parado);
}
const desmonta = (t: AcessoCpu) => disasm(t.tipo === "busca" ? t.valor : t.ir, t.pc);

function cpuAoVivo(b: Pincel, r: Ret, e: Vivo): void {
  moldura(b, r, "CPU", e.dono === "cpu" ? COR.cpu : null, e.cpu.estado);
  b.texto(e.cpu.instrucao, r.x + 16, r.y + 76, 24, COR.cpu, { cod: true, max: r.w - 32 });
  campo(b, r, 0, "PC", e.cpu.pc);
  campo(b, r, 1, "IR", e.cpu.ir);
  campo(b, r, 2, "interrupção", e.cpu.interrupcao);
  campo(b, r, 3, "instruções", e.cpu.instrucoes);
}

function chipCache(b: Pincel, r: Ret, nome: string, c: Cache, mem: Memorias, v: Viagem | null, situacao: string, cor: string | null): void {
  moldura(b, r, nome, cor, situacao);
  if (!b.visivel(r)) return;
  const t = v && v.trecho.tipo !== "dma" && v.trecho.cache === c.name ? v.trecho : null;
  const conj = t ? t.conjunto : c.last ? c.last.set : 0;
  const inicio = Math.floor(conj / JANELA) * JANELA;
  if (c.sets > JANELA) b.texto(`conjuntos ${inicio} a ${inicio + JANELA - 1} de ${c.sets}`, r.x + 64, r.y + 26, 13, COR.texto2);
  const perto = b.escala > 5;
  for (let s = inicio; s < Math.min(c.sets, inicio + JANELA); s++) {
    const cel = celulaConjunto(r, s);
    if (!b.visivel(cel)) continue;
    if (t && s === conj) { conjuntoDaViagem(b, cel, c, t, v!); continue; }
    if (perto) b.texto(`conjunto ${s}`, cel.x + 0.6, cel.y + 2, 1.5, COR.texto2);
    for (let w = 0; w < c.assoc; w++) {
      const i = s * c.assoc + w, via = celulaVia(cel, w, c.assoc);
      b.ret(via, COR.interno);
      if (!c.valid[i]) continue;
      b.opaco(v ? 0.35 : 0.3 + 0.7 * Math.exp(-(mem.agora - c.touched[i]) / 150), () => { b.ret(via, c.dirty[i] ? COR.parado : COR.cpu); });
    }
  }
  if (!v && c.last && mem.agora - c.last.now <= 3 && c.last.way >= 0) {
    b.ret(celulaVia(celulaConjunto(r, c.last.set), c.last.way, c.assoc), null, c.last.hit ? COR.texto : COR.parado, 2);
  }
}

/** O conjunto do acesso: antes da troca mostra o retrato tirado pelo núcleo; depois, a linha nova. */
function conjuntoDaViagem(b: Pincel, cel: Ret, c: Cache, t: AcessoCpu, v: Viagem): void {
  const indice = (tipo: Cena["tipo"]) => v.passos.findIndex((x) => x.cena.tipo === tipo);
  const iConsulta = indice("consulta"), iInstala = indice("instala");
  const progresso = (i: number) => (i < 0 || v.passo < i ? 0 : v.passo > i ? 1 : v.p);
  const consulta = progresso(iConsulta), instala = progresso(iInstala);
  b.ret({ x: cel.x - 0.5, y: cel.y - 0.5, w: cel.w + 1, h: cel.h + 1 }, "#0c1524", consulta > 0 ? COR.cpu : COR.borda, 2);
  b.texto(`conjunto ${t.conjunto}`, cel.x + 0.7, cel.y + 1.95, 1.5, COR.texto, { peso: 600 });
  if (consulta > 0) b.texto(`procura a tag ${hex(t.tag, 1)}`, cel.x + cel.w - 0.7, cel.y + 1.95, 1.4, COR.cpu, { fim: true, cod: true });
  const n = t.linha.length, qual = (t.addr % (n * 4)) / 4, deslocamento = c.offsetBits + c.indexBits;
  t.vias.forEach((antes, w) => {
    const r = celulaVia(cel, w, t.vias.length), eEsta = w === t.via, trocou = eEsta && !t.acerto && instala > 0.35;
    const valida = antes.valida || trocou, tag = trocou ? t.tag : antes.tag, mostraLinha = trocou || (eEsta && t.acerto);
    const compara = fase(consulta, 0.45, 0.6), bateu = eEsta && t.acerto;
    const suja = trocou ? t.escrita && !v.passos.some((x) => x.cena.tipo === "ram" && x.cena.gravar) : antes.suja || (eEsta && t.escrita && instala > 0.4 && !v.passos.some((x) => x.cena.tipo === "ram" && x.cena.gravar));
    const borda = compara > 0 && v.passo === iConsulta ? (bateu ? COR.cpu : COR.apagado) : (trocou || (bateu && compara > 0)) ? COR.cpu : undefined;
    b.ret(r, valida ? COR.interno : "#0f1a2d", borda, bateu || trocou ? 3 : 1.5);
    const f = Math.min(r.h * 0.3, 1.5), yTag = r.y + r.h / 2;
    b.texto(`via ${w}`, r.x + 0.5, yTag - f * 0.35, f, COR.texto2);
    b.texto(valida ? hex(tag, 1) : "vazia", r.x + 0.5, yTag + f * 0.85, f * 1.05, bateu || trocou ? COR.cpu : COR.texto, { cod: valida });
    if (!valida) return;
    if (!mostraLinha) {
      const ini = ((tag << deslocamento) | (t.conjunto << c.offsetBits)) >>> 0;
      b.texto(`${hex(ini, 4)} a ${hex(ini + n * 4 - 1, 4)}${suja ? ", alterada" : ""}`, r.x + LARGURA_TAG, yTag + 0.5, Math.min(1.5, r.h * 0.4), suja ? COR.parado : COR.texto2, { cod: true });
      return;
    }
    const chega = trocou ? fase(instala, 0.35, 0.85) : 1;
    t.linha.forEach((palavra, i) => {
      if (i / n > chega) return;
      const c2 = palavraNaVia(r, i, n), alvoAqui = i === qual;
      const nova = t.escrita && alvoAqui ? instala > 0.75 || v.passo > iInstala : true;
      const destaque = alvoAqui && (t.escrita ? nova && instala > 0 : trocou ? instala > 0.85 : consulta > 0.7);
      b.ret(c2, destaque ? (suja ? COR.parado : COR.cpu) : COR.borda);
      b.texto(hex(t.escrita && alvoAqui && !nova ? t.antes : palavra).slice(2), c2.x + c2.w / 2, c2.y + c2.h / 2 + 0.45, Math.min(1.45, c2.h * 0.7), destaque ? "#04101f" : COR.texto, { cod: true, meio: true });
    });
  });
}

function chipRam(b: Pincel, r: Ret, mem: Memorias, v: Viagem | null, tocadas: readonly number[], cor: string | null): void {
  const corViagem = v?.trecho.tipo === "dma" ? COR.dma : COR.cpu;
  moldura(b, r, "RAM", cor, "64 KB");
  if (!b.visivel(r)) return;
  const cena = v?.passos[v.passo].cena, foco = cena?.tipo === "ram" ? cena : null;
  const lado = (LADO_BLOCO - 3) / 16, px = lado * b.escala;
  for (let i = 0; i < 64; i++) {
    const q = bloco(r, i);
    if (!b.visivel(q)) continue;
    const doFoco = foco !== null && foco.addr >>> 10 === i, tocado = tocadas.includes(i);
    const uso = mem.uso[i] === "codigo" ? COR.codigo : mem.uso[i] === "dados" ? COR.dados : COR.interno;
    if (px < 3) { b.ret(q, tocado && cor ? cor : uso, doFoco ? corViagem : undefined, 2); continue; }
    b.ret(q, "#0f1a2d", doFoco ? corViagem : COR.borda, doFoco ? 2 : 1);
    b.texto(`bloco ${i}`, q.x + q.w / 2, q.y - 0.7, 2, COR.texto2, { meio: true });
    for (let k = 0; k < 256; k++) {
      const addr = i * 1024 + k * 4, c = palavraNaRam(r, addr);
      if (!b.visivel(c)) continue;
      const w = mem.ram32(addr);
      if (w !== 0 || px > 24) b.ret(c, w === 0 ? "#16253f" : COR.dados);
      if (px > 24) {
        b.texto(hex(w).slice(2), c.x + c.w / 2, c.y + c.h * 0.6, 0.36, w === 0 ? COR.apagado : COR.texto, { cod: true, meio: true });
        b.texto(hex(addr, 4), c.x + 0.08, c.y + 0.3, 0.16, COR.texto2, { cod: true });
      }
    }
  }
  if (!foco || !v) return;
  const acende = suave(fase(v.p, 0.6, 0.85));
  foco.palavras.forEach((w, k) => {
    const addr = foco.addr + k * 4, c = palavraNaRam(r, addr), chega = fase(acende, k / foco.palavras.length, 1);
    const antes = v.trecho.tipo === "dma" ? null : v.trecho.antes;
    const novo = !foco.gravar || chega > 0.5;
    b.ret(c, COR.dados, corViagem, 2);
    b.opaco(chega, () => { b.ret(c, corViagem); });
    b.texto(novo ? hex(w).slice(2) : antes === null ? "········" : hex(antes).slice(2), c.x + c.w / 2, c.y + c.h * 0.6, 0.36, chega > 0.5 ? "#04101f" : COR.texto, { cod: true, meio: true });
    b.texto(hex(addr, 4), c.x + 0.08, c.y + 0.3, 0.16, chega > 0.5 ? "#04101f" : COR.texto2, { cod: true });
  });
}

function chipDma(b: Pincel, r: Ret, e: Vivo, v: Viagem | null, cor: string | null): void {
  const t = v?.trecho.tipo === "dma" ? v.trecho : null;
  moldura(b, r, "DMA", t ? COR.dma : cor, t ? "copiando" : e.dma.estado);
  if (t) {
    b.texto(`${t.palavras.length * 4} bytes por rajada`, r.x + 16, r.y + 76, 24, COR.dma, { peso: 600 });
    campo(b, r, 0, "origem", hex(t.origem, 4));
    campo(b, r, 1, "destino", hex(t.destino, 4));
    campo(b, r, 2, "restam depois", `${t.restam} B`);
    if (v!.passo > v!.passos.findIndex((x) => x.cena.tipo === "ram")) t.palavras.slice(0, 4).forEach((w, i) => { b.texto(hex(w), r.x + 16 + (i % 2) * 165, r.y + 235 + Math.floor(i / 2) * 26, 16, COR.texto, { cod: true }); });
    return;
  }
  campo(b, r, 0, "origem", e.dma.origem);
  campo(b, r, 1, "destino", e.dma.destino);
  campo(b, r, 2, "restam", e.dma.restam);
  campo(b, r, 3, "ciclos de espera", e.dma.espera);
  b.ret({ x: r.x + 16, y: r.y + 226, w: r.w - 32, h: 10 }, COR.interno, undefined, 0, 5);
  if (e.dma.progresso > 0) b.ret({ x: r.x + 16, y: r.y + 226, w: (r.w - 32) * e.dma.progresso, h: 10 }, COR.dma, undefined, 0, 5);
}

function perifericos(b: Pincel, planta: Planta, e: Vivo, acesa: Peca | null): void {
  const { timer, console: serial, led, pic } = planta.pecas;
  const cor = (n: Peca) => (acesa === n ? COR.cpu : null);
  moldura(b, timer, "Timer", cor("timer"), e.timer.texto);
  b.ret({ x: timer.x + 16, y: timer.y + 76, w: timer.w - 32, h: 10 }, COR.interno, undefined, 0, 5);
  if (e.timer.progresso > 0) b.ret({ x: timer.x + 16, y: timer.y + 76, w: (timer.w - 32) * e.timer.progresso, h: 10 }, COR.cpu, undefined, 0, 5);
  moldura(b, serial, "Console", cor("console"), e.console.estado);
  b.ret({ x: serial.x + 16, y: serial.y + 50, w: serial.w - 32, h: 60 }, COR.fundo, undefined, 0, 6);
  b.texto(e.console.saida.replace(/\s+/g, " "), serial.x + 28, serial.y + 86, 16, COR.texto, { cod: true });
  moldura(b, led, "LED", cor("led"), e.led.texto);
  const { ctx } = b.t, x = b.x(led.x + led.w / 2), y = b.y(led.y + 86), raio = 26 * b.escala;
  if (b.visivel(led)) {
    if (e.led.aceso) b.opaco(0.18, () => { ctx.beginPath(); ctx.arc(x, y, raio * 1.6, 0, 7); ctx.fillStyle = COR.parado; ctx.fill(); });
    ctx.beginPath(); ctx.arc(x, y, raio, 0, 7);
    ctx.fillStyle = e.led.aceso ? COR.parado : COR.interno; ctx.fill();
    ctx.strokeStyle = COR.borda; ctx.lineWidth = 1.5; ctx.stroke();
  }
  moldura(b, pic, "Interrupções", cor("pic"));
  e.pic.linhas.forEach((l, i) => {
    const px = pic.x + 16 + i * 108;
    b.ret({ x: px, y: pic.y + 52, w: 98, h: 28 }, l.pendente ? COR.erro : COR.interno, undefined, 0, 6);
    b.texto(l.nome, px + 49, pic.y + 71, 15, l.pendente ? "#1d0805" : l.mascarada ? COR.apagado : COR.texto2, { meio: true });
  });
  b.texto(e.pic.texto, pic.x + 16, pic.y + 116, 15, COR.texto2);
}

function trilhas(b: Pincel, planta: Planta, separada: boolean): void {
  const pares: [Peca, Peca][] = [["cpu", "ram"], ["l1d", "ram"], ["dma", "ram"], ["cpu", "l1d"], ["timer", "ram"], ["console", "ram"], ["led", "ram"], ["pic", "ram"]];
  if (separada) pares.push(["l1i", "ram"], ["cpu", "l1i"]);
  const { ctx } = b.t;
  ctx.beginPath();
  const tracar = (x0: number, y0: number, x1: number, y1: number) => { ctx.moveTo(b.x(x0), b.y(y0)); ctx.lineTo(b.x(x1), b.y(y1)); };
  for (let bit = 0; bit < TRILHAS; bit++) {
    for (const [de, ate] of pares) {
      const pts = trilha(rota(planta, de, ate), bit);
      tracar(pts[0].x, pts[0].y, pts[1].x, pts[1].y); // só o ramal; o tronco vem abaixo
      if (ate === "ram" && de === "cpu") tracar(pts[2].x, pts[2].y, pts[3].x, pts[3].y);
    }
    const y = trilha(rota(planta, "cpu", "ram"), bit)[1].y;
    tracar(planta.bus.x, y, planta.bus.x + planta.bus.w, y);
  }
  ctx.strokeStyle = COR.cobre;
  ctx.lineWidth = Math.max(0.6, 0.9 * b.escala);
  ctx.stroke();
}

export function desenhar(t: Tela, planta: Planta, q: Quadro, e: Vivo, mem: Memorias, v: Viagem | null): void {
  const b = new Pincel(t, q), { ctx } = t, { pecas } = planta;
  ctx.fillStyle = COR.fundo;
  ctx.fillRect(0, 0, t.w, t.h);
  trilhas(b, planta, mem.separada);
  const cena = v?.passos[v.passo].cena ?? null, doDma = v?.trecho.tipo === "dma", corViagem = doDma ? COR.dma : COR.cpu;

  // Caminho já percorrido: no fim, a rota inteira do acesso fica acesa.
  if (v && cena?.tipo === "fim") {
    const feitas = new Set(v.passos.flatMap((x) => (x.cena.tipo === "pulso" ? [[x.cena.de, x.cena.ate].sort().join()] : [])));
    b.opaco(0.55 * suave(fase(v.p, 0.45, 0.9)), () => {
      for (const par of feitas) { const [de, ate] = par.split(",") as [Peca, Peca]; for (let bit = 0; bit < TRILHAS; bit++) b.linha(trilha(rota(planta, de, ate), bit), corViagem, Math.max(0.8, 0.9 * b.escala)); }
    });
  }
  const irq = !v && e.pic.sinal;
  b.linha(planta.irq, irq ? COR.erro : COR.cobre, Math.max(1, (irq ? 3 : 2) * b.escala));

  const dono = v ? (cena?.tipo === "espera" ? (doDma ? "cpu" : "dma") : null) : e.dono;
  b.texto(dono === "cpu" ? "Barramento com a CPU" : dono === "dma" ? "Barramento com o DMA" : "Barramento", planta.bus.x + 8, planta.bus.y - 8, 16, dono === "cpu" ? COR.cpu : dono === "dma" ? COR.dma : COR.texto2, { peso: 600 });

  // Durante a viagem, só acende quem participa.
  const participa = new Set<Peca>();
  if (v) {
    participa.add(doDma ? "dma" : "cpu");
    for (const x of v.passos) if (x.cena.tipo === "pulso") { participa.add(x.cena.de); participa.add(x.cena.ate); }
  }
  const atual = new Set<Peca>();
  if (cena?.tipo === "pulso") { atual.add(cena.de); atual.add(cena.ate); }
  else if (cena?.tipo === "ram") atual.add("ram");
  else if (cena?.tipo === "efeito") atual.add(cena.peca);
  else if (v && (cena?.tipo === "consulta" || cena?.tipo === "instala")) atual.add(pecaCache(v.trecho as AcessoCpu));
  const alfa = (n: Peca) => (v && !participa.has(n) ? 0.4 : 1);
  const acesa = (n: Peca) => (v ? (atual.has(n) ? corViagem : null)
    : e.trafego && (e.trafego.de === n || e.trafego.ate === n) ? (e.trafego.mestre === "dma" ? COR.dma : COR.cpu) : null);

  b.opaco(alfa("cpu"), () => { if (v && v.trecho.tipo !== "dma") cpuNaViagem(b, pecas.cpu, v, v.trecho, mem.l1d); else cpuAoVivo(b, pecas.cpu, e); });
  if (mem.separada) b.opaco(alfa("l1i"), () => { chipCache(b, pecas.l1i, "L1I", mem.l1i, mem, v, mem.l1i.sets > JANELA || v ? "" : `${e.i.acertos} acertos, ${e.i.faltas} faltas`, acesa("l1i")); });
  b.opaco(alfa("l1d"), () => { chipCache(b, pecas.l1d, mem.separada ? "L1D" : "L1", mem.l1d, mem, v, mem.l1d.sets > JANELA || v ? "" : `${e.d.acertos} acertos, ${e.d.faltas} faltas`, acesa("l1d")); });
  b.opaco(alfa("ram"), () => { chipRam(b, pecas.ram, mem, v, v ? [] : e.ram.tocadas, acesa("ram")); });
  b.opaco(alfa("dma"), () => { chipDma(b, pecas.dma, e, v, acesa("dma")); });
  const ePeriferico = (n: Peca) => (PERIFERICOS as readonly Peca[]).includes(n);
  b.opaco(v && ![...participa].some(ePeriferico) ? 0.4 : 1, () => { perifericos(b, planta, e, v ? [...atual].find(ePeriferico) ?? null : e.trafego?.ate ?? null); });
  if (cena?.tipo === "efeito" && v && v.trecho.tipo !== "dma") {
    const r = pecas[cena.peca];
    b.texto(`${v.trecho.escrita ? "recebe" : "responde"} ${hex(v.trecho.valor)}`, r.x + r.w - 16, r.y + r.h - 14, 18, COR.cpu, { cod: true, fim: true });
  }

  if (cena?.tipo === "pulso" && v) pulso(b, rota(planta, cena.de, cena.ate), cena.palavras, v.p, corViagem);
  if (cena?.tipo === "espera" && v) {
    // Quem ocupa passa; quem pediu fica parado na porta, em âmbar.
    const ocupante = doDma ? rota(planta, "ram", "l1d") : rota(planta, "ram", "dma");
    pulso(b, ocupante, v.ocupante, v.p, doDma ? COR.cpu : COR.dma);
    const de: Peca = v.trecho.tipo === "dma" ? "dma" : v.trecho.cache ? pecaCache(v.trecho) : "cpu", pts = rota(planta, de, "ram");
    const addr = v.trecho.tipo === "dma" ? v.trecho.origem : v.trecho.addr;
    for (let bit = 0; bit < TRILHAS; bit++) b.opaco((addr >>> bit) & 1 ? 1 : 0.3, () => { b.linha(recorte(trilha(pts, bit), 0, 34), COR.parado, Math.max(1, 1.2 * b.escala)); });
  }
  if (!v && e.trafego) pulso(b, rota(planta, e.trafego.de, e.trafego.ate), e.trafego.palavras, 0.1 + 0.8 * e.trafego.p, e.trafego.mestre === "dma" ? COR.dma : COR.cpu);
}

/** Texto alternativo do canvas. */
export function descricao(e: Vivo, v: Viagem | null): string {
  if (v) return `Animação do acesso, ${v.passos.length} passos, ${inteiro(custo(v.trecho))} ciclos. O texto de cada passo está abaixo.`;
  return `Placa do computador. CPU: ${e.cpu.estado}. Barramento: ${e.dono === "cpu" ? "com a CPU" : e.dono === "dma" ? "com o DMA" : "livre"}. DMA: ${e.dma.estado}.`;
}
