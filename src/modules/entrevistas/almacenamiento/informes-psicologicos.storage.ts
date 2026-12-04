/**
 * Almacenamiento privado de los informes psicológicos (P-09).
 *
 * - Los archivos nuevos se guardan en ./uploads-private/psicologia/<postulacionId>/<uuid>.<ext>.
 *   Esa carpeta NO se publica como estático (main.ts solo publica ./uploads) y el
 *   nombre no contiene el CI. La referencia guardada en BD es `privado-m03:<ruta>`.
 * - Las referencias antiguas `local:<ruta>` (en ./uploads, que sí es público) se siguen
 *   leyendo; en la primera lectura el archivo se mueve a ./uploads-private y se devuelve
 *   la referencia nueva para que el servicio la actualice.
 *
 * Pendiente (coordinar con storage): pasar a R2 cuando StorageService ofrezca una
 * lectura privada genérica; hoy leerDocumento() solo lee claves documentos/usuario_<id>/.
 */
import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import * as path from 'path';

const PREFIJO_PRIVADO = 'privado-m03:';
const PREFIJO_LEGADO = 'local:';
const CARPETA_PRIVADA = 'uploads-private';
const CARPETA_LEGADO = 'uploads';
/** Carpeta privada donde se mueven los informes antiguos. */
const SUBCARPETA_LEGADO = 'psicologia-legado';

export interface ArchivoLeido {
  contenido: Buffer;
  /** Referencia vigente; distinta de la recibida si el archivo se movió desde ./uploads. */
  referencia: string;
}

@Injectable()
export class InformesPsicologicosStorage {
  private readonly raizPrivada = path.resolve(process.cwd(), CARPETA_PRIVADA);
  private readonly raizLegado = path.resolve(process.cwd(), CARPETA_LEGADO);

  /** Guarda el informe y devuelve la referencia privada. */
  async guardar(
    postulacionId: number,
    extension: string,
    contenido: Buffer,
  ): Promise<string> {
    const ext = extension.replace(/[^a-z0-9]/gi, '').toLowerCase();
    const relativa = path.posix.join(
      'psicologia',
      String(postulacionId),
      `${randomUUID()}.${ext}`,
    );
    const destino = this.rutaSegura(this.raizPrivada, relativa);
    await fs.mkdir(path.dirname(destino), { recursive: true });
    await fs.writeFile(destino, contenido);
    return `${PREFIJO_PRIVADO}${relativa}`;
  }

  async leer(referencia: string): Promise<ArchivoLeido> {
    if (referencia.startsWith(PREFIJO_PRIVADO)) {
      const destino = this.rutaSegura(
        this.raizPrivada,
        referencia.slice(PREFIJO_PRIVADO.length),
      );
      return { contenido: await this.leerArchivo(destino), referencia };
    }
    if (referencia.startsWith(PREFIJO_LEGADO)) {
      return this.leerLegado(referencia.slice(PREFIJO_LEGADO.length));
    }
    throw new NotFoundException(
      'El informe no está en el almacenamiento de M03',
    );
  }

  /**
   * Retira un archivo reemplazado. Un fallo no interrumpe el flujo.
   * - privado-m03: se borra (lo subió este flujo y ya tiene reemplazo).
   * - local: (informe antiguo) no se borra: se mueve a ./uploads-private para que deje
   *   de estar publicado, sin perder el dato histórico.
   */
  async eliminar(referencia: string): Promise<void> {
    try {
      if (referencia.startsWith(PREFIJO_PRIVADO)) {
        await fs.unlink(
          this.rutaSegura(
            this.raizPrivada,
            referencia.slice(PREFIJO_PRIVADO.length),
          ),
        );
      } else if (referencia.startsWith(PREFIJO_LEGADO)) {
        await this.leerLegado(referencia.slice(PREFIJO_LEGADO.length));
      }
    } catch {
      // El archivo ya no existe: no hay nada que limpiar.
    }
  }

  /**
   * Informe antiguo: si sigue en ./uploads (público), se mueve a ./uploads-private.
   * Si ya fue movido a mano a uploads-private/psicologia-legado, se lee de ahí.
   */
  private async leerLegado(relativa: string): Promise<ArchivoLeido> {
    const relativaPrivada = path.posix.join(SUBCARPETA_LEGADO, relativa);
    const destinoPrivado = this.rutaSegura(this.raizPrivada, relativaPrivada);
    const referenciaNueva = `${PREFIJO_PRIVADO}${relativaPrivada}`;

    const origenPublico = this.rutaSegura(this.raizLegado, relativa);
    if (await this.existe(origenPublico)) {
      await fs.mkdir(path.dirname(destinoPrivado), { recursive: true });
      await fs.rename(origenPublico, destinoPrivado);
    }
    return {
      contenido: await this.leerArchivo(destinoPrivado),
      referencia: referenciaNueva,
    };
  }

  private async leerArchivo(destino: string): Promise<Buffer> {
    try {
      return await fs.readFile(destino);
    } catch {
      throw new NotFoundException('Archivo de informe no encontrado');
    }
  }

  private async existe(destino: string): Promise<boolean> {
    try {
      await fs.access(destino);
      return true;
    } catch {
      return false;
    }
  }

  /** Evita salir de la carpeta raíz con rutas relativas maliciosas. */
  private rutaSegura(raiz: string, relativa: string): string {
    const destino = path.resolve(raiz, relativa);
    if (!destino.startsWith(raiz + path.sep)) {
      throw new NotFoundException('Ruta de archivo no válida');
    }
    return destino;
  }
}
