import { Repository } from 'typeorm';
import { Role } from '../../common/enums/role.enum';
import type { MailService } from '../mail/mail.service';
import { UserEntity } from '../users/entities/user.entity';
import { NotificacionEntity } from './notificacion.entity';
import { NotificacionesService } from './notificaciones.service';

describe('NotificacionesService - eventos M01', () => {
  const notificacionesRepo = {
    insert: jest.fn(() => Promise.resolve({})),
    find: jest.fn(() => Promise.resolve([])),
    update: jest.fn(() => Promise.resolve({ affected: 1 })),
  };
  const usersRepo = {
    find: jest.fn(() =>
      Promise.resolve([{ id: 1, rol: Role.ADMIN_PASTORAL, activo: true }]),
    ),
    findOne: jest.fn(() => Promise.resolve(null)),
    update: jest.fn(() => Promise.resolve({ affected: 1 })),
  };
  const mailService = {
    sendBienvenidaVoluntarioEmail: jest.fn(() => Promise.resolve(true)),
  };

  const service = new NotificacionesService(
    notificacionesRepo as unknown as Repository<NotificacionEntity>,
    usersRepo as unknown as Repository<UserEntity>,
    mailService as unknown as MailService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('solicitudCertificadoCreada notifica a ADMIN_PASTORAL con enlace a la bandeja de solicitudes', async () => {
    await service.solicitudCertificadoCreada({
      voluntarioNombre: 'Camila Álvarez',
      rolSolicitante: Role.VOLUNTARIO,
      proyectoNombre: 'Alpacoma',
      semestre: '2/2026',
    });

    expect(notificacionesRepo.insert).toHaveBeenCalledWith([
      expect.objectContaining({
        userId: 1,
        tipo: 'SOLICITUD_CERTIFICADO',
        enlaceDestino: '/certificados?tab=solicitudes',
      }),
    ]);
  });

  it('informeProyectoEnviado notifica a ADMIN_PASTORAL con enlace a /informes-proyectos', async () => {
    await service.informeProyectoEnviado({
      proyectoNombre: 'Hogar San José',
      supervisorNombre: 'Carlos Perez',
      continuaConvenio: true,
      semestre: '2/2026',
    });

    expect(notificacionesRepo.insert).toHaveBeenCalledWith([
      expect.objectContaining({
        userId: 1,
        tipo: 'INFORME_PROYECTO',
        enlaceDestino: '/informes-proyectos',
      }),
    ]);
  });

  it('altaCatovoluntarioAprobada marca debeCambiarPassword, inserta notificación y envía correo', async () => {
    const res = await service.altaCatovoluntarioAprobada({
      userId: 55,
      email: 'postulante@ucb.edu.bo',
      nombres: 'Lucía',
      semestre: '2/2026',
      passwordTemporal: 'Temp1234!',
      observado: false,
    });

    expect(usersRepo.update).toHaveBeenCalledWith(55, {
      debeCambiarPassword: true,
    });
    const actualizacion = usersRepo.update.mock.calls.find(
      (llamada: unknown[]) =>
        typeof llamada[1] === 'object' &&
        llamada[1] !== null &&
        'credencialesEnviadasEn' in llamada[1],
    ) as [number, { credencialesEnviadasEn: unknown }] | undefined;
    expect(actualizacion?.[0]).toBe(55);
    expect(actualizacion?.[1].credencialesEnviadasEn).toBeInstanceOf(Date);
    expect(notificacionesRepo.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 55,
        tipo: 'ALTA_CATOVOLUNTARIO',
        enlaceDestino: '/portal-voluntario',
      }),
    );
    expect(mailService.sendBienvenidaVoluntarioEmail).toHaveBeenCalledWith({
      email: 'postulante@ucb.edu.bo',
      nombres: 'Lucía',
      passwordTemporal: 'Temp1234!',
      observado: false,
    });
    expect(res).toEqual({ notificado: true, correoEnviado: true });
  });

  it('altaCatovoluntarioAprobada no reenvía correo si el usuario ya tiene credencialesEnviadasEn', async () => {
    usersRepo.findOne.mockResolvedValueOnce({
      id: 55,
      credencialesEnviadasEn: new Date('2026-12-01T10:00:00Z'),
    } as never);

    const res = await service.altaCatovoluntarioAprobada({
      userId: 55,
      email: 'postulante@ucb.edu.bo',
      nombres: 'Lucía',
      semestre: '2/2026',
      passwordTemporal: 'Temp1234!',
      observado: true,
    });

    expect(mailService.sendBienvenidaVoluntarioEmail).not.toHaveBeenCalled();
    expect(notificacionesRepo.insert).not.toHaveBeenCalled();
    expect(usersRepo.update).not.toHaveBeenCalled();
    expect(res).toEqual({
      notificado: false,
      correoEnviado: false,
      yaEnviadas: true,
    });
  });
});
