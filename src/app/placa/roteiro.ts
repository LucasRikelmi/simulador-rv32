// Transforma um acesso registrado pelo núcleo nos passos da animação. Função pura.
// Todos os números do texto saem do registro: endereço, conjunto, via, valores e ciclos.
import { REG_NAMES, decode, disasm } from "../../core/assembler.ts";
import type { MachineConfig } from "../../core/machine.ts";
import type { AcessoCpu, RajadaDma, Trecho } from "../../core/rastro.ts";
import { hex } from "../formato";
import type { Peca } from "./planta";
import { periferico } from "./vista";

export type Cena =
  | { tipo: "origem" }                          // CPU ou DMA monta o pedido
  | { tipo: "campos" }                          // endereço em bits: tag, conjunto e byte
  | { tipo: "consulta" }                        // o conjunto compara as tags
  | { tipo: "espera" }                          // barramento ocupado
  | { tipo: "pulso"; de: Peca; ate: Peca; palavras: number[] }
  | { tipo: "ram"; addr: number; palavras: number[]; gravar: boolean }
  | { tipo: "instala" }                         // a linha muda dentro da cache
  | { tipo: "efeito"; peca: Peca }              // o periférico responde
  | { tipo: "fim" };

export interface Passo {
  titulo: string;
  texto: string;
  segundos: number;
  ciclos: [de: number, ate: number]; // ciclo da máquina no começo e no fim do passo
  cena: Cena;
}

const NOMES: Record<Peca, string> = {
  cpu: "CPU", l1i: "L1I", l1d: "L1D", ram: "RAM", dma: "DMA", timer: "timer", console: "console", led: "LED", pic: "controlador de interrupções",
};
const artigo = (p: Peca) => (p === "cpu" || p === "ram" || p.startsWith("l1") ? "a " : "o ") + NOMES[p];
const curto = (addr: number) => hex(addr, addr > 0xffff ? 8 : 4);
export const ciclos = (n: number) => `${n} ${n === 1 ? "ciclo" : "ciclos"}`;

export const pecaCache = (t: AcessoCpu): Peca => (t.cache === "L1I" ? "l1i" : "l1d");

/** Registrador base, deslocamento e registrador de dados de um LW/SW. */
export function operandos(t: AcessoCpu) {
  const d = decode(t.ir), imm = t.escrita ? d.immS : d.immI;
  return { base: REG_NAMES[d.rs1], valorBase: (t.addr - imm) >>> 0, imm, reg: REG_NAMES[t.escrita ? d.rs2 : d.rd] };
}

export function custo(t: Trecho): number { return t.fim - t.inicio + 1; }

/** Uma linha sobre o trecho, para a lista de acessos. */
export function rotulo(t: Trecho): { nome: string; resultado: string } {
  if (t.tipo === "dma") return { nome: `DMA ${curto(t.origem)} → ${curto(t.destino)}`, resultado: `${t.palavras.length * 4} B, ${ciclos(custo(t))}` };
  const nome = `${t.tipo === "busca" ? "busca" : t.escrita ? "sw" : "lw"} ${curto(t.addr)}`;
  return { nome, resultado: `${t.tipo === "periferico" ? "direto" : t.acerto ? "acerto" : "falta"}, ${ciclos(custo(t))}` };
}

export function roteiro(t: Trecho, cfg: MachineConfig): Passo[] {
  return t.tipo === "dma" ? daRajada(t, cfg) : t.tipo === "periferico" ? doPeriferico(t) : daMemoria(t, cfg);
}

/** Acumula os passos e o ciclo em que cada um termina. */
class Fita {
  readonly passos: Passo[] = [];
  private agora: number;
  constructor(inicio: number) { this.agora = inicio; }
  por(segundos: number, gasta: number, cena: Cena, titulo: string, texto: string): void {
    this.passos.push({ titulo, texto, segundos, ciclos: [this.agora, this.agora + gasta], cena });
    this.agora += gasta;
  }
}

function origem(f: Fita, t: AcessoCpu): void {
  if (t.tipo === "busca") {
    f.por(2.4, 0, { tipo: "origem" }, "A CPU precisa da próxima instrução",
      `O PC vale ${curto(t.pc)}. Antes de executar qualquer coisa, a CPU lê esse endereço.`);
    return;
  }
  const o = operandos(t);
  f.por(2.8, 0, { tipo: "origem" }, t.escrita ? `A CPU quer gravar ${o.reg}` : `A CPU quer ler para ${o.reg}`,
    `A instrução é ${disasm(t.ir, t.pc)}. O registrador ${o.base} guarda ${curto(o.valorBase)}; com o deslocamento ${o.imm}, o endereço é ${curto(t.addr)}.`);
}

