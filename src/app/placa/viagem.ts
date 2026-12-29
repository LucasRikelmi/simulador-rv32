// A linha do tempo da animação: qual acesso está aberto, em que instante e se está tocando.
import { DOCUMENT, Injectable, computed, effect, inject, signal, untracked } from "@angular/core";
import type { Machine } from "../../core/machine.ts";
import type { Trecho } from "../../core/rastro.ts";
import { Simulador } from "../simulador";
import { cicloEm, duracao, instante, ocupante, roteiro } from "./roteiro";

export type Filtro = "dado" | "busca" | "periferico" | "dma";
export const FILTROS: readonly { valor: Filtro; rotulo: string }[] = [
  { valor: "dado", rotulo: "dado (LW ou SW)" },
  { valor: "busca", rotulo: "busca de instrução" },
  { valor: "periferico", rotulo: "acesso a periférico" },
  { valor: "dma", rotulo: "rajada do DMA" },
];
export const RITMOS = [0.5, 1, 2] as const;

@Injectable({ providedIn: "root" })
export class Viagem {
  private readonly sim = inject(Simulador);
  private readonly janela = inject(DOCUMENT).defaultView;
  private readonly aberta = signal<{ m: Machine; trecho: Trecho; ocupante: number[] } | null>(null);
  private readonly _tempo = signal(0);
  private readonly _tocando = signal(false);
  /** A última procura chegou ao fim do programa sem achar o tipo pedido. */
  private readonly procurouEm = signal<Machine | null>(null);
  readonly nadaAchado = computed(() => this.procurouEm() === this.sim.maquina());
  private raf = 0;
  private anterior = 0;

  readonly filtro = signal<Filtro>("dado");
  readonly ritmo = signal<number>(1);
  readonly tempo = this._tempo.asReadonly();
  readonly tocando = this._tocando.asReadonly();

  // Trocar de programa ou reiniciar cria outra máquina, e a viagem antiga deixa de valer sozinha.
  private readonly valida = computed(() => { const a = this.aberta(); return a?.m === this.sim.maquina() ? a : null; });
  readonly trecho = computed(() => this.valida()?.trecho ?? null);
  readonly passos = computed(() => { const t = this.trecho(); return t ? roteiro(t, this.sim.config()) : []; });
  readonly total = computed(() => duracao(this.passos()));
  readonly instante = computed(() => instante(this.passos(), this._tempo()));
  readonly indice = computed(() => this.instante().passo);
  readonly atual = computed(() => this.passos()[this.indice()] ?? null);
  readonly acabou = computed(() => this.trecho() !== null && this._tempo() >= this.total());
  readonly ciclo = computed(() => { const passo = this.atual(); return passo ? cicloEm(passo, this.instante().p) : 0; });
  readonly estado = computed(() => {
    const a = this.valida();
    return a ? { trecho: a.trecho, passos: this.passos(), ocupante: a.ocupante, ...this.instante() } : null;
  });

  constructor() {
    effect(() => { if (this.sim.executando()) untracked(() => { this.fechar(); }); });
  }

  /** Quem pediu menos movimento navega pelos passos parados, sem reprodução. */
  get semMovimento(): boolean { return !!this.janela?.matchMedia?.("(prefers-reduced-motion: reduce)").matches; }

  proximo(): void {
    const f = this.filtro(), t = this.sim.avancarAte((x) => x.tipo === f);
    this.procurouEm.set(t ? null : this.sim.maquina());
    if (t) this.abrir(t); else this.fechar();
  }

  abrir(trecho: Trecho): void {
    this.procurouEm.set(null);
    this.sim.pausar();
    this.parar();
    const m = this.sim.maquina();
    this.aberta.set({ m, trecho, ocupante: ocupante(trecho, m.rastro.trechos) });
    if (this.semMovimento) this.irPara(0); else { this._tempo.set(0); this.tocar(); }
  }

  fechar(): void { this.parar(); this.aberta.set(null); }

  alternar(): void { if (this._tocando()) this.parar(); else this.tocar(); }

  tocar(): void {
    if (!this.trecho() || this._tocando() || this.semMovimento) return;
    if (this.acabou()) this._tempo.set(0);
    this._tocando.set(true);
    this.anterior = performance.now();
    this.raf = requestAnimationFrame(this.laco);
  }
  parar(): void { cancelAnimationFrame(this.raf); this._tocando.set(false); }

  /** Vai ao começo de um passo. Sem movimento, mostra o passo já concluído. */
  irPara(i: number): void {
    const passos = this.passos(), n = Math.min(passos.length - 1, Math.max(0, i));
    if (n < 0) return;
    const inicio = duracao(passos.slice(0, n));
    this._tempo.set(this.semMovimento ? inicio + passos[n].segundos * 0.999 : inicio);
  }
  arrastar(tempo: number): void { this.parar(); this._tempo.set(Math.min(this.total(), Math.max(0, tempo))); }

  private readonly laco = (agora: number): void => {
    if (!this.trecho()) { this.parar(); return; }
    const dt = Math.min(0.1, Math.max(0, agora - this.anterior) / 1000);
    this.anterior = agora;
    const t = Math.min(this.total(), this._tempo() + dt * this.ritmo());
    this._tempo.set(t);
    if (t >= this.total()) { this._tocando.set(false); return; }
    this.raf = requestAnimationFrame(this.laco);
  };
}
