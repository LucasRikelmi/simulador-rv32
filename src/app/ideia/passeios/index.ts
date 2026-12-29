import { cheia } from "./cheia";
import { conta } from "./conta";
import { disputa } from "./disputa";
import { foto } from "./foto";
import { tecla } from "./tecla";
import type { Passeio } from "./base";

export type { Passeio } from "./base";
/** Na ordem em que fazem mais sentido para quem está começando. */
export const PASSEIOS: readonly { chave: string; rotulo: string; criar: () => Passeio }[] = [
  { chave: "foto", rotulo: "Uma foto", criar: () => foto() },
  { chave: "conta", rotulo: "Uma conta", criar: () => conta() },
  { chave: "tecla", rotulo: "Uma tecla", criar: () => tecla() },
  { chave: "disputa", rotulo: "Uma disputa", criar: () => disputa() },
  { chave: "cheia", rotulo: "Mesa cheia", criar: () => cheia() },
];
