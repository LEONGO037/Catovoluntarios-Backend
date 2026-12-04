import {
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import {
  ESTADOS_MARCADO_RAPIDO,
  EstadoCitaEntrevista,
} from '../enums/entrevistas.enums';
import { GestionQueryDto } from './gestion.dto';

const FORMATO_FECHA = /^\d{4}-\d{2}-\d{2}$/;

export class DisponibilidadQueryDto extends GestionQueryDto {
  /** Cualquier fecha de la semana a consultar (YYYY-MM-DD). Por defecto, la semana actual. */
  @IsOptional()
  @Matches(FORMATO_FECHA, {
    message: 'semana debe tener el formato YYYY-MM-DD',
  })
  semana?: string;
}

export class CitasDelDiaQueryDto extends GestionQueryDto {
  @Matches(FORMATO_FECHA, { message: 'fecha debe tener el formato YYYY-MM-DD' })
  fecha: string;
}

/** Listado de fichas (P-08) con búsqueda por nombre o CI del entrevistado. */
export class FichasQueryDto extends GestionQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  buscar?: string;
}

/**
 * Al agendar solo se define fecha, hora y postulante. El entrevistador no se elige:
 * se asigna cuando un Catolíder o Administración Pastoral pulsa "Entrevistar".
 * (Si llega `catoliderId`, el ValidationPipe global lo rechaza con 400.)
 */
export class AgendarEntrevistaDto {
  /** Inicio de la franja elegida, en ISO 8601 (tal como lo devuelve /disponibilidad). */
  @IsISO8601(
    { strict: true },
    { message: 'fechaHora debe ser una fecha ISO 8601 válida' },
  )
  fechaHora: string;

  /** Solo Administración Pastoral o Catolíder: postulación a la que se asigna la cita. */
  @IsOptional()
  @IsInt({ message: 'postulacionId debe ser un entero' })
  @Min(1)
  postulacionId?: number;
}

export class ReprogramarEntrevistaDto {
  @IsISO8601(
    { strict: true },
    { message: 'fechaHora debe ser una fecha ISO 8601 válida' },
  )
  fechaHora: string;
}

export class CambiarEstadoCitaDto {
  @IsIn(ESTADOS_MARCADO_RAPIDO, {
    message: 'estado debe ser ASISTIO, NO_ASISTIO o REPROGRAMADA',
  })
  estado: EstadoCitaEntrevista;
}
