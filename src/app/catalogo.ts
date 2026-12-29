import { PROGRAMS } from "../core/programs.ts";

export interface ItemCatalogo {
  chave: string;
  rotulo: string;
  resumo: string;
  limite: number;               // ciclos do botão "até o fim"
  interativo: boolean;          // lê teclas do console
  fonte: (() => string) | null; // null: o código vem do editor
}

const item = (chave: string, rotulo: string, p: (typeof PROGRAMS)["dma"], parametro?: number): ItemCatalogo => ({
  chave, rotulo, resumo: p.summary, limite: p.cycles, interativo: !!p.interactive,
  fonte: () => p.source(parametro),
});

export const MEU_CODIGO: ItemCatalogo = {
  chave: "custom", rotulo: "Meu código (editor)", limite: 100_000, interativo: false, fonte: null,
  resumo: "Código escrito no editor. Use .org 0x100 para a rotina de interrupção e termine com ECALL.",
};

export const CATALOGO: readonly ItemCatalogo[] = [
  item("cpucopy", "Cópia pela CPU (64 B)", PROGRAMS.cpucopy, 64),
  item("dma", "Cópia por DMA (64 B)", PROGRAMS.dma, 64),
  item("disputa", "Disputa: CPU e DMA juntos", PROGRAMS.disputa, 512),
  item("timer", "Pisca LED (timer + IRQ)", PROGRAMS.timer),
  item("console", "Console com eco (IRQ)", PROGRAMS.console),
  item("stride4", "Localidade: passo 4 B", PROGRAMS.stride, 4),
  item("stride64", "Localidade: passo 64 B", PROGRAMS.stride, 64),
  MEU_CODIGO,
];

export const VELOCIDADES: readonly number[] = [2, 5, 20, 60, 250, 2000, Infinity]; // ciclos por segundo
