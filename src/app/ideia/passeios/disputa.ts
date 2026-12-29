import { COR } from "../../placa/pincel";
import type { Bloco } from "../cena";
import { FOTO_NA_RAM, PEDIDO, ciclos, custo, dados, daFoto, faixa, fila, fotoNaRam, passeio, rajadas, rodar } from "./base";
import type { Passeio } from "./base";

const programa = (comDma: boolean) => `
.org 0
    li   t0, 0x10000200     ; o DMA vai copiar a foto
    la   a0, foto
    sw   a0, 0(t0)
    li   t1, 0x800
    sw   t1, 4(t0)
    li   t1, 64
    sw   t1, 8(t0)
    la   a1, numero
    li   t1, ${comDma ? 1 : 0}
    sw   t1, 12(t0)
    lw   s1, 0(a1)          ; e a CPU quer um número ao mesmo tempo
${comDma ? "espera:\n    beqz s0, espera" : ""}
    ecall
.org 0x100
    li   s0, 1
    mret
.org 0x300
foto:
    .space 64
.org 0x400
numero:
    .word 7
`;

export function medirDisputa() {
  const com = rodar(programa(true)), sem = rodar(programa(false));
  com.run(5000); sem.run(5000);
  const a = dados(com.rastro.trechos)[0], b = dados(sem.rastro.trechos)[0], r = rajadas(com.rastro.trechos);
  return { com: custo(a), sem: custo(b), esperaCpu: a.espera, esperaDma: r[1].espera, ordem: [r[0].fim, a.fim, r[1].fim] };
}

export function disputa(m = medirDisputa()): Passeio {
  const sete: Bloco = { cor: COR.cpu, texto: "7" };
  const ram = (n: number) => `ram:${FOTO_NA_RAM + n}` as const, tela = (n: number) => `tela:${n}` as const;
  return passeio({
    chave: "disputa", rotulo: "Uma disputa", programa: "disputa",
    titulo: "Duas peças querem o mesmo caminho",
    resumo: "O computador faz várias coisas ao mesmo tempo, mas algumas peças são uma só. Veja quem passa primeiro.",
  }, { vagasCache: 4, inicio: new Map([...fotoNaRam(), ["ram:4", sete]]) }, [
    { titulo: "Dois trabalhos ao mesmo tempo", peca: null, foco: "tudo", destaca: ["ram:4"],
      texto: "O DMA vai levar uma foto para a tela. No mesmo instante, o processador precisa do número 7, que também está na RAM." },
    { titulo: "O DMA vai sair na frente", peca: "dma", foco: "dma",
      texto: "Ele leva quatro quadradinhos por viagem e devolve o corredor. Não pode segurá-lo até o fim, porque outros precisam passar." },
    { titulo: `O processador espera ${ciclos(m.esperaCpu)}`, peca: "barramento", foco: "tudo",
      nasce: [{ vaga: "cpu:conta", bloco: PEDIDO, em: 0.9 }],
      viagens: [...fila(faixa(0, 4).map((n) => daFoto(n, ram, tela)), { dura: 5.8, porDma: true }), { bloco: PEDIDO, de: "cpu:conta", para: "cache:porta", sai: 1.6, dura: 2, leva: true }],
      texto: "O 7 não está na cache, então o pedido precisa ir à RAM. Mas o corredor está ocupado com a foto, e ele aguarda na porta." },
    { titulo: "Chegou a vez dele", peca: "barramento", foco: "viagem",
      viagens: [{ bloco: PEDIDO, de: "cache:porta", para: "ram:espera", sai: 0.7, dura: 3.2, leva: true }],
      texto: "Uma peça pequena, o árbitro, decide quem passa. Aqui a regra é simples: se os dois pedem, o processador vai primeiro." },
    { titulo: `Agora é o DMA que espera, ${ciclos(m.esperaDma)}`, peca: "dma", foco: "viagem", some: [{ vaga: "ram:espera", em: 0.2 }],
      viagens: [{ bloco: sete, de: "ram:4", para: "cache:0", sai: 0.6, dura: 3.4 }, { bloco: sete, de: "cache:0", para: "cpu:0", sai: 4.3, dura: 1.6 }],
      texto: "Uma busca na RAM ocupa o corredor do pedido até a resposta. A foto fica parada até o 7 chegar." },
    { titulo: "O DMA termina o serviço", peca: "tela", foco: ["ram", "dma", "tela"],
      viagens: fila(faixa(4, 16).map((n) => daFoto(n, ram, tela)), { dura: 5.8, porDma: true }),
      texto: "O processador já tem o que queria e segue trabalhando. As três fileiras que faltavam passam sem disputa." },
    { titulo: `Uma busca de ${ciclos(m.sem)} virou ${m.com}`, peca: null, foco: "tudo",
      texto: "A diferença parece pequena, mas se repete milhões de vezes. Copiar um arquivo grande pode deixar outros programas mais lentos por um motivo parecido: eles dividem o mesmo caminho." },
  ]);
}
