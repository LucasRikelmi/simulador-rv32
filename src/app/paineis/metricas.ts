import { Component, inject } from "@angular/core";
import { decimal, inteiro } from "../formato";
import { Simulador } from "../simulador";

@Component({
  selector: "rv-metricas",
  template: `
    <header class="cabeca"><h2>Métricas</h2></header>
    <dl>
      @for (c of linhas(); track c.nome) {
        <div><dt>{{ c.nome }}</dt><dd>{{ c.valor }}</dd></div>
      }
    </dl>
  `,
  styles: `
    dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr)); gap: .1rem 3rem; }
    div { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; padding: .3rem 0; border-bottom: 1px solid var(--linha); }
    dd { font-size: 1.15rem; font-weight: 700; white-space: nowrap; font-variant-numeric: tabular-nums; }
    dt { font-size: .95rem; color: var(--tinta-2); }
  `,
})
export class Metricas {
  protected readonly linhas = inject(Simulador).verLento((m) => {
    const k = m.metrics(), rodou = k.instret > 0, irq = k.irqCount > 0;
    return [
      { nome: "Ciclos por instrução (CPI)", valor: rodou ? decimal(k.cpi) : "—" },
      { nome: "Acertos na cache L1", valor: rodou ? decimal(k.hitRate * 100, 1) + "%" : "—" },
      { nome: "Tempo médio de acesso (AMAT), em ciclos", valor: rodou ? decimal(k.amat) : "—" },
      { nome: "Faltas por mil instruções (MPKI)", valor: rodou ? decimal(k.mpki, 1) : "—" },
      { nome: "Latência média de interrupção, em ciclos", valor: irq ? decimal(k.irqLatencyAvg, 1) : "—" },
      { nome: "Variação da latência (jitter), em ciclos", valor: irq ? inteiro(k.irqJitter) : "—" },
      { nome: `Vazão do DMA enquanto ativo, a ${inteiro(m.cfg.clockHz / 1e6)} MHz`, valor: k.dmaBytes ? decimal(k.dmaThroughput / 1e6, 0) + " MB/s" : "—" },
      { nome: "Tempo com o barramento ocupado", valor: decimal((k.busCpu + k.busDma) * 100, 0) + "%" },
      { nome: "Ciclos esperando a memória", valor: inteiro(k.stallMem) },
      { nome: "Ciclos esperando o barramento", valor: inteiro(k.stallBus) },
    ];
  });
}
