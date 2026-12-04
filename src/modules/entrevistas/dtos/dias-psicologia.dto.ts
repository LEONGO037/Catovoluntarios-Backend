import { IsInt, Matches, Min } from 'class-validator';

const FORMATO_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const FORMATO_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Día psicológico (1 o 2) de la gestión: fecha y rango horario. Solo Administración Pastoral. */
export class GuardarDiaPsicologiaDto {
  @Matches(FORMATO_FECHA, { message: 'fecha debe tener el formato YYYY-MM-DD' })
  fecha: string;

  @Matches(FORMATO_HORA, { message: 'horaInicio debe tener el formato HH:mm' })
  horaInicio: string;

  @Matches(FORMATO_HORA, { message: 'horaFin debe tener el formato HH:mm' })
  horaFin: string;
}

/** Citar a un postulante Apto en un día psicológico. */
export class CitarPostulanteDto {
  @IsInt({ message: 'postulacionId debe ser un entero' })
  @Min(1)
  postulacionId: number;
}
