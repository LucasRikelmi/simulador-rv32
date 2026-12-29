import { Component, computed, inject, signal } from "@angular/core";
import { assemble } from "../../core/assembler.ts";
import { Machine } from "../../core/machine.ts";
import type { MachineConfig } from "../../core/machine.ts";
import { PROGRAMS } from "../../core/programs.ts";
import { decimal, inteiro } from "../formato";
import { Simulador } from "../simulador";

const LIMITE = 5_000_000;

function medir(fonte: string, cfg: MachineConfig) {
  const m = new Machine(cfg);
  m.load(assemble(fonte));
  const terminou = m.run(LIMITE);
  const { hits, misses } = m.dcache;
  return { ciclos: m.cycle, acerto: (100 * hits) / Math.max(1, hits + misses), terminou };
}

/** Copiar `bytes` com a CPU e com o DMA, na configuração dada. */
export function compararCopia(bytes: number, cfg: MachineConfig) {
  const cpu = medir(PROGRAMS.cpucopy.source(bytes), cfg), dma = medir(PROGRAMS.dma.source(bytes), cfg);
  return { cpu: cpu.ciclos, dma: dma.ciclos, razao: cpu.ciclos / dma.ciclos, terminou: cpu.terminou && dma.terminou };
}
/** Somar o mesmo vetor em ordem e aos saltos de 64 bytes. */
export function compararPasso(cfg: MachineConfig) {
  const ordem = medir(PROGRAMS.stride.source(4), cfg), saltos = medir(PROGRAMS.stride.source(64), cfg);
  return { ordem, saltos, terminou: ordem.terminou && saltos.terminou };
}

@Component({
  selector: "rv-experimentos",
  template: `
    <header class="cabeca"><h2>Experimentos</h2></header>
    <p>Cada resultado roda o programa inteiro com a configuração aplicada ao lado.</p>

    @let c = copia();
    <section>
      <h3><label>Copiar
        <select (change)="bytes.set(+campo.value)" #campo>
          @for (t of tamanhos; track t) { <option [value]="t" [selected]="t === bytes()">{{ t }}</option> }
        </select> bytes</label></h3>
      @if (c.terminou) {
        <dl>
          <div><dt>CPU</dt><dd class="trilho" aria-hidden="true"><i class="cpu" [style.width.%]="100 * c.cpu / maior(c.cpu, c.dma)"></i></dd><dd>{{ inteiro(c.cpu) }} ciclos</dd></div>
          <div><dt>DMA</dt><dd class="trilho" aria-hidden="true"><i class="dma" [style.width.%]="100 * c.dma / maior(c.cpu, c.dma)"></i></dd><dd>{{ inteiro(c.dma) }} ciclos</dd></div>
        </dl>
        <p>
          @if (c.razao >= 1) { Com o DMA, <strong>{{ decimal(c.razao, 1) }} vezes</strong> mais rápido. }
          @else { Aqui a CPU ganha: programar o DMA e atender a interrupção custa mais que a cópia. }
        </p>
      } @else { <p>Não terminou em 5 milhões de ciclos com esta configuração.</p> }
    </section>

    @let p = passo();
    <section>
      <h3>Somar 512 números, em ordem ou aos saltos</h3>
      @if (p.terminou) {
        <dl>
          <div><dt>Em ordem</dt><dd class="trilho" aria-hidden="true"><i class="cpu" [style.width.%]="100 * p.ordem.ciclos / maior(p.ordem.ciclos, p.saltos.ciclos)"></i></dd><dd>{{ inteiro(p.ordem.ciclos) }} ciclos</dd></div>
          <div><dt>Saltos de 64 B</dt><dd class="trilho" aria-hidden="true"><i class="cpu" [style.width.%]="100 * p.saltos.ciclos / maior(p.ordem.ciclos, p.saltos.ciclos)"></i></dd><dd>{{ inteiro(p.saltos.ciclos) }} ciclos</dd></div>
        </dl>
        <p>A conta é a mesma. Os acertos na cache de dados vão de {{ decimal(p.ordem.acerto, 0) }}% em ordem para {{ decimal(p.saltos.acerto, 0) }}% aos saltos.</p>
      } @else { <p>Não terminou em 5 milhões de ciclos com esta configuração.</p> }
    </section>
  `,
  styles: `
    p { max-width: 60ch; color: var(--tinta-2); }
    section { margin-top: 1.4rem; } h3 { font-size: 1.1rem; margin-bottom: .75rem; } h3 select { margin: 0 .2rem; padding: .2rem .4rem; font-weight: 600; }
    dl { display: grid; gap: .5rem; margin-bottom: .75rem; }
    dl div { display: grid; grid-template-columns: 8rem 1fr 7.5rem; align-items: center; gap: .75rem; }
    dd:last-child { text-align: right; font-weight: 600; font-variant-numeric: tabular-nums; }
    .trilho { height: 1.35rem; overflow: hidden; border-radius: 6px; background: var(--lote); } i { display: block; height: 100%; transition: width .4s; }
    .cpu { background: var(--cpu); } .dma { background: var(--dma); }
    strong { color: var(--tinta); font-size: 1.5rem; font-weight: 750; font-stretch: 84%; }
  `,
})
export class Experimentos {
  private readonly config = inject(Simulador).config;
  protected readonly tamanhos = [16, 64, 256, 1024];
  protected readonly bytes = signal(64);
  // computed: refaz a medição sozinho quando o tamanho ou a configuração mudam, e só então.
  protected readonly copia = computed(() => compararCopia(this.bytes(), this.config()));
  protected readonly passo = computed(() => compararPasso(this.config()));
  protected readonly maior = Math.max;
  protected readonly inteiro = inteiro;
  protected readonly decimal = decimal;
}
