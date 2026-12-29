import { Component, input } from "@angular/core";
import type { LinhaDoTempo } from "./linha-do-tempo";

const RITMOS = [0.5, 1, 2] as const;

/** Botões e régua de uma animação. Serve à placa e ao passeio. */
@Component({
  selector: "rv-transporte",
  host: { role: "group", "aria-label": "Controles da animação" },
  template: `
    @let l = linha();
    <button type="button" class="botao quadrado" (click)="l.irPara(l.indice() - 1)" [disabled]="l.indice() === 0" aria-label="Passo anterior">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 5L9 12l10 7zM5 5h2.5v14H5z" /></svg>
    </button>
    @if (!l.semMovimento) {
      <button type="button" class="botao quadrado" (click)="l.alternar()" [attr.aria-label]="l.tocando() ? 'Pausar animação' : l.acabou() ? 'Rever animação' : 'Continuar animação'">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="l.tocando() ? 'M7 4h4v16H7zM14 4h4v16h-4z' : 'M7 4l13 8-13 8z'" /></svg>
      </button>
    }
    <button type="button" class="botao quadrado" (click)="l.irPara(l.indice() + 1)" [disabled]="l.indice() === l.duracoes().length - 1" aria-label="Próximo passo">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l10 7-10 7zM16.5 5H19v14h-2.5z" /></svg>
    </button>
    <input type="range" min="0" [max]="l.total()" step="0.05" [value]="l.tempo()" (input)="l.arrastar(regua.valueAsNumber)" #regua
           aria-label="Posição na animação" [attr.aria-valuetext]="'Passo ' + (l.indice() + 1) + ' de ' + l.duracoes().length">
    @if (!l.semMovimento) {
      <label><span class="so-leitor">Velocidade da animação</span>
        <select (change)="l.ritmo.set(+ritmo.value)" #ritmo>
          @for (r of ritmos; track r) { <option [value]="r" [selected]="r === l.ritmo()">{{ r === 0.5 ? "0,5" : r }}×</option> }
        </select>
      </label>
    }
  `,
  styles: `
    :host { display: flex; flex: 1 1 18rem; flex-wrap: wrap; align-items: center; gap: .5rem; }
    input { flex: 1; min-width: 8rem; accent-color: var(--cpu); }
    .quadrado { width: 2.5rem; padding-inline: 0; }
    svg { width: 1rem; height: 1rem; fill: currentColor; }
  `,
})
export class Transporte {
  readonly linha = input.required<LinhaDoTempo>();
  protected readonly ritmos = RITMOS;
}
