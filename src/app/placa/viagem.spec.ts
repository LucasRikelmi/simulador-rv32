import { TestBed } from "@angular/core/testing";
import { Simulador } from "../simulador";
import { Viagem } from "./viagem";

describe("Viagem", () => {
  let quadros: FrameRequestCallback[], viagem: Viagem, sim: Simulador;
  const preparar = (menosMovimento: boolean) => {
    quadros = [];
    vi.spyOn(performance, "now").mockReturnValue(0);
    vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => quadros.push(f));
    vi.stubGlobal("cancelAnimationFrame", () => { quadros = []; });
    window.matchMedia = ((q: string) => ({ matches: menosMovimento && q.includes("reduced-motion"), addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
    sim = TestBed.inject(Simulador);
    viagem = TestBed.inject(Viagem);
  };
  const original = window.matchMedia;
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); window.matchMedia = original; });

  it("abre o próximo acesso, toca e para no fim", () => {
    preparar(false);
    viagem.proximo();
    expect(viagem.trecho()).toMatchObject({ tipo: "dado", addr: 0x300, acerto: false });
    for (let ms = 100; quadros.length; ms += 100) quadros.shift()!(ms);
    expect(viagem.linha.acabou()).toBe(true);
    expect(viagem.linha.tocando()).toBe(false);
    expect(viagem.ciclo()).toBe(viagem.trecho()!.fim);
  });

  it("com menos movimento, não toca: cada passo aparece concluído", () => {
    preparar(true);
    viagem.proximo();
    expect(viagem.linha.tocando()).toBe(false);
    expect(viagem.linha.instante().p).toBeGreaterThan(0.99);
    viagem.linha.irPara(3);
    expect(viagem.linha.indice()).toBe(3);
  });

  it("reiniciar ou executar a máquina encerra a viagem", () => {
    preparar(false);
    viagem.proximo();
    sim.reiniciar();
    expect(viagem.trecho()).toBeNull();
    viagem.proximo();
    sim.executar();
    TestBed.tick();
    expect(viagem.trecho()).toBeNull();
  });

  it("filtra o tipo de acesso e avisa quando não há mais nenhum", () => {
    preparar(false);
    sim.escolher("dma");
    viagem.filtro.set("dma");
    viagem.proximo();
    expect(viagem.trecho()).toMatchObject({ tipo: "dma", origem: 0x300, destino: 0x800 });
    sim.escolher("cpucopy");
    viagem.proximo();
    expect(viagem.trecho()).toBeNull();
    expect(viagem.nadaAchado()).toBe(true);
    expect(sim.situacao().texto).toBe("Terminou (ECALL)");
  });
});
