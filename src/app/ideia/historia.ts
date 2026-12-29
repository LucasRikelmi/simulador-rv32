// O passeio do bloco: uma foto de 16 quadradinhos sai da memória e chega à tela.
// Os ciclos não são ilustração. Este arquivo roda um programa de verdade no núcleo e lê o custo de cada acesso.
import { assemble } from "../../core/assembler.ts";
import { Machine } from "../../core/machine.ts";
import type { AcessoCpu, RajadaDma } from "../../core/rastro.ts";
import { decimal, inteiro } from "../formato";
import type { Lugar } from "./cenario";

const CEU = "0x4DA8E8", SOL = "0xFFC857", MORRO = "0x3FA874", GRAMA = "0x2C7A5B";
const FOTO = [
  [CEU, CEU, SOL, CEU],
  [CEU, MORRO, CEU, CEU],
  [MORRO, MORRO, MORRO, GRAMA],
  [GRAMA, GRAMA, GRAMA, GRAMA],
];
/** Cor de cada quadradinho, em CSS, na ordem da memória. */
export const CORES: readonly string[] = FOTO.flat().map((c) => c.replace("0x", "#"));

const PROGRAMA = `
.org 0
    la   a0, foto
    li   a1, 0x800          ; a tela mostra o que está aqui
    lw   t0, 0(a0)          ; primeira fileira: a CPU busca
    lw   t1, 4(a0)
    lw   t2, 8(a0)
    lw   t3, 12(a0)
    sw   t0, 0(a1)          ; e entrega
    sw   t1, 4(a1)
    sw   t2, 8(a1)
    sw   t3, 12(a1)
    li   t4, 0x10000200     ; as outras três ficam com o DMA
    addi t5, a0, 16
    sw   t5, 0(t4)
    addi t5, a1, 16
    sw   t5, 4(t4)
    li   t5, 48
    sw   t5, 8(t4)
    li   t5, 1
    sw   t5, 12(t4)
espera:
    wfi
    beqz s0, espera
    ecall
.org 0x100
    li   s0, 1
    mret
.org 0x300
foto:
${FOTO.map((f) => `    .word ${f.join(", ")}`).join("\n")}
`;

export interface Medidas { primeira: number; seguintes: number; cpu: number; dma: number; total: number; hz: number; foto: number[] }

export function medir(): Medidas {
  const m = new Machine();
  m.rastro.ligado = true;
  m.load(assemble(PROGRAMA));
  m.run(5000);
  const dados = m.rastro.trechos.filter((t): t is AcessoCpu => t.tipo === "dado");
  const rajadas = m.rastro.trechos.filter((t): t is RajadaDma => t.tipo === "dma");
  const custo = (t: { inicio: number; fim: number }) => t.fim - t.inicio + 1;
  return {
    primeira: custo(dados[0]), seguintes: custo(dados[1]),
    cpu: dados[7].fim - dados[0].inicio + 1, dma: rajadas.at(-1)!.fim - rajadas[0].inicio + 1,
    total: m.cycle, hz: m.cfg.clockHz,
    foto: Array.from({ length: 16 }, (_, i) => m.ram32(0x800 + i * 4)),
  };
}

export type PecaIdeia = "cpu" | "cache" | "barramento" | "ram" | "dma" | "tela" | "aviso";

/** O que muda no cenário durante um passo. `blocos` são índices da foto; null é um pedido, ainda sem conteúdo. */
export interface Ato {
  titulo: string;
  texto: string;
  segundos: number;
  peca: PecaIdeia | null;                                  // peça apresentada neste passo
  foco: Lugar | "tudo" | "bloco";                          // para onde a câmera olha
  viagem?: { rota: Lugar[]; blocos: (number | null)[] };   // bloco em movimento
  naCache: number;                                         // blocos guardados na cache ao fim do passo
  naTela: number;                                          // blocos já desenhados na tela ao fim do passo
  aviso?: boolean;
}

