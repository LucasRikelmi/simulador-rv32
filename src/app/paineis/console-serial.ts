import { Component, ElementRef, afterRenderEffect, inject, viewChild } from "@angular/core";
import { Simulador } from "../simulador";

@Component({
  selector: "rv-console",
  template: `
    <header class="cabeca"><h2>Console</h2><code>0x10000100</code></header>
    <pre #tela aria-label="Saída do console" tabindex="0">{{ saida() || "Nenhuma saída ainda." }}</pre>
    <form (submit)="enviar($event, campo)">
      <label class="so-leitor" for="tecla">Texto para enviar ao console</label>
      <input id="tecla" #campo autocomplete="off" maxlength="32" placeholder="Digite e pressione Enter">
      <button class="botao" [disabled]="terminou()">Enviar</button>
    </form>
    @if (!sim.item().interativo) {
      <p class="dica">Para ver o eco das teclas, escolha o programa “Console com eco”.</p>
    }
  `,
  styles: `
    pre { height: 9rem; overflow: auto; padding: .6rem .75rem; border-radius: 10px; background: var(--chao); font: .9rem/1.45 var(--codigo); white-space: pre-wrap; word-break: break-all; }
    form { display: flex; gap: .4rem; margin-top: .5rem; }
    input { flex: 1; min-width: 0; }
  `,
})
export class ConsoleSerial {
  protected readonly sim = inject(Simulador);
  protected readonly saida = this.sim.ver((m) => m.console.output);
  protected readonly terminou = this.sim.ver((m) => m.halted);
  private readonly tela = viewChild.required<ElementRef<HTMLElement>>("tela");

  constructor() {
    afterRenderEffect(() => {
      this.saida();
      const el = this.tela().nativeElement;
      el.scrollTop = el.scrollHeight;
    });
  }

  protected enviar(e: Event, campo: HTMLInputElement): void {
    e.preventDefault();
    if (!campo.value) return;
    this.sim.digitar(campo.value);
    campo.value = "";
  }
}
