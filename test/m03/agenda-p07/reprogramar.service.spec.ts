import { ConflictException, ForbiddenException } from '@nestjs/common';
import { EstadoCitaEntrevista } from '../../../src/modules/entrevistas/enums/entrevistas.enums';
import {
  CATOLIDER_DOS,
  CATOLIDER_UNO,
  LUNES_12_30,
  POSTULANTE,
  crearContexto,
  crearEntrevista,
  crearPostulante,
  fijarAhora,
} from '../dobles/entrevistas.dobles';

describe('EntrevistasService.reprogramar (unitarias)', () => {
  beforeEach(() => fijarAhora());
  afterEach(() => jest.restoreAllMocks());

  it('cualquier Catolíder da un turno nuevo a una cita en No asistió y libera al entrevistador', async () => {
    const { servicio, repo, manager } = crearContexto();
    repo.findOne.mockResolvedValue(
      crearEntrevista({
        estado: EstadoCitaEntrevista.NO_ASISTIO,
        catoliderId: 2,
      }),
    );

    const vista = await servicio.reprogramar(CATOLIDER_DOS, 7, {
      fechaHora: LUNES_12_30,
    });

    expect(manager.save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 7,
        catoliderId: null,
        estado: EstadoCitaEntrevista.PROGRAMADA,
      }),
    );
    expect(vista.hora).toBe('12:30');
  });

  it('rechaza el nuevo turno si el bloque ya no tiene cupo', async () => {
    const { servicio, repo, manager } = crearContexto();
    repo.findOne.mockResolvedValue(crearEntrevista());
    manager.find.mockResolvedValueOnce([
      crearEntrevista({ id: 61, postulacionId: 61 }),
      crearEntrevista({ id: 62, postulacionId: 62 }),
    ]);
    await expect(
      servicio.reprogramar(CATOLIDER_UNO, 7, { fechaHora: LUNES_12_30 }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('el Postulante elige un turno nuevo para su cita Por reprogramar', async () => {
    const { servicio, repo, manager } = crearContexto();
    repo.findOne.mockResolvedValue(
      crearEntrevista({ estado: EstadoCitaEntrevista.REPROGRAMADA }),
    );
    await servicio.reprogramar(POSTULANTE, 7, { fechaHora: LUNES_12_30 });
    expect(manager.save).toHaveBeenCalledWith(
      expect.objectContaining({ estado: EstadoCitaEntrevista.PROGRAMADA }),
    );
  });

  it('el Postulante no puede reprogramar una cita en No asistió', async () => {
    const { servicio, repo } = crearContexto();
    repo.findOne.mockResolvedValue(
      crearEntrevista({ estado: EstadoCitaEntrevista.NO_ASISTIO }),
    );
    await expect(
      servicio.reprogramar(POSTULANTE, 7, { fechaHora: LUNES_12_30 }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('el Postulante no puede reprogramar la cita de otra persona', async () => {
    const { servicio, repo, lecturas } = crearContexto();
    repo.findOne.mockResolvedValue(crearEntrevista());
    lecturas.obtenerPostulante.mockResolvedValue(
      crearPostulante({ userId: 999 }),
    );
    await expect(
      servicio.reprogramar(POSTULANTE, 7, { fechaHora: LUNES_12_30 }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('no se reprograma una cita a la que ya asistió', async () => {
    const { servicio, repo } = crearContexto();
    repo.findOne.mockResolvedValue(
      crearEntrevista({ estado: EstadoCitaEntrevista.ASISTIO }),
    );
    await expect(
      servicio.reprogramar(CATOLIDER_UNO, 7, { fechaHora: LUNES_12_30 }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