export function historia(m: Medidas): Ato[] {
  const c = (n: number) => `${inteiro(n)} ${n === 1 ? "ciclo" : "ciclos"}`;
  return [
    { titulo: "Uma foto precisa sair da memória e chegar à tela", segundos: 4.5, peca: null, foco: "tudo", naCache: 0, naTela: 0,
      texto: "Ela tem só 16 quadradinhos. Siga o bloco: o caminho dele é o mesmo de um texto, de uma música ou de um jogo." },
    { titulo: "Tudo começa no processador", segundos: 4.5, peca: "cpu", foco: "cpu", naCache: 0, naTela: 0,
      texto: "É a peça que faz as contas e dá as ordens. Ele é muito rápido, mas quase não guarda nada: precisa pedir cada quadradinho." },
    { titulo: "Primeiro, ele olha na cache", segundos: 4.5, peca: "cache", foco: "bloco", naCache: 0, naTela: 0,
      viagem: { rota: ["cpu", "cache"], blocos: [null] },
      texto: "A cache é uma memória pequena, colada no processador. Pense na sua mesa de trabalho: o que está nela você pega na hora." },
    { titulo: "A mesa está vazia", segundos: 3.5, peca: "cache", foco: "cache", naCache: 0, naTela: 0,
      texto: "Ninguém usou essa foto ainda. O pedido vai ter que ir mais longe." },
    { titulo: "O barramento é o corredor", segundos: 5, peca: "barramento", foco: "bloco", naCache: 0, naTela: 0,
      viagem: { rota: ["cache", "ram"], blocos: [null] },
      texto: "Todas as peças conversam por ele, e só uma passa por vez. Se estiver ocupado, as outras esperam." },
    { titulo: "A RAM é a estante", segundos: 5, peca: "ram", foco: "ram", naCache: 0, naTela: 0,
      texto: "Cabe muito mais coisa do que na mesa, mas fica longe. Os programas abertos moram aqui. Ao desligar o computador, ela esvazia." },
    { titulo: "O bloco volta com os vizinhos", segundos: 5.5, peca: "cache", foco: "bloco", naCache: 4, naTela: 0,
      viagem: { rota: ["ram", "cache"], blocos: [0, 1, 2, 3] },
      texto: "Quem pediu o primeiro quadradinho costuma querer o segundo. Então vêm quatro de uma vez, e os quatro ficam na mesa." },
    { titulo: `O primeiro demorou ${c(m.primeira)}`, segundos: 4.5, peca: "cpu", foco: "bloco", naCache: 4, naTela: 0,
      viagem: { rota: ["cache", "cpu"], blocos: [0] },
      texto: "Um ciclo é um tique do relógio do processador. Durante quase todo esse tempo, ele ficou parado, esperando." },
    { titulo: `Os outros três, ${c(m.seguintes)} cada`, segundos: 5, peca: "cache", foco: "bloco", naCache: 4, naTela: 0,
      viagem: { rota: ["cache", "cpu"], blocos: [1, 2, 3] },
      texto: "Já estavam na mesa. É para isso que a cache existe: a segunda vez sai quase de graça." },
    { titulo: "A primeira fileira aparece na tela", segundos: 5, peca: "tela", foco: "bloco", naCache: 4, naTela: 4,
      viagem: { rota: ["cpu", "tela"], blocos: [0, 1, 2, 3] },
      texto: `O processador entregou os quatro, um por um. Entre buscar e entregar, foram ${c(m.cpu)}. Faltam três fileiras.` },
    { titulo: "Para o resto, ele chama um ajudante", segundos: 4.5, peca: "dma", foco: "dma", naCache: 4, naTela: 4,
      texto: "O DMA só sabe fazer uma coisa: carregar dados de um lugar para outro. O processador diz de onde, para onde e quanto, e vai descansar." },
    { titulo: `Três fileiras em ${c(m.dma)}`, segundos: 7, peca: "dma", foco: "bloco", naCache: 4, naTela: 16,
      viagem: { rota: ["ram", "dma", "tela"], blocos: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] },
      texto: `O DMA levou o triplo do que o processador tinha levado em ${c(m.cpu)}. E o processador ficou livre o tempo todo.` },
    { titulo: "Um aviso: terminou", segundos: 4.5, peca: "aviso", foco: "tudo", naCache: 4, naTela: 16, aviso: true,
      texto: "Isso se chama interrupção. Funciona como uma campainha: o processador não precisa ficar conferindo se acabou, porque alguém o chama." },
    { titulo: "A foto está na tela", segundos: 5, peca: null, foco: "tela", naCache: 4, naTela: 16,
      texto: `Do começo ao fim, ${c(m.total)}. Com um relógio de ${inteiro(m.hz / 1e6)} milhões de tiques por segundo, são ${decimal((m.total / m.hz) * 1e6, 1)} milionésimos de segundo.` },
  ];
}
