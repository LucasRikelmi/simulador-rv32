import { Component, ElementRef, afterRenderEffect, inject, signal, viewChild } from "@angular/core";
import type { Component as Componente } from "../../core/machine.ts";
import { Simulador } from "../simulador";

const FILTROS: readonly { valor: Componente | "todos"; rotulo: string }[] = [
  { valor: "todos", rotulo: "Todos" }, { valor: "cpu", rotulo: "CPU" }, { valor: "bus", rotulo: "Barramento" },
  { valor: "dma", rotulo: "DMA" }, { valor: "pic", rotulo: "Interrupções" }, { valor: "console", rotulo: "Console" },
];

@Component({
  selector: "rv-eventos",
  template: `
    <header class="cabeca">
      <h2>Eventos</h2>
      <label><span class="so-leitor">Mostrar</span>
        <select (change)="escolher(campo.selectedIndex)" #campo>
          @for (f of filtros; track f.valor) { <option>{{ f.rotulo }}</option> }
        </select>
      </label>
    </header>
    <ol #lista tabindex="0" aria-label="Eventos" (scroll)="noFim = distancia() < 40">
      @for (e of eventos(); track e.seq) {
        <li [class]="e.kind"><span class="ciclo">{{ e.cycle }}</span><span>{{ e.msg }}</span></li>
      } @empty { <li><span></span><span>Nenhum evento.</span></li> }
    </ol>
  `,
  styles: `
    ol { height: 13.5rem; overflow: auto; padding: .4rem 0; list-style: none; border-radius: 10px; background: var(--chao); font: .78rem/1.5 var(--codigo); }
    li { display: grid; grid-template-columns: 3.75rem 1fr; gap: .75rem; padding: .05rem .75rem .05rem 0; }
    .ciclo { color: var(--tinta-2); text-align: right; }
    .irq { color: var(--cpu-texto); } .warn, .error { color: var(--irq-texto); }
  `,
})
export class Eventos {
  protected readonly filtros = FILTROS;
  private readonly filtro = signal<Componente | "todos">("todos");
  private readonly lista = viewChild.required<ElementRef<HTMLElement>>("lista");
  protected noFim = true; // só acompanha a rolagem se a pessoa não subiu para ler

  protected readonly eventos = inject(Simulador).verLento((m) => {
    const f = this.filtro();
    return (f === "todos" ? m.events : m.events.filter((e) => e.comp === f)).slice(-150);
  });

  constructor() {
    afterRenderEffect(() => {
      this.eventos();
      const el = this.lista().nativeElement;
      if (this.noFim) el.scrollTop = el.scrollHeight;
    });
  }

  protected escolher(i: number): void { this.noFim = true; this.filtro.set(FILTROS[i].valor); }
  protected distancia(): number {
    const el = this.lista().nativeElement;
    return el.scrollHeight - el.scrollTop - el.clientHeight;
  }
}
