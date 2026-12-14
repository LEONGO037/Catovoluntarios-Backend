import { detener } from './pg-local';

/** Detiene el servidor de pruebas y borra su carpeta: no queda ningún dato. */
export default function globalTeardown(): void {
  if (process.env.IT_KEEP_DB === 'true') return; // depuración: conservar la BD
  detener();
}
