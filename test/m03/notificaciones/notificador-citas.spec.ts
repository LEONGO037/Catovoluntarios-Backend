import { EstadoCitaEntrevista } from '../../../src/modules/entrevistas/enums/entrevistas.enums';
import { NotificadorCitasService } from '../../../src/modules/entrevistas/notificaciones/notificador-citas.service';
import type { NotificacionesService } from '../../../src/modules/notificaciones/notificaciones.service';
import {
  ADMIN,
  CATOLIDER_UNO,
  LUNES_12_00,
  LUNES_12_30,
  crearContexto,
  crearEntrevista,
  fijarAhora,
} from '../dobles/entrevistas.dobles';

/**
 * El adaptador escribe en notificaciones_sistema mediante NotificacionesService (M01).
 * En las pruebas de flujo se usa un doble para verificar cuándo y con qué datos lo invoca M03.
 */
describe('Avisos de citas a través de NotificadorCitasService (unitarias, adaptador simulado)', () => {
  beforeEach(() => fijarAhora());
  afterEach(() => jest.restoreAllMocks());

  it('el adaptador guarda el aviso en notificaciones_sistema vía NotificacionesService', async () => {
    const crear = jest.fn().mockResolvedValue(undefined);
    const adaptador = new NotificadorCitasService({
      crear,
    } as unknown as NotificacionesService);
    await adaptador.notificar({
      destinatarioId: 1,
      titulo: 't',
      mensaje: 'm',
      tipo: 'CITA_AGENDADA',
      enlace: '/entrevistas',
      gestion: '2/2026',
    });
    expect(crear).toHaveBeenCalledWith({
      userId: 1,
      titulo: 't',
      mensaje: 'm',
      tipo: 'CITA_AGENDADA',
      enlaceDestino: '/entrevistas',
      semestre: '2/2026',
    });
  });

  it('al agendar avisa solo al postulante (aún no hay entrevistador) después de guardar', async () => {
    const { servicio, notificador, manager } = crearContexto();
    await servicio.agendar(
      ADMIN,
      { fechaHora: LUNES_12_00, postulacionId: 10 },
      '2/2026',
    );

    expect(notificador.notificar).toHaveBeenCalledTimes(1);
    expect(notificador.notificar).toHaveBeenCalledWith({
      destinatarioId: 4,
      titulo: 'Entrevista agendada',
      mensaje: 'Tu entrevista presencial quedó para el 2026-11-23 a las 12:00.',
      tipo: 'CITA_AGENDADA',
      enlace: '/entrevistas',
      gestion: '2/2026',
    });
    // Se notifica después de que la transacción guardó la cita.
    expect(manager.save.mock.invocationCallOrder[0]).toBeLessThan(
      notificador.notificar.mock.invocationCallOrder[0],
    );
  });

  it('si la transacción falla no se envía ningún aviso', async () => {
    const { servicio, notificador, manager } = crearContexto();
    manager.save.mockRejectedValueOnce(new Error('fallo de base de datos'));
    await expect(
      servicio.agendar(
        ADMIN,
        { fechaHora: LUNES_12_00, postulacionId: 10 },
        '2/2026',
      ),
    ).rejects.toThrow('fallo de base de datos');
    expect(notificador.notificar).not.toHaveBeenCalled();
  });

  it('si el aviso falla, la cita igual queda agendada', async () => {
    const { servicio, notificador } = crearContexto();
    notificador.notificar.mockRejectedValue(
      new Error('servicio de notificaciones caído'),
    );
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await expect(
      servicio.agendar(
        ADMIN,
        { fechaHora: LUNES_12_00, postulacionId: 10 },
        '2/2026',
      ),
    ).resolves.toMatchObject({ estado: EstadoCitaEntrevista.PROGRAMADA });
  });

  it('al reprogramar una cita que tenía entrevistador avisa al postulante y libera al anterior', async () => {
    const { servicio, repo, notificador } = crearContexto();
    repo.findOne.mockResolvedValue(crearEntrevista({ catoliderId: 2 }));

    await servicio.reprogramar(ADMIN, 7, { fechaHora: LUNES_12_30 });

    const tipos = notificador.notificar.mock.calls.map(([aviso]) => [
      aviso.destinatarioId,
      aviso.tipo,
    ]);
    expect(tipos).toEqual([
      [4, 'CITA_REPROGRAMADA'],
      [2, 'CITA_LIBERADA'],
    ]);
  });

  it('al reprogramar una cita sin entrevistador avisa solo al postulante', async () => {
    const { servicio, repo, notificador } = crearContexto();
    repo.findOne.mockResolvedValue(crearEntrevista());
    await servicio.reprogramar(CATOLIDER_UNO, 7, { fechaHora: LUNES_12_30 });
    expect(notificador.notificar).toHaveBeenCalledTimes(1);
    expect(notificador.notificar).toHaveBeenCalledWith(
      expect.objectContaining({ destinatarioId: 4 }),
    );
  });

  it('al dejar una cita Por reprogramar avisa al postulante', async () => {
    const { servicio, repo, notificador } = crearContexto();
    repo.findOne.mockResolvedValue(crearEntrevista());
    await servicio.cambiarEstado(CATOLIDER_UNO, 7, {
      estado: EstadoCitaEntrevista.REPROGRAMADA,
    });
    expect(notificador.notificar).toHaveBeenCalledWith(
      expect.objectContaining({
        destinatarioId: 4,
        tipo: 'CITA_POR_REPROGRAMAR',
        enlace: '/entrevistas',
      }),
    );
  });

  it('marcar Asistió no genera avisos', async () => {
    const { servicio, repo, notificador } = crearContexto();
    repo.findOne.mockResolvedValue(crearEntrevista());
    await servicio.cambiarEstado(CATOLIDER_UNO, 7, {
      estado: EstadoCitaEntrevista.ASISTIO,
    });
    expect(notificador.notificar).not.toHaveBeenCalled();
  });
});
