// Qual acesso está aberto na placa e a linha do tempo dele.
import { Injectable, computed, effect, inject, signal, untracked } from "@angular/core";
import type { Machine } from "../../core/machine.ts";
import type { Trecho } from "../../core/rastro.ts";
import { Simulador } from "../simulador";
import { LinhaDoTempo } from "./linha-do-tempo";
import { cicloEm, ocupante, roteiro } from "./roteiro";

export type Filtro = "dado" | "busca" | "periferico" | "dma";
export const FILTROS: readonly { valor: Filtro; rotulo: string }[] = [
  { valor: "dado", rotulo: "dado (LW ou SW)" },
  { valor: "busca", rotulo: "busca de instrução" },
  { valor: "periferico", rotulo: "acesso a periférico" },
  { valor: "dma", rotulo: "rajada do DMA" },
];

@Injectable({ providedIn: "root" })
export class Viagem {
  private readonly sim = inject(Simulador);
  private readonly aberta = signal<{ m: Machine; trecho: Trecho; ocupante: number[] } | null>(null);
  /** A última procura chegou ao fim do programa sem achar o tipo pedido. */
  private readonly procurouEm = signal<Machine | null>(null);
  readonly nadaAchado = computed(() => this.procurouEm() === this.sim.maquina());
  readonly filtro = signal<Filtro>("dado");

  // Trocar de programa ou reiniciar cria outra máquina, e a viagem antiga deixa de valer sozinha.
  private readonly valida = computed(() => { const a = this.aberta(); return a?.m === this.sim.maquina() ? a : null; });
  readonly trecho = computed(() => this.valida()?.trecho ?? null);
  readonly passos = computed(() => { const t = this.trecho(); return t ? roteiro(t, this.sim.config()) : []; });
  readonly linha = new LinhaDoTempo(computed(() => this.passos().map((p) => p.segundos)));
  readonly atual = computed(() => this.passos()[this.linha.indice()] ?? null);
  readonly ciclo = computed(() => { const passo = this.atual(); return passo ? cicloEm(passo, this.linha.instante().p) : 0; });
  readonly estado = computed(() => {
    const a = this.valida();
    return a ? { trecho: a.trecho, passos: this.passos(), ocupante: a.ocupante, ...this.linha.instante() } : null;
  });

  constructor() {
    effect(() => { if (this.sim.executando()) untracked(() => { this.fechar(); }); });
  }

  proximo(): void {
    const f = this.filtro(), t = this.sim.avancarAte((x) => x.tipo === f);
    this.procurouEm.set(t ? null : this.sim.maquina());
    if (t) this.abrir(t); else this.fechar();
  }

  abrir(trecho: Trecho): void {
    this.procurouEm.set(null);
    this.sim.pausar();
    const m = this.sim.maquina();
    this.aberta.set({ m, trecho, ocupante: ocupante(trecho, m.rastro.trechos) });
    this.linha.recomecar();
  }

  fechar(): void { this.linha.parar(); this.aberta.set(null); }
}
