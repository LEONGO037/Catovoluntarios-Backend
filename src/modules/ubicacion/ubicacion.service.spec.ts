import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UbicacionService } from './ubicacion.service';
import { GestionesService } from '../gestiones/gestiones.service';
import { Role } from '../../common/enums/role.enum';
import {
  AsignacionUbicacionEntity,
  CondicionVoluntario,
  EstadoAsignacion,
} from './entities/asignacion-ubicacion.entity';
import {
  HistorialReasignacionEntity,
  MotivoTraslado,
} from './entities/historial-reasignacion.entity';
import {
  NotificacionMovimientoEntity,
  TipoNotificacionMovimiento,
} from './entities/notificacion-movimiento.entity';
import { ProyectoReceptorEntity } from '../proyectos/entities/proyecto-receptor.entity';
import { DocumentoVoluntarioEntity } from '../documentos/entities/documento-voluntario.entity';
import { SesionInduccionEntity } from '../documentos/entities/sesion-induccion.entity';
import { AsistenciaInduccionEntity } from '../documentos/entities/asistencia-induccion.entity';
import { AsignarUbicacionDto } from './dto/asignar-ubicacion.dto';
import { DocumentoVoluntarioEntity } from '../documentos/entities/documento-voluntario.entity';
import { SesionInduccionEntity } from '../documentos/entities/sesion-induccion.entity';
import { AsistenciaInduccionEntity } from '../documentos/entities/asistencia-induccion.entity';
import { ReasignarUbicacionDto } from './dto/reasignar-ubicacion.dto';

interface NotificacionGuardadaMock {
  tipo_notificacion?: TipoNotificacionMovimiento;
  mensaje?: string;
}

interface MockRepo {
  find: jest.Mock;
  findOne?: jest.Mock;
  count?: jest.Mock;
  create: jest.Mock;
  save: jest.Mock;
  createQueryBuilder?: jest.Mock;
}

interface MockManager {
  findOne: jest.Mock;
  findOneBy?: jest.Mock;
  find?: jest.Mock;
  count: jest.Mock;
  create: jest.Mock;
  save: jest.Mock;
  insert: jest.Mock;
  query?: jest.Mock;
  getRepository?: jest.Mock;
}

/** Estado documental simulado que lee evaluarRequisitosCampo (RF-07). */
interface RequisitosSimulados {
  polizaAprobada: boolean;
  sesiones: { id: number; proyectoId: number | null }[];
  asistidas: number[];
}

interface MockDataSource {
  manager: { find: jest.Mock };
  query: jest.Mock;
  transaction: jest.Mock;
}

