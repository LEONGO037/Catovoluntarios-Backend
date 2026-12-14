/**
 * Dobles de prueba de M03. Todo lo que no es de M03 (lecturas de postulaciones,
 * usuarios y proyectos, notificaciones, base de datos) se simula aquí, en el borde.
 */
import type { DataSource, EntityManager, Repository } from 'typeorm';
import { Role } from '../../../src/common/enums/role.enum';
import { EntrevistaEntity } from '../../../src/modules/entrevistas/entities/entrevista.entity';
import { EstadoCitaEntrevista } from '../../../src/modules/entrevistas/enums/entrevistas.enums';
import { EntrevistasService } from '../../../src/modules/entrevistas/entrevistas.service';
import type {
  NotificacionCita,
  NotificadorCitasService,
} from '../../../src/modules/entrevistas/notificaciones/notificador-citas.service';
import type { UsuarioAutenticado } from '../../../src/modules/entrevistas/types/usuario-autenticado';
import type {
  LecturasM03Service,
  PostulanteResumen,
} from '../../../src/modules/entrevistas/lecturas/lecturas-m03.service';

export const GESTION = '2/2026';

/** Viernes 20/11/2026 08:00 en La Paz: las franjas desde el lunes 23 son futuras. */
export const AHORA = new Date('2026-11-20T12:00:00.000Z');
/** Lunes 23/11/2026 12:00 y 12:30 en La Paz (UTC-4). */
export const LUNES_12_00 = '2026-11-23T16:00:00.000Z';
export const LUNES_12_30 = '2026-11-23T16:30:00.000Z';

export const ADMIN: UsuarioAutenticado = {
  id: 1,
  email: 'admin@example.com',
  rol: Role.ADMIN_PASTORAL,
  nombres: 'Admin',
  ci: '1',
};
export const CATOLIDER_UNO: UsuarioAutenticado = {
  id: 2,
  email: 'c1@example.com',
  rol: Role.CATOLIDER,
  nombres: 'Uno',
  ci: '2',
};
export const CATOLIDER_DOS: UsuarioAutenticado = {
  id: 3,
  email: 'c2@example.com',
  rol: Role.CATOLIDER,
  nombres: 'Dos',
  ci: '3',
};
export const POSTULANTE: UsuarioAutenticado = {
  id: 4,
  email: 'p@example.com',
  rol: Role.POSTULANTE,
  nombres: 'Postulante',
  ci: '4',
};

export const CATOLIDERES = [
  { userId: 2, nombreCompleto: 'Catolíder Uno' },
  { userId: 3, nombreCompleto: 'Catolíder Dos' },
];

export function crearPostulante(
  parcial: Partial<PostulanteResumen> = {},
): PostulanteResumen {
  return {
    postulacionId: 10,
    userId: 4,
    codigoPostulacion: 'POST-0010',
    nombreCompleto: 'Postulante Prueba',
    ci: '1000004',
    carrera: 'Medicina',
    edad: 21,
    estadoPostulacion: 'APTO_ENTREVISTA',
    gestion: GESTION,
    ...parcial,
  };
}

export function crearEntrevista(
  parcial: Partial<EntrevistaEntity> = {},
): EntrevistaEntity {
  return Object.assign(new EntrevistaEntity(), {
    id: 7,
    postulacionId: 10,
    catoliderId: null,
    fechaHoraProgramada: new Date(LUNES_12_00),
    estado: EstadoCitaEntrevista.PROGRAMADA,
    aperturaReligiosaEscala: null,
    proyectoReceptorSugeridoId: null,
    observacionesMotivacion: null,
    observacionesCompromiso: null,
    observacionesTrabajoEquipo: null,
    observacionesRecomendaciones: null,
    dictamen: null,
    manejoTransporte: null,
    tiempoSemanal: null,
    horariosDisponibles: null,
    fichaFinalizadaEn: null,
    ...parcial,
  });
}

/** Servicio real de M03 con todas sus dependencias reemplazadas por dobles. */
export function crearContexto() {
  const repo = {
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    save: jest.fn((e: EntrevistaEntity) => Promise.resolve(e)),
  };
  const manager = {
    query: jest.fn().mockResolvedValue([]),
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((_clase: unknown, datos: Partial<EntrevistaEntity>) =>
      crearEntrevista({ id: undefined, ...datos }),
    ),
    save: jest.fn((e: EntrevistaEntity) =>
      Promise.resolve({ ...e, id: e.id ?? 99 }),
    ),
  };
  const dataSource = {
    transaction: jest.fn((cb: (m: EntityManager) => unknown) =>
      cb(manager as unknown as EntityManager),
    ),
  };
  const postulante = crearPostulante();
  const lecturas = {
    resolverGestion: jest.fn((codigo?: string) =>
      Promise.resolve({ id: 1, codigo: codigo ?? GESTION }),
    ),
    obtenerPostulacionActivaDeUsuario: jest.fn().mockResolvedValue(postulante),
    obtenerPostulante: jest.fn().mockResolvedValue(postulante),
    obtenerPostulantes: jest.fn((ids: number[]) =>
      Promise.resolve(
        new Map(ids.map((id) => [id, crearPostulante({ postulacionId: id })])),
      ),
    ),
    listarPostulacionesAptas: jest.fn().mockResolvedValue([]),
    listarCatoliderActivos: jest.fn().mockResolvedValue(CATOLIDERES),
    obtenerNombresUsuarios: jest.fn((ids: number[]) =>
      Promise.resolve(new Map(ids.map((id) => [id, `Usuario ${id}`]))),
    ),
    obtenerProyectoReceptor: jest
      .fn()
      .mockResolvedValue({ id: 5, nombreProyecto: 'Proyecto Receptor A' }),
    obtenerNombresProyectos: jest.fn((ids: number[]) =>
      Promise.resolve(new Map(ids.map((id) => [id, `Proyecto ${id}`]))),
    ),
    listarProyectosReceptores: jest
      .fn()
      .mockResolvedValue([{ id: 5, nombreProyecto: 'Proyecto Receptor A' }]),
  };
  const notificador = {
    notificar: jest
      .fn<Promise<void>, [NotificacionCita]>()
      .mockResolvedValue(undefined),
  };

  const servicio = new EntrevistasService(
    repo as unknown as Repository<EntrevistaEntity>,
    dataSource as unknown as DataSource,
    lecturas as unknown as LecturasM03Service,
    notificador as unknown as NotificadorCitasService,
  );
  return { servicio, repo, manager, dataSource, lecturas, notificador };
}

/** Fija "ahora" para las validaciones de franja futura. */
export function fijarAhora(fecha: Date = AHORA): jest.SpyInstance {
  return jest.spyOn(Date, 'now').mockReturnValue(fecha.getTime());
}
