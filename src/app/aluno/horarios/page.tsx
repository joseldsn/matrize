import { Role } from "@prisma/client";

import { exigirRole } from "@/lib/auth/session";
import { carregarHorarios } from "@/modules/aluno/horarios";
import { lerTurno } from "@/modules/aluno/quadro";
import { hojeNoFuso } from "@/modules/aluno/semana";

import { TelaHorarios } from "./tela-horarios";

export const dynamic = "force-dynamic";
export const metadata = { title: "Turmas" };

export default async function OfertasPage({
  searchParams,
}: {
  searchParams: Promise<{
    curso?: string;
    periodo?: string;
    cursoId?: string;
    periodoId?: string;
    busca?: string;
    ver?: string;
    vista?: string;
    turno?: string;
    semconflito?: string;
  }>;
}) {
  const sessao = await exigirRole(Role.ALUNO);
  const p = await searchParams;
  const dados = await carregarHorarios(sessao.user.id, "ofertas", {
    curso: p.curso ?? p.cursoId,
    periodo: p.periodo ?? p.periodoId,
  });
  return (
    <TelaHorarios
      aba="ofertas"
      dados={dados}
      busca={p.busca ?? ""}
      filtro={p.ver === "todas" ? "todas" : "posso"}
      vista={p.vista === "quadro" ? "quadro" : "lista"}
      turno={lerTurno(p.turno)}
      semConflito={p.semconflito === "1"}
      hoje={hojeNoFuso(new Date())}
      abrirConflitos={false}
    />
  );
}
