import { Component, DestroyRef, ElementRef, afterNextRender, inject, viewChild } from "@angular/core";
import { Simulador } from "./simulador";
import { Controles } from "./controles";
import { Placa } from "./placa/placa";
import { Viagem } from "./placa/viagem";
import { PainelPrograma } from "./painel-programa/painel-programa";
import { Registradores } from "./paineis/registradores";
import { Metricas } from "./paineis/metricas";
import { PainelCache } from "./paineis/painel-cache";
import { Barramento } from "./paineis/barramento";
import { ConsoleSerial } from "./paineis/console-serial";
import { Memoria } from "./paineis/memoria";
import { Eventos } from "./paineis/eventos";
import { Configuracao } from "./paineis/configuracao";
import { Experimentos } from "./paineis/experimentos";

@Component({
  selector: "rv-root",
  imports: [
    Controles, Placa, PainelPrograma, Registradores, Metricas, PainelCache,
    Barramento, ConsoleSerial, Memoria, Eventos, Configuracao, Experimentos,
  ],
  host: { "(document:keydown)": "atalho($event)" },
  template: `
    <rv-controles />
    <p class="resumo">{{ sim.item().resumo }}</p>
    <rv-placa #placa />
    <div class="paineis">
      <rv-programa class="painel" />
      <rv-registradores class="painel" />
      <rv-metricas class="painel" />
      <rv-cache class="painel" />
      <rv-barramento class="painel" />
      <rv-console class="painel" />
      <rv-memoria class="painel" />
      <rv-eventos class="painel" />
      <rv-configuracao class="painel" />
      @defer (on viewport; prefetch on idle) {
        <rv-experimentos class="painel" />
      } @placeholder {
        <div class="painel espera">Experimentos</div>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .resumo { max-width: 78ch; min-height: 3em; margin: .75rem 0 1rem; color: var(--tinta-2); }
    .paineis { display: grid; gap: .75rem; margin-top: .75rem; grid-template-columns: repeat(12, minmax(0, 1fr)); }
    rv-programa, rv-cache { grid-column: span 7; }
    rv-registradores, rv-barramento { grid-column: span 5; }
    rv-metricas { grid-column: 1 / -1; }
    rv-console, rv-memoria, rv-eventos { grid-column: span 4; }
    rv-configuracao, rv-experimentos, .espera { grid-column: span 6; }
    .espera { min-height: 24rem; }
    @media (max-width: 68em) {
      rv-programa, rv-registradores, rv-cache, rv-barramento, rv-eventos, rv-configuracao, rv-experimentos, .espera { grid-column: 1 / -1; }
      rv-console, rv-memoria { grid-column: span 6; }
    }
    @media (max-width: 46em) { .paineis > * { grid-column: 1 / -1; } }
  `,
})
export class App {
  protected readonly sim = inject(Simulador);
  private readonly viagem = inject(Viagem);
  private readonly placa = viewChild.required("placa", { read: ElementRef<HTMLElement> });

  constructor() {
    const destruir = inject(DestroyRef);
    // Segue o primeiro acesso quando a placa aparece, menos para quem pediu menos movimento.
    afterNextRender(() => {
      if (typeof IntersectionObserver === "undefined" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const io = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        if (this.sim.maquina().cycle === 0) this.viagem.proximo();
      }, { threshold: 0.3 });
      io.observe(this.placa().nativeElement);
      destruir.onDestroy(() => io.disconnect());
    });
  }

  protected atalho(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Em campos a tecla é texto; em botões e links, Espaço já tem função.
    const alvo = e.target instanceof Element ? e.target : null;
    if (alvo?.closest("input, textarea, select")) return;
    if (e.key === " " && alvo?.closest("button, a, [tabindex]")) return;
    switch (e.key.toLowerCase()) {
      case " ": this.sim.alternar(); break;
      case ".": this.sim.passoCiclo(); break;
      case "n": this.sim.passoInstrucao(); break;
      case "v": this.viagem.proximo(); break;
      case "r": this.sim.reiniciar(); break;
      default: return;
    }
    e.preventDefault();
  }
}
