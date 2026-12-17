"use client";

import { PaginaErro } from "@/components/shell/paginas-sistema";

export default function Erro({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <PaginaErro reset={reset} />;
}
