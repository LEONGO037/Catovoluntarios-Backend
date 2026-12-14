import { EntityManager, In } from 'typeorm';
import { AsistenciaInduccionEntity } from './entities/asistencia-induccion.entity';
import {
  DocumentoVoluntarioEntity,
  EstadoDocumento,
  TipoDocumento,
} from './entities/documento-voluntario.entity';
import { SesionInduccionEntity } from './entities/sesion-induccion.entity';

/**
 * RF-07: estado real de los requisitos para ir a campo, leído de la base de datos.
 * Nunca se toma del cliente: la póliza la valida Pastoral (documento APROBADO) y la
 * inducción se cumple asistiendo a todas las sesiones aplicables de la gestión.
 */
export interface RequisitosCampo {
  polizaValidada: boolean;
  induccionCompletada: boolean;
}

/** La póliza APC-7083 del voluntario en la gestión está aprobada. */
export async function polizaAprobada(
  manager: EntityManager,
  userId: number,
  semestre: string,
): Promise<boolean> {
  return manager.getRepository(DocumentoVoluntarioEntity).exists({
    where: {
      userId,
      semestre,
      tipoDocumento: TipoDocumento.POLIZA_ACCIDENTES_APC7083,
      estado: EstadoDocumento.APROBADO,
    },
  });
}

/**
 * Asistió a todas las sesiones de inducción aplicables: las generales de la gestión
 * (sin proyecto) y las del proyecto indicado. Sin sesiones programadas no está completa.
 */
export async function induccionCompleta(
  manager: EntityManager,
  userId: number,
  idProyecto: number,
  semestre: string,
): Promise<boolean> {
  const sesiones = await manager
    .getRepository(SesionInduccionEntity)
    .find({ where: { semestre } });
  const aplicables = sesiones.filter(
    (s) => !s.proyectoId || s.proyectoId === idProyecto,
  );
  if (!aplicables.length) return false;
  const asistencias = await manager
    .getRepository(AsistenciaInduccionEntity)
    .findBy({
      userId,
      sesionInduccionId: In(aplicables.map((s) => s.id)),
      asistio: true,
    });
  const asistidas = new Set(asistencias.map((a) => a.sesionInduccionId));
  return aplicables.every((s) => asistidas.has(s.id));
}

export async function evaluarRequisitosCampo(
  manager: EntityManager,
  userId: number,
  idProyecto: number,
  semestre: string,
): Promise<RequisitosCampo> {
  // Secuencial: comparten la conexión de la transacción del llamador.
  const polizaValidada = await polizaAprobada(manager, userId, semestre);
  const induccionCompletada = await induccionCompleta(
    manager,
    userId,
    idProyecto,
    semestre,
  );
  return { polizaValidada, induccionCompletada };
}
