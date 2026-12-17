import { BotaoLink } from "@/components/ds/botao";
import { FaixaEstado } from "@/components/ds/retorno";

export function FaixaSemCoordenacao({ cursoId }: { cursoId: string }) {
  return (
    <FaixaEstado
      tom="atencao"
      icone="users"
      acao={
        <BotaoLink variante="secundario" tamanho="compacto" href={`/admin/coordenacoes/nova?curso=${cursoId}`}>
          Vincular coordenação
        </BotaoLink>
      }
    >
      O curso não tem coordenação ativa para conferir e publicar.
    </FaixaEstado>
  );
}
