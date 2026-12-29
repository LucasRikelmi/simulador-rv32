import { decimal, inteiro } from "../../formato";
import { FOTO, FOTO_NA_RAM, PEDIDO, ciclos, custo, dados, daFoto, faixa, fila, fotoNaRam, passeio, rajadas, rodar } from "./base";
import type { Passeio } from "./base";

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
    .word ${FOTO.map((c) => c.replace("#", "0x")).join(", ")}
`;

export function medirFoto() {
  const m = rodar(PROGRAMA);
  m.run(5000);
  const d = dados(m.rastro.trechos), r = rajadas(m.rastro.trechos);
  return {
    primeira: custo(d[0]), seguintes: custo(d[1]),
    cpu: d[7].fim - d[0].inicio + 1, dma: r.at(-1)!.fim - r[0].inicio + 1,
    total: m.cycle, hz: m.cfg.clockHz,
    copia: Array.from({ length: 16 }, (_, i) => m.ram32(0x800 + i * 4)),
  };
}

export function foto(m = medirFoto()): Passeio {
  const ram = (n: number) => `ram:${FOTO_NA_RAM + n}` as const, cache = (n: number) => `cache:${n}` as const, cpu = (n: number) => `cpu:${n}` as const, tela = (n: number) => `tela:${n}` as const;
  return passeio({
    chave: "foto", rotulo: "Uma foto", programa: "dma",
    titulo: "Siga uma foto da memória até a tela",
    resumo: "Um computador passa quase o tempo todo buscando coisas. Acompanhe o caminho de uma foto e conheça cada peça no momento em que ela entra em cena.",
  }, { vagasCache: 4, inicio: new Map(fotoNaRam()) }, [
    { titulo: "Uma foto precisa sair da memória e chegar à tela", peca: null, foco: "tudo",
      texto: "Ela tem só 16 quadradinhos. O caminho deles é o mesmo de um texto, de uma música ou de um jogo." },
    { titulo: "Tudo começa no processador", peca: "cpu", foco: "cpu",
      texto: "É a peça que faz as contas e dá as ordens. Ele é muito rápido, mas quase não guarda nada: precisa pedir cada quadradinho." },
    { titulo: "Primeiro, ele olha na cache", peca: "cache", foco: ["cpu", "cache"],
      nasce: [{ vaga: "cpu:conta", bloco: PEDIDO, em: 0.4 }], viagens: [{ bloco: PEDIDO, de: "cpu:conta", para: "cache:espera", sai: 1.2, dura: 2, leva: true }],
      texto: "A cache é uma memória pequena, colada no processador. Pense na sua mesa de trabalho: o que está nela você pega na hora." },
    { titulo: "A mesa está vazia", peca: "cache", foco: "cache",
      texto: "Ninguém usou essa foto ainda. O pedido vai ter que ir mais longe." },
    { titulo: "O barramento é o corredor", peca: "barramento", foco: "viagem",
      viagens: [{ bloco: PEDIDO, de: "cache:espera", para: "ram:espera", sai: 0.8, dura: 3.6, leva: true }],
      texto: "As peças conversam por ele, e só uma o usa por vez. Se estiver ocupado, as outras esperam." },
    { titulo: "A RAM é a estante", peca: "ram", foco: "ram", destaca: faixa(0, 4).map(ram),
      texto: "Cabe muito mais coisa do que na mesa, mas fica longe. Os programas abertos moram aqui. Ao desligar o computador, ela esvazia." },
    { titulo: "O bloco volta com os vizinhos", peca: "cache", foco: "viagem", some: [{ vaga: "ram:espera", em: 0.2 }],
      viagens: fila(faixa(0, 4).map((n) => daFoto(n, ram, cache)), { dura: 3.6 }),
      texto: "Quem pediu o primeiro quadradinho costuma querer o segundo. Então vêm quatro de uma vez, e os quatro ficam na mesa." },
    { titulo: `O primeiro demorou ${ciclos(m.primeira)}`, peca: "cpu", foco: ["cpu", "cache"],
      viagens: fila([daFoto(0, cache, cpu)], { dura: 1.8 }),
      texto: "Um ciclo é um tique do relógio do processador. Durante quase todo esse tempo, ele ficou parado, esperando." },
    { titulo: `Os outros três, ${ciclos(m.seguintes)} cada`, peca: "cache", foco: ["cpu", "cache"],
      viagens: fila(faixa(1, 4).map((n) => daFoto(n, cache, cpu)), { dura: 1.8, passo: 0.5 }),
      texto: "Já estavam na mesa. É para isso que a cache existe: a segunda vez sai quase de graça." },
    { titulo: "A primeira fileira aparece na tela", peca: "tela", foco: "viagem",
      viagens: fila(faixa(0, 4).map((n) => daFoto(n, cpu, tela)), { dura: 2.8, passo: 0.45 }),
      texto: `O processador entregou os quatro, um por um. Entre buscar e entregar, foram ${ciclos(m.cpu)}. Faltam três fileiras.` },
    { titulo: "Para o resto, ele chama um ajudante", peca: "dma", foco: "dma",
      texto: "O DMA só sabe fazer uma coisa: levar dados de um lugar para outro. O processador diz de onde, para onde e quanto, e vai descansar." },
    { titulo: `Três fileiras em ${ciclos(m.dma)}`, peca: "dma", foco: ["ram", "dma", "tela"],
      viagens: fila(faixa(4, 16).map((n) => daFoto(n, ram, tela)), { dura: 5.8, porDma: true }),
      texto: `O DMA levou o triplo do que o processador tinha levado em ${ciclos(m.cpu)}. E o processador ficou livre enquanto isso.` },
    { titulo: "Um aviso: terminou", peca: "aviso", foco: "tudo", sinal: { de: "dma", nome: "terminou" },
      texto: "Isso se chama interrupção. Funciona como uma campainha: o processador não precisa ficar conferindo se acabou, porque alguém o chama." },
    { titulo: "A foto está na tela", peca: "tela", foco: "tela",
      texto: `Do começo ao fim, ${ciclos(m.total)}. Com um relógio de ${inteiro(m.hz / 1e6)} milhões de tiques por segundo, são ${decimal((m.total / m.hz) * 1e6, 1)} milionésimos de segundo.` },
  ]);
}