function espera(f: Fita, n: number, quem: string, outro: string): void {
  if (n > 0) f.por(2.2, n, { tipo: "espera" }, `Barramento ocupado: ${ciclos(n)} de espera`, `${quem} pediu o barramento, mas ele está com ${outro}. Só um dos dois usa as trilhas por vez.`);
}

function daMemoria(t: AcessoCpu, cfg: MachineConfig): Passo[] {
  const f = new Fita(t.inicio), l1 = pecaCache(t), nome = t.cache!;
  const bytes = t.linha.length * 4, inicioLinha = t.addr - (t.addr % bytes), i = (t.addr - inicioLinha) / 4;
  const P = cfg.missPenaltyCycles;
  const parte = (x: number) => Math.round(P * x);
  const alocou = !t.acerto && t.via >= 0;
  const naRam = t.escrita && (cfg.writePolicy === "WT" || t.via < 0);

  origem(f, t);
  f.por(3, 0, { tipo: "campos" }, "Os 32 bits viram três campos",
    `O conjunto diz onde procurar na cache: ${t.conjunto}. A tag ${hex(t.tag, 1)} diz se a linha achada é a certa. O byte ${t.addr % bytes} escolhe a palavra dentro da linha.`);
  f.por(1.3, 0, { tipo: "pulso", de: "cpu", ate: l1, palavras: t.escrita ? [t.addr, t.valor] : [t.addr] }, `O pedido vai para a ${nome}`,
    t.escrita ? "Seguem o endereço e o valor. Traço forte é bit 1, traço fraco é bit 0." : "Cada trilha leva um bit do endereço. Traço forte é bit 1, traço fraco é bit 0.");

  const validas = t.vias.filter((v) => v.valida).length;
  f.por(3, 0, { tipo: "consulta" }, t.acerto ? `Acerto na via ${t.via}` : `Falta: a linha não está no conjunto ${t.conjunto}`,
    t.acerto ? `A tag guardada na via ${t.via} é ${hex(t.tag, 1)}, igual à do endereço. ${t.escrita ? "A linha já está aqui." : "O dado já está aqui e a RAM nem fica sabendo."}`
      : validas === 0 ? `As ${t.vias.length} vias do conjunto estão vazias. É preciso ir até a RAM.`
        : `A cache compara as ${t.vias.length} vias ao mesmo tempo e nenhuma tem a tag ${hex(t.tag, 1)}. É preciso ir até a RAM.`);

  if (t.transacoes > 0) espera(f, t.espera, "A cache", "o DMA");

  if (t.devolveu) {
    const v = t.vias[t.via], bitsTag = Math.log2(bytes) + Math.log2(conjuntos(cfg));
    const saiu = ((v.tag << bitsTag) | (t.conjunto * bytes)) >>> 0;
    f.por(2.2, P, { tipo: "pulso", de: l1, ate: "ram", palavras: [saiu] }, "Antes, a linha antiga volta para a RAM",
      `A via ${t.via} guarda a linha ${curto(saiu)}, alterada e ainda não gravada. Ela precisa sair primeiro, e isso custa ${ciclos(P)}.`);
  }
  if (alocou) {
    f.por(2.2, parte(0.3), { tipo: "pulso", de: l1, ate: "ram", palavras: [inicioLinha] }, "O endereço desce para o barramento",
      `A cache pede a linha inteira, de ${curto(inicioLinha)} a ${curto(inicioLinha + bytes - 1)}. Enquanto isso, a CPU fica parada.`);
    f.por(3.4, parte(0.6) - parte(0.3), { tipo: "ram", addr: inicioLinha, palavras: t.linha.map((w, k) => (t.escrita && k === i ? t.antes : w)), gravar: false },
      `Na RAM, bloco ${t.addr >>> 10} de 64`, `A linha tem ${bytes} bytes: ${t.linha.length} palavras seguidas. Vem tudo junto, porque quem usa uma palavra costuma usar a vizinha.`);
    f.por(2.6, P - parte(0.6), { tipo: "pulso", de: "ram", ate: l1, palavras: t.linha.map((w, k) => (t.escrita && k === i ? t.antes : w)) }, "A linha volta para a cache",
      `São ${t.linha.length} palavras de 32 bits. A ida e a volta custam ${ciclos(P)}.`);
  }
  if (alocou || (t.escrita && t.acerto)) {
    const troca = alocou && t.vias[t.via].valida;
    const guarda = alocou ? `A linha entra na via ${t.via}${troca ? ", no lugar da que estava lá" : ", que estava vazia"}.` : `A palavra ${i} da linha muda na via ${t.via}.`;
    f.por(2.2, 0, { tipo: "instala" }, alocou ? `Guardada no conjunto ${t.conjunto}, via ${t.via}` : "A cópia da cache é atualizada",
      guarda + (!t.escrita ? " O próximo acesso a ela será um acerto." : cfg.writePolicy === "WB" ? " Com write-back, a RAM só recebe o valor quando esta linha sair." : " Com write-through, a RAM recebe o valor em seguida."));
  }
  if (naRam) {
    f.por(2.2, parte(0.5), { tipo: "pulso", de: l1, ate: "ram", palavras: [t.addr, t.valor] }, "O valor segue para a RAM",
      t.via < 0 ? "Sem alocação na escrita, a cache não guarda a linha: o valor passa direto." : "Write-through: toda escrita também vai até a RAM.");
    f.por(3, P - parte(0.5), { tipo: "ram", addr: t.addr, palavras: [t.valor], gravar: true }, `Gravado em ${curto(t.addr)}`,
      `A palavra valia ${hex(t.antes)} e passa a valer ${hex(t.valor)}. Mais ${ciclos(P)}.`);
  }
  if (!t.escrita) {
    f.por(1.3, 0, { tipo: "pulso", de: l1, ate: "cpu", palavras: [t.valor] }, t.tipo === "busca" ? "A instrução chega à CPU" : "Só a palavra pedida segue para a CPU",
      `Da linha inteira, vai a palavra ${i}: ${hex(t.valor)}.`);
  }
  const total = custo(t), minimo = cfg.cacheHitCycles;
  f.por(3.6, t.fim - f.passos.at(-1)!.ciclos[1], { tipo: "fim" },
    t.escrita ? `Escrita concluída em ${ciclos(total)}` : `${t.tipo === "busca" ? "Instrução pronta" : `${operandos(t).reg} recebe o valor`} em ${ciclos(total)}`,
    total > minimo ? `Um acesso resolvido só na cache custaria ${ciclos(minimo)}. A diferença é o preço de ir até a RAM.` : "Este é o caminho curto. É para ele acontecer quase sempre que a cache existe.");
  return f.passos;
}

