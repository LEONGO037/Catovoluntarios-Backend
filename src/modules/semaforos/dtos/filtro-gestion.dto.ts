import { IsOptional, Matches } from 'class-validator';

export const FORMATO_GESTION = /^[12]\/\d{4}$/;

export class FiltroGestionDto {
  @IsOptional()
  @Matches(FORMATO_GESTION, { message: 'Indica una gestión con formato 1/2026 o 2/2026.' })
  semestre?: string;
}
