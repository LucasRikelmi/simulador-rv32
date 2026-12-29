import { assemble } from "../../core/assembler.ts";
import { Machine } from "../../core/machine.ts";
import { PROGRAMS } from "../../core/programs.ts";
import { ENTRADA, vista } from "./vista";

const maquina = (fonte: string) => { const m = new Machine(); m.load(assemble(fonte)); return m; };

describe("vista do diagrama", () => {
  it("em toda a cópia por DMA, a rua acesa e o carro acompanham o dono do barramento", () => {
    const m = maquina(PROGRAMS.dma.source(64));
    const donos = new Set<string>();
    while (m.tick()) {
      const v = vista(m);
      if (!v.dono) { expect(v.carro).toBeNull(); continue; }
      donos.add(v.dono);
      expect(v.carro!.x).toBeGreaterThanOrEqual(ENTRADA.mmio);
      expect(v.carro!.x).toBeLessThanOrEqual(ENTRADA.dma);
      if (v.dono === "dma") expect(v.ruas).toMatchObject({ dma: "dma", ram: "dma" });
    }
    expect([...donos].sort()).toEqual(["cpu", "dma"]);
    expect(vista(m).dma).toMatchObject({ estado: "terminou", restam: "0 B", progresso: 1 });
  });

  it("escrita no LED acende a rua do LED, e não a da RAM", () => {
    const m = maquina("li t0, 0x10000300\nli t1, 1\nsw t1, 0(t0)\necall");
    let viu = false;
    while (m.tick()) {
      const v = vista(m);
      if (v.ruas.led) { viu = true; expect(v.ruas.mmio).toBe("cpu"); expect(v.ruas.ram).toBeUndefined(); }
    }
    expect(viu).toBe(true);
    expect(vista(m).led).toEqual({ aceso: true, texto: "1 troca" });
  });
});
