import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { EstadoCitaEntrevista } from '../../../src/modules/entrevistas/enums/entrevistas.enums';
import {
  ADMIN,
  CATOLIDER_DOS,
  CATOLIDER_UNO,
  POSTULANTE,
  crearContexto,
  crearEntrevista,
} from '../dobles/entrevistas.dobles';

describe('EntrevistasService.entrevistar — botón "Entrevistar" (unitarias)', () => {
  it('asigna al usuario actual como entrevistador, pasa la cita a Asistió y devuelve la ficha', async () => {
    const { servicio, manager } = crearContexto();
    manager.findOne.mockResolvedValue(crearEntrevista());

    const detalle = await servicio.entrevistar(CATOLIDER_UNO, 7);

    expect(manager.findOne).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        where: { id: 7 },
        lock: { mode: 'pessimistic_write' },
      }),
    );
    expect(manager.save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 7,
        catoliderId: 2,
        estado: EstadoCitaEntrevista.ASISTIO,
      }),
    );
    expect(detalle.cita.id).toBe(7);
    expect(detalle.cita.puedeEditarFicha).toBe(true);
  });

  it('Administración Pastoral también puede entrevistar', async () => {
    const { servicio, manager } = crearContexto();
    manager.findOne.mockResolvedValue(crearEntrevista());
    await servicio.entrevistar(ADMIN, 7);
    expect(manager.save).toHaveBeenCalledWith(
      expect.objectContaining({ catoliderId: ADMIN.id }),
    );
  });

  it('volver a pulsar sobre una cita propia es idempotente', async () => {
    const { servicio, manager } = crearContexto();
    manager.findOne.mockResolvedValue(
      crearEntrevista({ estado: EstadoCitaEntrevista.ASISTIO, catoliderId: 2 }),
    );
    await expect(servicio.entrevistar(CATOLIDER_UNO, 7)).resolves.toBeDefined();
  });

  it.each([ADMIN, CATOLIDER_DOS])(
    'permite iniciar una cita programada con una asignación previa ($rol)',
    async (usuario) => {
      const { servicio, manager } = crearContexto();
      manager.findOne.mockResolvedValue(
        crearEntrevista({
          estado: EstadoCitaEntrevista.PROGRAMADA,
          catoliderId: CATOLIDER_UNO.id,
        }),
      );

      const detalle = await servicio.entrevistar(usuario, 7);

      expect(manager.save).toHaveBeenCalledWith(
        expect.objectContaining({
          catoliderId: usuario.id,
          estado: EstadoCitaEntrevista.ASISTIO,
        }),
      );
      expect(detalle.cita.puedeEditarFicha).toBe(true);
    },
  );

  it('una cita marcada Asistió sin entrevistador todavía puede tomarse', async () => {
    const { servicio, manager } = crearContexto();
    manager.findOne.mockResolvedValue(
      crearEntrevista({
        estado: EstadoCitaEntrevista.ASISTIO,
        catoliderId: null,
      }),
    );
    await servicio.entrevistar(CATOLIDER_DOS, 7);
    expect(manager.save).toHaveBeenCalledWith(
      expect.objectContaining({ catoliderId: 3 }),
    );
  });

  it('409 si otro entrevistador ya la tomó, indicando su nombre', async () => {
    const { servicio, manager } = crearContexto();
    manager.findOne.mockResolvedValue(
      crearEntrevista({ estado: EstadoCitaEntrevista.ASISTIO, catoliderId: 2 }),
    );
    await expect(servicio.entrevistar(CATOLIDER_DOS, 7)).rejects.toThrow(
      new ConflictException('Esta entrevista ya la está realizando Usuario 2'),
    );
    expect(manager.save).not.toHaveBeenCalled();
  });

  it.each([EstadoCitaEntrevista.NO_ASISTIO, EstadoCitaEntrevista.REPROGRAMADA])(
    '409 si la cita está en %s',
    async (estado) => {
      const { servicio, manager } = crearContexto();
      manager.findOne.mockResolvedValue(crearEntrevista({ estado }));
      await expect(
        servicio.entrevistar(CATOLIDER_UNO, 7),
      ).rejects.toBeInstanceOf(ConflictException);
    },
  );

  it('409 si la ficha ya fue finalizada', async () => {
    const { servicio, manager } = crearContexto();
    manager.findOne.mockResolvedValue(
      crearEntrevista({
        estado: EstadoCitaEntrevista.ASISTIO,
        catoliderId: 2,
        fichaFinalizadaEn: new Date(),
      }),
    );
    await expect(servicio.entrevistar(CATOLIDER_UNO, 7)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('404 si la cita no existe', async () => {
    const { servicio } = crearContexto();
    await expect(servicio.entrevistar(CATOLIDER_UNO, 7)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('el Postulante no puede entrevistar', async () => {
    const { servicio, dataSource } = crearContexto();
    await expect(servicio.entrevistar(POSTULANTE, 7)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });
});
