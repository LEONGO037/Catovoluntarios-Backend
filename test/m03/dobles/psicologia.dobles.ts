/**
 * Dobles de P-09. Las lecturas externas, el almacenamiento, UsersService y
 * NotificacionesService (M01) se simulan en el borde; la lógica de M03 es la real.
 */
import type { DataSource, EntityManager, Repository } from 'typeorm';
import type { NotificacionesService } from '../../../src/modules/notificaciones/notificaciones.service';
import type { UsersService } from '../../../src/modules/users/users.service';
import type { InformesPsicologicosStorage } from '../../../src/modules/entrevistas/almacenamiento/informes-psicologicos.storage';
import { CitaPsicologiaEntity } from '../../../src/modules/entrevistas/entities/cita-psicologia.entity';
import { DiaPsicologiaEntity } from '../../../src/modules/entrevistas/entities/dia-psicologia.entity';
import { EntrevistaEntity } from '../../../src/modules/entrevistas/entities/entrevista.entity';
import { EvaluacionPsicologicaEntity } from '../../../src/modules/entrevistas/entities/evaluacion-psicologica.entity';
import { DiasPsicologiaService } from '../../../src/modules/entrevistas/dias-psicologia.service';
import {
  DictamenEntrevista,
  DictamenPsicologico,
  EstadoCitaEntrevista,
} from '../../../src/modules/entrevistas/enums/entrevistas.enums';
import type { LecturasM03Service } from '../../../src/modules/entrevistas/lecturas/lecturas-m03.service';
import {
  ArchivoSubido,
  PsicologiaService,
} from '../../../src/modules/entrevistas/psicologia.service';
import {
  GESTION,
  crearEntrevista,
  crearPostulante,
} from './entrevistas.dobles';

/** Entrevista finalizada con veredicto Apto. */
export function entrevistaApta(
  parcial: Partial<EntrevistaEntity> = {},
): EntrevistaEntity {
  return crearEntrevista({
    estado: EstadoCitaEntrevista.ASISTIO,
    catoliderId: 2,
    dictamen: DictamenEntrevista.RECOMENDADO,
    fichaFinalizadaEn: new Date('2026-11-23T17:00:00.000Z'),
    ...parcial,
  });
}

export function crearEvaluacion(
  parcial: Partial<EvaluacionPsicologicaEntity> = {},
): EvaluacionPsicologicaEntity {
  return Object.assign(new EvaluacionPsicologicaEntity(), {
    id: 30,
    postulacionId: 10,
    registradoPorId: 1,
    puntajeGlobalEsre: null,
    subdimensionesEsre: null,
    dictamen: DictamenPsicologico.APROBADO,
    poblacionesSugeridas: [],
    observacionesConfidenciales: null,
    informePdfUrl: 'privado-m03:psicologia/10/anterior.pdf',
    informeNombreOriginal: 'informe.pdf',
    informeMime: 'application/pdf',
    dictaminadoEn: new Date('2026-11-25T12:00:00.000Z'),
    altaNotificadaEn: null,
    ...parcial,
  });
}

export function archivo(
  extension: 'pdf' | 'doc' | 'docx' | 'png',
  parcial: Partial<ArchivoSubido> = {},
): ArchivoSubido {
  const contenidos: Record<string, { buffer: Buffer; mimetype: string }> = {
    pdf: {
      buffer: Buffer.from('%PDF-1.4 prueba'),
      mimetype: 'application/pdf',
    },
    doc: {
      buffer: Buffer.concat([
        Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
        Buffer.from('doc'),
      ]),
      mimetype: 'application/msword',
    },
    docx: {
      buffer: Buffer.concat([
        Buffer.from([0x50, 0x4b, 0x03, 0x04]),
        Buffer.from('docx'),
      ]),
      mimetype:
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    },
    png: {
      buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
      mimetype: 'image/png',
    },
  };
  const { buffer, mimetype } = contenidos[extension];
  return {
    originalname: `Informe Ana.${extension}`,
    mimetype,
    size: buffer.length,
    buffer,
    ...parcial,
  };
}

