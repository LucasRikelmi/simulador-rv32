import { Component, inject, signal } from "@angular/core";
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from "@angular/forms";
import type { AbstractControl, ValidationErrors } from "@angular/forms";
import { DEFAULT_CONFIG, ORIGINAL_CONFIG } from "../../core/machine.ts";
import type { MachineConfig } from "../../core/machine.ts";
import { Simulador } from "../simulador";

type Campo = "cacheType" | "cacheSizeBytes" | "cacheAssoc" | "cacheLineBytes" | "replacement" | "writePolicy"
  | "writeAlloc" | "missPenaltyCycles" | "arbitration" | "busWaitStates" | "dmaBurstBytes" | "timerPeriod";

interface Descricao { nome: Campo; rotulo: string; opcoes?: readonly { valor: MachineConfig[Campo]; rotulo: string }[]; min?: number }
const lista = (...v: number[]) => v.map((valor) => ({ valor, rotulo: String(valor) }));

const CAMPOS: readonly Descricao[] = [
  { nome: "cacheType", rotulo: "Tipo de cache", opcoes: [{ valor: "split", rotulo: "separada (I + D)" }, { valor: "unified", rotulo: "unificada" }] },
  { nome: "cacheSizeBytes", rotulo: "Tamanho (bytes)", opcoes: lista(256, 512, 1024, 2048, 4096, 8192, 16384) },
  { nome: "cacheAssoc", rotulo: "Associatividade (vias)", opcoes: lista(1, 2, 4, 8) },
  { nome: "cacheLineBytes", rotulo: "Linha (bytes)", opcoes: lista(8, 16, 32, 64) },
  { nome: "replacement", rotulo: "Substituição", opcoes: [{ valor: "LRU", rotulo: "LRU" }, { valor: "FIFO", rotulo: "FIFO" }, { valor: "RAND", rotulo: "aleatória" }] },
  { nome: "writePolicy", rotulo: "Política de escrita", opcoes: [{ valor: "WT", rotulo: "write-through" }, { valor: "WB", rotulo: "write-back" }] },
  { nome: "writeAlloc", rotulo: "Alocar na escrita", opcoes: [{ valor: true, rotulo: "sim" }, { valor: false, rotulo: "não" }] },
  { nome: "missPenaltyCycles", rotulo: "Penalidade de falta (ciclos)", min: 1 },
  { nome: "arbitration", rotulo: "Arbitragem", opcoes: [{ valor: "fixed", rotulo: "prioridade da CPU" }, { valor: "round_robin", rotulo: "round-robin" }] },
  { nome: "busWaitStates", rotulo: "Espera do barramento (ciclos)", min: 0 },
  { nome: "dmaBurstBytes", rotulo: "Rajada do DMA (bytes)", opcoes: lista(4, 8, 16, 32, 64) },
  { nome: "timerPeriod", rotulo: "Período inicial do timer (ciclos)", min: 1 },
];

/** Um conjunto precisa caber na cache. O núcleo arredondaria para 1 conjunto e simularia uma cache maior que a pedida. */
export function conjuntoCabe(form: AbstractControl): ValidationErrors | null {
  const { cacheSizeBytes: total, cacheAssoc: vias, cacheLineBytes: linha } = form.value as MachineConfig;
  return total >= vias * linha ? null : { conjunto: `Uma cache de ${total} B não comporta ${vias} vias de ${linha} B.` };
}

@Component({
  selector: "rv-configuracao",
  imports: [ReactiveFormsModule],
  template: `
    <header class="cabeca">
      <h2>Configuração</h2>
      <div class="modelos">
        <button type="button" class="botao" (click)="usar(padrao)">Didática</button>
        <button type="button" class="botao" (click)="usar(original)">Planilha original</button>
      </div>
    </header>
    <form [formGroup]="form" (ngSubmit)="aplicar()">
      @for (c of campos; track c.nome) {
        <label>{{ c.rotulo }}
          @if (c.opcoes) {
            <select [formControlName]="c.nome">
              @for (o of c.opcoes; track o.valor) { <option [ngValue]="o.valor">{{ o.rotulo }}</option> }
            </select>
          } @else {
            <input type="number" [formControlName]="c.nome" [min]="c.min ?? 0" max="1000">
          }
        </label>
      }
      <div class="acoes">
        <button class="botao principal" [disabled]="form.invalid">Aplicar e reiniciar</button>
        <span role="status" [class.erro]="form.invalid">
          @if (form.errors?.["conjunto"]; as erro) { {{ erro }} }
          @else if (form.invalid) { Os campos numéricos aceitam inteiros até 1000. }
          @else if (form.pristine && aplicada()) { Configuração aplicada. }
        </span>
      </div>
    </form>
  `,
  styles: `
    .modelos { display: flex; gap: .35rem; }
    form { display: grid; grid-template-columns: repeat(auto-fill, minmax(12.5rem, 1fr)); gap: .75rem 1rem; }
    label { display: grid; gap: .2rem; align-content: end; font-size: .85rem; color: var(--tinta-2); }
    .ng-invalid:not(form) { border-color: var(--irq); }
    .acoes { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: .75rem; }
    .erro { color: var(--irq-texto); font-weight: 600; }
  `,
})
export class Configuracao {
  private readonly sim = inject(Simulador);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly campos = CAMPOS;
  protected readonly padrao = DEFAULT_CONFIG;
  protected readonly original = ORIGINAL_CONFIG;
  protected readonly aplicada = signal(false);
  protected readonly form = this.montar();

  private montar() {
    const c = this.sim.config();
    const numero = (v: number, min: number) =>
      this.fb.control(v, [Validators.required, Validators.min(min), Validators.max(1000), Validators.pattern(/^\d+$/)]);
    return this.fb.group({
      cacheType: c.cacheType, cacheSizeBytes: c.cacheSizeBytes, cacheAssoc: c.cacheAssoc, cacheLineBytes: c.cacheLineBytes,
      replacement: c.replacement, writePolicy: c.writePolicy, writeAlloc: c.writeAlloc, arbitration: c.arbitration, dmaBurstBytes: c.dmaBurstBytes,
      missPenaltyCycles: numero(c.missPenaltyCycles, 1), busWaitStates: numero(c.busWaitStates, 0), timerPeriod: numero(c.timerPeriod, 1),
    }, { validators: conjuntoCabe });
  }

  protected usar(cfg: Readonly<MachineConfig>): void {
    this.form.patchValue(cfg);
    this.aplicar();
  }

  protected aplicar(): void {
    if (this.form.invalid) return;
    this.sim.aplicarConfig({ ...this.sim.config(), ...this.form.getRawValue() });
    this.form.markAsPristine();
    this.aplicada.set(true);
  }
}
