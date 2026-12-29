// O que os passeios têm em comum: rodar um programa no núcleo e ler o custo de cada acesso.
import { assemble } from "../../../core/assembler.ts";
import { Machine } from "../../../core/machine.ts";
import type { MachineConfig } from "../../../core/machine.ts";
import type { AcessoCpu, RajadaDma, Trecho } from "../../../core/rastro.ts";
import { inteiro } from "../../formato";
import { montar } from "../cena";
import type { Arranjo, Ato, Bloco, Cena, Viagem } from "../cena";
import type { Vaga } from "../maquete";

export interface Passeio { chave: string; rotulo: string; titulo: string; resumo: string; programa: string; cena: Cena }

export const passeio = (p: Omit<Passeio, "cena">, arranjo: Arranjo, atos: readonly Ato[]): Passeio => ({ ...p, cena: montar(atos, arranjo) });

export function rodar(fonte: string, cfg: Partial<MachineConfig> = {}): Machine {
  const m = new Machine(cfg);
  m.rastro.ligado = true;
  m.load(assemble(fonte));
  return m;
}
export const custo = (t: { inicio: number; fim: number }): number => t.fim - t.inicio + 1;
export const dados = (t: readonly Trecho[]): AcessoCpu[] => t.filter((a): a is AcessoCpu => a.tipo === "dado");
export const buscas = (t: readonly Trecho[]): AcessoCpu[] => t.filter((a): a is AcessoCpu => a.tipo === "busca");
export const rajadas = (t: readonly Trecho[]): RajadaDma[] => t.filter((a): a is RajadaDma => a.tipo === "dma");
export const ciclos = (n: number): string => `${inteiro(n)} ${n === 1 ? "ciclo" : "ciclos"}`;

/** Um grupo que anda em fila: cada bloco sai um pouco depois do anterior. */
export function fila(lista: readonly { bloco: Bloco; de: Vaga; para: Vaga }[], o: { sai?: number; dura: number; passo?: number } & Partial<Pick<Viagem, "porDma" | "leva" | "funde">>): Viagem[] {
  const { sai = 0.7, passo = 0.32, ...resto } = o;
  return lista.map((v, k) => ({ ...v, ...resto, sai: sai + k * passo }));
}
export const PEDIDO: Bloco = { cor: null };

// A foto de 16 quadradinhos, usada em dois passeios.
const CEU = "#4da8e8", SOL = "#ffc857", MORRO = "#3fa874", GRAMA = "#2c7a5b";
export const FOTO: readonly string[] = [
  CEU, CEU, SOL, CEU,
  CEU, MORRO, CEU, CEU,
  MORRO, MORRO, MORRO, GRAMA,
  GRAMA, GRAMA, GRAMA, GRAMA,
];
export const FOTO_NA_RAM = 8; // vaga da RAM em que ela começa
export const fotoNaRam = (): [Vaga, Bloco][] => FOTO.map((cor, n) => [`ram:${FOTO_NA_RAM + n}`, { cor }]);
export const daFoto = (n: number, de: (n: number) => Vaga, para: (n: number) => Vaga) => ({ bloco: { cor: FOTO[n] }, de: de(n), para: para(n) });
export const faixa = (de: number, ate: number): number[] => Array.from({ length: ate - de }, (_, k) => de + k);
