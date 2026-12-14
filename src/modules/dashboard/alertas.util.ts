/** Días hábiles (lunes a viernes) completos transcurridos entre dos fechas. */
export function diasHabilesEntre(desde: Date, hasta: Date): number {
  if (hasta <= desde) return 0;
  const cursor = new Date(
    desde.getFullYear(),
    desde.getMonth(),
    desde.getDate(),
  );
  const fin = new Date(hasta.getFullYear(), hasta.getMonth(), hasta.getDate());
  let dias = 0;
  while (cursor < fin) {
    cursor.setDate(cursor.getDate() + 1);
    const dia = cursor.getDay();
    if (dia !== 0 && dia !== 6) dias++;
  }
  return dias;
}

/** Texto corto de antigüedad: "hace 3 días", "hace 5 horas", "hace un momento". */
export function tiempoTranscurrido(fecha: Date, ahora: Date): string {
  const minutos = Math.floor((ahora.getTime() - fecha.getTime()) / 60000);
  if (minutos < 60) return 'hace un momento';
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return horas === 1 ? 'hace 1 hora' : `hace ${horas} horas`;
  const dias = Math.floor(horas / 24);
  return dias === 1 ? 'hace 1 día' : `hace ${dias} días`;
}
