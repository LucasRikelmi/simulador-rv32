import { PROGRAMS } from "../../../core/programs.ts";
import { decimal } from "../../formato";
import { COR } from "../../placa/pincel";
import type { Bloco } from "../cena";
import type { Vaga } from "../maquete";
import { buscas, ciclos, custo, passeio, rodar } from "./base";
import type { Passeio } from "./base";

export function medirTecla() {
  const m = rodar(PROGRAMS.console.source());
  m.run(200); // tempo para o programa se preparar e dormir
  const antes = m.cycle;
  m.console.type("a");
  m.run(2000, (x) => x.console.output !== "");
  const rotina = buscas(m.rastro.trechos).find((t) => t.inicio > antes)!;
  // Nos `ciclos` antes da rotina, o processador larga o que fazia e anota onde parou.
  return { atender: rotina.inicio - antes - 1, rotina: custo(rotina), total: m.cycle - antes, hz: m.cfg.clockHz, saida: m.console.output };
}

const ordem = (texto: string): Bloco => ({ cor: COR.codigo, texto }), letra = (texto: string): Bloco => ({ cor: COR.parado, texto });
const ORDENS = [ordem("1"), ordem("2"), ordem("3"), ordem("4")], A97 = letra("97"), A65 = letra("65");

export function tecla(m = medirTecla()): Passeio {
  const teclas = ["q", "w", "e", "r", "a", "s", "d", "f"].map((texto, n): [Vaga, Bloco] => [`teclado:${n}`, { cor: "#8fa1bd", texto }]);
  const inicio = new Map<Vaga, Bloco>([...teclas, ...ORDENS.map((o, n): [Vaga, Bloco] => [`ram:${n + 7}`, o])]);
  return passeio({
    chave: "tecla", rotulo: "Uma tecla", programa: "console",
    titulo: "O que acontece quando você aperta uma tecla",
    resumo: "A letra parece surgir na hora. No meio do caminho, o processador foi acordado, consultou ordens e fez uma conta.",
  }, { vagasCache: 4, inicio }, [
    { titulo: "O processador está dormindo", peca: "cpu", foco: "tudo",
      texto: "Sem nada para fazer, ele para e economiza energia. Alguém vai precisar acordá-lo." },
    { titulo: "Você aperta a letra a", peca: "teclado", foco: "teclado", aperta: { vaga: "teclado:4", em: 1 }, nasce: [{ vaga: "teclado:4", bloco: A97, em: 2 }],
      texto: "O teclado não manda um desenho da letra. Manda um número: o a minúsculo é o 97." },
    { titulo: "A campainha toca", peca: "aviso", foco: "tudo", sinal: { de: "teclado", nome: "tecla!" },
      texto: `É uma interrupção. O processador anota onde estava, para poder voltar depois, e atende em ${ciclos(m.atender)}.` },
    { titulo: "Ele procura o que fazer nesse caso", peca: "cache", foco: "viagem",
      viagens: ORDENS.map((bloco, n) => ({ bloco, de: `ram:${n + 7}` as const, para: `cache:${n}` as const, sai: 0.7 + n * 0.32, dura: 3.6 })),
      texto: `Existe uma lista de ordens só para tecla apertada. Ela estava na RAM, e a primeira ordem levou ${ciclos(m.rotina)} para chegar.` },
    { titulo: "Agora sim, ele busca a letra", peca: "barramento", foco: "viagem",
      viagens: [{ bloco: A97, de: "teclado:4", para: "cpu:0", sai: 0.7, dura: 3.5 }],
      texto: "O 97 estava esperando no teclado. Vai pelo mesmo corredor que os dados da RAM usam." },
    { titulo: "97 vira 65", peca: "cpu", foco: "cpu",
      viagens: [{ bloco: A97, de: "cpu:0", para: "cpu:conta", sai: 0.7, dura: 1.2, leva: true, funde: true }, { bloco: A65, de: "cpu:conta", para: "cpu:1", sai: 3, dura: 1.1, leva: true }],
      nasce: [{ vaga: "cpu:conta", bloco: A65, em: 1.85 }],
      texto: "Este programa troca minúsculas por maiúsculas. Para o computador, isso é só uma conta: 97 menos 32 dá 65, o código do A." },
    { titulo: "A letra aparece", peca: "tela", foco: "viagem",
      viagens: [{ bloco: A65, de: "cpu:1", para: "tela:letra", sai: 0.7, dura: 2.8, funde: true }],
      nasce: [{ vaga: "tela:letra", bloco: { cor: COR.texto, texto: m.saida }, em: 3.45 }],
      texto: "Só aqui o número ganha forma. A tela sabe que o 65 se desenha assim." },
    { titulo: `Da tecla à letra, ${ciclos(m.total)}`, peca: null, foco: "tudo",
      texto: `São ${decimal((m.total / m.hz) * 1e6, 1)} milionésimos de segundo. O processador volta ao ponto que tinha anotado e dorme de novo, até a próxima tecla.` },
  ]);
}
