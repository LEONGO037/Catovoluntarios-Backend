import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { EstadoInduccion } from '../entities/asistencia-induccion.entity';

export class AsistenciaSesionItemDto {
  @IsInt()
  @Min(1)
  sesionId: number;

  @IsBoolean()
  asistio: boolean;
}

export class RegistrarAsistenciaInduccionDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  asistenciaId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  userId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  sesionId?: number;

  @IsBoolean()
  @IsOptional()
  asistio?: boolean;

  @IsDateString({ strict: true })
  @IsOptional()
  fechaCharla?: string | null;

  @IsDateString({ strict: true })
  @IsOptional()
  recorridoSitio?: string | null;

  @IsEnum(EstadoInduccion)
  @IsOptional()
  estadoInduccion?: EstadoInduccion;

  @IsBoolean()
  @IsOptional()
  reprogramar?: boolean;

  @IsString()
  @IsOptional()
  observaciones?: string | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AsistenciaSesionItemDto)
  asistencias?: AsistenciaSesionItemDto[];
}
