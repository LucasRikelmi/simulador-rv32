import { TestBed } from "@angular/core/testing";
import { DEFAULT_CONFIG } from "../core/machine.ts";
import { Simulador } from "./simulador";

describe("Simulador", () => {
  let sim: Simulador;
  let quadros: FrameRequestCallback[];
  const quadro = (ms: number) => quadros.shift()?.(ms);

  beforeEach(() => {
    quadros = [];
    vi.spyOn(performance, "now").mockReturnValue(0);
    vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => quadros.push(f));
    vi.stubGlobal("cancelAnimationFrame", () => { quadros = []; });
    sim = TestBed.inject(Simulador);
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("começa com um programa montado e parado no ciclo 0", () => {
    expect(sim.montagem().ok).toBe(true);
    expect(sim.maquina().cycle).toBe(0);
    expect(sim.situacao().texto).toBe("Pronto");
  });

  it("respeita a velocidade e publica no máximo uma vez por quadro", () => {
    sim.velocidade.set(5); // 2000 ciclos/s
    sim.escolher("timer");
    sim.executar();
    const antes = sim.quadro();
    quadro(50);
    expect(sim.maquina().cycle).toBe(100);
    expect(sim.quadro()).toBe(antes + 1);
    quadro(50.1); // menos de um ciclo: nada a redesenhar
    expect(sim.quadro()).toBe(antes + 1);
  });

  it("depois de uma pausa longa da aba, não tenta recuperar o atraso", () => {
    sim.velocidade.set(5);
    sim.escolher("timer");
    sim.executar();
    quadro(60_000);
    expect(sim.maquina().cycle).toBe(200);
  });

  it("para no ponto de parada e continua depois dele", () => {
    sim.escolher("cpucopy");
    sim.alternarPonto(0x18); // início do laço
    sim.ateOFim();
    expect(sim.maquina().cpu.pc).toBe(0x18);
    expect(sim.situacao().texto).toBe("Parado no ponto 0x18");
    sim.alternarPonto(0x18);
    sim.ateOFim();
    expect(sim.situacao().tipo).toBe("fim");
  });

  it("com erro de montagem, informa a linha e preserva a máquina atual", () => {
    const m = sim.maquina();
    sim.fonte.set("nop\n  xyz a0");
    expect(sim.montarEditor()).toBe(false);
    expect(sim.montagem().linha).toBe(2);
    expect(sim.maquina()).toBe(m);
  });

  it("guarda o código do editor ao trocar de programa", () => {
    sim.fonte.set("ecall");
    sim.montarEditor();
    sim.escolher("dma");
    expect(sim.fonte()).not.toBe("ecall");
    sim.escolher("custom");
    expect(sim.fonte()).toBe("ecall");
  });

  it("aplicar configuração cria uma máquina nova com ela", () => {
    sim.aplicarConfig({ ...DEFAULT_CONFIG, cacheAssoc: 4 });
    expect(sim.maquina().dcache.assoc).toBe(4);
    expect(sim.maquina().cycle).toBe(0);
  });
});
