import {
  IsString,
  IsNotEmpty,
  IsEmail,
  IsDateString,
  IsNumber,
  IsInt,
  IsArray,
  IsEnum,
  Matches,
  Min,
  IsOptional,
  Validate,
  ValidateIf,
  ValidateNested,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ModalidadAsistencia } from '../entities/proyecto-receptor.entity';

const FORMATO_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

const DIAS_CANONICOS: Record<string, string> = {
  lunes: 'Lunes',
  martes: 'Martes',
  miercoles: 'Miércoles',
  jueves: 'Jueves',
  viernes: 'Viernes',
  sabado: 'Sábado',
  domingo: 'Domingo',
};

export function normalizarDiaSemana(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const sinAcentos = value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return DIAS_CANONICOS[sinAcentos] ?? value.trim();
}

export function normalizarModalidadAsistencia(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  return value.trim().toUpperCase();
}

@ValidatorConstraint({ name: 'isValidDayOfWeek', async: false })
export class IsValidDayConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    if (typeof value !== 'string') return false;
    const sinAcentos = value
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    return Boolean(DIAS_CANONICOS[sinAcentos]);
  }

  defaultMessage(args: ValidationArguments) {
    return `${args.property} debe ser un día válido entre Lunes y Domingo`;
  }
}

export class HorarioProyectoDto {
  @Transform(({ value }: { value: unknown }) => normalizarDiaSemana(value))
  @IsString()
  @IsNotEmpty()
  @Validate(IsValidDayConstraint)
  dia: string;

  @Matches(FORMATO_HORA, { message: 'horaInicio debe tener el formato HH:mm' })
  horaInicio: string;

  @Matches(FORMATO_HORA, { message: 'horaFin debe tener el formato HH:mm' })
  horaFin: string;
}

export class EncargadoExternoDto {
  @IsString()
  @IsNotEmpty({ message: 'El nombre del encargado externo es obligatorio' })
  nombres: string;

  @IsString()
  @IsNotEmpty({ message: 'El primer apellido del encargado externo es obligatorio' })
  primerApellido: string;

  @IsOptional()
  @IsString()
  segundoApellido?: string;

  @IsString()
  @IsNotEmpty({ message: 'El cargo del encargado externo es obligatorio' })
  cargo: string;

  @IsString()
  @IsNotEmpty({ message: 'El teléfono del encargado externo es obligatorio' })
  telefono: string;

  @IsEmail({}, { message: 'El correo del encargado externo no es válido' })
  correo: string;
}

@ValidatorConstraint({ name: 'isFixedFareWithoutArbitraryCents', async: false })
export class IsFixedFareConstraint implements ValidatorConstraintInterface {
  validate(value: number) {
    if (typeof value !== 'number') return false;
    return Number.isInteger(value) || Number(value.toFixed(2)) === value;
  }

  defaultMessage(args: ValidationArguments) {
    return `${args.property} debe ser un monto fijo válido de pasaje`;
  }
}

export class CreateProyectoReceptorDto {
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

  @IsString()
  @IsNotEmpty()
  nombre_proyecto: string;

  @ValidateIf(
    (o: CreateProyectoReceptorDto) =>
      !o.id_institucion || o.direccion_exacta !== undefined,
  )
  @IsString()
  @IsNotEmpty()
  direccion_exacta?: string;

  @ValidateIf(
    (o: CreateProyectoReceptorDto) =>
      !o.id_institucion || o.macrodistrito_zona !== undefined,
  )
  @IsString()
  @IsNotEmpty()
  macrodistrito_zona?: string;

  @ValidateIf(
    (o: CreateProyectoReceptorDto) =>
      !o.id_institucion || o.nombre_supervisor_centro !== undefined,
  )
  @IsString()
  @IsNotEmpty()
  nombre_supervisor_centro?: string;

  @ValidateIf(
    (o: CreateProyectoReceptorDto) =>
      !o.id_institucion || o.telefono_contacto !== undefined,
  )
  @IsString()
  @IsNotEmpty()
  telefono_contacto?: string;

  @ValidateIf(
    (o: CreateProyectoReceptorDto) =>
      !o.id_institucion || o.correo !== undefined,
  )
  @IsEmail()
  correo?: string;

  @ValidateIf(
    (o: CreateProyectoReceptorDto) =>
      !o.id_institucion || o.fecha_inicio_convenio !== undefined,
  )
  @IsDateString()
  fecha_inicio_convenio?: string;

  @ValidateIf(
    (o: CreateProyectoReceptorDto) =>
      !o.id_institucion || o.fecha_fin_convenio !== undefined,
  )
  @IsDateString()
  fecha_fin_convenio?: string;

  @IsString()
  @IsNotEmpty()
  poblacion_objetivo: string;

  @IsString()
  @IsNotEmpty()
  actividades_semestre_actual: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Validate(IsFixedFareConstraint)
  monto_pasaje_fijo: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  cupo_maximo_voluntarios: number;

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

  @IsOptional()
  @ValidateNested()
  @Type(() => EncargadoExternoDto)
  encargado_externo?: EncargadoExternoDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => EncargadoExternoDto)
  encargadoExterno?: EncargadoExternoDto;
}
