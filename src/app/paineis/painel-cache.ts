import { Component, computed, inject } from "@angular/core";
import { Simulador } from "../simulador";
import { GradeCache } from "./grade-cache";

@Component({
  selector: "rv-cache",
  imports: [GradeCache],
  template: `
    <header class="cabeca"><h2>Cache L1</h2></header>
    @for (c of caches(); track c) { <rv-grade-cache [cache]="c" /> }
    <ul>
      <li><i class="uso"></i>em uso; mais forte, mais recente</li>
      <li><i class="acerto"></i>acerto</li>
      <li><i class="falta"></i>falta</li>
      <li><i class="suja"></i>alterada, falta gravar na RAM</li>
    </ul>
  `,
  styles: `
    rv-grade-cache + rv-grade-cache { margin-top: 1.25rem; }
    ul { display: flex; flex-wrap: wrap; gap: .3rem 1.25rem; margin-top: 1rem; list-style: none; font-size: .9rem; color: var(--tinta-2); }
    i { display: inline-block; width: .85rem; height: .85rem; margin-right: .45rem; vertical-align: -.08rem; }
    .uso { background: var(--cache); } .acerto { border: 3px solid var(--acerto); } .falta { border: 3px solid var(--falta); }
    .suja { background: linear-gradient(var(--suja), var(--suja)) top right / 45% 45% no-repeat, var(--cache); }
  `,
})
export class PainelCache {
  private readonly maquina = inject(Simulador).maquina;
  protected readonly caches = computed(() => {
    const { icache, dcache } = this.maquina();
    return icache === dcache ? [dcache] : [icache, dcache];
  });
}
