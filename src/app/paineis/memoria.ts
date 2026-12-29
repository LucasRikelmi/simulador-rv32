import { Component, computed, inject, signal } from "@angular/core";
import { MAP } from "../../core/machine.ts";
import { Simulador } from "../simulador";

const LINHAS = 8, BYTES = LINHAS * 16;

@Component({
  selector: "rv-memoria",
  template: `
    <header class="cabeca">
      <h2>Memória</h2>
      <label>a partir de <input size="7" spellcheck="false" [value]="texto()" (change)="texto.set(campo.value)" #campo [attr.aria-invalid]="base() === null"></label>
    </header>
    <div class="rolagem" tabindex="0" role="group" aria-label="Conteúdo da memória">
      <table>
        @for (l of linhas(); track l.addr) {
          <tr>
            <th scope="row">{{ l.addr }}</th>
            @for (p of l.palavras; track $index) { <td [class.zero]="p.valor === '00000000'" [class.dma]="p.dma">{{ p.valor }}</td> }
          </tr>
        }
      </table>
    </div>
    <p class="dica">
      @if (base() === null) { Endereço inválido. Use hexadecimal, como 0x300. } @else { Em destaque, a palavra que o DMA acabou de mover. }
    </p>
  `,
  styles: `
    label { font-size: .9rem; color: var(--tinta-2); } input { width: 6rem; font-family: var(--codigo); }
    .rolagem { overflow-x: auto; }
    table { border-spacing: 0; font: .8rem/1.75 var(--codigo); }
    th { padding-right: .9rem; font-weight: 400; color: var(--tinta-2); } td { padding: 0 .35rem; }
    .zero { color: var(--borda); } .dma { background: var(--dma); color: var(--sobre-dma); }
  `,
})
export class Memoria {
  protected readonly texto = signal("0x300");
  protected readonly base = computed(() => {
    const t = this.texto().trim();
    if (!/^(0x)?[0-9a-f]+$/i.test(t)) return null;
    return Math.min(MAP.RAM_SIZE - BYTES, Math.floor(parseInt(t, 16) / 16) * 16);
  });

  protected readonly linhas = inject(Simulador).verLento((m) => {
    const base = this.base() ?? 0;
    const movidas = m.dma.state === 1 ? [m.dma.cur.src - 4, m.dma.cur.dst - 4] : [];
    return Array.from({ length: LINHAS }, (_, l) => {
      const inicio = base + l * 16;
      return {
        addr: inicio.toString(16).padStart(4, "0"),
        palavras: [0, 4, 8, 12].map((d) => ({
          valor: (m.ram32(inicio + d) >>> 0).toString(16).padStart(8, "0"),
          dma: movidas.includes(inicio + d),
        })),
      };
    });
  });
}
