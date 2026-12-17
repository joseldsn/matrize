-- AlterTable
ALTER TABLE "MatrizCurricular" ADD COLUMN     "chMaximaSemestre" INTEGER;

-- AlterTable
ALTER TABLE "Disciplina" ADD COLUMN     "chVencidaMinima" INTEGER,
ADD COLUMN     "periodosVencidosMinimo" INTEGER;

-- AlterTable
ALTER TABLE "OfertaDisciplina" ADD COLUMN     "escopoMatricula" TEXT;

-- AlterTable
ALTER TABLE "HorarioAula" ADD COLUMN     "sala" TEXT;
