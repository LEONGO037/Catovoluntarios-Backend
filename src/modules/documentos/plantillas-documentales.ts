import { existsSync } from 'node:fs';
import { join } from 'node:path';

export const tiposPlantilla = ['compromiso', 'autorizacion-menores'] as const;
export type TipoPlantilla = (typeof tiposPlantilla)[number];

export function buscarPlantilla(tipo: TipoPlantilla, semestre: string) {
  const directorio = join(__dirname, 'plantillas');
  if (tipo === 'autorizacion-menores') {
    const oficial = join(directorio, 'autorizacion-menores.pdf');
    const ejemplo = !existsSync(oficial);
    const archivo = ejemplo ? join(directorio, 'autorizacion-menores-ejemplo.pdf') : oficial;
    return existsSync(archivo) ? {
      archivo,
      nombre: ejemplo ? 'Ejemplo_Autorizacion_Menores.pdf' : 'Autorizacion_Menores.pdf',
      mime: 'application/pdf',
      ejemplo,
    } : null;
  }

  const [periodo, anio] = semestre.split('/');
  const especifica = join(directorio, `compromiso-${anio}-${periodo}.docx`);
  const porGestion = existsSync(especifica);
  const archivo = porGestion ? especifica : join(directorio, `compromiso-${anio}.docx`);
  return existsSync(archivo) ? {
    archivo,
    nombre: `COMPROMISO CATOVOLUNTARIOS ${anio}${porGestion ? `-${periodo}` : ''}.docx`,
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ejemplo: false,
  } : null;
}
