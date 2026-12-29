// Ponte entre o núcleo e o Angular.
//
// A máquina é um objeto mutável que muda milhares de vezes por segundo. Transformar cada
// registrador num signal custaria caro e contaminaria o núcleo. Em vez disso, este serviço
// é o único que avança a máquina e publica UM contador, `quadro`, no máximo uma vez por
// quadro de animação. Os painéis derivam o que mostram com `ver()` e só recalculam quando
// o contador muda.

import { Injectable, computed, signal } from "@angular/core";
import type { Signal } from "@angular/core";
import { AsmError, assemble } from "../core/assembler.ts";
import type { Assembled } from "../core/assembler.ts";
import { CPU_STATE, DEFAULT_CONFIG, Machine } from "../core/machine.ts";
import type { MachineConfig } from "../core/machine.ts";
import type { Trecho } from "../core/rastro.ts";
import { CATALOGO, MEU_CODIGO, VELOCIDADES } from "./catalogo";
import type { ItemCatalogo } from "./catalogo";

const CICLOS_POR_QUADRO_MAX = 4000; // velocidade "máxima"
const INTERVALO_LENTO_MS = 120;     // métricas, memória e eventos não precisam de 60 Hz
const LIMITE_ATE_O_FIM_MS = 1500;   // não trava a aba

export interface Montagem { ok: boolean; texto: string; linha: number | null }
export interface Situacao { texto: string; tipo: "" | "rodando" | "fim" | "erro" }

@Injectable({ providedIn: "root" })
export class Simulador {
  private readonly _config = signal<MachineConfig>({ ...DEFAULT_CONFIG });
  private readonly _item = signal<ItemCatalogo>(CATALOGO[0]);
  private readonly _programa = signal<Assembled>(assemble(""));
  private readonly _maquina = signal(new Machine());
  private readonly _montagem = signal<Montagem>({ ok: true, texto: "", linha: null });
  private readonly _executando = signal(false);
  private readonly _pontos = signal<ReadonlySet<number>>(new Set());
  private readonly _aviso = signal<string | null>(null);
  private readonly _quadro = signal(0);
  private readonly _quadroLento = signal(0);

  readonly config = this._config.asReadonly();
  readonly item = this._item.asReadonly();
  readonly programa = this._programa.asReadonly();
  readonly maquina = this._maquina.asReadonly();
  readonly montagem = this._montagem.asReadonly();
  readonly executando = this._executando.asReadonly();
  readonly pontosDeParada = this._pontos.asReadonly();
  readonly quadro = this._quadro.asReadonly();

  readonly fonte = signal("");     // texto do editor
  readonly velocidade = signal(2); // índice em VELOCIDADES

  readonly situacao: Signal<Situacao> = computed(() => {
    this._quadro();
    const m = this._maquina(), aviso = this._aviso();
    if (m.halted) {
      return m.cpu.haltReason === "ECALL"
        ? { texto: "Terminou (ECALL)", tipo: "fim" }
        : { texto: `Erro: ${m.cpu.haltReason}`, tipo: "erro" };
    }
    if (this._executando()) return { texto: "Executando", tipo: "rodando" };
    if (aviso) return { texto: aviso, tipo: "" };
    return { texto: m.cycle ? "Pausado" : "Pronto", tipo: "" };
  });

  private meuCodigo: string | null = null; // sobrevive à troca de programa
  private raf = 0;
  private anterior = 0;
  private acumulado = 0;
  private ultimoLento = 0;

  constructor() { this.escolher(CATALOGO[0].chave); }

  /** Deriva um valor da máquina, recalculado a cada quadro publicado. Devolva sempre um valor
      novo: se a função devolver o próprio objeto mutável, o signal o considera igual. */
  ver<T>(f: (m: Machine) => T): Signal<T> {
    return computed(() => { this._quadro(); return f(this._maquina()); });
  }
  /** Igual a `ver`, no ritmo lento. */
  verLento<T>(f: (m: Machine) => T): Signal<T> {
    return computed(() => { this._quadroLento(); return f(this._maquina()); });
  }

  // ── Programa e configuração ──
  escolher(chave: string): void {
    const item = CATALOGO.find((c) => c.chave === chave) ?? CATALOGO[0];
    if (this._item() === MEU_CODIGO) this.meuCodigo = this.fonte();
    this._item.set(item);
    if (item.fonte) this.fonte.set(item.fonte());
    else if (this.meuCodigo !== null) this.fonte.set(this.meuCodigo);
    this._pontos.set(new Set());
    this.reiniciar();
  }

  montarEditor(): boolean {
    this._item.set(MEU_CODIGO);
    this._pontos.set(new Set()); // os endereços podem ter mudado
    return this.reiniciar();
  }

  aplicarConfig(cfg: MachineConfig): boolean {
    this._config.set({ ...cfg });
    return this.reiniciar();
  }

