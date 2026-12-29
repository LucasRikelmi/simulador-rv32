import { TestBed } from "@angular/core/testing";
import { SeletorTema } from "./seletor-tema";
import { Tema } from "./tema";

describe("tema", () => {
  afterEach(() => { document.cookie = "tema=; Max-Age=0; Path=/"; delete document.documentElement.dataset["theme"]; });

  it("lê a escolha salva pelos outros projetos", () => {
    document.cookie = "tema=dark; Path=/";
    expect(TestBed.inject(Tema).escolha()).toBe("dark");
    expect(document.documentElement.dataset["theme"]).toBe("dark");
  });

  it("escolher um tema muda a página e grava o cookie; seguir o sistema também fica gravado", async () => {
    const f = TestBed.createComponent(SeletorTema);
    await f.whenStable();
    const opcao = (v: string) => (f.nativeElement as HTMLElement).querySelector<HTMLInputElement>(`input[value=${v}]`)!;
    expect(opcao("dark").checked).toBe(true); // sem escolha salva, escuro
    opcao("light").click();
    expect(document.documentElement.dataset["theme"]).toBe("light");
    expect(document.cookie).toContain("tema=light");
    opcao("system").click();
    expect(document.documentElement.dataset["theme"]).toBe("system");
  });
});
