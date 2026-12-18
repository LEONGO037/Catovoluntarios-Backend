import { EntityManager, In } from 'typeorm';
import { AsistenciaInduccionEntity } from './entities/asistencia-induccion.entity';
import { DocumentoVoluntarioEntity, EstadoDocumento, TipoDocumento } from './entities/documento-voluntario.entity';
import { SesionInduccionEntity } from './entities/sesion-induccion.entity';

type Destino = { idUsuario: number; idProyecto: number; semestre: string };
export type VigenciaPoliza = { vigenciaInicio: string; vigenciaFin: string };

const fechaBolivia = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' });

export function hoyEnBolivia(): string {
  return fechaBolivia.format(new Date());
}

export function tieneVigenciaCompleta(poliza: {
  vigenciaInicio?: string | null;
  vigenciaFin?: string | null;
}): poliza is VigenciaPoliza {
  const { vigenciaInicio, vigenciaFin } = poliza;
  return !!vigenciaInicio && !!vigenciaFin && vigenciaInicio <= vigenciaFin;
}

export function cubreFecha(polizas: VigenciaPoliza[], fecha: string): boolean {
  return polizas.some(({ vigenciaInicio, vigenciaFin }) => vigenciaInicio <= fecha && fecha <= vigenciaFin);
}

export function induccionCompleta(sesiones: SesionInduccionEntity[], asistidas: Set<number>): boolean {
  return sesiones.length > 0 && sesiones.every(({ id }) => asistidas.has(id));
}

export async function bloquearExpediente(manager: EntityManager, userId: number, semestre: string) {
  await manager.query(
    "SELECT pg_advisory_xact_lock($1::integer, hashtext('documentos:' || $2))",
    [userId, semestre],
  );
}

export async function consultarHabilitacion<T extends Destino>(manager: EntityManager, destinos: T[]) {
  const resultado = new Map<T, {
    vigencias: VigenciaPoliza[];
    polizaValidada: boolean;
    induccionCompletada: boolean;
    habilitadoCampo: boolean;
  }>();
  if (!destinos.length) return resultado;

  const userId = In([...new Set(destinos.map((a) => a.idUsuario))]);
  const semestre = In([...new Set(destinos.map((a) => a.semestre))]);
  const [polizas, sesiones] = await Promise.all([
    manager.find(DocumentoVoluntarioEntity, {
      where: { userId, semestre, tipoDocumento: TipoDocumento.POLIZA_ACCIDENTES_APC7083, estado: EstadoDocumento.APROBADO },
      select: { userId: true, semestre: true, vigenciaInicio: true, vigenciaFin: true },
    }),
    manager.find(SesionInduccionEntity, {
      where: { semestre },
      select: { id: true, semestre: true, proyectoId: true },
    }),
  ]);
  const asistencias = sesiones.length ? await manager.find(AsistenciaInduccionEntity, {
    where: { userId, sesionInduccionId: In(sesiones.map((s) => s.id)), asistio: true },
    select: { userId: true, sesionInduccionId: true },
  }) : [];
  const asistidasPorUsuario = new Map<number, Set<number>>();
  for (const asistencia of asistencias) {
    let asistidas = asistidasPorUsuario.get(asistencia.userId);
    if (!asistidas) {
      asistidas = new Set();
      asistidasPorUsuario.set(asistencia.userId, asistidas);
    }
    asistidas.add(asistencia.sesionInduccionId);
  }

  const hoy = hoyEnBolivia();
  for (const destino of destinos) {
    const vigencias = polizas
      .filter((p) => p.userId === destino.idUsuario && p.semestre === destino.semestre)
      .flatMap((p) => tieneVigenciaCompleta(p) ? [{ vigenciaInicio: p.vigenciaInicio, vigenciaFin: p.vigenciaFin }] : []);
    const aplicables = sesiones.filter((s) => s.semestre === destino.semestre && (!s.proyectoId || s.proyectoId === destino.idProyecto));
    const induccionCompletada = induccionCompleta(aplicables, asistidasPorUsuario.get(destino.idUsuario) ?? new Set());
    const polizaValidada = cubreFecha(vigencias, hoy);
    resultado.set(destino, { vigencias, polizaValidada, induccionCompletada, habilitadoCampo: polizaValidada && induccionCompletada });
  }
  return resultado;
}
