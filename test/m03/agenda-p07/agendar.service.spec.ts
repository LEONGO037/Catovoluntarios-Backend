import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import {
  DictamenEntrevista,
  EstadoCitaEntrevista,
} from '../../../src/modules/entrevistas/enums/entrevistas.enums';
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

describe('EntrevistasService.agendar — cita sin entrevistador fijo (unitarias)', () => {
  beforeEach(() => fijarAhora());
  afterEach(() => jest.restoreAllMocks());

  it('crea una cita nueva solo con fecha, hora y postulante (sin Catolíder)', async () => {
    const { servicio, manager } = crearContexto();

    const vista = await servicio.agendar(
      ADMIN,
      { fechaHora: LUNES_12_00, postulacionId: 10 },
      '2/2026',
    );

    expect(manager.create).toHaveBeenCalledTimes(1);
    expect(manager.save).toHaveBeenCalledWith(
      expect.objectContaining({
        postulacionId: 10,
        catoliderId: null,
        estado: EstadoCitaEntrevista.PROGRAMADA,
      }),
    );
    expect(vista.catoliderId).toBeNull();
    expect(vista.catoliderNombre).toBeNull();
    expect(vista.puedeEntrevistar).toBe(true);
  });

  it('un Catolíder también puede agendar', async () => {
    const { servicio, manager } = crearContexto();
    await servicio.agendar(
      CATOLIDER_UNO,
      { fechaHora: LUNES_12_00, postulacionId: 10 },
      '2/2026',
    );
    expect(manager.save).toHaveBeenCalledWith(
      expect.objectContaining({ postulacionId: 10, catoliderId: null }),
    );
  });

  it('toma el bloqueo de la franja antes de guardar', async () => {
    const { servicio, manager } = crearContexto();
    await servicio.agendar(
      ADMIN,
      { fechaHora: LUNES_12_00, postulacionId: 10 },
      '2/2026',
    );
    expect(manager.query).toHaveBeenCalledWith(
      'SELECT pg_advisory_xact_lock($1, $2)',
      [3003, Math.floor(new Date(LUNES_12_00).getTime() / 60000)],
    );
    expect(manager.query.mock.invocationCallOrder[0]).toBeLessThan(
      manager.save.mock.invocationCallOrder[0],
    );
  });

  it.each([EstadoCitaEntrevista.NO_ASISTIO, EstadoCitaEntrevista.REPROGRAMADA])(
    'con una cita previa en %s da un turno nuevo sobre la misma fila y libera al entrevistador',
    async (estadoPrevio) => {
      const { servicio, repo, manager } = crearContexto();
      repo.findOne.mockResolvedValue(
        crearEntrevista({
          id: 7,
          estado: estadoPrevio,
          catoliderId: 2,
          fechaHoraProgramada: new Date('2026-11-16T16:00:00.000Z'),
        }),
      );

      await servicio.agendar(
        ADMIN,
        { fechaHora: LUNES_12_00, postulacionId: 10 },
        '2/2026',
      );

      expect(manager.create).not.toHaveBeenCalled();
      expect(manager.save).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 7,
          postulacionId: 10,
          catoliderId: null,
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
        servicio.agendar(
          ADMIN,
          { fechaHora: LUNES_12_00, postulacionId: 10 },
          '2/2026',
        ),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(dataSource.transaction).not.toHaveBeenCalled();
    },
  );

  it('rechaza reasignar una cita que ya tiene ficha registrada', async () => {
    const { servicio, repo } = crearContexto();
    repo.findOne.mockResolvedValue(
      crearEntrevista({
        estado: EstadoCitaEntrevista.NO_ASISTIO,
        dictamen: DictamenEntrevista.RECOMENDADO,
      }),
    );
    await expect(
      servicio.agendar(
        ADMIN,
        { fechaHora: LUNES_12_00, postulacionId: 10 },
        '2/2026',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('respeta la capacidad del bloque: min(entrevistadores activos, 4)', async () => {
    const { servicio, manager } = crearContexto();
    // Hay 2 Catolíderes activos → capacidad 2; la franja ya tiene 2 citas.
    manager.find.mockResolvedValueOnce([
      crearEntrevista({ id: 61, postulacionId: 61 }),
      crearEntrevista({ id: 62, postulacionId: 62 }),
    ]);
    await expect(
      servicio.agendar(
        ADMIN,
        { fechaHora: LUNES_12_00, postulacionId: 10 },
        '2/2026',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('nunca supera 4 citas por bloque aunque haya más entrevistadores', async () => {
    const { servicio, manager, lecturas } = crearContexto();
    lecturas.listarCatoliderActivos.mockResolvedValue(
      [2, 3, 5, 6, 8].map((userId) => ({
        userId,
        nombreCompleto: `C${userId}`,
      })),
    );
    manager.find.mockResolvedValueOnce(
      [61, 62, 63, 64].map((id) => crearEntrevista({ id, postulacionId: id })),
    );
    await expect(
      servicio.agendar(
        ADMIN,
        { fechaHora: LUNES_12_00, postulacionId: 10 },
        '2/2026',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('sin Catolíderes activos no se puede agendar', async () => {
    const { servicio, lecturas } = crearContexto();
    lecturas.listarCatoliderActivos.mockResolvedValue([]);
    await expect(
      servicio.agendar(
        ADMIN,
        { fechaHora: LUNES_12_00, postulacionId: 10 },
        '2/2026',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rechaza una postulación que no está apta para entrevista', async () => {
    const { servicio, lecturas } = crearContexto();
    lecturas.obtenerPostulante.mockResolvedValue(
      crearPostulante({ estadoPostulacion: 'PENDIENTE' }),
    );
    await expect(
      servicio.agendar(
        ADMIN,
        { fechaHora: LUNES_12_00, postulacionId: 10 },
        '2/2026',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza una postulación de otra gestión', async () => {
    const { servicio, lecturas } = crearContexto();
    lecturas.obtenerPostulante.mockResolvedValue(
      crearPostulante({ gestion: '1/2026' }),
    );
    await expect(
      servicio.agendar(
        CATOLIDER_UNO,
        { fechaHora: LUNES_12_00, postulacionId: 10 },
        '2/2026',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('el personal debe indicar la postulación', async () => {
    const { servicio } = crearContexto();
    await expect(
      servicio.agendar(ADMIN, { fechaHora: LUNES_12_00 }, '2/2026'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('el Postulante no puede elegir la postulación', async () => {
    const { servicio } = crearContexto();
    await expect(
      servicio.agendar(POSTULANTE, {
        fechaHora: LUNES_12_00,
        postulacionId: 99,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('el Postulante agenda su propia postulación', async () => {
    const { servicio, manager, lecturas } = crearContexto();
    await servicio.agendar(POSTULANTE, { fechaHora: LUNES_12_00 });
    expect(lecturas.obtenerPostulacionActivaDeUsuario).toHaveBeenCalledWith(
      POSTULANTE.id,
    );
    expect(manager.save).toHaveBeenCalledWith(
      expect.objectContaining({ postulacionId: 10, catoliderId: null }),
    );
  });

  it.each([
    ['un minuto que no es inicio de bloque', '2026-11-23T16:10:00.000Z'],
    ['un sábado', '2026-11-28T16:00:00.000Z'],
    ['una franja ya pasada', '2026-11-16T16:00:00.000Z'],
  ])('rechaza %s', async (_caso, fechaHora) => {
    const { servicio } = crearContexto();
    await expect(
      servicio.agendar(ADMIN, { fechaHora, postulacionId: 10 }, '2/2026'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
