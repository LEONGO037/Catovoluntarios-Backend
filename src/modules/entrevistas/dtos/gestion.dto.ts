import { IsOptional, Matches } from 'class-validator';

/** Formato de gestión usado en todo el sistema (semestres.codigo), p. ej. '2/2026'. */
export const FORMATO_GESTION = /^[12]\/\d{4}$/;

/** Gestión seleccionada en el Sidebar (useActiveSemester). Sin valor se usa la gestión activa. */
export class GestionQueryDto {
  @IsOptional()
  @Matches(FORMATO_GESTION, { message: 'semestre debe tener el formato 1/AAAA o 2/AAAA' })
  semestre?: string;
}
