import { Component, ElementRef, afterNextRender, afterRenderEffect, computed, inject, signal, viewChild } from "@angular/core";
import type { Trecho } from "../../core/rastro.ts";
import { inteiro } from "../formato";
import { largura, preparar } from "../paineis/tamanho";
import { Simulador } from "../simulador";
import { camera, descricao, desenhar } from "./desenho";
import { DEITADA, EM_PE } from "./planta";
import { ciclos, custo, rotulo } from "./roteiro";
import { FILTROS, RITMOS, Viagem } from "./viagem";
import type { Filtro } from "./viagem";
import { faixa, vista } from "./vista";

@Component({
  selector: "rv-placa",
  templateUrl: "./placa.html",
  styleUrl: "./placa.css",
})
export class Placa {
  private readonly sim = inject(Simulador);
  protected readonly viagem = inject(Viagem);
  protected readonly filtros = FILTROS;
  protected readonly ritmos = RITMOS;
  protected readonly semMovimento = this.viagem.semMovimento;

  private readonly tela = viewChild.required<ElementRef<HTMLCanvasElement>>("tela");
  private readonly largura = largura(this.tela);
  private readonly fontes = signal(0); // o canvas não se redesenha sozinho quando a fonte chega
  private readonly vivo = this.sim.ver(vista);

  // Que blocos da RAM têm código ou dados. Varre 64 KB, então anda no ritmo lento.
  private readonly uso = this.sim.verLento((m) => {
    const codigo = new Set(this.sim.programa().listing.filter((l) => !l.text.startsWith(".word")).map((l) => faixa(l.addr)));
    return Array.from({ length: 64 }, (_, i) => {
      if (codigo.has(i)) return "codigo";
      for (let a = i * 1024; a < (i + 1) * 1024; a += 4) if (m.ram32(a) !== 0) return "dados";
      return "";
    });
  });

  protected readonly alternativa = this.sim.verLento((m) => descricao(vista(m), this.viagem.estado()));
  protected readonly titulo = computed(() => this.viagem.atual()?.titulo ?? (this.viagem.nadaAchado() ? "Nenhum acesso desse tipo até o fim" : "Siga um endereço pela placa"));
  protected readonly texto = computed(() => this.viagem.atual()?.texto
    ?? (this.viagem.nadaAchado() ? "Escolha outro tipo de acesso ou outro programa. Se procurar de novo, o programa recomeça."
      : "O simulador avança até o próximo acesso à memória, para a máquina e refaz o caminho com os bits, os valores e os ciclos daquele acesso."));
  protected readonly gasto = computed(() => {
    const t = this.viagem.trecho();
    if (!t) return null;
    const total = custo(t);
    return { ciclo: inteiro(this.viagem.ciclo()), pago: Math.min(total, this.viagem.ciclo() - t.inicio + 1), total: ciclos(total) };
  });
  protected readonly recentes = this.sim.verLento((m) =>
    m.rastro.trechos.filter((t) => t.tipo !== "busca").slice(-6).reverse().map((t) => ({ t, ...rotulo(t) })));

  constructor() {
    afterNextRender(() => { void document.fonts?.ready.then(() => { this.fontes.update((n) => n + 1); }); });
    afterRenderEffect(() => {
      this.fontes();
      const w = this.largura();
      if (!w) return;
      const planta = w < 640 ? EM_PE : DEITADA;
      const h = Math.round(w < 640 ? w * 1.62 : Math.min(600, Math.max(400, w / 2.28)));
      const ctx = preparar(this.tela().nativeElement, w, h);
      if (!ctx) return;
      const m = this.sim.maquina(), v = this.viagem.estado();
      const memorias = { l1i: m.icache, l1d: m.dcache, separada: m.icache !== m.dcache, agora: m.cycle, ram32: (a: number) => m.ram32(a), uso: this.uso() };
      desenhar({ ctx, w, h }, planta, camera(planta, v, w / h), this.vivo(), memorias, v);
    });
  }

  protected escolherFiltro(v: string): void { this.viagem.filtro.set(v as Filtro); }
  protected rever(t: Trecho): void { this.viagem.abrir(t); }
}
