export class ErroDominio extends Error {
  constructor(
    public readonly codigo: string,
    message: string,
  ) {
    super(message);
    this.name = "ErroDominio";
  }
}

export class RecursoNaoEncontrado extends ErroDominio {
  constructor(entidade: string) {
    super("RECURSO_NAO_ENCONTRADO", `${entidade} não encontrado(a).`);
  }
}

export class RecursoDuplicado extends ErroDominio {
  constructor(
    motivo: string,
    public readonly campo?: string,
  ) {
    super("RECURSO_DUPLICADO", motivo);
  }
}

export class AcessoNegado extends ErroDominio {
  constructor() {
    super("ACESSO_NEGADO", "Você não tem permissão para esta operação.");
  }
}

export class RegraDeNegocio extends ErroDominio {
  constructor(
    motivo: string,
    public readonly campo?: string,
  ) {
    super("REGRA_DE_NEGOCIO", motivo);
  }
}
