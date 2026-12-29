import { Component, computed, inject } from "@angular/core";
import { Simulador } from "../simulador";
import { vista } from "./vista";

@Component({
  selector: "rv-diagrama",
  templateUrl: "./diagrama.html",
  styleUrl: "./diagrama.css",
})
export class Diagrama {
  private readonly sim = inject(Simulador);
  protected readonly v = this.sim.ver(vista);

  // A RAM é uma quadra de 64 lotes de 1 KB. Só muda quando o programa muda.
  protected readonly lotes = computed(() => {
    const { listing, words } = this.sim.programa();
    const codigo = new Set(listing.filter((l) => !l.text.startsWith(".word")).map((l) => Math.floor(l.addr / 1024)));
    const dados = new Set([...words.keys()].map((a) => Math.floor(a / 1024)));
    return Array.from({ length: 64 }, (_, i) => ({
      i, x: 490 + (i % 8) * 20.75, y: 68 + Math.floor(i / 8) * 12.5,
      uso: codigo.has(i) ? "codigo" : dados.has(i) ? "dados" : "",
      titulo: `0x${(i * 1024).toString(16)} a 0x${(i * 1024 + 1023).toString(16)}`,
    }));
  });
}
