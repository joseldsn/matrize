-- CHECK constraints para integridade dos horários.
-- Formato HH:MM em strings: comparação lexicográfica funciona para
-- intervalos de 24h (00:00..23:59).
ALTER TABLE "HorarioAula"
  ADD CONSTRAINT "HorarioAula_hora_inicio_antes_fim"
  CHECK ("horaInicio" < "horaFim");

ALTER TABLE "HorarioAula"
  ADD CONSTRAINT "HorarioAula_formato_hora_inicio"
  CHECK ("horaInicio" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

ALTER TABLE "HorarioAula"
  ADD CONSTRAINT "HorarioAula_formato_hora_fim"
  CHECK ("horaFim" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

ALTER TABLE "PeriodoLetivo"
  ADD CONSTRAINT "PeriodoLetivo_semestre_valido"
  CHECK ("semestre" IN (1, 2));
