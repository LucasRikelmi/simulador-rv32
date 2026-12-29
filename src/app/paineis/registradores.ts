import { Component, inject, linkedSignal, signal } from "@angular/core";
import { REG_NAMES } from "../../core/assembler.ts";
import type { Machine } from "../../core/machine.ts";
import { hex } from "../formato";
import { Simulador } from "../simulador";

interface Registrador { nome: string; apelido: string; valor: number; mudou: boolean }

@Component({
  selector: "rv-registradores",
  template: `
    <header class="cabeca">
      <h2>Registradores</h2>
      <button type="button" class="botao" [attr.aria-pressed]="!emHex()" (click)="emHex.set(!emHex())">Ver em decimal</button>
    </header>
    <dl>
      @for (r of registradores(); track r.nome) {
        <div [class.mudou]="r.mudou">
          <dt>{{ r.nome }} <small>{{ r.apelido }}</small></dt>
          <dd [class.zero]="r.valor === 0">{{ emHex() ? hex(r.valor) : r.valor }}</dd>
        </div>
      }
    </dl>
    <p class="dica">Em destaque, o que mudou no último avanço.</p>
  `,
  styles: `
    dl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1px 1rem; font: .8rem/1.6 var(--codigo); }
    div { display: flex; justify-content: space-between; gap: .5rem; padding: .05rem .4rem; border-radius: 4px; transition: background-color .6s, color .6s; }
    dt { white-space: nowrap; } small { color: var(--tinta-2); font-size: 1em; }
    dd { font-variant-numeric: tabular-nums; }
    dd.zero { color: var(--tinta-2); }
    .mudou { background: var(--selecao); color: var(--selecao-texto); transition: none; }
    .mudou small, .mudou dd { color: inherit; }
  `,
})
export class Registradores {
  private readonly sim = inject(Simulador);
  protected readonly hex = hex;
  protected readonly emHex = signal(true);

  // linkedSignal dá acesso ao valor anterior: é assim que se sabe o que mudou desde o último
  // quadro, sem guardar cópia dos registradores no serviço.
  protected readonly registradores = linkedSignal<{ m: Machine; quadro: number }, Registrador[]>({
    source: () => ({ m: this.sim.maquina(), quadro: this.sim.quadro() }),
    computation: ({ m }, antes) => {
      const comparar = antes?.source.m === m ? antes.value : null; // máquina nova não conta como mudança
      const { x, pc, mepc } = m.cpu;
      const linhas = Array.from(x, (valor, i) => ({ nome: `x${i}`, apelido: REG_NAMES[i], valor }));
      linhas.push({ nome: "pc", apelido: "", valor: pc }, { nome: "mepc", apelido: "", valor: mepc });
      return linhas.map((l, i) => ({ ...l, mudou: l.nome !== "pc" && !!comparar && comparar[i].valor !== l.valor }));
    },
  });
}
