import { Type } from 'class-transformer';
import { IsInt, IsOptional, Matches, Max, Min } from 'class-validator';
import { FORMATO_GESTION } from '../../semaforos/dtos/filtro-gestion.dto';

/** ?semestre=2/2026 — si falta, se usa la gestión activa. */
export class FiltroGestionDashboardDto {
  @IsOptional()
  @Matches(FORMATO_GESTION, {
    message: 'semestre debe tener el formato 1/2026 o 2/2026',
  })
  semestre?: string;
}

/** ?mes=11&anio=2026 — si faltan, se usa el mes y año en curso. */
export class FiltroMesDashboardDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  mes?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  anio?: number;
}

/** Métricas: gestión + mes de las horas. */
export class FiltroMetricasDashboardDto extends FiltroMesDashboardDto {
  @IsOptional()
  @Matches(FORMATO_GESTION, {
    message: 'semestre debe tener el formato 1/2026 o 2/2026',
  })
  semestre?: string;
}
