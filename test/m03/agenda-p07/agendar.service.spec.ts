import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { DictamenEntrevista, EstadoCitaEntrevista } from '../../../src/modules/entrevistas/enums/entrevistas.enums';
import {
  ADMIN,
  CATOLIDER_UNO,
  LUNES_12_00,
  POSTULANTE,
  crearContexto,
  crearEntrevista,
  crearPostulante,
  fijarAhora,
} from '../dobles/entrevistas.dobles';

describe('EntrevistasService.agendar — asignación de citas (unitarias)', () => {
  beforeEach(() => fijarAhora());
  afterEach(() => jest.restoreAllMocks());

  it('crea una cita nueva y asigna automáticamente al Catolíder con menos carga', async () => {
    const { servicio, manager } = crearContexto();
    manager.find
      .mockResolvedValueOnce([]) // ocupados en la franja
      .mockResolvedValueOnce([crearEntrevista({ id: 50, catoliderId: 2 })]); // carga del día: el 2 ya tiene una

    const vista = await servicio.agendar(ADMIN, { fechaHora: LUNES_12_00, postulacionId: 10 }, '2/2026');

    expect(manager.create).toHaveBeenCalledTimes(1);
    expect(manager.save).toHaveBeenCalledWith(
      expect.objectContaining({ postulacionId: 10, catoliderId: 3, estado: EstadoCitaEntrevista.PROGRAMADA }),
    );
    expect(vista.catoliderId).toBe(3);
  });

  it('toma el bloqueo de la franja antes de asignar', async () => {
    const { servicio, manager } = crearContexto();
    await servicio.agendar(ADMIN, { fechaHora: LUNES_12_00, postulacionId: 10 }, '2/2026');
    expect(manager.query).toHaveBeenCalledWith('SELECT pg_advisory_xact_lock($1, $2)', [
      3003,
      Math.floor(new Date(LUNES_12_00).getTime() / 60000),
    ]);
  });

  it.each([EstadoCitaEntrevista.NO_ASISTIO, EstadoCitaEntrevista.REPROGRAMADA])(
    'con una cita previa en %s reasigna sobre la misma fila (postulacion_id es único)',
    async (estadoPrevio) => {
      const { servicio, repo, manager } = crearContexto();
      repo.findOne.mockResolvedValue(
        crearEntrevista({ id: 7, estado: estadoPrevio, fechaHoraProgramada: new Date('2026-11-16T16:00:00.000Z') }),
      );

      await servicio.agendar(ADMIN, { fechaHora: LUNES_12_00, postulacionId: 10 }, '2/2026');

      expect(manager.create).not.toHaveBeenCalled();
      expect(manager.save).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 7,
          postulacionId: 10,
          estado: EstadoCitaEntrevista.PROGRAMADA,
          fechaHoraProgramada: new Date(LUNES_12_00),
        }),
      );
      // La propia fila no cuenta como ocupada al buscar cupo.
      expect(manager.find.mock.calls[0][1].where).toHaveProperty('id');
    },
  );

  it.each([EstadoCitaEntrevista.PROGRAMADA, EstadoCitaEntrevista.ASISTIO])(
    'rechaza agendar si la cita previa está en %s',
    async (estado) => {
      const { servicio, repo, dataSource } = crearContexto();
      repo.findOne.mockResolvedValue(crearEntrevista({ estado }));
      await expect(
        servicio.agendar(ADMIN, { fechaHora: LUNES_12_00, postulacionId: 10 }, '2/2026'),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(dataSource.transaction).not.toHaveBeenCalled();
    },
  );

  it('rechaza reasignar una cita que ya tiene ficha registrada', async () => {
    const { servicio, repo } = crearContexto();
    repo.findOne.mockResolvedValue(
      crearEntrevista({ estado: EstadoCitaEntrevista.NO_ASISTIO, dictamen: DictamenEntrevista.RECOMENDADO }),
    );
    await expect(
      servicio.agendar(ADMIN, { fechaHora: LUNES_12_00, postulacionId: 10 }, '2/2026'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('respeta al Catolíder elegido si está libre', async () => {
    const { servicio, manager } = crearContexto();
    await servicio.agendar(ADMIN, { fechaHora: LUNES_12_00, postulacionId: 10, catoliderId: 2 }, '2/2026');
    expect(manager.save).toHaveBeenCalledWith(expect.objectContaining({ catoliderId: 2 }));
  });

  it('rechaza al Catolíder elegido si ya tiene una cita en esa franja', async () => {
    const { servicio, manager } = crearContexto();
    manager.find.mockResolvedValueOnce([crearEntrevista({ id: 60, postulacionId: 60, catoliderId: 2 })]);
    await expect(
      servicio.agendar(ADMIN, { fechaHora: LUNES_12_00, postulacionId: 10, catoliderId: 2 }, '2/2026'),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('rechaza al Catolíder elegido si no está activo en la gestión', async () => {
    const { servicio } = crearContexto();
    await expect(
      servicio.agendar(ADMIN, { fechaHora: LUNES_12_00, postulacionId: 10, catoliderId: 77 }, '2/2026'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza la franja cuando todos los entrevistadores están ocupados', async () => {
    const { servicio, manager } = crearContexto();
    manager.find.mockResolvedValueOnce([
      crearEntrevista({ id: 61, postulacionId: 61, catoliderId: 2 }),
      crearEntrevista({ id: 62, postulacionId: 62, catoliderId: 3 }),
    ]);
    await expect(
      servicio.agendar(ADMIN, { fechaHora: LUNES_12_00, postulacionId: 10 }, '2/2026'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rechaza una postulación que no está apta para entrevista', async () => {
    const { servicio, lecturas } = crearContexto();
    lecturas.obtenerPostulante.mockResolvedValue(crearPostulante({ estadoPostulacion: 'PENDIENTE' }));
    await expect(
      servicio.agendar(ADMIN, { fechaHora: LUNES_12_00, postulacionId: 10 }, '2/2026'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza una postulación de otra gestión', async () => {
    const { servicio, lecturas } = crearContexto();
    lecturas.obtenerPostulante.mockResolvedValue(crearPostulante({ gestion: '1/2026' }));
    await expect(
      servicio.agendar(CATOLIDER_UNO, { fechaHora: LUNES_12_00, postulacionId: 10 }, '2/2026'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('el personal debe indicar la postulación', async () => {
    const { servicio } = crearContexto();
    await expect(servicio.agendar(ADMIN, { fechaHora: LUNES_12_00 }, '2/2026')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('el Postulante no puede elegir entrevistador ni postulación', async () => {
    const { servicio } = crearContexto();
    await expect(
      servicio.agendar(POSTULANTE, { fechaHora: LUNES_12_00, catoliderId: 2 }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('el Postulante agenda su propia postulación', async () => {
    const { servicio, manager, lecturas } = crearContexto();
    await servicio.agendar(POSTULANTE, { fechaHora: LUNES_12_00 });
    expect(lecturas.obtenerPostulacionActivaDeUsuario).toHaveBeenCalledWith(POSTULANTE.id);
    expect(manager.save).toHaveBeenCalledWith(expect.objectContaining({ postulacionId: 10 }));
  });

  it.each([
    ['un minuto que no es inicio de bloque', '2026-11-23T16:10:00.000Z'],
    ['un sábado', '2026-11-28T16:00:00.000Z'],
    ['una franja ya pasada', '2026-11-16T16:00:00.000Z'],
  ])('rechaza %s', async (_caso, fechaHora) => {
    const { servicio } = crearContexto();
    await expect(servicio.agendar(ADMIN, { fechaHora, postulacionId: 10 }, '2/2026')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
