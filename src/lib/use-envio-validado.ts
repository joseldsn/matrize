"use client";

import { useCallback, useEffect, useState, useTransition, type FormEvent } from "react";

import { temErros, valoresDoFormulario, type ErrosCampos } from "@/lib/formularios";

export function useEnvioValidado<C extends string>({
  enviar,
  campos,
  validar,
  estado,
}: {
  enviar: (dados: FormData) => void;
  campos: readonly C[];
  validar: (valores: Record<C, string>) => ErrosCampos<C>;
  estado: { erros?: ErrosCampos<C> };
}) {
  const [errosLocais, setErrosLocais] = useState<ErrosCampos<C> | null>(null);
  const [, iniciarTransicao] = useTransition();
  const [form, setForm] = useState<HTMLFormElement | null>(null);

  useEffect(() => {
    setErrosLocais(null);
    if (form && estado.erros) focarPrimeiro(form, campos, estado.erros);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado]);

  const aoEnviar = useCallback(
    (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const alvo = e.currentTarget;
      setForm(alvo);
      const dados = new FormData(alvo);
      const erros = validar(valoresDoFormulario(dados, campos));
      setErrosLocais(erros);
      if (temErros(erros)) {
        focarPrimeiro(alvo, campos, erros);
        return;
      }
      iniciarTransicao(() => enviar(dados));
    },
    [campos, enviar, validar],
  );

  const erros: ErrosCampos<C> = errosLocais ?? estado.erros ?? {};
  return { erros, aoEnviar };
}

function focarPrimeiro<C extends string>(form: HTMLFormElement, campos: readonly C[], erros: ErrosCampos<C>) {
  const campo = campos.find((c) => erros[c]);
  const el = campo ? form.elements.namedItem(campo) : null;
  if (el instanceof HTMLElement) el.focus();
  else if (el instanceof RadioNodeList) {
    const radios = Array.from(el).filter((r): r is HTMLInputElement => r instanceof HTMLInputElement);
    (radios.find((r) => r.checked) ?? radios[0])?.focus();
  }
}
