import { Role } from "@prisma/client";
import { redirect } from "next/navigation";

import { CabecalhoPagina } from "@/components/ds/navegacao";
import { BarraSuperior } from "@/components/ds/navegacao-cliente";
import { exigirRole } from "@/lib/auth/session";
import { dataCurta } from "@/lib/datas";
import { db } from "@/lib/db";
import { opcoesDeCursoEMatriz } from "@/modules/aluno/conta";
import { historicosGuardados } from "@/modules/historico-importacao/historicos";

import { FormPerfil } from "./form-perfil";
import { SecaoHistoricos } from "./historicos/secao-historicos";

export const dynamic = "force-dynamic";
export const metadata = { title: "Perfil" };

export default async function PerfilAlunoPage() {
  const sessao = await exigirRole(Role.ALUNO);
  const [aluno, opcoes, guardados] = await Promise.all([
    db.usuario.findUnique({
      where: { id: sessao.user.id },
      select: {
        nome: true,
        email: true,
        criadoEm: true,
        anoIngresso: true,
        semestreIngresso: true,
        cursoAtual: { select: { id: true, nome: true, universidade: { select: { sigla: true } } } },
        matrizCurricular: { select: { id: true, nome: true, anoInicio: true, cursoId: true } },
      },
    }),
    opcoesDeCursoEMatriz(),
    historicosGuardados(sessao.user.id),
  ]);
  if (!aluno) redirect("/login");

  const { cursos, matrizesPorCurso } = opcoes;
  const curso = aluno.cursoAtual;
  if (curso && !cursos.some((c) => c.id === curso.id)) {
    cursos.unshift({ id: curso.id, rotulo: `${curso.nome} · ${curso.universidade.sigla}` });
  }
  const matriz = aluno.matrizCurricular;
  if (curso && matriz && matriz.cursoId === curso.id && !(matrizesPorCurso[curso.id] ?? []).some((m) => m.id === matriz.id)) {
    (matrizesPorCurso[curso.id] ??= []).push({ id: matriz.id, nome: matriz.nome, anoInicio: matriz.anoInicio });
  }

  return (
    <>
      <BarraSuperior voltar="/aluno" titulo="Perfil" />
      <CabecalhoPagina className="mz-so-desktop" titulo="Perfil" />
      <FormPerfil
        inicial={{
          nome: aluno.nome,
          cursoId: curso?.id ?? "",
          ano: aluno.anoIngresso != null ? String(aluno.anoIngresso) : "",
          semestre: aluno.semestreIngresso != null ? String(aluno.semestreIngresso) : "",
          matrizId: curso && matriz?.cursoId === curso.id ? matriz.id : "",
        }}
        email={aluno.email}
        criadaEm={dataCurta(aluno.criadoEm)}
        cursos={cursos}
        matrizesPorCurso={matrizesPorCurso}
        historicos={<SecaoHistoricos guardados={guardados} />}
      />
    </>
  );
}
