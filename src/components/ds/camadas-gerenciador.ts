export type MotivoFechar = "botao" | "esc" | "veu" | "historico";

interface Camada {
  id: string;
  elemento: () => HTMLElement | null;
  origem: Element | null;
  comHistorico: boolean;
  pedirFechar: (motivo: MotivoFechar) => void;
}

const pilha: Camada[] = [];
const ouvintesAbertura = new Set<() => void>();
let voltasPendentes = 0;
const aposVoltar: Array<() => void> = [];
let ouvindo = false;

function raizApp(): HTMLElement | null {
  return document.getElementById("app");
}

function atualizarInert() {
  const app = raizApp();
  if (app) app.inert = pilha.length > 0;
  pilha.forEach((c, i) => {
    const el = c.elemento();
    if (el) el.inert = i < pilha.length - 1;
  });
  document.documentElement.classList.toggle("mz-com-camada", pilha.length > 0);
}

function aoTeclar(e: KeyboardEvent) {
  if (e.key !== "Escape" || e.defaultPrevented || pilha.length === 0) return;
  e.preventDefault();
  pilha[pilha.length - 1]!.pedirFechar("esc");
}

function aoVoltarHistorico() {
  if (voltasPendentes > 0) {
    voltasPendentes--;
    if (voltasPendentes === 0) aposVoltar.splice(0).forEach((f) => f());
    return;
  }
  const atual = (window.history.state as { mzCamada?: string } | null)?.mzCamada;
  for (let i = pilha.length - 1; i >= 0; i--) {
    const c = pilha[i]!;
    if (!c.comHistorico) continue;
    if (c.id === atual) break;
    c.pedirFechar("historico");
    break;
  }
}

function ouvir() {
  if (ouvindo) return;
  ouvindo = true;
  window.addEventListener("keydown", aoTeclar);
  window.addEventListener("popstate", aoVoltarHistorico);
}

let contador = 0;
export function novoIdCamada() {
  contador += 1;
  return `camada-${contador}`;
}

export function abrirCamada(c: Omit<Camada, "origem">) {
  ouvir();
  const origem = document.activeElement;
  pilha.push({ ...c, origem });
  if (c.comHistorico) {
    window.history.pushState({ mzCamada: c.id }, "");
  }
  atualizarInert();
  ouvintesAbertura.forEach((f) => f());
}

export function aoAbrirCamada(fn: () => void): () => void {
  ouvintesAbertura.add(fn);
  return () => {
    ouvintesAbertura.delete(fn);
  };
}

export function reporHistorico(id: string) {
  window.history.pushState({ mzCamada: id }, "");
}

export function fecharCamada(id: string, pelaInterface: boolean) {
  const i = pilha.findIndex((c) => c.id === id);
  if (i < 0) return;
  const [c] = pilha.splice(i, 1);
  if (c!.comHistorico && pelaInterface) {
    const estado = window.history.state as { mzCamada?: string } | null;
    if (estado?.mzCamada === id) {
      voltasPendentes++;
      window.history.back();
    }
  }
  atualizarInert();
  devolverFoco(c!.origem);
}

function devolverFoco(origem: Element | null) {
  requestAnimationFrame(() => {
    if (pilha.length > 0) return;
    if (origem instanceof HTMLElement && document.contains(origem)) {
      origem.focus({ preventScroll: true });
      return;
    }
    focarTituloDaPagina();
  });
}

export function focarTituloDaPagina() {
  const titulo = [...document.querySelectorAll<HTMLElement>("#conteudo h1, main h1")].find((h) => h.getClientRects().length > 0);
  if (!titulo) return;
  if (!titulo.hasAttribute("tabindex")) titulo.setAttribute("tabindex", "-1");
  titulo.focus({ preventScroll: true });
}

export function liberarHistorico(id: string): Promise<void> {
  return new Promise((resolver) => {
    const estado = window.history.state as { mzCamada?: string } | null;
    if (estado?.mzCamada !== id) {
      resolver();
      return;
    }
    voltasPendentes++;
    aposVoltar.push(resolver);
    window.history.back();
  });
}

export function depoisDoHistorico(fn: () => void) {
  if (voltasPendentes === 0) fn();
  else aposVoltar.push(fn);
}
