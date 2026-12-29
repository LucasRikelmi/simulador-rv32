import { Component, ElementRef, afterRenderEffect, inject, viewChild } from "@angular/core";
import { OWNER } from "../../core/machine.ts";
import { Simulador } from "../simulador";
import { Tema } from "../tema";
import { largura, preparar } from "./tamanho";

const CICLOS = 240, ALTURA = 72;

@Component({
  selector: "rv-barramento",
  template: `
    <header class="cabeca"><h2>Barramento</h2><span>últimos {{ ciclos }} ciclos</span></header>
    <canvas #tela role="img" aria-label="Quem ocupou o barramento em cada um dos últimos ciclos"></canvas>
    <dl>
      @for (p of partes(); track p.nome) {
        <div><dt>{{ p.nome }}</dt><dd class="trilho" aria-hidden="true"><i [class]="p.classe" [style.width.%]="p.valor"></i></dd><dd>{{ p.valor.toFixed(0) }}%</dd></div>
      }
    </dl>
    <p class="dica">As porcentagens valem para a execução inteira.</p>
  `,
  styles: `
    header span { font-size: .9rem; color: var(--tinta-2); }
    canvas { width: 100%; border-radius: 10px; background: var(--chao); }
    dl { display: grid; gap: .5rem; margin-top: 1rem; }
    div { display: grid; grid-template-columns: 3.5rem 1fr 3rem; align-items: center; gap: .75rem; }
    dd:last-child { text-align: right; font-weight: 600; font-variant-numeric: tabular-nums; }
    .trilho { height: .85rem; overflow: hidden; border-radius: 6px; background: var(--lote); } i { display: block; height: 100%; }
    .cpu { background: var(--cpu); } .dma { background: var(--dma); } .livre { background: var(--borda); }
  `,
})
export class Barramento {
  private readonly sim = inject(Simulador);
  private readonly cores = inject(Tema).cores;
  private readonly tela = viewChild.required<ElementRef<HTMLCanvasElement>>("tela");
  private readonly largura = largura(this.tela);
  protected readonly ciclos = CICLOS;

  protected readonly partes = this.sim.ver((m) => {
    const total = Math.max(1, m.cycle);
    const cpu = (100 * m.bus.busy[OWNER.CPU]) / total, dma = (100 * m.bus.busy[OWNER.DMA]) / total;
    return [
      { nome: "CPU", classe: "cpu", valor: cpu },
      { nome: "DMA", classe: "dma", valor: dma },
      { nome: "Livre", classe: "livre", valor: Math.max(0, 100 - cpu - dma) },
    ];
  });

  constructor() {
    afterRenderEffect(() => {
      this.sim.quadro();
      const w = this.largura(), cor = this.cores(), m = this.sim.maquina();
      if (!w) return;
      const ctx = preparar(this.tela().nativeElement, w, ALTURA);
      if (!ctx) return;
      const passo = w / CICLOS;
      for (let k = 0; k < CICLOS; k++) {
        const ciclo = m.cycle - (CICLOS - 1 - k);
        if (ciclo < 1) continue;
        const dono = m.bus.history[ciclo & 4095];
        ctx.fillStyle = dono === OWNER.CPU ? cor.cpu : dono === OWNER.DMA ? cor.dma : cor.linha;
        const h = dono === OWNER.IDLE ? 4 : ALTURA;
        ctx.fillRect(k * passo, ALTURA - h, passo + 0.5, h);
      }
    });
  }
}