const conjuntos = (cfg: MachineConfig) => Math.max(1, Math.floor(cfg.cacheSizeBytes / cfg.cacheLineBytes / cfg.cacheAssoc));

function doPeriferico(t: AcessoCpu): Passo[] {
  const f = new Fita(t.inicio), alvo: Peca = periferico(t.addr), resto = custo(t) - 1 - t.espera;
  origem(f, t);
  f.por(2.6, 0, { tipo: "campos" }, "Este endereço não é memória", `Acima de 0x10000000 ficam os periféricos. O endereço ${hex(t.addr)} é d${artigo(alvo)}, então o pedido nem passa pela cache.`);
  espera(f, t.espera, "A CPU", "o DMA");
  f.por(2.2, t.escrita ? resto : Math.ceil(resto / 2), { tipo: "pulso", de: "cpu", ate: alvo, palavras: t.escrita ? [t.addr, t.valor] : [t.addr] },
    "Direto pelo barramento", t.escrita ? `Vão o endereço e o valor ${hex(t.valor)}.` : "Vai só o endereço. O valor vem na volta.");
  f.por(2.4, 0, { tipo: "efeito", peca: alvo }, t.escrita ? `${maiuscula(artigo(alvo))} recebe ${t.valor >>> 0 > 0xffff ? hex(t.valor) : t.valor}` : `${maiuscula(artigo(alvo))} responde`,
    t.escrita ? "Para o programa foi um SW comum. Para a placa, foi um comando." : `O registrador do dispositivo vale ${hex(t.valor)}.`);
  if (!t.escrita) f.por(2.2, resto - Math.ceil(resto / 2), { tipo: "pulso", de: alvo, ate: "cpu", palavras: [t.valor] }, "O valor volta para a CPU", `Chega ${hex(t.valor)}.`);
  f.por(3, t.fim - f.passos.at(-1)!.ciclos[1], { tipo: "fim" }, `${t.escrita ? "Comando entregue" : `${operandos(t).reg} recebe o valor`} em ${ciclos(custo(t))}`,
    "Periférico não vai para a cache: o valor pode mudar sozinho, e uma cópia guardada estaria errada.");
  return f.passos;
}

