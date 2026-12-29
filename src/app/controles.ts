import { Component, computed, inject } from "@angular/core";
import { CATALOGO, VELOCIDADES } from "./catalogo";
import { inteiro } from "./formato";
import { Simulador } from "./simulador";

@Component({
  selector: "rv-controles",
  host: { role: "toolbar", "aria-label": "Controles da simulação" },
  template: `
    <label>
      <span class="so-leitor">Programa</span>
      <select (change)="sim.escolher(programa.value)" #programa>
        @for (c of catalogo; track c.chave) {
          <option [value]="c.chave" [selected]="c.chave === sim.item().chave">{{ c.rotulo }}</option>
        }
      </select>
    </label>

    <div class="botoes">
      <button type="button" class="botao principal" (click)="sim.alternar()" [disabled]="terminou()" title="Executar ou pausar (Espaço)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="sim.executando() ? 'M7 4h4v16H7zM14 4h4v16h-4z' : 'M7 4l13 8-13 8z'" /></svg>
        {{ sim.executando() ? "Pausar" : "Executar" }}
      </button>
      <button type="button" class="botao" (click)="sim.passoCiclo()" [disabled]="terminou()" title="Avançar um ciclo (.)">+1 ciclo</button>
      <button type="button" class="botao" (click)="sim.passoInstrucao()" [disabled]="terminou()" title="Avançar uma instrução (N)">+1 instrução</button>
      <button type="button" class="botao" (click)="sim.ateOFim()" [disabled]="terminou()">Até o fim</button>
      <button type="button" class="botao" (click)="sim.reiniciar()" title="Reiniciar (R)">Reiniciar</button>
    </div>

    <label class="velocidade">
      <span>Velocidade</span>
      <input type="range" min="0" [max]="velocidades.length - 1" step="1" [value]="sim.velocidade()"
             (input)="sim.velocidade.set(regua.valueAsNumber)" [attr.aria-valuetext]="ritmo()" #regua>
      <output>{{ ritmo() }}</output>
    </label>

    <p class="situacao" [class]="sim.situacao().tipo">
      <span role="status">{{ sim.situacao().texto }}</span>
      <span class="ciclo">ciclo <b>{{ ciclo() }}</b></span>
    </p>
  `,
  styles: `
    :host { position: sticky; top: 0; z-index: 30; display: flex; flex-wrap: wrap; align-items: center; gap: .6rem 1.25rem;
      padding: .75rem 0; background: var(--chao); border-bottom: 2px solid var(--tinta); }
    select { min-width: 14rem; max-width: 100%; }
    .botoes { display: flex; flex-wrap: wrap; gap: .35rem; }
    .principal { min-width: 7.25rem; }
    .principal svg { width: .9rem; height: .9rem; fill: currentColor; }
    .velocidade { display: inline-flex; align-items: center; gap: .5rem; font-size: .9rem; color: var(--tinta-2); }
    .velocidade input { width: 7rem; accent-color: var(--cpu); }
    output { min-width: 6.5rem; color: var(--tinta); font-variant-numeric: tabular-nums; }
    .situacao { display: flex; align-items: baseline; gap: 1rem; margin-left: auto; font-weight: 600; }
    .situacao.erro { color: var(--irq-texto); }
    .situacao.rodando, .situacao.fim { color: var(--cpu-texto); }
    .ciclo { color: var(--tinta-2); font-weight: 400; }
    .ciclo b { display: inline-block; min-width: 4ch; color: var(--tinta); font-size: 1.35rem; font-variant-numeric: tabular-nums; }
    @media (max-width: 46em) { :host { position: static; } .situacao { margin-left: 0; } }
  `,
})
export class Controles {
  protected readonly sim = inject(Simulador);
  protected readonly catalogo = CATALOGO;
  protected readonly velocidades = VELOCIDADES;
  protected readonly ciclo = this.sim.ver((m) => inteiro(m.cycle));
  protected readonly terminou = this.sim.ver((m) => m.halted);
  protected readonly ritmo = computed(() => {
    const v = VELOCIDADES[this.sim.velocidade()];
    return v === Infinity ? "máxima" : `${inteiro(v)} ciclos/s`;
  });
}
