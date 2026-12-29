// Registro do caminho de cada acesso à memória, para a tela poder recontá-lo.
// Só observa: com o rastro ligado ou desligado, a máquina gasta os mesmos ciclos.

export interface ViaAntes { valida: boolean; suja: boolean; tag: number }

/** Um acesso da CPU: busca de instrução, dado (LW/SW) ou periférico. */
export interface AcessoCpu {
  tipo: "busca" | "dado" | "periferico";
  seq: number;
  pc: number;
  ir: number;
  addr: number;
  escrita: boolean;
  valor: number;        // palavra lida ou escrita
  antes: number;        // conteúdo da RAM antes da escrita (igual a `valor` nas leituras)
  cache: string | null; // null: periférico, não passa pela cache
  conjunto: number;
  tag: number;
  via: number;          // -1: escrita que passou direto pela cache
  acerto: boolean;
  transacoes: number;   // transações de memória pedidas ao barramento
  devolveu: boolean;    // a linha que saiu estava alterada e foi gravada na RAM
  vias: ViaAntes[];     // o conjunto como estava antes do acesso
  linha: number[];      // palavras da linha de cache que contém o endereço
  inicio: number;       // ciclo em que o acesso começou
  espera: number;       // ciclos parada porque o barramento estava ocupado
  fim: number;          // ciclo em que a CPU ficou livre para seguir
}

/** Uma rajada do DMA: as palavras vão da origem ao destino sem passar pela CPU. */
export interface RajadaDma {
  tipo: "dma";
  seq: number;
  origem: number;
  destino: number;
  palavras: number[];
  restam: number;       // bytes que ainda faltam copiar depois desta rajada
  inicio: number;
  espera: number;
  fim: number;
}

export type Trecho = AcessoCpu | RajadaDma;

/** Guarda os últimos trechos concluídos. */
export class Rastro {
  ligado = false;
  readonly trechos: Trecho[] = [];
  private seq = 0;
  private readonly limite: number;
  constructor(limite = 64) { this.limite = limite; }
  concluir(t: Trecho): void {
    t.seq = ++this.seq;
    this.trechos.push(t);
    if (this.trechos.length > this.limite) this.trechos.shift();
  }
  limpar(): void { this.trechos.length = 0; this.seq = 0; }
}
