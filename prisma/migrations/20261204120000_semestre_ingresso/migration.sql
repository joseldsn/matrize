-- AlterTable
ALTER TABLE "Usuario" ADD COLUMN     "semestreIngresso" INTEGER;

ALTER TABLE "Usuario"
  ADD CONSTRAINT "Usuario_semestre_ingresso_valido"
  CHECK ("semestreIngresso" IN (1, 2));
