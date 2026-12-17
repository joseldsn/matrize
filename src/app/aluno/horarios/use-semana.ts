"use client";

import { useEffect, useRef, useState } from "react";

import { useToast } from "@/components/ds/toast";
import { useRecarregar } from "@/lib/use-recarregar";

import {
  adicionarTurmaAction,
  limparSemanaAction,
  removerTurmaAction,
  trocarTurmaAction,
} from "./actions";

type Resultado<T> = ({ ok: true } & T) | { ok: false; erro: string };

export interface EstadoSalvamento {
  estado: "salvando" | "salvo" | "nao-salvo";
  hora?: string;
}

const ERRO_REDE = "Não deu para salvar. Confira a conexão e tente de novo.";
const horaAgora = () => new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

export function useSemana(versao: unknown) {
  const toast = useToast();
  const recarregar = useRecarregar();
  const [salvamento, setSalvamento] = useState<EstadoSalvamento | null>(null);
  const [pendentes, setPendentes] = useState<ReadonlySet<string>>(() => new Set());
  const repetir = useRef<(() => void) | null>(null);

  useEffect(() => setPendentes(new Set()), [versao]);

  const tirar = (chave: string) =>
    setPendentes((p) => {
      const n = new Set(p);
      n.delete(chave);
      return n;
    });

  async function rodar<T>(
    chave: string,
    acao: () => Promise<Resultado<T>>,
    aoConcluir: (r: T) => void,
    erroNoLugar = false,
  ): Promise<boolean> {
    setPendentes((p) => new Set(p).add(chave));
    setSalvamento({ estado: "salvando" });
    let r: Resultado<T>;
    try {
      r = await acao();
    } catch {
      r = { ok: false, erro: ERRO_REDE };
    }
    if (!r.ok) {
      tirar(chave);
      repetir.current = () => void rodar(chave, acao, aoConcluir);
      setSalvamento({ estado: "nao-salvo" });
      if (!erroNoLugar) toast.mostrar({ texto: r.erro, erro: true });
      return false;
    }
    repetir.current = null;
    setSalvamento({ estado: "salvo", hora: horaAgora() });
    recarregar();
    aoConcluir(r);
    return true;
  }

  const desfeito = () => toast.mostrar({ texto: "Alteração desfeita." });

  function adicionar(
    ofertaId: string,
    conflitoCom: ReadonlyArray<{ codigo: string; nome: string }> | null | undefined,
    semana: { periodoLetivoId: string; equivalenciaId?: string | null },
  ) {
    const choque =
      !conflitoCom?.length
        ? null
        : conflitoCom.length === 1
          ? `${conflitoCom[0]!.codigo} ${conflitoCom[0]!.nome}`
          : `${conflitoCom.length} turmas da sua semana`;
    return rodar(ofertaId, () => adicionarTurmaAction(ofertaId, semana.periodoLetivoId, semana.equivalenciaId ?? null), (r) =>
      toast.mostrar({
        texto: choque ? `Adicionada, em conflito com ${choque}.` : "Adicionada à sua semana.",
        acao: {
          rotulo: "Desfazer",
          aoClicar: () => void rodar(ofertaId, () => removerTurmaAction(r.vinculoId), desfeito),
        },
      }),
    );
  }

  function remover(chave: string, vinculoId: string) {
    return rodar(chave, () => removerTurmaAction(vinculoId), (r) =>
      toast.mostrar({
        texto: "Removida da sua semana.",
        acao: {
          rotulo: "Desfazer",
          aoClicar: () =>
            void rodar(chave, () => adicionarTurmaAction(r.ofertaId, r.periodoLetivoId, r.equivalenciaId), desfeito),
        },
      }),
    );
  }

  function trocar(t: { vinculoId: string; ofertaId: string; equivalenciaId?: string | null; texto: string }) {
    return rodar(t.ofertaId, () => trocarTurmaAction(t.vinculoId, t.ofertaId, t.equivalenciaId), (r) =>
      toast.mostrar({
        texto: t.texto,
        acao: {
          rotulo: "Desfazer",
          aoClicar: () =>
            void rodar(t.ofertaId, () => trocarTurmaAction(r.vinculoId, r.ofertaAnteriorId, r.equivalenciaAnteriorId), desfeito),
        },
      }),
    );
  }

  async function limpar(periodoId: string): Promise<{ erro?: string }> {
    let erro: string | undefined;
    const ok = await rodar(
      periodoId,
      async () => {
        const r = await limparSemanaAction(periodoId);
        if (!r.ok) erro = r.erro;
        return r;
      },
      () => toast.mostrar({ texto: "Semana limpa." }),
      true,
    );
    return ok ? {} : { erro: erro ?? "Não deu para limpar a semana. Tente de novo." };
  }

  return {
    salvamento,
    pendentes,
    adicionar,
    remover,
    trocar,
    limpar,
    tentarDeNovo: () => repetir.current?.(),
    descartar: () => {
      repetir.current = null;
      setSalvamento(null);
    },
  };
}
