// Reprodução de uma sequência de passos: instante, tocar, pausar, ir a um passo e arrastar.
import { computed, signal } from "@angular/core";
import type { Signal } from "@angular/core";

export interface Instante { passo: number; p: number }
export const soma = (v: readonly number[]): number => v.reduce((s, x) => s + x, 0);

/** Passo e progresso (0 a 1) num instante, dadas as durações. */
export function instante(duracoes: readonly number[], tempo: number): Instante {
  let t = Math.max(0, tempo);
  for (let i = 0; i < duracoes.length; i++) {
    if (t < duracoes[i] || i === duracoes.length - 1) return { passo: i, p: Math.min(1, t / duracoes[i]) };
    t -= duracoes[i];
  }
  return { passo: 0, p: 0 };
}

export class LinhaDoTempo {
  private readonly _tempo = signal(0);
  private readonly _tocando = signal(false);
  private raf = 0;
  private anterior = 0;

  readonly ritmo = signal(1);
  readonly tempo = this._tempo.asReadonly();
  readonly tocando = this._tocando.asReadonly();
  readonly duracoes: Signal<readonly number[]>;
  readonly total: Signal<number>;
  readonly instante: Signal<Instante>;
  readonly indice: Signal<number>;
  readonly acabou: Signal<boolean>;

  constructor(duracoes: Signal<readonly number[]>) {
    this.duracoes = duracoes;
    this.total = computed(() => soma(duracoes()));
    this.instante = computed(() => instante(duracoes(), this._tempo()));
    this.indice = computed(() => this.instante().passo);
    this.acabou = computed(() => duracoes().length > 0 && this._tempo() >= this.total());
  }

  /** Quem pediu menos movimento navega pelos passos parados, sem reprodução. */
  get semMovimento(): boolean { return !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches; }

  recomecar(): void { this.parar(); this.irPara(0); this.tocar(); }
  alternar(): void { if (this._tocando()) this.parar(); else this.tocar(); }

  tocar(): void {
    if (!this.duracoes().length || this._tocando() || this.semMovimento) return;
    if (this.acabou()) this._tempo.set(0);
    this._tocando.set(true);
    this.anterior = performance.now();
    this.raf = requestAnimationFrame(this.laco);
  }
  parar(): void { cancelAnimationFrame(this.raf); this._tocando.set(false); }

  /** Vai ao começo de um passo. Sem movimento, mostra o passo já concluído. */
  irPara(i: number): void {
    const d = this.duracoes(), n = Math.min(d.length - 1, Math.max(0, i));
    if (n < 0) return;
    const inicio = soma(d.slice(0, n));
    this._tempo.set(this.semMovimento ? inicio + d[n] * 0.999 : inicio);
  }
  arrastar(tempo: number): void { this.parar(); this._tempo.set(Math.min(this.total(), Math.max(0, tempo))); }

  private readonly laco = (agora: number): void => {
    if (!this.duracoes().length) { this.parar(); return; }
    const dt = Math.min(0.1, Math.max(0, agora - this.anterior) / 1000); // aba em segundo plano não acumula atraso
    this.anterior = agora;
    const t = Math.min(this.total(), this._tempo() + dt * this.ritmo());
    this._tempo.set(t);
    if (t >= this.total()) { this._tocando.set(false); return; }
    this.raf = requestAnimationFrame(this.laco);
  };
}
