import { Component, DestroyRef, ElementRef, afterNextRender, afterRenderEffect, computed, inject, output, signal, viewChild } from "@angular/core";
import { DEFAULT_CONFIG } from "../../core/machine.ts";
import { inteiro } from "../formato";
import { compararPasso } from "../paineis/experimentos";
import { largura, preparar } from "../paineis/tamanho";
import { LinhaDoTempo } from "../placa/linha-do-tempo";
import { Transporte } from "../placa/transporte";
import { camera, desenhar } from "./cena";
import type { Peca } from "./cena";
import { PASSEIOS } from "./passeios";
import type { Passeio } from "./passeios";
import { medirFoto } from "./passeios/foto";

const PECAS: readonly { peca: Peca; nome: string; faz: string; comoSe: string }[] = [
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
  host: { "(window:hashchange)": "seguirEndereco()" },
})
export class Ideia {
  /** Pede para abrir o simulador com o programa parecido com o passeio. */
  readonly abrirSimulador = output<string>();

  protected readonly passeios = PASSEIOS;
  protected readonly escolhido = signal(this.daUrl());
  protected readonly passeio = computed(() => this.montado(this.escolhido()));
  protected readonly proximo = computed(() => PASSEIOS[PASSEIOS.findIndex((p) => p.chave === this.escolhido()) + 1] as (typeof PASSEIOS)[number] | undefined);
  protected readonly linha = new LinhaDoTempo(computed(() => this.passeio().cena.atos.map((a) => a.segundos)));
  protected readonly ato = computed(() => this.passeio().cena.atos[this.linha.indice()]);
  protected readonly noFim = computed(() => this.linha.indice() === this.passeio().cena.atos.length - 1);
  protected readonly minutos = computed(() => {
    const s = Math.round(this.linha.total() / 10) * 10, min = Math.floor(s / 60);
    return min ? `${min} min${s % 60 ? ` ${s % 60} s` : ""}` : `${s} s`;
  });
  protected readonly medidas = medirFoto();
  protected readonly comecou = signal(false);
  protected readonly pecas = PECAS;
  protected readonly inteiro = inteiro;

  // A mesma soma, com os mesmos números, lida em ordem e aos saltos.
  protected readonly somas = compararPasso(DEFAULT_CONFIG);

  private readonly tela = viewChild.required<ElementRef<HTMLCanvasElement>>("tela");
  private readonly palco = viewChild.required<ElementRef<HTMLElement>>("palco");
  private readonly largura = largura(this.tela);
  private readonly fontes = signal(0);
  private readonly prontos = new Map<string, Passeio>();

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
      const cena = this.passeio().cena;
      desenhar({ ctx, w, h }, cena, i, camera(cena, i, w / h));
    });
  }

  // Cada passeio roda o próprio programa, então só é montado quando alguém o abre.
  private montado(chave: string): Passeio {
    let p = this.prontos.get(chave);
    if (!p) { p = PASSEIOS.find((x) => x.chave === chave)!.criar(); this.prontos.set(chave, p); }
    return p;
  }

  /** O endereço guarda o passeio: #ideia/conta. */
  protected daUrl(): string {
    const chave = globalThis.location?.hash.split("/")[1];
    return PASSEIOS.some((p) => p.chave === chave) ? chave : PASSEIOS[0].chave;
  }

  protected seguirEndereco(): void {
    if (this.daUrl() === this.escolhido()) return;
    this.linha.parar();
    this.linha.irPara(0);
    this.escolhido.set(this.daUrl());
    this.comecou.set(false);
  }

  protected comecar(): void { this.comecou.set(true); this.linha.recomecar(); }

  protected escolher(chave: string): void {
    this.linha.parar();
    this.escolhido.set(chave);
    history.replaceState(null, "", `#ideia/${chave}`);
    this.comecar();
  }

  /** Leva ao momento do primeiro passeio em que a peça é apresentada. */
  protected mostrar(p: Peca): void {
    if (this.escolhido() !== "foto") this.escolher("foto");
    this.comecou.set(true);
    this.linha.parar();
    this.linha.irPara(this.passeio().cena.atos.findIndex((a) => a.peca === p));
    this.linha.tocar();
    this.palco().nativeElement.scrollIntoView({ block: "start", behavior: this.linha.semMovimento ? "auto" : "smooth" });
  }
}
