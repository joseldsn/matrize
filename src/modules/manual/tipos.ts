import type { Role } from "@prisma/client";

export interface TelaDoManual {
  rotulo: string;
  href: string;
}

export interface SecaoDoManual {
  id: string;
  titulo: string;
  resumo: string;
  passos: string[];
  tela?: TelaDoManual;
  avisos?: string[];
}

export interface GrupoDoManual {
  titulo: string;
  secoes: SecaoDoManual[];
}

export interface Manual {
  perfil: Role;
  titulo: string;
  introducao: string;
  grupos: GrupoDoManual[];
}
