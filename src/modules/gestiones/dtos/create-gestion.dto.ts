import {
  IsBoolean,
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateGestionDto {
  @IsString()
  @IsNotEmpty({ message: 'El código de gestión es obligatorio (ej. 1/2027)' })
  @Matches(/^[12]\/\d{4}$/, {
    message: 'El código de gestión debe tener el formato 1/YYYY o 2/YYYY',
  })
  codigo: string;

  @IsString()
  @IsNotEmpty({ message: 'El nombre descriptivo de la gestión es obligatorio' })
  @MaxLength(100)
  nombre: string;

  @IsDateString({}, { message: 'La fecha de inicio académica debe ser válida (YYYY-MM-DD)' })
  fechaInicio: string;

  @IsDateString({}, { message: 'La fecha de fin académica debe ser válida (YYYY-MM-DD)' })
  fechaFin: string;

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
}
