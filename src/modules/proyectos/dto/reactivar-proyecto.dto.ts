import {
  IsOptional,
  IsString,
  IsInt,
  IsArray,
  IsEnum,
  Min,
  IsNumber,
  Validate,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import {
  HorarioProyectoDto,
  IsFixedFareConstraint,
  normalizarModalidadAsistencia,
} from './create-proyecto-receptor.dto';
import { ModalidadAsistencia } from '../entities/proyecto-receptor.entity';

export class ReactivarProyectoDto {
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
