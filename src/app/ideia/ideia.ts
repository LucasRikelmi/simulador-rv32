import { Component, DestroyRef, ElementRef, afterNextRender, afterRenderEffect, computed, inject, output, signal, viewChild } from "@angular/core";
import { DEFAULT_CONFIG } from "../../core/machine.ts";
import { inteiro } from "../formato";
import { compararPasso } from "../paineis/experimentos";
import { largura, preparar } from "../paineis/tamanho";
import { LinhaDoTempo } from "../placa/linha-do-tempo";
import { Transporte } from "../placa/transporte";
import { camera, desenhar } from "./cenario";
import { historia, medir } from "./historia";
import type { PecaIdeia } from "./historia";

const PECAS: readonly { peca: PecaIdeia; nome: string; faz: string; comoSe: string }[] = [
  { peca: "cpu", nome: "Processador", faz: "Faz as contas e dá as ordens, uma instrução depois da outra.", comoSe: "É você, sentado à mesa." },
  { peca: "cache", nome: "Cache", faz: "Guarda uma cópia do que foi usado há pouco, bem perto do processador.", comoSe: "É a mesa: pequena, mas tudo está à mão." },
  { peca: "barramento", nome: "Barramento", faz: "Liga as peças. Só uma transmite por vez, e as outras esperam.", comoSe: "É o corredor entre a mesa e a estante." },
  { peca: "ram", nome: "RAM", faz: "Guarda os programas abertos e o que eles estão usando.", comoSe: "É a estante: cabe muito, mas é preciso ir até lá." },
  { peca: "dma", nome: "DMA", faz: "Copia blocos de dados sem ocupar o processador.", comoSe: "É o ajudante que carrega as caixas." },
  { peca: "aviso", nome: "Interrupção", faz: "Avisa o processador de que algo aconteceu: uma tecla, um relógio, uma cópia que terminou.", comoSe: "É a campainha." },
];

@Component({
  selector: "rv-ideia",
  imports: [Transporte],
  templateUrl: "./ideia.html",
  styleUrl: "./ideia.css",
})
export class Ideia {
  /** Pede para abrir o simulador. */
  readonly abrirSimulador = output();

  protected readonly medidas = medir();
  protected readonly atos = historia(this.medidas);
  protected readonly linha = new LinhaDoTempo(signal(this.atos.map((a) => a.segundos)));
  protected readonly ato = computed(() => this.atos[this.linha.indice()]);
  protected readonly comecou = signal(false);
  protected readonly pecas = PECAS;
  protected readonly inteiro = inteiro;

  // A mesma soma, com os mesmos números, lida em ordem e aos saltos.
  protected readonly somas = compararPasso(DEFAULT_CONFIG);

  private readonly tela = viewChild.required<ElementRef<HTMLCanvasElement>>("tela");
  private readonly palco = viewChild.required<ElementRef<HTMLElement>>("palco");
  private readonly largura = largura(this.tela);
  private readonly fontes = signal(0);

  constructor() {
    inject(DestroyRef).onDestroy(() => { this.linha.parar(); });
    afterNextRender(() => { void document.fonts?.ready.then(() => { this.fontes.update((n) => n + 1); }); });
    afterRenderEffect(() => {
      this.fontes();
      const w = this.largura();
      if (!w) return;
      const h = Math.round(w < 640 ? w * 1.05 : Math.min(600, Math.max(400, w / 2.28)));
      const ctx = preparar(this.tela().nativeElement, w, h);
      if (!ctx) return;
      const i = this.linha.instante();
      desenhar({ ctx, w, h }, this.atos, i, camera(this.atos, i, w / h));
    });
  }

  protected comecar(): void { this.comecou.set(true); this.linha.recomecar(); }

  /** Leva o passeio ao momento em que a peça é apresentada. */
  protected mostrar(p: PecaIdeia): void {
    this.comecou.set(true);
    this.linha.parar();
    this.linha.irPara(this.atos.findIndex((a) => a.peca === p));
    this.linha.tocar();
    this.palco().nativeElement.scrollIntoView({ block: "start", behavior: this.linha.semMovimento ? "auto" : "smooth" });
  }
}
