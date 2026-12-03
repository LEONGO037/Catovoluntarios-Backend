import {
  IsBoolean,
  IsDateString,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class UpdateGestionDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  nombre?: string;

  @IsOptional()
  @IsDateString({}, { message: 'La fecha de inicio académica debe ser válida (YYYY-MM-DD)' })
  fechaInicio?: string;

  @IsOptional()
  @IsDateString({}, { message: 'La fecha de fin académica debe ser válida (YYYY-MM-DD)' })
  fechaFin?: string;

  @IsOptional()
  @IsDateString({}, { message: 'La fecha de inicio de convocatoria debe ser válida (YYYY-MM-DD)' })
  fechaInicioConvocatoria?: string | null;

  @IsOptional()
  @IsDateString({}, { message: 'La fecha de fin de convocatoria debe ser válida (YYYY-MM-DD)' })
  fechaFinConvocatoria?: string | null;

  @IsOptional()
  @IsBoolean()
  convocatoriaActiva?: boolean;

  @IsOptional()
  @IsBoolean()
  activo?: boolean;

  @IsOptional()
  @IsBoolean()
  ubicacionFinalizada?: boolean;
}
