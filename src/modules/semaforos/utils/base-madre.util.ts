/** Lógica pura de Base Madre (RF-20, RF-21): niveles por horas y periodos por gestión. */

export type NivelVoluntario = 'JUNIOR' | 'PRO' | 'SUPER_PRO';

/** Horas mínimas de cada nivel; deben coincidir con el trigger tr_set_nivel_voluntario. */
export const HORAS_NIVEL_PRO = 40;
export const HORAS_NIVEL_SUPER_PRO = 60;

export function nivelPorHoras(horas: number): NivelVoluntario {
  if (horas >= HORAS_NIVEL_SUPER_PRO) return 'SUPER_PRO';
  if (horas >= HORAS_NIVEL_PRO) return 'PRO';
  return 'JUNIOR';
}

/** Ordena códigos de gestión ('1/2026', '2/2025') cronológicamente: año y luego periodo. */
export function compararGestion(a: string, b: string): number {
  const [pa, aa] = a.split('/').map(Number);
  const [pb, ab] = b.split('/').map(Number);
  return aa - ab || pa - pb;
}

/**
 * Periodo cubierto por un conjunto de gestiones: "2/2025 a 1/2026", una sola gestión,
 * o null si no hay ninguna. Ignora valores vacíos y repetidos.
 */
export function rangoGestiones(
  gestiones: (string | null | undefined)[],
): string | null {
  const unicas = [
    ...new Set(gestiones.filter((g): g is string => Boolean(g))),
  ].sort(compararGestion);
  if (!unicas.length) return null;
  const desde = unicas[0];
  const hasta = unicas[unicas.length - 1];
  return desde === hasta ? desde : `${desde} a ${hasta}`;
}
