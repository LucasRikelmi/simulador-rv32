import { bootstrapApplication } from "@angular/platform-browser";
import { provideBrowserGlobalErrorListeners } from "@angular/core";
import { App } from "./app/app";
import { SeletorTema } from "./app/seletor-tema";

// O texto da página é HTML estático em index.html, visível antes do JavaScript. O Angular assume
// dois pontos dela, com a mesma injeção de dependência: o simulador e o seletor de tema.
bootstrapApplication(App, { providers: [provideBrowserGlobalErrorListeners()] })
  .then((app) => app.bootstrap(SeletorTema))
  .catch((e: unknown) => console.error(e));
