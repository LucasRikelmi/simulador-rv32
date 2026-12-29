import { Component, inject } from "@angular/core";
import { Tema } from "./tema";
import type { Escolha } from "./tema";

const OPCOES: readonly { valor: Escolha; rotulo: string; desenho: string }[] = [
  { valor: "system", rotulo: "Tema do sistema", desenho: "M5 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 20h8M12 16v4" },
  { valor: "light", rotulo: "Tema claro", desenho: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" },
  { valor: "dark", rotulo: "Tema escuro", desenho: "M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" },
];

/** Fica no cabeçalho, fora de `rv-root`, mas na mesma aplicação: compartilha o serviço Tema com os canvas. */
@Component({
  selector: "rv-tema",
  template: `
    <fieldset>
      <legend class="so-leitor">Tema</legend>
      @for (o of opcoes; track o.valor) {
        <label [title]="o.rotulo">
          <input class="so-leitor" type="radio" name="tema" [value]="o.valor" [checked]="tema.escolha() === o.valor" (change)="tema.escolher(o.valor)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="o.desenho" /></svg>
          <span class="so-leitor">{{ o.rotulo }}</span>
        </label>
      }
    </fieldset>
  `,
  styles: `
    fieldset { display: flex; border: 0; }
    label { position: relative; display: grid; place-items: center; width: 2.25rem; height: 2.25rem; cursor: pointer; color: var(--tinta-2); border-bottom: 3px solid transparent; }
    label:has(:checked) { color: var(--tinta); border-bottom-color: var(--tinta); }
    label:has(:focus-visible) { outline: 3px solid var(--cpu-texto); outline-offset: 2px; }
    svg { width: 1.05rem; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  `,
})
export class SeletorTema {
  protected readonly tema = inject(Tema);
  protected readonly opcoes = OPCOES;
}
