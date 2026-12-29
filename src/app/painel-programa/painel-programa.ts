import { Component, ElementRef, afterRenderEffect, effect, inject, signal, viewChild } from "@angular/core";
import { CPU_STATE } from "../../core/machine.ts";
import { hex } from "../formato";
import { Simulador } from "../simulador";

@Component({
  selector: "rv-programa",
  templateUrl: "./painel-programa.html",
  styleUrl: "./painel-programa.css",
})
export class PainelPrograma {
  protected readonly sim = inject(Simulador);
  protected readonly hex = hex;
  protected readonly aba = signal<"listagem" | "editor">("listagem");

  /** Endereço destacado: em FETCH e WFI, a próxima instrução; no resto, a que está em execução. */
  protected readonly atual = this.sim.ver(({ cpu }) =>
    cpu.state === CPU_STATE.FETCH || cpu.state === CPU_STATE.WFI ? cpu.pc : cpu.irPc);

  private readonly rolagem = viewChild<ElementRef<HTMLElement>>("rolagem");
  private readonly editor = viewChild<ElementRef<HTMLTextAreaElement>>("editor");

  constructor() {
    // Depois que o Angular atualiza a linha destacada, traz a linha para a área visível.
    afterRenderEffect(() => {
      const area = this.rolagem()?.nativeElement;
      const linha = area?.querySelector<HTMLElement>(`tr[data-addr="${this.atual()}"]`);
      if (!area || !linha) return;
      const topo = linha.offsetTop, margem = 30;
      if (topo < area.scrollTop + margem || topo > area.scrollTop + area.clientHeight - margem) {
        area.scrollTop = topo - area.clientHeight / 2;
      }
    });
    // Erro de montagem, venha de onde vier: abre o editor e, quando ele existir na tela, marca a linha.
    // São dois efeitos porque o segundo depende do editor: juntos, voltar à listagem reabriria o editor.
    effect(() => { if (!this.sim.montagem().ok) this.aba.set("editor"); });
    afterRenderEffect(() => {
      const { linha } = this.sim.montagem();
      const campo = this.editor()?.nativeElement;
      if (!campo || linha === null) return;
      const linhas = campo.value.split("\n");
      const inicio = linhas.slice(0, linha - 1).reduce((s, l) => s + l.length + 1, 0);
      campo.focus();
      campo.setSelectionRange(inicio, inicio + (linhas[linha - 1] ?? "").length);
    });
  }

  protected montar(): void { if (this.sim.montarEditor()) this.aba.set("listagem"); }

  protected tecla(e: KeyboardEvent): void {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this.montar(); }
  }

  protected trocarAba(e: KeyboardEvent): void {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    this.aba.update((a) => (a === "editor" ? "listagem" : "editor"));
    const abas = (e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>("[role=tab]");
    abas[this.aba() === "editor" ? 1 : 0].focus();
  }
}
