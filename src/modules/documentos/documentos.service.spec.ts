import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { Role } from '../../common/enums/role.enum';
import { NotificacionesService } from '../notificaciones/notificaciones.service';
import { ProyectoReceptorEntity } from '../proyectos/entities/proyecto-receptor.entity';
import type { StorageService } from '../storage/storage.service';
import { AsignacionUbicacionEntity, EstadoAsignacion } from '../ubicacion/entities/asignacion-ubicacion.entity';
import { UserEntity } from '../users/entities/user.entity';
import { DocumentosService } from './documentos.service';
import { AsistenciaInduccionEntity, EstadoInduccion } from './entities/asistencia-induccion.entity';
import { DocumentoVoluntarioEntity, EstadoDocumento, TipoDocumento } from './entities/documento-voluntario.entity';
import { SesionInduccionEntity } from './entities/sesion-induccion.entity';

jest.mock('../storage/storage.service', () => ({ StorageService: class {} }));

describe('DocumentosService - revisión documental', () => {
  const semestre = '2/2026';
  const documentos = new Map<number, DocumentoVoluntarioEntity>();
  const repo = {
    findOne: jest.fn(async () => documentos.get(18)),
    findOneBy: jest.fn(async ({ id, semestre: gestion }: { id: number; semestre: string }) => {
      const documento = documentos.get(id);
      return documento?.semestre === gestion ? documento : null;
    }),
    save: jest.fn(),
    create: jest.fn((data: Partial<DocumentoVoluntarioEntity>) => Object.assign(new DocumentoVoluntarioEntity(), data)),
  };
  const manager = {
    query: jest.fn(),
    getRepository: jest.fn(() => repo),
  };
  const transaction = jest.fn((callback: (m: typeof manager) => unknown) => callback(manager));
  const notificaciones = { documentoValidado: jest.fn() };
  const storage = {
    uploadFile: jest.fn(async () => ({ url: 'renovacion.pdf', nombreArchivo: 'renovacion.pdf' })),
    eliminarDocumento: jest.fn(),
  };
  const servicio = new DocumentosService(
    repo as unknown as Repository<DocumentoVoluntarioEntity>,
    {} as Repository<SesionInduccionEntity>,
    {} as Repository<AsistenciaInduccionEntity>,
    {} as Repository<AsignacionUbicacionEntity>,
    {} as Repository<ProyectoReceptorEntity>,
    {} as Repository<UserEntity>,
    storage as unknown as StorageService,
    notificaciones as unknown as NotificacionesService,
    { transaction } as unknown as DataSource,
  );

  const crearDocumento = (id: number, tipoDocumento: TipoDocumento) => Object.assign(
    new DocumentoVoluntarioEntity(),
    {
      id,
      userId: 42,
      semestre,
      tipoDocumento,
      estado: EstadoDocumento.PENDIENTE,
      observacionesValidacion: null,
      enviadoRevisionEn: new Date('2026-11-20T16:00:00Z'),
    },
  );

  beforeEach(() => {
    jest.clearAllMocks();
    documentos.clear();
    documentos.set(17, crearDocumento(17, TipoDocumento.CI_ANVERSO_REVERSO));
    documentos.set(18, crearDocumento(18, TipoDocumento.POLIZA_ACCIDENTES_APC7083));
  });

  it.each([EstadoDocumento.OBSERVADO, EstadoDocumento.RECHAZADO] as const)(
    'exige un motivo no vacío para el estado %s',
    async (estado) => {
      await expect(servicio.validarDocumento(17, 1, { estado, observacionesValidacion: '   ' }, semestre))
        .rejects.toBeInstanceOf(BadRequestException);
      expect(transaction).not.toHaveBeenCalled();
    },
  );

  it('valida el documento seleccionado y evita duplicar su notificación al reintentar', async () => {
    const veredicto = {
      estado: EstadoDocumento.OBSERVADO as const,
      observacionesValidacion: '  Volver a escanear el reverso  ',
    };
    await expect(servicio.validarDocumento(17, 1, veredicto, semestre)).resolves.toMatchObject({
      id: 17,
      estado: EstadoDocumento.OBSERVADO,
      observacionesValidacion: 'Volver a escanear el reverso',
      validadoPor: 1,
    });
    await servicio.validarDocumento(17, 1, veredicto, semestre);
    expect(documentos.get(18)?.estado).toBe(EstadoDocumento.PENDIENTE);
    expect(repo.save).toHaveBeenCalledTimes(1);
    expect(notificaciones.documentoValidado).toHaveBeenCalledTimes(1);
    expect(notificaciones.documentoValidado).toHaveBeenCalledWith(manager, documentos.get(17));
  });

  it('impide aprobar una versión anterior del archivo', async () => {
    await expect(servicio.validarDocumento(17, 1, {
      estado: EstadoDocumento.APROBADO,
      enviadoRevisionEn: '2026-11-19T16:00:00Z',
    }, semestre)).rejects.toBeInstanceOf(ConflictException);
    expect(repo.save).not.toHaveBeenCalled();
    expect(notificaciones.documentoValidado).not.toHaveBeenCalled();
  });

  it('exige una vigencia completa para aprobar la póliza', async () => {
    await expect(servicio.validarDocumento(18, 1, { estado: EstadoDocumento.APROBADO }, semestre))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('carga la renovación como otro documento y conserva el respaldo aprobado', async () => {
    const anterior = documentos.get(18)!;
    anterior.estado = EstadoDocumento.APROBADO;
    anterior.archivoUrl = 'poliza-anterior.pdf';
    repo.save.mockImplementationOnce(async (d: DocumentoVoluntarioEntity) => ({ ...d, id: 19 }));

    await expect(servicio.subirDocumento(42, {
      tipoDocumento: TipoDocumento.POLIZA_ACCIDENTES_APC7083,
      vigenciaInicio: '2026-11-01', vigenciaFin: '2027-10-31',
    }, { size: 10 } as Express.Multer.File, semestre)).resolves.toMatchObject({ id: 19, estado: EstadoDocumento.PENDIENTE });

    expect(anterior).toMatchObject({ estado: EstadoDocumento.APROBADO, archivoUrl: 'poliza-anterior.pdf' });
    expect(storage.eliminarDocumento).not.toHaveBeenCalled();
  });
});

describe('DocumentosService - Catolíder e Inducción multi-sesión', () => {
  const semestre = '2/2026';
  const catolider = { id: 10, rol: Role.CATOLIDER };
  const admin = { id: 1, rol: Role.ADMIN_PASTORAL };

  const proyectoPropio = Object.assign(new ProyectoReceptorEntity(), {
    id: 100,
    semestre,
    nombre_proyecto: 'Hogar San Ramón',
    catolider_titular_id: 10,
    catolider_aprendiz_id: null,
    activo: true,
  });
  const proyectoAjeno = Object.assign(new ProyectoReceptorEntity(), {
    id: 200,
    semestre,
    nombre_proyecto: 'Comedor Arco Iris',
    catolider_titular_id: 99,
    catolider_aprendiz_id: null,
    activo: true,
  });

  const voluntarioPropio = Object.assign(new UserEntity(), {
    id: 42,
    ci: '1234567',
    nombres: 'Lucía',
    primerApellido: 'Méndez',
    rol: Role.VOLUNTARIO,
    activo: true,
  });
  const voluntarioAjeno = Object.assign(new UserEntity(), {
    id: 43,
    ci: '7654321',
    nombres: 'Mateo',
    primerApellido: 'Quispe',
    rol: Role.VOLUNTARIO,
    activo: true,
  });

  const asignaciones: AsignacionUbicacionEntity[] = [
    Object.assign(new AsignacionUbicacionEntity(), {
      id: 1,
      idUsuario: 42,
      idProyecto: 100,
      semestre,
      activo: true,
      estado: EstadoAsignacion.ACTIVO,
      polizaValidada: true,
      induccionCompletada: false,
      habilitadoCampo: false,
      usuario: voluntarioPropio,
      proyecto: proyectoPropio,
    }),
    Object.assign(new AsignacionUbicacionEntity(), {
      id: 2,
      idUsuario: 43,
      idProyecto: 200,
      semestre,
      activo: true,
      estado: EstadoAsignacion.ACTIVO,
      polizaValidada: true,
      induccionCompletada: false,
      habilitadoCampo: false,
      usuario: voluntarioAjeno,
      proyecto: proyectoAjeno,
    }),
  ];

  const sesiones = [
    Object.assign(new SesionInduccionEntity(), {
      id: 1,
      semestre,
      titulo: 'Charla Institucional',
      fechaHora: new Date('2026-11-10T14:00:00Z'),
      modalidad: 'VIRTUAL',
      proyectoId: undefined,
      proyecto: undefined,
    }),
    Object.assign(new SesionInduccionEntity(), {
      id: 2,
      semestre,
      titulo: 'Inducción en Hogar San Ramón',
      fechaHora: new Date('2026-11-12T14:00:00Z'),
      modalidad: 'PRESENCIAL',
      proyectoId: 100,
      proyecto: proyectoPropio,
    }),
    Object.assign(new SesionInduccionEntity(), {
      id: 3,
      semestre,
      titulo: 'Inducción en Comedor Arco Iris',
      fechaHora: new Date('2026-11-13T14:00:00Z'),
      modalidad: 'PRESENCIAL',
      proyectoId: 200,
      proyecto: proyectoAjeno,
    }),
  ];

  let asistencias: AsistenciaInduccionEntity[] = [];
  let habilitadoUpdateVal: boolean | undefined;

  const docRepo = {
    find: jest.fn(async () => [
      Object.assign(new DocumentoVoluntarioEntity(), {
        id: 50,
        userId: 42,
        semestre,
        tipoDocumento: TipoDocumento.POLIZA_ACCIDENTES_APC7083,
        estado: EstadoDocumento.PENDIENTE,
        enviadoRevisionEn: new Date('2026-11-20T12:00:00Z'),
      }),
      Object.assign(new DocumentoVoluntarioEntity(), {
        id: 51,
        userId: 43,
        semestre,
        tipoDocumento: TipoDocumento.POLIZA_ACCIDENTES_APC7083,
        estado: EstadoDocumento.PENDIENTE,
        enviadoRevisionEn: new Date('2026-11-20T12:00:00Z'),
      }),
    ]),
    findOneBy: jest.fn(async ({ id }: { id: number }) =>
      id === 50
        ? Object.assign(new DocumentoVoluntarioEntity(), {
            id: 50,
            userId: 42,
            semestre,
            tipoDocumento: TipoDocumento.CI_ANVERSO_REVERSO,
            estado: EstadoDocumento.PENDIENTE,
            enviadoRevisionEn: new Date('2026-11-20T12:00:00Z'),
          })
        : id === 51
          ? Object.assign(new DocumentoVoluntarioEntity(), {
              id: 51,
              userId: 43,
              semestre,
              tipoDocumento: TipoDocumento.CI_ANVERSO_REVERSO,
              estado: EstadoDocumento.PENDIENTE,
              enviadoRevisionEn: new Date('2026-11-20T12:00:00Z'),
            })
          : null,
    ),
    save: jest.fn(async (d: DocumentoVoluntarioEntity) => d),
  };

  const sesionRepo = {
    find: jest.fn(async () => sesiones),
    findOne: jest.fn(async ({ where }: { where: { id: number } }) => sesiones.find((s) => s.id === where.id) ?? null),
    findOneBy: jest.fn(async ({ id }: { id: number }) => sesiones.find((s) => s.id === id) ?? null),
    create: jest.fn((data: Partial<SesionInduccionEntity>) => Object.assign(new SesionInduccionEntity(), data)),
    save: jest.fn(async (s: SesionInduccionEntity) => ({ ...s, id: s.id ?? 4 })),
  };

  const asistenciaRepo = {
    find: jest.fn(async () => asistencias),
    findBy: jest.fn(async (where: { userId?: number; asistio?: boolean }) =>
      asistencias.filter(
        (a) =>
          (where.userId === undefined || a.userId === where.userId) &&
          (where.asistio === undefined || a.asistio === where.asistio),
      ),
    ),
    findOneBy: jest.fn(async ({ userId, sesionInduccionId }: { userId: number; sesionInduccionId: number }) =>
      asistencias.find((a) => a.userId === userId && a.sesionInduccionId === sesionInduccionId) ?? null,
    ),
    create: jest.fn((data: Partial<AsistenciaInduccionEntity>) => Object.assign(new AsistenciaInduccionEntity(), data)),
    save: jest.fn(async (reg: AsistenciaInduccionEntity) => {
      const idx = asistencias.findIndex(
        (a) => a.userId === reg.userId && a.sesionInduccionId === reg.sesionInduccionId,
      );
      if (idx >= 0) {
        asistencias[idx] = reg;
      } else {
        reg.id = asistencias.length + 1;
        asistencias.push(reg);
      }
      return reg;
    }),
  };

  const asignacionRepo = {
    find: jest.fn(async () => asignaciones),
  };

  const proyectoRepo = {
    find: jest.fn(async () => [proyectoPropio, proyectoAjeno]),
  };

  const userRepo = {
    findOneBy: jest.fn(async ({ id }: { id: number }) => (id === 10 ? {
      id: 10, nombres: 'Carlos', primerApellido: 'López', segundoApellido: 'Rojas', proyectoReceptorAsignadoId: 100,
    } : null)),
    findBy: jest.fn(async () => [voluntarioPropio]),
  };

  const manager = {
    query: jest.fn(),
    findOneBy: jest.fn(async (_entity: unknown, { idUsuario }: { idUsuario: number }) =>
      asignaciones.find((a) => a.idUsuario === idUsuario) ?? null),
    find: jest.fn(async (entity: unknown) => {
      if (entity === SesionInduccionEntity) return sesiones;
      if (entity === AsistenciaInduccionEntity) return asistencias.filter((a) => a.asistio);
      return [];
    }),
    update: jest.fn((_entity: unknown, _id: number, payload: { induccionCompletada: boolean }) => {
      habilitadoUpdateVal = payload.induccionCompletada;
    }),
    getRepository: jest.fn((entity: unknown) => {
      if (entity === DocumentoVoluntarioEntity) return docRepo;
      if (entity === SesionInduccionEntity) return sesionRepo;
      if (entity === AsistenciaInduccionEntity) return asistenciaRepo;
      return docRepo;
    }),
  };

  const dataSource = {
    manager,
    query: jest.fn(async () => [{ nombre: semestre, activo: true }]),
    getRepository: jest.fn(() => ({ find: jest.fn(async () => []) })),
    transaction: jest.fn((cb: (m: typeof manager) => unknown) => cb(manager)),
  };

  const servicio = new DocumentosService(
    docRepo as unknown as Repository<DocumentoVoluntarioEntity>,
    sesionRepo as unknown as Repository<SesionInduccionEntity>,
    asistenciaRepo as unknown as Repository<AsistenciaInduccionEntity>,
    asignacionRepo as unknown as Repository<AsignacionUbicacionEntity>,
    proyectoRepo as unknown as Repository<ProyectoReceptorEntity>,
    userRepo as unknown as Repository<UserEntity>,
    {} as StorageService,
    { documentoValidado: jest.fn() } as unknown as NotificacionesService,
    dataSource as unknown as DataSource,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    asistencias = [];
    habilitadoUpdateVal = undefined;
  });

  it('permite al Catolíder ver y validar solo voluntarios de su proyecto', async () => {
    const bandeja = await servicio.obtenerBandejaValidacion(semestre, catolider);
    expect(bandeja.voluntarios).toHaveLength(1);
    expect(bandeja.voluntarios[0].userId).toBe(42);

    await expect(
      servicio.validarDocumento(50, catolider.id, { estado: EstadoDocumento.APROBADO }, semestre, catolider),
    ).resolves.toMatchObject({ id: 50, estado: EstadoDocumento.APROBADO });

    await expect(
      servicio.validarDocumento(51, catolider.id, { estado: EstadoDocumento.APROBADO }, semestre, catolider),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('devuelve todas las sesiones aplicables por participante y actualiza estado con registro masivo sin fecha manual', async () => {
    const inicial = await servicio.obtenerParticipantesInduccion(catolider, semestre);
    expect(inicial.participantes).toHaveLength(1);
    expect(inicial.participantes[0].totalSesiones).toBe(2);
    expect(inicial.participantes[0].sesionesAsistidas).toBe(0);
    expect(inicial.participantes[0].sesiones.map((s) => s.sesionId)).toEqual([1, 2]);

    await servicio.registrarAsistenciaInduccion(
      {
        userId: 42,
        asistencias: [
          { sesionId: 1, asistio: true },
          { sesionId: 2, asistio: false },
        ],
      },
      catolider,
      semestre,
    );
    expect(habilitadoUpdateVal).toBe(false);

    const parcial = await servicio.obtenerParticipantesInduccion(catolider, semestre);
    expect(parcial.participantes[0].sesionesAsistidas).toBe(1);
    expect(parcial.participantes[0].estadoInduccion).toBe(EstadoInduccion.EN_PROCESO);

    await servicio.registrarAsistenciaInduccion(
      {
        userId: 42,
        asistencias: [
          { sesionId: 1, asistio: true },
          { sesionId: 2, asistio: true },
        ],
      },
      admin,
      semestre,
    );
    expect(habilitadoUpdateVal).toBe(true);
  });

  it('permite al Catolíder crear sesiones generales o de su proyecto, pero bloquea proyectos ajenos', async () => {
    await expect(
      servicio.crearSesionInduccion(
        { titulo: 'Capacitación extra', fechaHora: '2026-11-20T18:00:00Z', proyectoId: 100, facilitador: 'Otro nombre' },
        catolider,
        semestre,
      ),
    ).resolves.toMatchObject({ titulo: 'Capacitación extra', facilitador: 'Carlos López Rojas' });

    await expect(
      servicio.crearSesionInduccion(
        { titulo: 'Sesión ajena', fechaHora: '2026-11-20T18:00:00Z', proyectoId: 200 },
        catolider,
        semestre,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
