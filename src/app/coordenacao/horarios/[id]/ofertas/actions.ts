"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Role } from "@prisma/client";

import { ErroDominio, RecursoDuplicado, RegraDeNegocio } from "@/lib/erros";
import { exigirRole } from "@/lib/auth/session";
import { avisar } from "@/lib/mensagens-servidor";
import {
  errosDaOferta,
  validarOferta,
  valoresDoFormularioOferta,
  type CampoOferta,
  type ErrosOferta,
} from "@/modules/ofertas/formulario";
import {
  alternarAtivacaoOferta,
  atualizarOferta,
  criarOferta,
} from "@/modules/ofertas/service";

export type EstadoOferta = { erros?: ErrosOferta; erro?: string };

const CAMPOS_OFERTA: readonly string[] = ["disciplinaId", "turma", "horarios"];

export async function salvarOfertaAction(
  periodoId: string,
  ofertaId: string | null,
  _estado: EstadoOferta,
  formData: FormData,
): Promise<EstadoOferta> {
  const sessao = await exigirRole(Role.COORDENACAO);
  const parsed = validarOferta(valoresDoFormularioOferta(formData));
  if (!parsed.success) return { erros: errosDaOferta(parsed.error) };
  try {
    if (ofertaId) await atualizarOferta(ofertaId, sessao.user.id, parsed.data);
    else await criarOferta(periodoId, sessao.user.id, parsed.data);
  } catch (e) {
    if ((e instanceof RecursoDuplicado || e instanceof RegraDeNegocio) && e.campo && CAMPOS_OFERTA.includes(e.campo)) {
      return { erros: { campos: { [e.campo as CampoOferta]: e.message }, horarios: {} } };
    }
    if (e instanceof ErroDominio) return { erro: e.message };
    throw e;
  }
  revalidatePath("/coordenacao", "layout");
  await avisar(ofertaId ? "oferta.atualizada" : "oferta.criada");
  redirect(`/coordenacao/horarios/${periodoId}`);
}

export async function alternarOfertaAction(ofertaId: string): Promise<{ ok?: boolean; erro?: string }> {
  const sessao = await exigirRole(Role.COORDENACAO);
  try {
    await alternarAtivacaoOferta(ofertaId, sessao.user.id);
  } catch (e) {
    if (e instanceof ErroDominio) return { erro: e.message };
    throw e;
  }
  revalidatePath("/coordenacao", "layout");
  return { ok: true };
}
