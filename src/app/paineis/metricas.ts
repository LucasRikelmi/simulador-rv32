import { Component, inject } from "@angular/core";
import { decimal, inteiro } from "../formato";
import { Simulador } from "../simulador";

@Component({
  selector: "rv-metricas",
  template: `
    <h2 class="so-leitor">Métricas</h2>
    <dl>
      @for (c of cartoes(); track c.nome) {
        <div><dd>{{ c.valor }}</dd><dt>{{ c.nome }}</dt></div>
      }
    </dl>
  `,
  styles: `
    dl { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 1.1rem 1.5rem; }
    @media (max-width: 68em) { dl { grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr)); } }
    div { display: flex; flex-direction: column; }
    dd { font-size: 1.6rem; font-weight: 700; line-height: 1.15; font-stretch: 88%; font-variant-numeric: tabular-nums; }
    dt { font-size: .85rem; line-height: 1.35; color: var(--tinta-2); }
  `,
})
export class Metricas {
  protected readonly cartoes = inject(Simulador).verLento((m) => {
    const k = m.metrics(), rodou = k.instret > 0, irq = k.irqCount > 0;
    return [
      { nome: "ciclos por instrução (CPI)", valor: rodou ? decimal(k.cpi) : "—" },
      { nome: "acertos na cache L1", valor: rodou ? decimal(k.hitRate * 100, 1) + "%" : "—" },
      { nome: "tempo médio de acesso (AMAT), em ciclos", valor: rodou ? decimal(k.amat) : "—" },
      { nome: "faltas por mil instruções (MPKI)", valor: rodou ? decimal(k.mpki, 1) : "—" },
      { nome: "latência média de interrupção, em ciclos", valor: irq ? decimal(k.irqLatencyAvg, 1) : "—" },
      { nome: "variação da latência (jitter), em ciclos", valor: irq ? inteiro(k.irqJitter) : "—" },
      { nome: `vazão do DMA enquanto ativo, a ${inteiro(m.cfg.clockHz / 1e6)} MHz`, valor: k.dmaBytes ? decimal(k.dmaThroughput / 1e6, 0) + " MB/s" : "—" },
      { nome: "do tempo com o barramento ocupado", valor: decimal((k.busCpu + k.busDma) * 100, 0) + "%" },
      { nome: "ciclos esperando a memória", valor: inteiro(k.stallMem) },
      { nome: "ciclos esperando o barramento", valor: inteiro(k.stallBus) },
    ];
  });
}
