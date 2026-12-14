import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { DiaSemana, DictamenEntrevista } from '../enums/entrevistas.enums';

const FORMATO_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const MENSAJE_DICTAMEN =
  'dictamen debe ser RECOMENDADO (Apto), RECOMENDADO_CON_OBSERVACION (Observado) o NO_RECOMENDADO (No Apto)';

export class HorarioDisponibleDto {
  @IsEnum(DiaSemana, { message: 'dia no es un día de la semana válido' })
  dia: DiaSemana;

  @Matches(FORMATO_HORA, { message: 'horaInicio debe tener el formato HH:mm' })
  horaInicio: string;

  @Matches(FORMATO_HORA, { message: 'horaFin debe tener el formato HH:mm' })
  horaFin: string;
}

/** Bloques de texto de la ficha P-08 (comunes a borrador y finalización). */
class CamposFichaDto {
  // Bloque 1 — Motivación y expectativas
  @IsOptional()
  @IsString()
  observacionesMotivacion?: string;

  // Bloque 2 — Compromiso y autonomía
  @IsOptional()
  @IsString()
  manejoTransporte?: string;

  @IsOptional()
  @IsString()
  tiempoSemanal?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => HorarioDisponibleDto)
  horariosDisponibles?: HorarioDisponibleDto[];

  @IsOptional()
  @IsString()
  observacionesCompromiso?: string;

  // Bloque 3 — Trabajo en equipo y resolución de conflictos
  @IsOptional()
  @IsString()
  observacionesTrabajoEquipo?: string;

  // Bloque 5 — Observaciones y recomendaciones
  @IsOptional()
  @IsString()
  observacionesRecomendaciones?: string;

  // Respuestas estructuradas de la guía oficial y religión
  @IsOptional()
  @IsObject()
  respuestasGuia?: Record<string, string>;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  religion?: string;
}

/** P-08 "Guardar borrador": todo es opcional; la ficha sigue editable. */
export class RegistrarFichaEntrevistaDto extends CamposFichaDto {
  // Bloque 4 — Apertura y afinidad con el carisma católico (1 a 10)
  @IsOptional()
  @IsInt({ message: 'aperturaReligiosaEscala debe ser un entero' })
  @Min(1)
  @Max(10)
  aperturaReligiosaEscala?: number;

  @IsOptional()
  @IsInt({ message: 'proyectoReceptorSugeridoId debe ser un entero' })
  proyectoReceptorSugeridoId?: number;

  @IsOptional()
  @IsArray()
  @ArrayUnique({ message: 'No repitas proyectos sugeridos' })
  @IsInt({ each: true, message: 'Cada proyecto sugerido debe ser un entero' })
  proyectosSugeridosIds?: number[];

  @IsOptional()
  @IsEnum(DictamenEntrevista, { message: MENSAJE_DICTAMEN })
  dictamen?: DictamenEntrevista;
}

/** P-08 "Finalizar Entrevista": exige apertura, al menos un proyecto sugerido y veredicto; luego la ficha se bloquea. */
export class FinalizarFichaEntrevistaDto extends CamposFichaDto {
  @IsInt({ message: 'aperturaReligiosaEscala es obligatoria' })
  @Min(1)
  @Max(10)
  aperturaReligiosaEscala: number;

  @ValidateIf(
    (o: FinalizarFichaEntrevistaDto) =>
      !Array.isArray(o.proyectosSugeridosIds) ||
      o.proyectosSugeridosIds.length === 0,
  )
  @IsInt({ message: 'proyectoReceptorSugeridoId es obligatorio' })
  proyectoReceptorSugeridoId?: number;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, { message: 'Selecciona al menos un Proyecto Receptor sugerido' })
  @ArrayUnique({ message: 'No repitas proyectos sugeridos' })
  @IsInt({ each: true, message: 'Cada proyecto sugerido debe ser un entero' })
  proyectosSugeridosIds?: number[];

  @IsEnum(DictamenEntrevista, { message: MENSAJE_DICTAMEN })
  dictamen: DictamenEntrevista;
}
