import {
  IsString,
  IsEmail,
  IsDateString,
  IsNumber,
  IsInt,
  IsArray,
  IsEnum,
  Min,
  IsOptional,
  IsBoolean,
  Validate,
  ValidateNested,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import {
  HorarioProyectoDto,
  IsFixedFareConstraint,
  normalizarModalidadAsistencia,
} from './create-proyecto-receptor.dto';
import { ModalidadAsistencia } from '../entities/proyecto-receptor.entity';

export class UpdateProyectoReceptorDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  id_institucion?: number;

  @IsOptional()
  @IsString()
  semestre?: string;

  @IsOptional()
  @IsString()
  gestion?: string;

  @IsOptional()
  @IsString()
  nombre_proyecto?: string;

  @IsOptional()
  @IsString()
  direccion_exacta?: string;

  @IsOptional()
  @IsString()
  macrodistrito_zona?: string;

  @IsOptional()
  @IsString()
  nombre_supervisor_centro?: string;

  @IsOptional()
  @IsString()
  telefono_contacto?: string;

  @IsOptional()
  @IsEmail()
  correo?: string;

  @IsOptional()
  @IsDateString()
  fecha_inicio_convenio?: string;

  @IsOptional()
  @IsDateString()
  fecha_fin_convenio?: string;

  @IsOptional()
  @IsString()
  poblacion_objetivo?: string;

  @IsOptional()
  @IsString()
  actividades_semestre_actual?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Validate(IsFixedFareConstraint)
  monto_pasaje_fijo?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  cupo_maximo_voluntarios?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  catolider_titular_id?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  catolider_aprendiz_id?: number | null;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (value === 'true') return true;
    if (value === 'false') return false;
    return value;
  })
  @IsBoolean()
  activo?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => HorarioProyectoDto)
  horarios_disponibles?: HorarioProyectoDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => HorarioProyectoDto)
  horariosDisponibles?: HorarioProyectoDto[];

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    normalizarModalidadAsistencia(value),
  )
  @IsEnum(ModalidadAsistencia, {
    message: 'modalidad_asistencia debe ser DIGITAL o MANUAL',
  })
  modalidad_asistencia?: ModalidadAsistencia;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    normalizarModalidadAsistencia(value),
  )
  @IsEnum(ModalidadAsistencia, {
    message: 'modalidadAsistencia debe ser DIGITAL o MANUAL',
  })
  modalidadAsistencia?: ModalidadAsistencia;
}