describe('UbicacionService', () => {
  let service: UbicacionService;
  let asignacionRepo: MockRepo;
  let historialRepo: MockRepo;
  let notificacionRepo: MockRepo;
  let proyectoRepo: { findOne: jest.Mock };
  let gestionesService: { estaUbicacionFinalizada: jest.Mock };
  let dataSource: MockDataSource;
  let notificacionesGuardadas: NotificacionGuardadaMock[];
  let requisitos: RequisitosSimulados;

  function requisitosGuardados(userId: number) {
    return (entity: unknown) => {
      if (entity === DocumentoVoluntarioEntity) return [{ userId, semestre: '2/2026', vigenciaInicio: '2000-01-01', vigenciaFin: '2099-12-31' }];
      if (entity === SesionInduccionEntity) return [{ id: 1, semestre: '2/2026', proyectoId: 1 }];
      if (entity === AsistenciaInduccionEntity) return [{ userId, sesionInduccionId: 1 }];
      return [];
    };
  }

  const mockCandidatosRows = [
    {
      user_id: 101,
      nombres: 'Valeria Nicole',
      primer_apellido: 'Morales',
      segundo_apellido: 'Rios',
      ci: '8492019',
      celular: '77239102',
      carrera: 'Ingeniería de Sistemas',
      postulacion_id: 301,
      codigo_postulacion: 'POST-2026-0101',
      postulacion_semestre: '2/2026',
      tipo_relacion_ucb: 'Estudiante Regular',
      unidad_trabajo: null,
      zona_residencia: 'Sopocachi',
      edad_real: 20,
      numero_materias: 5,
      tiene_materias_pesadas: false,
      detalle_materias_pesadas: null,
      actividades_extracurriculares: 1,
      detalle_actividades: 'Deportes',
      experiencia_voluntariado_previa: false,
      detalle_experiencia: null,
      habilidades_destacadas: ['Liderazgo'],
      habilidades_otras: null,
      conocimiento_computacion: true,
      tres_palabras_personalidad: ['Empática', 'Responsable', 'Activa'],
      alergias_condiciones_medicas: null,
      poblaciones_interes: ['Niñez y Primera Infancia'],
      requiere_autorizacion_padres: false,
      autorizacion_padres_confirmada: false,
      estado_postulacion: 'ADMITIDO',
      observaciones_postulacion: 'Apto',
      entrevista_id: 401,
      entrevista_catolider_id: 10,
      entrevista_catolider_nombre: 'Mateo Vargas',
      entrevista_fecha_hora: '2026-08-10T14:00:00.000Z',
      entrevista_estado: 'ASISTIO',
      apertura_religiosa_escala: 9,
      proyecto_receptor_sugerido_id: 1,
      proyecto_sugerido_nombre: 'Hogar de Niños San José',
      observaciones_motivacion: 'Alta motivación',
      observaciones_compromiso: 'Constante',
      observaciones_trabajo_equipo: 'Colaborativa',
      observaciones_recomendaciones: 'Sugerir niños',
      entrevista_dictamen: 'RECOMENDADO',
      manejo_transporte: 'Propio',
      tiempo_semanal: '4 horas',
      entrevista_horarios_disponibles: [
        { dia: 'LUNES', horaInicio: '14:00', horaFin: '18:00' },
      ],
      dictamen_psicologico: 'APROBADO',
      poblaciones_sugeridas: ['NINEZ_PRIMERA_INFANCIA'],
      asignaciones_previas: 0,
    },
    {
      user_id: 102,
      nombres: 'Carlos Eduardo',
      primer_apellido: 'Mendoza',
      segundo_apellido: 'Silva',
      ci: '7102948',
      celular: '68102934',
      carrera: 'Psicología',
      postulacion_id: 302,
      codigo_postulacion: 'POST-2026-0102',
      postulacion_semestre: '2/2026',
      tipo_relacion_ucb: 'Estudiante Regular',
      unidad_trabajo: null,
      zona_residencia: 'Centro',
      edad_real: 22,
      numero_materias: 4,
      tiene_materias_pesadas: false,
      detalle_materias_pesadas: null,
      actividades_extracurriculares: 0,
      detalle_actividades: null,
      experiencia_voluntariado_previa: true,
      detalle_experiencia: 'Comedor universitario',
      habilidades_destacadas: ['Escucha activa'],
      habilidades_otras: null,
      conocimiento_computacion: true,
      tres_palabras_personalidad: ['Paciente', 'Solidario', 'Alegre'],
      alergias_condiciones_medicas: null,
      poblaciones_interes: ['Adultos Mayores'],
      requiere_autorizacion_padres: false,
      autorizacion_padres_confirmada: false,
      estado_postulacion: 'APTO_ENTREVISTA',
      observaciones_postulacion: null,
      entrevista_id: null,
      entrevista_catolider_id: null,
      entrevista_catolider_nombre: null,
      entrevista_fecha_hora: null,
      entrevista_estado: null,
      apertura_religiosa_escala: null,
      proyecto_receptor_sugerido_id: null,
      proyecto_sugerido_nombre: null,
      observaciones_motivacion: null,
      observaciones_compromiso: null,
      observaciones_trabajo_equipo: null,
      observaciones_recomendaciones: null,
      entrevista_dictamen: null,
      manejo_transporte: null,
      tiempo_semanal: null,
      entrevista_horarios_disponibles: null,
      dictamen_psicologico: 'OBSERVADO',
      poblaciones_sugeridas: ['ADULTOS_MAYORES'],
      asignaciones_previas: 1,
    },
    {
      user_id: 103,
      nombres: 'Sofía Lucía',
      primer_apellido: 'Pérez',
      segundo_apellido: 'Quispe',
      ci: '9541203',
      celular: '71234567',
      carrera: 'Ingeniería de Sistemas',
      postulacion_id: 303,
      codigo_postulacion: 'POST-2026-0103',
      postulacion_semestre: '2/2026',
      tipo_relacion_ucb: 'Estudiante Regular',
      unidad_trabajo: null,
      zona_residencia: 'Miraflores',
      edad_real: 17,
      numero_materias: 4,
      tiene_materias_pesadas: false,
      detalle_materias_pesadas: null,
      actividades_extracurriculares: 0,
      detalle_actividades: null,
      experiencia_voluntariado_previa: false,
      detalle_experiencia: null,
      habilidades_destacadas: [],
      habilidades_otras: null,
      conocimiento_computacion: true,
      tres_palabras_personalidad: ['Curiosa', 'Amable', 'Puntual'],
      alergias_condiciones_medicas: null,
      poblaciones_interes: ['Niñez y Primera Infancia', 'Educación'],
      requiere_autorizacion_padres: true,
      autorizacion_padres_confirmada: true,
      estado_postulacion: 'ADMITIDO',
      observaciones_postulacion: 'Menor con carta de padres',
      entrevista_id: null,
      entrevista_catolider_id: null,
      entrevista_catolider_nombre: null,
      entrevista_fecha_hora: null,
      entrevista_estado: null,
      apertura_religiosa_escala: null,
      proyecto_receptor_sugerido_id: null,
      proyecto_sugerido_nombre: null,
      observaciones_motivacion: null,
      observaciones_compromiso: null,
      observaciones_trabajo_equipo: null,
      observaciones_recomendaciones: null,
      entrevista_dictamen: null,
      manejo_transporte: null,
      tiempo_semanal: null,
      entrevista_horarios_disponibles: null,
      dictamen_psicologico: null,
      poblaciones_sugeridas: null,
      asignaciones_previas: 0,
    },
  ];

  const mockProyectoOrigen = {
    id: 1,
    id_proyecto: 1,
    semestre: '2/2026',
    nombre_proyecto: 'Hogar de Niños San José',
    direccion_exacta: 'Av. Buenos Aires 1420',
    macrodistrito_zona: 'Cotahuma',
    nombre_supervisor_centro: 'Hna. Teresa Morales',
    telefono_contacto: '2491028',
    correo: 'sanjose@pastoral.ucb.edu.bo',
    fecha_inicio_convenio: '2026-02-01',
    fecha_fin_convenio: '2026-12-31',
    poblacion_objetivo: 'Niños 4 a 12 años',
    actividades_semestre_actual: 'Refuerzo escolar',
    monto_pasaje_fijo: 10,
    cupo_maximo_voluntarios: 15,
    cupoOcupado: 5,
    catolider_titular_id: 10,
    catolider_aprendiz_id: 11,
    activo: true,
    asignaciones: [],
    createdAt: new Date(),
    updatedAt: new Date(),
  } as unknown as ProyectoReceptorEntity;

  const mockProyectoDestino = {
    id: 2,
    id_proyecto: 2,
    semestre: '2/2026',
    nombre_proyecto: 'Centro de Acogida San Ramón',
    direccion_exacta: 'Calle 18 Achumani',
    macrodistrito_zona: 'Sur - Achumani',
    nombre_supervisor_centro: 'Lic. Gonzalo Fernández',
    telefono_contacto: '2793041',
    correo: 'sanramon@pastoral.ucb.edu.bo',
    fecha_inicio_convenio: '2026-02-01',
    fecha_fin_convenio: '2026-12-31',
    poblacion_objetivo: 'Adultos mayores',
    actividades_semestre_actual: 'Acompañamiento',
    monto_pasaje_fijo: 15,
    cupo_maximo_voluntarios: 20,
    cupoOcupado: 5,
    catolider_titular_id: 20,
    catolider_aprendiz_id: 21,
    activo: true,
    asignaciones: [],
    createdAt: new Date(),
    updatedAt: new Date(),
  } as unknown as ProyectoReceptorEntity;

  const mockAsignacion = {
    id: 50,
    id_asignacion: 50,
    idUsuario: 101,
    id_usuario: 101,
    idProyecto: 1,
    id_proyecto: 1,
    semestre: '2/2026',
    condicion: CondicionVoluntario.NUEVO,
    horario_comprometido: 'Lunes 14:00 - 18:00',
    polizaValidada: false,
    poliza_validada: false,
    induccionCompletada: false,
    induccion_completada: false,
    habilitadoCampo: false,
    habilitado_campo: false,
    estado: EstadoAsignacion.ACTIVO,
    activo: true,
    proyecto: mockProyectoOrigen,
    createdAt: new Date(),
    updatedAt: new Date(),
  } as unknown as AsignacionUbicacionEntity;

  beforeEach(async () => {
    notificacionesGuardadas = [];
    requisitos = { polizaAprobada: false, sesiones: [], asistidas: [] };

    gestionesService = {
      estaUbicacionFinalizada: jest.fn().mockResolvedValue(false),
    };

    asignacionRepo = {
      find: jest.fn().mockResolvedValue([mockAsignacion]),
      findOne: jest.fn().mockResolvedValue(mockAsignacion),
      count: jest.fn().mockResolvedValue(5),
      create: jest.fn((dto: Record<string, unknown>) => ({
        ...dto,
        id_asignacion: 51,
        createdAt: new Date(),
      })),
      save: jest.fn((entity: Record<string, unknown>) =>
        Promise.resolve(entity),
      ),
    };

    historialRepo = {
      find: jest.fn().mockResolvedValue([]),
      createQueryBuilder: jest.fn(() => ({
        orderBy: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      })),
      create: jest.fn((dto: Record<string, unknown>) => ({
        ...dto,
        id_historial: 1,
      })),
      save: jest.fn((entity: Record<string, unknown>) =>
        Promise.resolve(entity),
      ),
    };

    notificacionRepo = {
      find: jest.fn().mockResolvedValue([]),
      createQueryBuilder: jest.fn(() => ({
        orderBy: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      })),
      create: jest.fn((dto: Record<string, unknown>) => ({
        ...dto,
        id_notificacion: 1,
      })),
      save: jest.fn((entity: Record<string, unknown>) =>
        Promise.resolve(entity),
      ),
      findOne: jest.fn(),
    };

    proyectoRepo = {
      findOne: jest.fn().mockResolvedValue(mockProyectoOrigen),
    };

    const queryMock = jest.fn((sql: string, params?: unknown[]) => {
      if (sql.includes('FROM semestres')) {
        return Promise.resolve([
          { codigo: '2/2026', nombre: 'Gestión 2/2026', fecha_inicio: null },
        ]);
      }
      if (sql.includes('WHERE u.id = ANY($1)')) {
        return Promise.resolve([
          { user_id: 101, edad_real: 20 },
          { user_id: 102, edad_real: 22 },
          { user_id: 103, edad_real: 17 },
        ]);
      }
      if (
        sql.includes('FROM usuarios u') &&
        sql.includes('LEFT JOIN LATERAL')
      ) {
        if (params && params.length > 1) {
          const targetId = Number(params[1]);
          return Promise.resolve(
            mockCandidatosRows.filter((r) => r.user_id === targetId),
          );
        }
        return Promise.resolve(mockCandidatosRows);
      }
      if (sql.includes('FROM usuarios') && sql.includes('WHERE id = $1')) {
        const uid = Number(params?.[0]);
        const found = mockCandidatosRows.find((r) => r.user_id === uid);
        return Promise.resolve(
          found
            ? [
                {
                  id: found.user_id,
                  nombres: found.nombres,
                  primer_apellido: found.primer_apellido,
                  segundo_apellido: found.segundo_apellido,
                  ci: found.ci,
                  telefono: found.celular,
                  carrera: found.carrera,
                },
              ]
            : [],
        );
      }
      return Promise.resolve([]);
    });

    dataSource = {
      query: queryMock,
      manager: {
        find: jest.fn((entity: unknown) => {
          if (entity === DocumentoVoluntarioEntity) {
            return Promise.resolve(
              requisitos.polizaAprobada
                ? [
                    {
                      userId: 999,
                      semestre: '2/2026',
                      vigenciaInicio: '2000-01-01',
                      vigenciaFin: '2099-12-31',
                    },
                  ]
                : [],
            );
          }
          if (entity === SesionInduccionEntity) {
            return Promise.resolve(
              requisitos.sesiones.map((s) => ({
                ...s,
                semestre: '2/2026',
              })),
            );
          }
          if (entity === AsistenciaInduccionEntity) {
            return Promise.resolve(
              requisitos.asistidas.map((id) => ({
                userId: 999,
                sesionInduccionId: id,
              })),
            );
          }
          return Promise.resolve([]);
        }),
      },
      transaction: jest.fn(
        async (cb: (manager: MockManager) => Promise<unknown>) => {
          const manager: MockManager = {
            query: queryMock,
            find: dataSource.manager.find,
            findOneBy: jest.fn().mockResolvedValue({ ...mockAsignacion }),
            findOne: jest.fn(
              (
                entityClass: unknown,
                options?: { where?: Record<string, unknown> },
              ) => {
                if (entityClass === ProyectoReceptorEntity) {
                  if (
                    options?.where?.id === 2 ||
                    options?.where?.id_proyecto === 2
                  ) {
                    return Promise.resolve({ ...mockProyectoDestino });
                  }
                  return Promise.resolve({ ...mockProyectoOrigen });
                }
                if (entityClass === AsignacionUbicacionEntity) {
                  if (
                    options?.where?.idUsuario === 999 ||
                    options?.where?.id_usuario === 999
                  ) {
                    return Promise.resolve(null);
                  }
                  if (
                    options?.where?.id === 50 ||
                    options?.where?.id_asignacion === 50
                  ) {
                    return Promise.resolve({ ...mockAsignacion });
                  }
                  return Promise.resolve(null);
                }
                return Promise.resolve(null);
              },
            ),
            count: jest.fn(() => Promise.resolve(5)),
            create: jest.fn((_entityClass: unknown, dto: unknown) => dto),
            save: jest.fn((entity: Record<string, unknown>) => {
              if (entity?.tipo_notificacion) {
                notificacionesGuardadas.push({
                  tipo_notificacion:
                    entity.tipo_notificacion as TipoNotificacionMovimiento,
                  mensaje: entity.mensaje as string,
                });
              }
              return Promise.resolve({
                ...entity,
                id: (entity?.id as number) || 55,
                id_asignacion: (entity?.id_asignacion as number) || 55,
                id_historial: (entity?.id_historial as number) || 10,
              });
            }),
            insert: jest.fn().mockResolvedValue({}),
            getRepository: jest.fn((entityClass: unknown) => ({
              exists: jest.fn(() =>
                Promise.resolve(
                  entityClass === DocumentoVoluntarioEntity &&
                    requisitos.polizaAprobada,
                ),
              ),
              find: jest.fn(() =>
                Promise.resolve(
                  entityClass === SesionInduccionEntity
                    ? requisitos.sesiones
                    : [],
                ),
              ),
              findBy: jest.fn(() =>
                Promise.resolve(
                  entityClass === AsistenciaInduccionEntity
                    ? requisitos.asistidas.map((id) => ({
                        sesionInduccionId: id,
                      }))
                    : [],
                ),
              ),
            })),
          };
          return await cb(manager);
        },
      ),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UbicacionService,
        {
          provide: getRepositoryToken(AsignacionUbicacionEntity),
          useValue: asignacionRepo,
        },
        {
          provide: getRepositoryToken(HistorialReasignacionEntity),
          useValue: historialRepo,
        },
        {
          provide: getRepositoryToken(NotificacionMovimientoEntity),
          useValue: notificacionRepo,
        },
        {
          provide: getRepositoryToken(ProyectoReceptorEntity),
          useValue: proyectoRepo,
        },
        {
          provide: DataSource,
          useValue: dataSource,
        },
        {
          provide: GestionesService,
          useValue: gestionesService,
        },
      ],
    }).compile();

    service = module.get<UbicacionService>(UbicacionService);
  });

  describe('P-14 (RF-12): Consultas, LEFT JOIN resiliente y Balance Demografico', () => {
    it('debe filtrar postulantes admitidos sin ubicar excluyendo asignados y exponiendo campos enriquecidos', async () => {
      asignacionRepo.find.mockResolvedValue([{ idUsuario: 101 }]);

      const postulantes = await service.getPostulantesAdmitidosSinUbicar({
        carrera: 'Sistemas',
      });

      expect(postulantes.some((p) => p.id_usuario === 101)).toBe(false);
      expect(postulantes.length).toBe(1);
      expect(postulantes[0].id_usuario).toBe(103);
      expect(postulantes[0].poblacionInteres).toEqual([
        'Niñez y Primera Infancia',
        'Educación',
      ]);
      expect(postulantes[0].entrevistaId).toBeNull();
      expect(postulantes[0].proyectoSugerido).toBeNull();
      expect(postulantes[0].resumenEntrevista).toBeNull();
      expect(postulantes[0].postulacionId).toBe(303);
      expect(postulantes[0].observadoPsicologia).toBe(false);
    });

    it('debe retornar proyectoSugerido, resumenEntrevista, resumenPostulacion y observadoPsicologia segun dictamen', async () => {
      asignacionRepo.find.mockResolvedValue([]);

      const todos = await service.getPostulantesAdmitidosSinUbicar({});
      const valeria = todos.find((p) => p.id_usuario === 101);
      const carlos = todos.find((p) => p.id_usuario === 102);

      expect(valeria?.proyectoSugerido).toBe('Hogar de Niños San José');
      expect(valeria?.entrevistaId).toBe(401);
      expect(valeria?.resumenEntrevista?.catoliderNombre).toBe('Mateo Vargas');
      expect(valeria?.resumenPostulacion?.codigoPostulacion).toBe(
        'POST-2026-0101',
      );
      expect(valeria?.observadoPsicologia).toBe(false);

      expect(carlos?.observadoPsicologia).toBe(true);
      expect(carlos?.resumenEntrevista).toBeNull();
      expect(carlos?.poblacionInteres).toEqual(['Adultos Mayores']);
    });

    it('debe filtrar menores de 18 anos usando menorDe18=true o edadMax=18', async () => {
      asignacionRepo.find.mockResolvedValue([]);

      const porMenorDe18 = await service.getPostulantesAdmitidosSinUbicar({
        menorDe18: true,
      });
      expect(porMenorDe18.map((p) => p.id_usuario)).toEqual([103]);

      const porEdadMax18 = await service.getPostulantesAdmitidosSinUbicar({
        edadMax: 18,
      });
      expect(porEdadMax18.map((p) => p.id_usuario)).toEqual([103]);
    });

    it('debe calcular el balance demografico en tiempo real por proyecto y gestion', async () => {
      asignacionRepo.find.mockResolvedValue([
        {
          ...mockAsignacion,
          idUsuario: 101,
          id_usuario: 101,
          condicion: CondicionVoluntario.NUEVO,
          habilitado_campo: false,
          usuario: {
            nombres: 'Valeria Nicole',
            primerApellido: 'Morales',
            segundoApellido: 'Rios',
            telefono: '77239102',
            carrera: 'Ingeniería de Sistemas',
          },
        },
        {
          ...mockAsignacion,
          idUsuario: 102,
          id_usuario: 102,
          condicion: CondicionVoluntario.ANTIGUO,
          habilitado_campo: true,
          usuario: {
            nombres: 'Carlos Eduardo',
            primerApellido: 'Mendoza',
            segundoApellido: 'Silva',
            telefono: '68102934',
            carrera: 'Psicología',
          },
        },
      ]);

      dataSource.manager.find.mockImplementation(requisitosGuardados(102));
      const balance = await service.getBalanceDemografico(1);

      expect(balance.id_proyecto).toBe(1);
      expect(balance.semestre).toBe('2/2026');
      expect(balance.total_asignados_activos).toBe(2);
      expect(balance.balance_condicion.nuevos).toBe(1);
      expect(balance.balance_condicion.antiguos).toBe(1);
      expect(balance.balance_condicion.porcentaje_nuevos).toBe(50.0);
      expect(balance.balance_condicion.porcentaje_antiguos).toBe(50.0);
      expect(balance.resumen_habilitacion_campo.habilitados).toBe(1);
      expect(balance.resumen_habilitacion_campo.pendientes).toBe(1);
      expect(balance.promedio_edad).toBe(21.0);
    });
  });

  describe('Candado de etapa con GestionesService y permisos por rol', () => {
    const catoliderUser = {
      id: 10,
      email: 'catolider@ucb.edu.bo',
      rol: Role.CATOLIDER,
    };
    const adminUser = {
      id: 1,
      email: 'admin@ucb.edu.bo',
      rol: Role.ADMIN_PASTORAL,
    };

    it('bloquea asignarUbicacion y bajaUbicacion a CATOLIDER cuando ubicacion_finalizada es true', async () => {
      gestionesService.estaUbicacionFinalizada.mockResolvedValue(true);

      const dto: AsignarUbicacionDto = {
        id_usuario: 999,
        id_proyecto: 1,
        semestre: '2/2026',
        condicion: CondicionVoluntario.NUEVO,
        horario_comprometido: 'Lunes 14:00 - 18:00',
      };

      await expect(
        service.asignarUbicacion(dto, catoliderUser),
      ).rejects.toThrow(
        new ForbiddenException(
          'La etapa de ubicación ya fue finalizada por Administración Pastoral.',
        ),
      );

      await expect(
        service.bajaUbicacion(50, 'Ajuste', catoliderUser),
      ).rejects.toThrow(
        new ForbiddenException(
          'La etapa de ubicación ya fue finalizada por Administración Pastoral.',
        ),
      );
    });

    it('permite asignarUbicacion y bajaUbicacion a ADMIN_PASTORAL aunque ubicacion_finalizada sea true', async () => {
      gestionesService.estaUbicacionFinalizada.mockResolvedValue(true);

      const dto: AsignarUbicacionDto = {
        id_usuario: 999,
        id_proyecto: 1,
        semestre: '2/2026',
        condicion: CondicionVoluntario.NUEVO,
        horario_comprometido: 'Lunes 14:00 - 18:00',
      };

      const asignada = await service.asignarUbicacion(dto, adminUser);
      expect(asignada).toBeDefined();

      const baja = await service.bajaUbicacion(50, 'Ajuste admin', adminUser);
      expect(baja.message).toContain('Desasignación');
    });
  });

  describe('Baja por abandono en proyecto (solo ADMIN_PASTORAL)', () => {
    it('registra baja por abandono sin borrar asignacion ni historial, liberando cupo', async () => {
      const res = await service.registrarBajaPorAbandono(
        50,
        {
          motivo: 'Inasistencias injustificadas consecutivas',
          observaciones: 'Reportado por supervisión en septiembre',
        },
        1,
      );

      expect(res.asignacion.estado).toBe(EstadoAsignacion.ABANDONO);
      expect(res.asignacion.activo).toBe(false);
      expect(res.asignacion.habilitado_campo).toBe(false);
      expect(res.asignacion.motivo_baja).toBe(
        'Inasistencias injustificadas consecutivas',
      );
      expect(res.asignacion.observaciones_baja).toBe(
        'Reportado por supervisión en septiembre',
      );
      expect(res.asignacion.baja_registrada_por_id).toBe(1);
      expect(res.asignacion.fecha_baja).toBeInstanceOf(Date);
      expect(notificacionesGuardadas.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe('P-14 & Regla de Habilitacion de Campo', () => {
    const dtoAsignacion: AsignarUbicacionDto = {
      id_usuario: 999,
      id_proyecto: 1,
      semestre: '2/2026',
      condicion: CondicionVoluntario.NUEVO,
      horario_comprometido: 'Miercoles 14:00 - 18:00',
    };

    it('RF-07: sin póliza aprobada ni inducción en la BD, habilitado_campo queda en FALSE', async () => {
      const res = await service.asignarUbicacion(dtoAsignacion);
      expect(res.poliza_validada).toBe(false);
      expect(res.induccion_completada).toBe(false);
      expect(res.habilitado_campo).toBe(false);
    });

    it('RF-07: con póliza aprobada pero inducción incompleta, habilitado_campo queda en FALSE', async () => {
      requisitos = {
        polizaAprobada: true,
        sesiones: [
          { id: 1, proyectoId: null },
          { id: 2, proyectoId: 1 },
        ],
        asistidas: [1],
      };
      const res = await service.asignarUbicacion(dtoAsignacion);
      expect(res.poliza_validada).toBe(true);
      expect(res.induccion_completada).toBe(false);
      expect(res.habilitado_campo).toBe(false);
    });

    it('RF-07: habilita campo solo con póliza aprobada y todas las sesiones aplicables asistidas', async () => {
      requisitos = {
        polizaAprobada: true,
        // La sesión 3 es de otro proyecto: no aplica a este voluntario.
        sesiones: [
          { id: 1, proyectoId: null },
          { id: 2, proyectoId: 1 },
          { id: 3, proyectoId: 7 },
        ],
        asistidas: [1, 2],
      };
      const res = await service.asignarUbicacion(dtoAsignacion);
      expect(res.habilitado_campo).toBe(true);
    });

    it('RF-07: sin sesiones de inducción programadas la inducción no cuenta como completa', async () => {
      requisitos = { polizaAprobada: true, sesiones: [], asistidas: [] };
      const res = await service.asignarUbicacion(dtoAsignacion);
      expect(res.induccion_completada).toBe(false);
      expect(res.habilitado_campo).toBe(false);
    });

    it('rechaza asignacion si el voluntario ya cuenta con asignacion activa en el semestre', async () => {
      dataSource.transaction = jest.fn(
        async (cb: (manager: MockManager) => Promise<unknown>) => {
          const manager: MockManager = {
            query: jest.fn(),
            findOne: jest.fn((entityClass: unknown) => {
              if (entityClass === ProyectoReceptorEntity) {
                return Promise.resolve(mockProyectoOrigen);
              }
              if (entityClass === AsignacionUbicacionEntity) {
                return Promise.resolve(mockAsignacion);
              }
              return Promise.resolve(null);
            }),
            count: jest.fn().mockResolvedValue(2),
            create: jest.fn(),
            save: jest.fn(),
            insert: jest.fn(),
          };
          return await cb(manager);
        },
      );

      const dto: AsignarUbicacionDto = {
        id_usuario: 101,
        id_proyecto: 1,
        semestre: '2/2026',
        condicion: CondicionVoluntario.NUEVO,
        horario_comprometido: 'Lunes 14:00',
      };

      await expect(service.asignarUbicacion(dto)).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('P-15 (RF-13): Reasignaciones, Motivo Otro y Notificaciones', () => {
    it('valida en DTO que motivo_otro_detalle sea obligatorio cuando motivo_traslado es Otro', async () => {
      const dtoSinDetalle = plainToInstance(ReasignarUbicacionDto, {
        id_asignacion_origen: 50,
        id_proyecto_destino: 2,
        motivo_traslado: 'Otro',
        fecha_efectiva: new Date().toISOString(),
      });
      const errores = await validate(dtoSinDetalle);
      expect(errores.some((e) => e.property === 'motivo_otro_detalle')).toBe(
        true,
      );

      const dtoConDetalle = plainToInstance(ReasignarUbicacionDto, {
        id_asignacion_origen: 50,
        id_proyecto_destino: 2,
        motivo_traslado: 'Otro',
        motivo_otro_detalle: 'Cambio de domicilio familiar',
        fecha_efectiva: new Date().toISOString(),
      });
      const erroresValido = await validate(dtoConDetalle);
      expect(erroresValido.length).toBe(0);
    });

    it('ejecuta la reasignacion con motivo Otro + motivo_otro_detalle y notifica a Catolideres de origen y destino', async () => {
      const dto: ReasignarUbicacionDto = {
        id_asignacion_origen: 50,
        id_proyecto_destino: 2,
        motivo_traslado: MotivoTraslado.OTRO,
        motivo_otro_detalle: 'Mudanza a otra zona de la ciudad',
        fecha_efectiva: new Date().toISOString(),
        observaciones: 'Respaldo adjunto',
      };

      const res = await service.reasignarUbicacion(dto, 1);
      expect(res.mensaje).toContain('ejecutada exitosamente');
      expect(res.historial.motivo_traslado).toBe(MotivoTraslado.OTRO);
      expect(res.historial.motivo_otro_detalle).toBe(
        'Mudanza a otra zona de la ciudad',
      );

      const notifOrigen = notificacionesGuardadas.filter(
        (n) =>
          n.tipo_notificacion === TipoNotificacionMovimiento.BAJA_CATOLIDER,
      );
      const notifDestino = notificacionesGuardadas.filter(
        (n) =>
          n.tipo_notificacion === TipoNotificacionMovimiento.ALTA_CATOLIDER,
      );
      expect(notifOrigen.length).toBe(2);
      expect(notifDestino.length).toBe(2);
      expect(notifOrigen[0].mensaje).toContain(
        'Otro: Mudanza a otra zona de la ciudad',
      );
      expect(notifDestino[0].mensaje).toContain(
        'Otro: Mudanza a otra zona de la ciudad',
      );
    });

    it('rechaza la reasignacion si fecha_efectiva es anterior a la asignacion de origen', async () => {
      const ayer = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();

      const dto: ReasignarUbicacionDto = {
        id_asignacion_origen: 50,
        id_proyecto_destino: 2,
        motivo_traslado: MotivoTraslado.CRUCE_MATERIAS,
        fecha_efectiva: ayer,
      };

      await expect(service.reasignarUbicacion(dto)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('rechaza la reasignacion si el proyecto destino no cuenta con cupo disponible', async () => {
      dataSource.transaction = jest.fn(
        async (cb: (manager: MockManager) => Promise<unknown>) => {
          const manager: MockManager = {
            query: jest.fn(),
            findOneBy: jest.fn().mockResolvedValue({ ...mockAsignacion }),
            findOne: jest.fn((entityClass: unknown) => {
              if (entityClass === AsignacionUbicacionEntity) {
                return Promise.resolve(mockAsignacion);
              }
              if (entityClass === ProyectoReceptorEntity) {
                return Promise.resolve(mockProyectoDestino);
              }
              return Promise.resolve(null);
            }),
            count: jest.fn().mockResolvedValue(20),
            create: jest.fn(),
            save: jest.fn(),
            insert: jest.fn(),
          };
          return await cb(manager);
        },
      );

      const dto: ReasignarUbicacionDto = {
        id_asignacion_origen: 50,
        id_proyecto_destino: 2,
        motivo_traslado: MotivoTraslado.CRUCE_MATERIAS,
        fecha_efectiva: new Date().toISOString(),
      };

      await expect(service.reasignarUbicacion(dto)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('rechaza la reasignacion si han transcurrido mas de 4 semanas', async () => {
      const asignacionAntigua = {
        ...mockAsignacion,
        createdAt: new Date('2026-01-01T00:00:00Z'),
      };

      dataSource.transaction = jest.fn(
        async (cb: (manager: MockManager) => Promise<unknown>) => {
          const manager: MockManager = {
            findOne: jest.fn((entityClass: unknown) => {
              if (entityClass === AsignacionUbicacionEntity) {
                return Promise.resolve(asignacionAntigua);
              }
              return Promise.resolve(mockProyectoDestino);
            }),
            count: jest.fn().mockResolvedValue(5),
            create: jest.fn(),
            save: jest.fn(),
            insert: jest.fn(),
          };
          return await cb(manager);
        },
      );

      const dto: ReasignarUbicacionDto = {
        id_asignacion_origen: 50,
        id_proyecto_destino: 2,
        motivo_traslado: MotivoTraslado.CRUCE_MATERIAS,
        fecha_efectiva: '2026-03-01T00:00:00Z',
      };

      await expect(service.reasignarUbicacion(dto)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('permite la reasignacion fuera de las 4 semanas cuando traslado_excepcional es true', async () => {
      const asignacionAntigua = {
        ...mockAsignacion,
        createdAt: new Date('2026-01-01T00:00:00Z'),
      };

      dataSource.transaction = jest.fn(
        async (cb: (manager: MockManager) => Promise<unknown>) => {
          const manager: MockManager = {
            query: jest.fn(),
            find: dataSource.manager.find,
            findOneBy: jest.fn().mockResolvedValue({ ...asignacionAntigua }),
            findOne: jest.fn((entityClass: unknown) => {
              if (entityClass === AsignacionUbicacionEntity) {
                return Promise.resolve({ ...asignacionAntigua });
              }
              return Promise.resolve({ ...mockProyectoDestino });
            }),
            count: jest.fn().mockResolvedValue(5),
            create: jest.fn((_entityClass: unknown, dto: unknown) => dto),
            save: jest.fn((entity: Record<string, unknown>) => {
              if (entity?.tipo_notificacion) {
                notificacionesGuardadas.push({
                  tipo_notificacion:
                    entity.tipo_notificacion as TipoNotificacionMovimiento,
                  mensaje: entity.mensaje as string,
                });
              }
              return Promise.resolve({
                ...entity,
                id: (entity?.id as number) || 56,
                id_asignacion: (entity?.id_asignacion as number) || 56,
                id_historial: (entity?.id_historial as number) || 11,
              });
            }),
            insert: jest.fn().mockResolvedValue({}),
          };
          return await cb(manager);
        },
      );

      const dto: ReasignarUbicacionDto = {
        id_asignacion_origen: 50,
        id_proyecto_destino: 2,
        motivo_traslado: MotivoTraslado.CRUCE_MATERIAS,
        fecha_efectiva: '2026-03-01T00:00:00Z',
        traslado_excepcional: true,
      };

      const res = await service.reasignarUbicacion(dto, 1);
      expect(res.historial.observaciones).toContain('Traslado excepcional');
      expect(notificacionesGuardadas.length).toBe(5);
      expect(notificacionesGuardadas[0].mensaje).toContain(
        '(Traslado excepcional)',
      );
    });
  });
});