  /** Monta o texto do editor e cria uma máquina nova. Com erro, a máquina atual fica como está. */
  reiniciar(): boolean {
    this.pausar();
    try {
      const programa = assemble(this.fonte());
      const m = new Machine(this._config());
      m.rastro.ligado = true;
      m.load(programa);
      this._programa.set(programa);
      this._maquina.set(m);
      this._montagem.set({ ok: true, texto: `${programa.listing.length} palavras montadas`, linha: null });
    } catch (e) {
      const linha = e instanceof AsmError ? e.line : null;
      const texto = e instanceof Error ? e.message : String(e);
      this._montagem.set({ ok: false, texto: linha ? `Erro na ${texto}` : texto, linha });
      return false;
    }
    this._aviso.set(null);
    this.publicar(true);
    return true;
  }

  alternarPonto(addr: number): void {
    this._pontos.update((atual) => {
      const novo = new Set(atual);
      if (!novo.delete(addr)) novo.add(addr);
      return novo;
    });
  }

  digitar(texto: string): void {
    this._maquina().console.type(texto);
    this.executar();
  }

  // ── Execução ──
  alternar(): void { if (this._executando()) this.pausar(); else this.executar(); }

  executar(): void {
    if (this._executando() || this._maquina().halted) return;
    this._aviso.set(null);
    this._executando.set(true);
    this.anterior = performance.now();
    this.acumulado = 0;
    this.raf = requestAnimationFrame(this.laco);
  }

  pausar(): void {
    if (!this._executando()) return;
    cancelAnimationFrame(this.raf);
    this._executando.set(false);
    this.publicar(true);
  }

  passoCiclo(): void {
    this.pausar();
    this._maquina().tick();
    this.publicar(true);
  }

  passoInstrucao(): void {
    this.pausar();
    const m = this._maquina(), inicio = m.instret;
    for (let i = 0; i < 20_000 && m.instret === inicio; i++) if (!m.tick()) break;
    this.publicar(true);
  }

  ateOFim(): void {
    this.pausar();
    const m = this._maquina(), t0 = performance.now(), limite = this._item().limite;
    this._aviso.set(null);
    for (let i = 0; i < limite; i++) {
      if (!m.tick() || this.parouNoPonto(m)) break;
      if ((i & 4095) === 4095 && performance.now() - t0 > LIMITE_ATE_O_FIM_MS) break;
    }
    this.publicar(true);
  }

  /** Avança até concluir o próximo acesso à memória aceito pelo filtro. Terminado o programa, recomeça uma vez. */
  avancarAte(aceita: (t: Trecho) => boolean): Trecho | null {
    this.pausar();
    if (this._maquina().halted && !this.reiniciar()) return null;
    const m = this._maquina();
    let visto = m.rastro.trechos.at(-1)?.seq ?? 0, achado: Trecho | null = null;
    for (let i = 0; i < this._item().limite && !achado; i++) {
      if (!m.tick()) break;
      // Um ciclo pode concluir dois trechos: um da CPU e um do DMA.
      for (const t of m.rastro.trechos.slice(-2)) if (t.seq > visto) { visto = t.seq; if (!achado && aceita(t)) achado = t; }
    }
    this._aviso.set(achado ? null : "Nenhum acesso desse tipo até aqui");
    this.publicar(true);
    return achado;
  }

  private readonly laco = (agora: number): void => {
    const dt = Math.min(0.1, Math.max(0, agora - this.anterior) / 1000); // aba em segundo plano não acumula atraso
    this.anterior = agora;
    let n = CICLOS_POR_QUADRO_MAX;
    const ritmo = VELOCIDADES[this.velocidade()];
    if (ritmo !== Infinity) {
      this.acumulado += ritmo * dt;
      n = Math.floor(this.acumulado);
      this.acumulado -= n;
    }
    const m = this._maquina();
    for (let i = 0; i < n; i++) {
      if (!m.tick() || this.parouNoPonto(m)) { this.pausar(); return; }
    }
    if (n > 0) this.publicar(false); // sem ciclo novo não há o que redesenhar
    this.raf = requestAnimationFrame(this.laco);
  };

  private parouNoPonto(m: Machine): boolean {
    if (m.cpu.state !== CPU_STATE.FETCH || !this._pontos().has(m.cpu.pc)) return false;
    this._aviso.set(`Parado no ponto 0x${m.cpu.pc.toString(16)}`);
    return true;
  }

  private publicar(tudo: boolean): void {
    this._quadro.update((q) => q + 1);
    const agora = performance.now();
    if (tudo || agora - this.ultimoLento >= INTERVALO_LENTO_MS) {
      this.ultimoLento = agora;
      this._quadroLento.update((q) => q + 1);
    }
  }
}