function daRajada(t: RajadaDma, cfg: MachineConfig): Passo[] {
  const f = new Fita(t.inicio), n = t.palavras.length, bytes = n * 4;
  f.por(2.8, 0, { tipo: "origem" }, `O DMA quer copiar ${bytes} bytes`, `De ${curto(t.origem)} para ${curto(t.destino)}. A CPU só deu a ordem: daqui em diante ela não participa.`);
  espera(f, t.espera, "O DMA", "a CPU");
  const resto = custo(t) - 1 - t.espera, a = Math.floor(resto / 2);
  f.por(1.9, Math.min(a, cfg.busWaitStates), { tipo: "pulso", de: "dma", ate: "ram", palavras: [t.origem] }, "O endereço de origem vai para a RAM", "O DMA é o dono do barramento durante a rajada inteira.");
  f.por(3, 0, { tipo: "ram", addr: t.origem, palavras: t.palavras, gravar: false }, `Leitura no bloco ${t.origem >>> 10} da RAM`, `${n === 1 ? "Uma palavra" : `${n} palavras seguidas`}, a partir de ${curto(t.origem)}.`);
  f.por(2.2, a - Math.min(a, cfg.busWaitStates), { tipo: "pulso", de: "ram", ate: "dma", palavras: t.palavras }, "As palavras passam pelo DMA", "Neste modelo, ler e gravar uma palavra cabem no mesmo ciclo. A animação separa os dois para dar para ver.");
  f.por(2.2, resto - a, { tipo: "pulso", de: "dma", ate: "ram", palavras: t.palavras }, "E voltam para outro endereço", `O destino é ${curto(t.destino)}. Nada passou pela CPU nem pela cache.`);
  f.por(3, 0, { tipo: "ram", addr: t.destino, palavras: t.palavras, gravar: true }, `Gravado no bloco ${t.destino >>> 10} da RAM`, "Se a cache tivesse uma cópia antiga deste destino, ela já teria sido invalidada no início da transferência.");
  f.por(3.2, t.fim - f.passos.at(-1)!.ciclos[1], { tipo: "fim" }, `${bytes} bytes em ${ciclos(custo(t))}`, t.restam > 0 ? `Faltam ${t.restam} bytes. O DMA solta o barramento e pede de novo na próxima rajada.` : "Era a última rajada. O DMA avisa a CPU com uma interrupção.");
  return f.passos;
}

const maiuscula = (s: string) => s[0].toUpperCase() + s.slice(1);

export interface Instante { passo: number; p: number }
export const duracao = (passos: readonly Passo[]): number => passos.reduce((s, x) => s + x.segundos, 0);
/** Passo e progresso (0 a 1) num instante da linha do tempo. */
export function instante(passos: readonly Passo[], tempo: number): Instante {
  let t = Math.max(0, tempo);
  for (let i = 0; i < passos.length; i++) {
    if (t < passos[i].segundos || i === passos.length - 1) return { passo: i, p: Math.min(1, t / passos[i].segundos) };
    t -= passos[i].segundos;
  }
  return { passo: 0, p: 0 };
}
/** Ciclo da máquina mostrado naquele instante. */
export function cicloEm(passo: Passo, p: number): number {
  const [de, ate] = passo.ciclos;
  return de + Math.floor((ate - de) * p + 1e-9);
}

/** As palavras que passavam pelo barramento enquanto `t` esperava. */
export function ocupante(t: Trecho, trechos: readonly Trecho[]): number[] {
  if (t.espera === 0) return [];
  const outro = trechos.find((o) => (o.tipo === "dma") !== (t.tipo === "dma") && o.inicio <= t.inicio + t.espera && o.fim >= t.inicio && (o.tipo === "dma" || !o.acerto || o.transacoes > 0));
  return !outro ? [] : outro.tipo === "dma" ? outro.palavras : outro.linha.length && !outro.escrita ? outro.linha : [outro.valor];
}
