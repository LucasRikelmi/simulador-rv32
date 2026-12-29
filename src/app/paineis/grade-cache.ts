import { Component, ElementRef, afterRenderEffect, computed, inject, input, signal, viewChild } from "@angular/core";
import type { Cache } from "../../core/cache.ts";
import { hex, inteiro } from "../formato";
import { Simulador } from "../simulador";
import { Tema } from "../tema";
import { largura, preparar } from "./tamanho";

const VAO = 2, VAO_GRUPO = 8;

export interface Grade { colunas: number; celula: number; altura: number; vias: number }

export function grade(conjuntos: number, vias: number, w: number): Grade {
  const colunas = Math.min(conjuntos, w < 520 ? 16 : 32);
  const grupos = Math.ceil(conjuntos / colunas);
  const celula = Math.min(28, Math.max(6, Math.floor((w - (colunas - 1) * VAO) / colunas)));
  return { colunas, celula, vias, altura: grupos * (vias * (celula + VAO) - VAO) + (grupos - 1) * VAO_GRUPO };
}
export function posicao(g: Grade, conjunto: number, via: number): [x: number, y: number] {
  const passo = g.celula + VAO, grupo = Math.floor(conjunto / g.colunas);
  return [(conjunto % g.colunas) * passo, grupo * (g.vias * passo - VAO + VAO_GRUPO) + via * passo];
}

/** Uma cache desenhada em canvas: cada célula é uma linha (conjunto × via). Até 2048 células por
    quadro, o que em elementos do DOM pesaria muito mais. */
@Component({
  selector: "rv-grade-cache",
  template: `
    <h3>{{ cache().name }} <span>{{ cache().sets }} {{ cache().sets === 1 ? "conjunto" : "conjuntos" }}, {{ cache().assoc }} {{ cache().assoc === 1 ? "via" : "vias" }}, linhas de {{ cache().lineBytes }} B</span></h3>
    <canvas #tela role="img" [attr.aria-label]="descricao()" (pointermove)="apontar($event)" (pointerdown)="apontar($event)" (pointerleave)="alvo.set(null)"></canvas>
    @if (dica(); as d) { <p class="balao" [style.left.px]="d.x" [style.top.px]="d.y">{{ d.texto }}</p> }
  `,
  styles: `
    :host { display: block; }
    h3 { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .1rem 1rem; margin-bottom: .5rem; font-size: 1.05rem; }
    h3 span { font-weight: 400; font-size: .9rem; font-stretch: 100%; letter-spacing: 0; color: var(--tinta-2); }
    canvas { width: 100%; cursor: crosshair; }
    .balao { position: fixed; z-index: 40; max-width: 15rem; padding: .45rem .65rem; pointer-events: none; background: var(--tinta); color: var(--chao); font-size: .85rem; line-height: 1.4; white-space: pre-line; }
  `,
})
export class GradeCache {
  readonly cache = input.required<Cache>();

  private readonly sim = inject(Simulador);
  private readonly cores = inject(Tema).cores;
  private readonly tela = viewChild.required<ElementRef<HTMLCanvasElement>>("tela");
  private readonly largura = largura(this.tela);
  private readonly grade = computed(() => grade(this.cache().sets, this.cache().assoc, this.largura()));
  protected readonly alvo = signal<{ conjunto: number; via: number; x: number; y: number } | null>(null);

  protected readonly descricao = this.sim.verLento(() => {
    const c = this.cache();
    return `${c.name}: ${inteiro(c.hits)} acertos e ${inteiro(c.misses)} faltas`;
  });

  protected readonly dica = computed(() => {
    this.sim.quadro();
    const a = this.alvo();
    if (!a) return null;
    const c = this.cache(), i = a.conjunto * c.assoc + a.via;
    const inicio = ((c.tag[i] << (c.offsetBits + c.indexBits)) | (a.conjunto << c.offsetBits)) >>> 0;
    const estado = c.valid[i]
      ? `${hex(inicio, 4)} a ${hex(inicio + c.lineBytes - 1, 4)}\nusada no ciclo ${inteiro(c.touched[i])}${c.dirty[i] ? "\nalterada, falta gravar na RAM" : ""}`
      : "vazia";
    return { x: Math.min(innerWidth - 250, a.x + 14), y: a.y + 14, texto: `Conjunto ${a.conjunto}, via ${a.via}\n${estado}` };
  });

  constructor() {
    // Roda depois da renderização e só quando um signal lido aqui muda: no máximo uma vez por quadro.
    afterRenderEffect(() => {
      this.sim.quadro();
      if (this.largura()) this.desenhar(this.tela().nativeElement);
    });
  }

  private desenhar(canvas: HTMLCanvasElement): void {
    const c = this.cache(), g = this.grade(), cor = this.cores(), agora = this.sim.maquina().cycle;
    const ctx = preparar(canvas, this.largura(), g.altura);
    if (!ctx) return;
    for (let s = 0; s < c.sets; s++) for (let w = 0; w < c.assoc; w++) {
      const i = s * c.assoc + w, [x, y] = posicao(g, s, w);
      ctx.fillStyle = cor.lote;
      ctx.fillRect(x, y, g.celula, g.celula);
      if (!c.valid[i]) continue;
      ctx.globalAlpha = 0.3 + 0.7 * Math.exp(-(agora - c.touched[i]) / 150);
      ctx.fillStyle = cor.cache;
      ctx.fillRect(x, y, g.celula, g.celula);
      ctx.globalAlpha = 1;
      if (c.dirty[i]) { ctx.fillStyle = cor.suja; const l = g.celula * 0.4; ctx.fillRect(x + g.celula - l, y, l, l); }
    }
    const u = c.last;
    if (u && u.way >= 0 && agora - u.now <= 3) {
      const [x, y] = posicao(g, u.set, u.way);
      ctx.strokeStyle = u.hit ? cor.acerto : cor.falta;
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 1.5, y + 1.5, g.celula - 3, g.celula - 3);
    }
  }

  protected apontar(e: PointerEvent): void {
    const g = this.grade(), c = this.cache(), passo = g.celula + VAO;
    const coluna = Math.floor(e.offsetX / passo);
    const alturaGrupo = g.vias * passo - VAO + VAO_GRUPO;
    const grupo = Math.floor(e.offsetY / alturaGrupo), via = Math.floor((e.offsetY - grupo * alturaGrupo) / passo);
    const conjunto = grupo * g.colunas + coluna;
    const dentro = coluna >= 0 && coluna < g.colunas && via >= 0 && via < g.vias && conjunto >= 0 && conjunto < c.sets;
    this.alvo.set(dentro ? { conjunto, via, x: e.clientX, y: e.clientY } : null);
  }
}