/** PsicologiaService real con todas sus dependencias reemplazadas por dobles. */
export function crearPsicologia() {
  const evaluaciones = {
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    update: jest.fn().mockResolvedValue(undefined),
    createQueryBuilder: jest.fn(),
  };
  const manager = {
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn(
      (_clase: unknown, datos: Partial<EvaluacionPsicologicaEntity>) =>
        Object.assign(new EvaluacionPsicologicaEntity(), {
          altaNotificadaEn: null,
          ...datos,
        }),
    ),
    save: jest.fn(
      async (e: EvaluacionPsicologicaEntity) =>
        Object.assign(new EvaluacionPsicologicaEntity(), e, {
          id: e.id ?? 30,
        }) as EvaluacionPsicologicaEntity,
    ),
    query: jest.fn().mockResolvedValue([]),
  };
  const dataSource = {
    transaction: jest.fn((cb: (m: EntityManager) => unknown) =>
      cb(manager as unknown as EntityManager),
    ),
  };
  const lecturas = {
    resolverGestion: jest.fn(async (codigo?: string) => ({
      id: 1,
      codigo: codigo ?? GESTION,
    })),
    obtenerPostulantes: jest.fn(
      async (ids: number[]) =>
        new Map(ids.map((id) => [id, crearPostulante({ postulacionId: id })])),
    ),
    obtenerNombresUsuarios: jest.fn(
      async (ids: number[]) => new Map(ids.map((id) => [id, `Usuario ${id}`])),
    ),
    obtenerCuentaPostulante: jest
      .fn()
      .mockResolvedValue({
        userId: 4,
        email: 'p@example.com',
        nombres: 'Postulante',
        rol: 'POSTULANTE',
      }),
  };
  const almacenamiento = {
    guardar: jest.fn(
      async (id: number, ext: string) =>
        `privado-m03:psicologia/${id}/nuevo.${ext}`,
    ),
    leer: jest.fn(),
    eliminar: jest.fn().mockResolvedValue(undefined),
  };
  const dias = {
    verificarApto: jest
      .fn()
      .mockResolvedValue({
        entrevista: entrevistaApta(),
        postulante: crearPostulante(),
      }),
    postulantesAptos: jest.fn().mockResolvedValue([]),
    citasPorPostulacion: jest.fn().mockResolvedValue(new Map()),
  };
  const users = { setTemporalPassword: jest.fn().mockResolvedValue(undefined) };
  const notificaciones = {
    altaCatovoluntarioAprobada: jest
      .fn()
      .mockResolvedValue({ notificado: true, correoEnviado: true }),
  };

  const servicio = new PsicologiaService(
    evaluaciones as unknown as Repository<EvaluacionPsicologicaEntity>,
    dataSource as unknown as DataSource,
    lecturas as unknown as LecturasM03Service,
    almacenamiento as unknown as InformesPsicologicosStorage,
    dias as unknown as DiasPsicologiaService,
    users as unknown as UsersService,
    notificaciones as unknown as NotificacionesService,
  );
  return {
    servicio,
    evaluaciones,
    manager,
    dataSource,
    lecturas,
    almacenamiento,
    dias,
    users,
    notificaciones,
  };
}

/** DiasPsicologiaService real con repositorios y lecturas simulados. */
export function crearDias() {
  const repoDias = {
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((datos: Partial<DiaPsicologiaEntity>) =>
      Object.assign(new DiaPsicologiaEntity(), datos),
    ),
    save: jest.fn(async (d: DiaPsicologiaEntity) =>
      Object.assign(new DiaPsicologiaEntity(), d, { id: d.id ?? 1 }),
    ),
  };
  const repoCitas = {
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((datos: Partial<CitaPsicologiaEntity>) =>
      Object.assign(new CitaPsicologiaEntity(), datos),
    ),
    save: jest.fn(async (c: CitaPsicologiaEntity) => c),
    remove: jest.fn().mockResolvedValue(undefined),
  };
  const repoEntrevistas = {
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(entrevistaApta()),
  };
  const lecturas = {
    resolverGestion: jest.fn(async (codigo?: string) => ({
      id: 1,
      codigo: codigo ?? GESTION,
    })),
    obtenerPostulante: jest.fn().mockResolvedValue(crearPostulante()),
    obtenerPostulantes: jest.fn(
      async (ids: number[]) =>
        new Map(ids.map((id) => [id, crearPostulante({ postulacionId: id })])),
    ),
    obtenerContactos: jest.fn(
      async (ids: number[]) => new Map(ids.map((id) => [id, '70000000'])),
    ),
  };
  const servicio = new DiasPsicologiaService(
    repoDias as unknown as Repository<DiaPsicologiaEntity>,
    repoCitas as unknown as Repository<CitaPsicologiaEntity>,
    repoEntrevistas as unknown as Repository<EntrevistaEntity>,
    lecturas as unknown as LecturasM03Service,
  );
  return { servicio, repoDias, repoCitas, repoEntrevistas, lecturas };
}

export function crearDia(
  parcial: Partial<DiaPsicologiaEntity> = {},
): DiaPsicologiaEntity {
  return Object.assign(new DiaPsicologiaEntity(), {
    id: 1,
    gestion: GESTION,
    numero: 1,
    fecha: '2026-12-07',
    horaInicio: '08:30:00',
    horaFin: '12:30:00',
    creadoPorId: 1,
    ...parcial,
  });
}
