export function trocarParametros(
  mudancas: Record<string, string | null>,
  modo: "push" | "replace" = "replace",
) {
  const u = new URL(window.location.href);
  for (const [k, v] of Object.entries(mudancas)) {
    if (v === null || v === "") u.searchParams.delete(k);
    else u.searchParams.set(k, v);
  }
  const url = `${u.pathname}${u.search}${u.hash}`;
  if (modo === "push") window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
}

export function hrefCom(
  base: string,
  atuais: URLSearchParams,
  mudancas: Record<string, string | null>,
) {
  const p = new URLSearchParams(atuais);
  for (const [k, v] of Object.entries(mudancas)) {
    if (v === null || v === "") p.delete(k);
    else p.set(k, v);
  }
  const q = p.toString();
  return q ? `${base}?${q}` : base;
}
