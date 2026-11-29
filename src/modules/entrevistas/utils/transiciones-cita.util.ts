import { EstadoCitaEntrevista } from '../enums/entrevistas.enums';

const { PROGRAMADA, ASISTIO, NO_ASISTIO, REPROGRAMADA } = EstadoCitaEntrevista;

/**
 * Cambios de estado permitidos desde la lista diaria (PATCH :id/estado).
 * - PROGRAMADA → ASISTIO | NO_ASISTIO | REPROGRAMADA.
 * - ASISTIO ↔ NO_ASISTIO solo como corrección (mientras no exista ficha).
 * - NO_ASISTIO y REPROGRAMADA vuelven a PROGRAMADA únicamente con una fecha
 *   nueva (agendar o reprogramar), nunca por este cambio directo.
 */
const TRANSICIONES: Record<EstadoCitaEntrevista, EstadoCitaEntrevista[]> = {
  [PROGRAMADA]: [ASISTIO, NO_ASISTIO, REPROGRAMADA],
  [ASISTIO]: [NO_ASISTIO],
  [NO_ASISTIO]: [ASISTIO, REPROGRAMADA],
  [REPROGRAMADA]: [],
};

/** Con la ficha de entrevista registrada el estado queda congelado. */
export function esTransicionValida(
  origen: EstadoCitaEntrevista,
  destino: EstadoCitaEntrevista,
  fichaRegistrada: boolean,
): boolean {
  if (fichaRegistrada) return false;
  return TRANSICIONES[origen]?.includes(destino) ?? false;
}
