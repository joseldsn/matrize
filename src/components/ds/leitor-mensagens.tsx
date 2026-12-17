"use client";

import { useEffect } from "react";

import { COOKIE_MENSAGEM, MENSAGENS, type CodigoMensagem } from "@/lib/mensagens";

import { useToast } from "./toast";

const mostradas = new Set<string>();

export function LeitorMensagens({ codigo, id }: { codigo?: CodigoMensagem; id?: string }) {
  const { mostrar } = useToast();
  useEffect(() => {
    if (!codigo || !id || mostradas.has(id)) return;
    mostradas.add(id);
    document.cookie = `${COOKIE_MENSAGEM}=; path=/; max-age=0; samesite=lax`;
    mostrar({ texto: MENSAGENS[codigo] });
  }, [codigo, id, mostrar]);
  return null;
}
