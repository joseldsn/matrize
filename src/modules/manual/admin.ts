import { Role } from "@prisma/client";

import type { Manual } from "./tipos";

export const MANUAL_ADMIN: Manual = {
  perfil: Role.ADMIN_GERAL,
  titulo: "Manual da administração",
  introducao:
    "Como cadastrar universidades, cursos e coordenações, importar os relatórios da UFU e acompanhar o que cada curso fez. Matrizes e ofertas você só consulta: quem edita e publica é a coordenação do curso.",
  grupos: [
    {
      titulo: "Início",
      secoes: [
        {
          id: "usar-o-inicio",
          titulo: "Usar o início",
          resumo: "Mostra os totais, as pendências e a atividade recente.",
          passos: [
            'Abra "Início" no menu.',
            'Use o acesso rápido para ir a "Universidades", "Cursos", "Coordenações", "Importar relatórios" ou "Auditoria geral".',
            'Em "Pendências", veja quantos cursos ativos estão sem coordenação ativa e quantos vínculos estão inativos, e abra a linha para resolver.',
            'Em "Atividade recente", clique em "Ver tudo" para abrir a auditoria.',
          ],
          tela: { rotulo: "Início", href: "/admin" },
          avisos: ["Enquanto os primeiros passos estiverem abertos, eles aparecem no lugar do painel."],
        },
      ],
    },
    {
      titulo: "Universidades",
      secoes: [
        {
          id: "cadastrar-universidade",
          titulo: "Cadastrar uma universidade",
          resumo: "Cria a universidade que recebe os cursos.",
          passos: [
            'Abra "Universidades" no menu.',
            'Clique em "Nova universidade", no alto da tela ou no botão flutuante.',
            "Preencha o nome e a sigla. A sigla tem de 2 a 20 caracteres e não repete a de outra universidade.",
            "Se quiser, preencha a cidade e escolha a UF.",
            'Clique em "Salvar".',
          ],
          tela: { rotulo: "Universidades", href: "/admin/universidades" },
          avisos: ["O cadastro da universidade não tem campo de campus. O campus é informado em cada curso."],
        },
        {
          id: "editar-universidade",
          titulo: "Editar uma universidade",
          resumo: "Corrige o nome, a sigla, a cidade ou a UF.",
          passos: [
            'Abra "Universidades" no menu.',
            "Busque pelo nome, pela sigla ou pela cidade, se a lista for longa.",
            'Abra a universidade: clique na sigla no computador ou toque na linha no celular. Também serve o menu de ações da linha, com "Editar".',
            'Altere os campos e clique em "Salvar".',
          ],
          tela: { rotulo: "Universidades", href: "/admin/universidades" },
          avisos: ['Na tela de edição, a seção "Cursos" lista os cursos da universidade.'],
        },
        {
          id: "desativar-universidade",
          titulo: "Desativar ou ativar uma universidade",
          resumo: "Impede novos cursos numa universidade sem apagar nada.",
          passos: [
            'Abra "Universidades" no menu.',
            'No menu de ações da linha, escolha "Desativar". Se a universidade já estiver inativa, o item é "Ativar".',
            'Leia o que o diálogo avisa e clique em "Desativar universidade" (ou "Ativar universidade").',
            'Outro caminho: abra a universidade e use o botão da seção "Status".',
          ],
          tela: { rotulo: "Universidades", href: "/admin/universidades" },
          avisos: [
            "Os cursos da universidade desativada continuam, mas não é possível cadastrar curso nela nem salvar a edição dos cursos dela.",
            "Não existe exclusão de universidade.",
          ],
        },
        {
          id: "ver-universidades-inativas",
          titulo: "Ver as universidades inativas",
          resumo: "Filtra a lista pelo status para achar e reativar uma universidade.",
          passos: [
            'Abra "Universidades" no menu.',
            'Clique no chip "Inativas". Os chips "Todas" e "Ativas" voltam às outras listas.',
            'Para reativar, abra o menu de ações da linha, escolha "Ativar" e confirme em "Ativar universidade".',
          ],
          tela: { rotulo: "Universidades inativas", href: "/admin/universidades?status=inativas" },
        },
      ],
    },
    {
      titulo: "Cursos",
      secoes: [
        {
          id: "cadastrar-curso",
          titulo: "Cadastrar um curso",
          resumo: "Cria o curso que vai receber matrizes, ofertas e coordenação.",
          passos: [
            'Abra "Cursos" no menu.',
            'Clique em "Novo curso".',
            "Escolha a universidade. Só aparecem as ativas.",
            "Preencha o nome, que não pode repetir outro curso da mesma universidade.",
            "Se quiser, preencha o código, o grau, o turno e o campus.",
            'Clique em "Salvar".',
          ],
          tela: { rotulo: "Cursos", href: "/admin/cursos" },
          avisos: [
            "Sem universidade ativa, o botão não aparece e a tela manda cadastrar ou ativar uma universidade antes.",
            'Depois de cadastrar, vincule a coordenação do curso em "Coordenações".',
            "O código do curso, o mesmo dos relatórios da UFU, faz a importação achar o curso sozinha.",
          ],
        },
        {
          id: "editar-curso",
          titulo: "Editar um curso",
          resumo: "Corrige os dados do curso e leva às matrizes, às ofertas e às coordenações dele.",
          passos: [
            'Abra "Cursos" no menu.',
            'Use a busca, os chips "Todos", "Ativos" e "Inativos" ou o filtro "Universidade" (no celular, em "Filtros") para achar o curso.',
            'Abra o curso: clique no nome no computador ou toque na linha no celular. Também serve o menu de ações da linha, com "Editar".',
            'Altere os campos e clique em "Salvar".',
          ],
          tela: { rotulo: "Cursos", href: "/admin/cursos" },
          avisos: ['Na tela do curso, a seção "Ligados a este curso" abre "Matrizes", "Ofertas" e "Coordenações" só daquele curso.'],
        },
        {
          id: "desativar-curso",
          titulo: "Desativar ou ativar um curso",
          resumo: "Tira o curso de circulação sem apagar nada.",
          passos: [
            'Abra "Cursos" no menu.',
            'No menu de ações da linha, escolha "Desativar". Se o curso já estiver inativo, o item é "Ativar".',
            'Leia o que o diálogo avisa e clique em "Desativar curso" (ou "Ativar curso").',
            'Outro caminho: abra o curso e use o botão da seção "Status".',
          ],
          tela: { rotulo: "Cursos", href: "/admin/cursos" },
          avisos: [
            "O curso desativado deixa de aceitar nova matriz, nova oferta e novo vínculo de coordenação, sai da lista de cursos que o aluno pode escolher e some dos horários do aluno.",
            "Ativar traz tudo isso de volta.",
          ],
        },
        {
          id: "excluir-curso",
          titulo: "Excluir um curso",
          resumo: "Apaga o curso e tudo o que está ligado a ele, quando não há dado de aluno.",
          passos: [
            'Abra "Cursos" no menu.',
            'No menu de ações da linha, escolha "Excluir".',
            'Se houver dado de aluno, o diálogo recusa e diz quais. Com o curso ativo, use "Desativar curso" ali mesmo.',
            "Se não houver, leia a lista do que sai junto e digite o nome do curso para confirmar.",
            'Clique em "Excluir curso".',
          ],
          tela: { rotulo: "Cursos", href: "/admin/cursos" },
          avisos: [
            "A exclusão é recusada quando há registros de histórico, planejamentos ou entradas na fila de espera de alunos.",
            "Sem dado de aluno, o curso é apagado com as matrizes, as disciplinas, as ofertas, as turmas, as equivalências e os vínculos de coordenação. Se outro curso usa disciplinas dele numa turma ou numa equivalência, essa turma e essa parte da equivalência também saem.",
            "Alunos que têm o curso no perfil ficam sem curso e sem matriz. A exclusão não se desfaz.",
          ],
        },
      ],
    },
    {
      titulo: "Coordenações",
      secoes: [
        {
          id: "vincular-coordenacao",
          titulo: "Vincular a coordenação de um curso",
          resumo: "Dá a uma pessoa o acesso de coordenação a um curso.",
          passos: [
            'Abra "Coordenações" no menu.',
            'Clique em "Vincular coordenação". No curso que mostra "Sem coordenação ativa", o botão do próprio curso já escolhe o curso.',
            "Escolha o curso.",
            'Em "Pessoa", escolha "Conta existente" e selecione a conta, ou escolha "Nova conta".',
            'Na conta nova, preencha o nome, o email institucional e a senha inicial, com 8 ou mais caracteres. Use "Gerar senha" se quiser que o sistema crie uma.',
            'Clique em "Vincular coordenação".',
          ],
          tela: { rotulo: "Coordenações", href: "/admin/coordenacoes" },
          avisos: [
            "A conta existente só aparece se for de coordenação, estiver ativa e ainda não tiver vínculo com o curso.",
            "A conta nova já nasce com o email verificado, e a pessoa troca a senha no primeiro acesso.",
            "Repasse a senha por um canal seguro.",
            "Quem recebe o vínculo passa a cuidar das matrizes, das ofertas e das equivalências do curso.",
            "O sistema não manda email: avise a pessoa.",
            "Se a pessoa já teve vínculo com o curso, ative o vínculo antigo em vez de criar outro.",
          ],
        },
        {
          id: "desativar-vinculo",
          titulo: "Desativar ou ativar um vínculo",
          resumo: "Tira ou devolve o acesso da pessoa ao curso sem apagar o vínculo.",
          passos: [
            'Abra "Coordenações" no menu.',
            'Use a busca, os chips "Todas", "Ativas" e "Inativas" ou, no computador, o filtro "Curso" para achar a pessoa.',
            'No menu de ações da linha, escolha "Desativar". Se o vínculo já estiver inativo, o item é "Ativar".',
            'Clique em "Desativar vínculo" (ou "Ativar vínculo") no diálogo.',
          ],
          tela: { rotulo: "Coordenações", href: "/admin/coordenacoes" },
          avisos: [
            "A pessoa perde o acesso de coordenação ao curso, mas a conta continua existindo.",
            'Se o curso ativo ficar sem vínculo ativo, ele conta nas "Pendências" do início e aparece como "Sem coordenação ativa" em "Coordenações".',
          ],
        },
        {
          id: "excluir-vinculo",
          titulo: "Excluir um vínculo",
          resumo: "Desfaz de vez o vínculo da pessoa com o curso.",
          passos: [
            'Abra "Coordenações" no menu.',
            'No menu de ações da linha, escolha "Excluir vínculo".',
            'Leia o aviso do diálogo e clique em "Excluir vínculo" para confirmar.',
          ],
          tela: { rotulo: "Coordenações", href: "/admin/coordenacoes" },
          avisos: [
            "O vínculo com o curso é apagado e a conta continua existindo.",
            "Para voltar a dar o acesso, faça um novo vínculo. Se só quiser pausar o acesso, desative o vínculo.",
          ],
        },
      ],
    },
    {
      titulo: "Matrizes",
      secoes: [
        {
          id: "consultar-matrizes",
          titulo: "Consultar as matrizes",
          resumo: "Consulta, só para leitura, as matrizes de todos os cursos; criar, editar e publicar é da coordenação.",
          passos: [
            'Abra "Matrizes" no menu. No celular, ela fica em "Mais".',
            'Busque pelo nome da matriz ou do curso. Os chips "Todas", "Rascunho", "Publicada" e "Arquivada" filtram pelo status.',
            'Se houver mais de um curso, use o filtro "Curso" (no celular, em "Filtros").',
            "Abra a matriz: clique no nome no computador ou toque na linha no celular.",
            'Alterne entre "Quadro" (só no computador), "Lista" e "Relações" para ver as disciplinas.',
            "Abra uma disciplina para ver a ementa.",
          ],
          tela: { rotulo: "Matrizes", href: "/admin/matrizes" },
          avisos: [
            "A tela não tem botão de editar, publicar nem arquivar. Quem faz isso é a coordenação do curso.",
            'Se o curso não tem coordenação ativa, a matriz que não está arquivada mostra uma faixa com o botão "Vincular coordenação".',
          ],
        },
      ],
    },
    {
      titulo: "Ofertas",
      secoes: [
        {
          id: "consultar-ofertas",
          titulo: "Consultar as ofertas",
          resumo: "Consulta, só para leitura, as ofertas de todos os cursos; criar, editar e publicar é da coordenação.",
          passos: [
            'Abra "Ofertas" no menu. No celular, ela fica em "Mais".',
            'Busque pelo nome da oferta ou do curso. Os chips "Todas", "Rascunho", "Publicada" e "Arquivada" filtram pelo status.',
            'Se houver mais de um curso, use o filtro "Curso" (no celular, em "Filtros").',
            "Abra a oferta: clique no nome no computador ou toque na linha no celular.",
            'Use as abas "Turmas", "Conflitos" (some na oferta arquivada) e "Semana" (só no computador) para ver as turmas, os choques de horário e a grade da semana.',
          ],
          tela: { rotulo: "Ofertas", href: "/admin/periodos" },
          avisos: [
            "A tela não tem botão de editar, publicar, arquivar nem desativar turma. Quem faz isso é a coordenação do curso.",
            'Se o curso não tem coordenação ativa, a oferta que não está arquivada mostra uma faixa com o botão "Vincular coordenação".',
          ],
        },
        {
          id: "ver-a-fila-de-espera",
          titulo: "Ver quantos alunos esperam numa turma",
          resumo: "Cada turma mostra só a quantidade de alunos na fila de espera.",
          passos: [
            'Abra "Ofertas" no menu e abra a oferta.',
            "Abra a turma: no computador, clique no nome da disciplina; no celular, toque na turma.",
            "Procure a linha com a quantidade de alunos na fila, como 3 na fila. Ela só aparece quando há alguém esperando.",
          ],
          tela: { rotulo: "Ofertas", href: "/admin/periodos" },
          avisos: [
            'A turma mostra só a quantidade. Os nomes e os emails, em ordem de chegada, ficam na aba "Fila de espera" da coordenação do curso.',
            "Cada entrada e saída da fila aparece na auditoria geral, com o nome do aluno.",
          ],
        },
      ],
    },
    {
      titulo: "Importar relatórios",
      secoes: [
        {
          id: "importar-do-sie",
          titulo: "Importar matriz e horários dos relatórios",
          resumo: "Lê os relatórios da UFU em PDF e cria a matriz do curso e as turmas do semestre.",
          passos: [
            'Abra "Importar relatórios" no menu (no celular, em "Mais") e escolha a universidade em "Universidade".',
            'Clique em "Escolher PDFs" e envie o Currículo dos Cursos (11.02.01.99.13), a Oferta de Disciplinas UFU por Curso (11.02.03.99.02) ou os dois, do mesmo curso. São até dois PDFs, 4 MB juntos, com texto selecionável e sem senha.',
            'Clique em "Continuar". A tela lê os arquivos e mostra a prévia, sem gravar nada.',
            'Confira o campo "Curso": se nenhum curso casar com o relatório, a tela propõe criar um; se casar mais de um, escolha o certo.',
            'Se a matriz for nova, confira ou ajuste o "Nome da matriz".',
            'Confira as turmas lidas; os chips filtram por situação, como "Novas" e "Com mudanças". Para mudar as turmas que já estão na oferta, marque "Atualizar as turmas que já existem".',
            "Clique no botão de importar da barra de baixo. O rótulo diz o que será feito, como criar a matriz e importar as turmas ou, na matriz que já existe, atualizar as equivalências.",
          ],
          tela: { rotulo: "Importar relatórios", href: "/admin/importar" },
          avisos: [
            'Nada é gravado antes do botão de importar. No computador, "Voltar" e "Cancelar" descartam a leitura; no celular, a seta de voltar.',
            "Se o curso já tem a matriz do mesmo ano, as disciplinas e os pré-requisitos dela não mudam; entram só as equivalências do currículo e, com o relatório de oferta, as turmas.",
            "Só a Oferta de Disciplinas UFU por Curso (11.02.03.99.02) traz turmas, horários e salas; o relatório de oferta com nomes de professores, sem horários, é recusado.",
            'Se um curso inativo já usa o nome do relatório, a tela não cria outro: ative o curso em "Cursos" ou escolha outro.',
            "A oferta arquivada não recebe turmas.",
            "Numa matriz ou oferta já publicada, o que entra ou muda, como turmas e equivalências, vale para os alunos na hora.",
            "Sem universidade ativa, a tela manda cadastrar ou ativar uma antes.",
          ],
        },
        {
          id: "depois-de-importar",
          titulo: "Ler o resultado da importação",
          resumo: "Mostra o resultado e o que fica pendente para a coordenação.",
          passos: [
            'Leia o aviso "Importação concluída": ele diz o que foi criado, como o curso, a matriz, as turmas e os horários.',
            'Clique em "Ver matriz" ou "Ver oferta" para consultar o que entrou.',
            'Clique em "Abrir curso" para ir ao curso, ou em "Importar outros" para enviar novos PDFs.',
            'Se o curso ainda não tem coordenação, vincule uma em "Coordenações".',
          ],
          tela: { rotulo: "Importar relatórios", href: "/admin/importar" },
          avisos: [
            'O aviso "Pendente de conferência" lembra o que sobra: a coordenação do curso confere a matriz e a oferta e publica. A administração não publica.',
            "A matriz e a oferta criadas pela importação ficam em rascunho, e os alunos só as veem quando a coordenação publicar. Numa matriz ou oferta já publicada, o que entra ou muda, como turmas e equivalências, vale para os alunos na hora.",
          ],
        },
      ],
    },
    {
      titulo: "Auditoria geral",
      secoes: [
        {
          id: "ler-a-auditoria",
          titulo: "Ler a auditoria geral",
          resumo: "Mostra as ações feitas em todo o sistema, por dia, da mais recente para a mais antiga.",
          passos: [
            'Abra "Auditoria" no menu. No celular, toque em "Mais" e escolha "Auditoria geral".',
            'Leia a linha do tempo: cada registro diz quem fez e o que fez. Nos de universidade e de curso, "Ver universidade" e "Ver curso" abrem o cadastro, se ele ainda existe.',
            'Abra "O que mudou" num registro para ver os campos alterados, do valor antigo para o novo.',
          ],
          tela: { rotulo: "Auditoria geral", href: "/admin/auditoria" },
          avisos: [
            "Ao contrário da auditoria da coordenação, a geral inclui as ações dos alunos, como o histórico, o planejamento da semana e a fila de espera.",
            'As ações da própria pessoa aparecem como "Você".',
            "A tela mostra os 100 registros mais recentes; o total fica acima da lista.",
          ],
        },
        {
          id: "filtrar-a-auditoria",
          titulo: "Filtrar a auditoria",
          resumo: "Reduz a lista por texto, tipo de ação, período, pessoa ou curso.",
          passos: [
            'Abra "Auditoria" no menu. No celular, toque em "Mais" e escolha "Auditoria geral".',
            "Escreva na busca uma ação, um objeto, um nome ou um email de quem fez.",
            'No computador, use os campos "Tipo de ação", "De", "Até", "Pessoa" e "Curso". No celular, toque em "Filtros", use os mesmos campos e toque em "Aplicar".',
            'No celular, os filtros aplicados viram chips ao lado de "Filtros": toque no ✕ do chip para tirar um. No computador, volte o campo ao valor vazio ("Todos" ou "Todas") ou apague a data.',
            'Clique em "Limpar filtros" se nenhum registro bater.',
          ],
          tela: { rotulo: "Auditoria geral", href: "/admin/auditoria" },
          avisos: ["A busca por texto olha só os 2.000 registros mais recentes. Use o período para achar os mais antigos."],
        },
      ],
    },
    {
      titulo: "Conta",
      secoes: [
        {
          id: "rever-os-primeiros-passos",
          titulo: "Rever os primeiros passos",
          resumo: "Abre de novo o caminho de boas-vindas da administração.",
          passos: [
            'Abra o menu da conta: no computador, clique no seu nome no alto da tela; no celular, toque em "Mais".',
            'Escolha "Primeiros passos".',
          ],
          tela: { rotulo: "Primeiros passos", href: "/admin/primeiros-passos" },
        },
      ],
    },
  ],
};
