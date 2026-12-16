import { ForbiddenException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { Role } from '../../common/enums/role.enum';
import { AsistenciaInduccionEntity } from '../documentos/entities/asistencia-induccion.entity';
import { DocumentoVoluntarioEntity, EstadoDocumento } from '../documentos/entities/documento-voluntario.entity';
import { SesionInduccionEntity } from '../documentos/entities/sesion-induccion.entity';
import type { ProyectoReceptorEntity } from '../proyectos/entities/proyecto-receptor.entity';
import type { StorageService } from '../storage/storage.service';
import type { AsignacionUbicacionEntity } from '../ubicacion/entities/asignacion-ubicacion.entity';
import type { UserEntity } from '../users/entities/user.entity';
import { AsistenciaService } from './asistencia.service';
import type { ActividadEmergenteEntity } from './entities/actividad-emergente.entity';
import type { ConciliacionMensualEntity } from './entities/conciliacion-mensual.entity';
import type { RegistroAsistenciaEntity } from './entities/registro-asistencia.entity';

jest.mock('../storage/storage.service', () => ({ StorageService: class {} }));

describe('AsistenciaService - vigencia de la póliza en la fecha de la actividad', () => {
  const usuario = { id: 42, email: 'voluntario@example.com', rol: Role.VOLUNTARIO };
  const asignacion = { id: 1, idUsuario: 42, idProyecto: 4, semestre: '2/2025', habilitadoCampo: false };
  const jornada = { fecha: '2025-11-30', horaIngreso: '12:00', horaSalida: '14:00', tareasRealizadas: 'Actividad de prueba' };
  const manager = {
    query: jest.fn(),
    existsBy: jest.fn(async () => false),
    findOneBy: jest.fn(async () => asignacion),
    find: jest.fn(async (entity: unknown) => {
      if (entity === DocumentoVoluntarioEntity) return [{ userId: 42, semestre: '2/2025', estado: EstadoDocumento.APROBADO, vigenciaInicio: '2025-09-01', vigenciaFin: '2025-11-30' }];
      if (entity === SesionInduccionEntity) return [{ id: 5, semestre: '2/2025', proyectoId: 4 }];
      if (entity === AsistenciaInduccionEntity) return [{ userId: 42, sesionInduccionId: 5 }];
      return [];
    }),
    save: jest.fn(async (_entity: unknown, registro: RegistroAsistenciaEntity) => ({ ...registro, id: 100 })),
  };
  const emergente = {
    id: 4, activa: true, semestre: '2/2025', fecha: jornada.fecha, nombre: 'Actividad de prueba',
    horaInicio: '12:00', horaFin: '14:00', horasOtorgadas: 2,
  };
  const servicio = new AsistenciaService(
    { transaction: (callback: (value: typeof manager) => unknown) => callback(manager) } as unknown as DataSource,
    {} as StorageService,
    { findOne: async () => null, create: (registro: RegistroAsistenciaEntity) => registro } as unknown as Repository<RegistroAsistenciaEntity>,
    { findOne: async () => asignacion } as unknown as Repository<AsignacionUbicacionEntity>,
    {} as Repository<ProyectoReceptorEntity>,
    {} as Repository<UserEntity>,
    { findOne: async () => emergente } as unknown as Repository<ActividadEmergenteEntity>,
    { findOne: async () => null } as unknown as Repository<ConciliacionMensualEntity>,
  );

  beforeEach(() => jest.clearAllMocks());

  it('acepta la jornada atrasada cuando la póliza cubría inclusive el último día', async () => {
    await expect(servicio.marcar(usuario, jornada)).resolves.toMatchObject({ registro: { id: 100, fecha: jornada.fecha } });
  });

  it('bloquea una jornada posterior al vencimiento aunque se intente registrar dentro de la misma gestión', async () => {
    await expect(servicio.marcar(usuario, { ...jornada, fecha: '2025-12-01' })).rejects.toBeInstanceOf(ForbiddenException);
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('aplica la misma cobertura a las actividades emergentes', async () => {
    await expect(servicio.participarEmergente(usuario, emergente.id)).resolves.toMatchObject({ registro: { id: 100, fecha: jornada.fecha } });
  });
});
