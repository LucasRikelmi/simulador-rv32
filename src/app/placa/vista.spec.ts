import { assemble } from "../../core/assembler.ts";
import { Machine } from "../../core/machine.ts";
import { PROGRAMS } from "../../core/programs.ts";
import { vista } from "./vista";

const maquina = (fonte: string) => { const m = new Machine(); m.load(assemble(fonte)); return m; };

describe("placa ao vivo", () => {
  it("em toda a cópia por DMA, o tráfego acompanha o dono do barramento", () => {
    const m = maquina(PROGRAMS.dma.source(64));
    const donos = new Set<string>();
    while (m.tick()) {
      const { dono, trafego } = vista(m);
      expect(trafego?.mestre ?? null).toBe(dono);
      if (!trafego) continue;
      donos.add(trafego.mestre);
      expect(trafego.p).toBeGreaterThanOrEqual(0);
      expect(trafego.p).toBeLessThanOrEqual(1);
      if (dono === "dma") expect([trafego.de, trafego.ate].sort()).toEqual(["dma", "ram"]);
    }
    expect([...donos].sort()).toEqual(["cpu", "dma"]);
    expect(vista(m).dma).toMatchObject({ estado: "terminou", restam: "0 B", progresso: 1 });
  });

  it("escrita no LED vai da CPU ao LED, sem passar pela RAM", () => {
    const m = maquina("li t0, 0x10000300\nli t1, 1\nsw t1, 0(t0)\necall");
    let viu = false;
    while (m.tick()) {
      const t = vista(m).trafego;
      if (t?.ate === "led") { viu = true; expect(t.de).toBe("cpu"); }
    }
    expect(viu).toBe(true);
    expect(vista(m).led).toEqual({ aceso: true, texto: "1 troca" });
  });
});
