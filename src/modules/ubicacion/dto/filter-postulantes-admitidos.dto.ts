import {
  IsOptional,
  IsString,
  IsInt,
  IsBoolean,
  Min,
  IsEnum,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { CondicionVoluntario } from '../entities/asignacion-ubicacion.entity';

function parseOptionalBoolean(value: unknown): boolean | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') return true;
    if (normalized === 'false' || normalized === '0') return false;
  }
  return value as boolean;
}

export class FilterPostulantesAdmitidosDto {
  @IsOptional()
  @IsString()
  carrera?: string;

  @IsOptional()
  @IsString()
  buscar?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(15)
  edad_min?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(15)
  edadMin?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(15)
  edad_max?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(15)
  edadMax?: number;

  @IsOptional()
  @Transform(({ value }) => parseOptionalBoolean(value))
  @IsBoolean()
  menorDe18?: boolean;

  @IsOptional()
  @Transform(({ value }) => parseOptionalBoolean(value))
  @IsBoolean()
  menor_de_18?: boolean;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value === 'string') {
      const v = value.toUpperCase();
      if (v.includes('ANTIGUO')) return CondicionVoluntario.ANTIGUO;
      if (v.includes('NUEVO')) return CondicionVoluntario.NUEVO;
    }
    return value;
  })
  @IsEnum(CondicionVoluntario)
  condicion?: CondicionVoluntario;

  @IsOptional()
  @IsString()
  poblacion_sugerida?: string;

  @IsOptional()
  @IsString()
  poblacionSugerida?: string;

  @IsOptional()
  @IsString()
  poblacion_interes?: string;

  @IsOptional()
  @IsString()
  poblacionInteres?: string;

  @IsOptional()
  @IsString()
  semestre?: string;

  @IsOptional()
  @IsString()
  gestion?: string;
}
