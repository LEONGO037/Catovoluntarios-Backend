import { ConflictException, ForbiddenException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CambiarEstadoCitaDto } from '../../../src/modules/entrevistas/dtos/agenda.dto';
import {
  DictamenEntrevista,
  EstadoCitaEntrevista,
} from '../../../src/modules/entrevistas/enums/entrevistas.enums';
import {
  ADMIN,
  CATOLIDER_DOS,
  CATOLIDER_UNO,
  POSTULANTE,
  crearContexto,
  crearEntrevista,
} from '../dobles/entrevistas.dobles';

describe('EntrevistasService.cambiarEstado — marcado rápido (unitarias)', () => {
  it('marca No asistió una cita programada del Catolíder asignado', async () => {
    const { servicio, repo } = crearContexto();
    repo.findOne.mockResolvedValue(crearEntrevista());

    const vista = await servicio.cambiarEstado(CATOLIDER_UNO, 7, {
      estado: EstadoCitaEntrevista.NO_ASISTIO,
    });

    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 7,
        estado: EstadoCitaEntrevista.NO_ASISTIO,
      }),
    );
    expect(vista.estado).toBe(EstadoCitaEntrevista.NO_ASISTIO);
  });

  it('Administración Pastoral puede corregir No asistió a Asistió', async () => {
    const { servicio, repo } = crearContexto();
    repo.findOne.mockResolvedValue(
      crearEntrevista({ estado: EstadoCitaEntrevista.NO_ASISTIO }),
    );

    await expect(
      servicio.cambiarEstado(ADMIN, 7, {
        estado: EstadoCitaEntrevista.ASISTIO,
      }),
    ).resolves.toMatchObject({
      estado: EstadoCitaEntrevista.ASISTIO,
    });
  });

  it('rechaza una transición no permitida (Por reprogramar → Asistió)', async () => {
    const { servicio, repo } = crearContexto();
    repo.findOne.mockResolvedValue(
      crearEntrevista({ estado: EstadoCitaEntrevista.REPROGRAMADA }),
    );

    await expect(
      servicio.cambiarEstado(ADMIN, 7, {
        estado: EstadoCitaEntrevista.ASISTIO,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('con la ficha registrada el estado queda congelado', async () => {
    const { servicio, repo } = crearContexto();
    repo.findOne.mockResolvedValue(
      crearEntrevista({
        estado: EstadoCitaEntrevista.ASISTIO,
        dictamen: DictamenEntrevista.RECOMENDADO,
      }),
    );

    await expect(
      servicio.cambiarEstado(ADMIN, 7, {
        estado: EstadoCitaEntrevista.NO_ASISTIO,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('cualquier Catolíder puede marcar una cita (el entrevistador se asigna al entrevistar)', async () => {
    const { servicio, repo } = crearContexto();
    repo.findOne.mockResolvedValue(crearEntrevista({ catoliderId: 2 }));

    await expect(
      servicio.cambiarEstado(CATOLIDER_DOS, 7, {
        estado: EstadoCitaEntrevista.ASISTIO,
      }),
    ).resolves.toMatchObject({ estado: EstadoCitaEntrevista.ASISTIO });
  });

  it('el Postulante no puede marcar el estado de una cita', async () => {
    const { servicio, repo } = crearContexto();
    repo.findOne.mockResolvedValue(crearEntrevista());

    await expect(
      servicio.cambiarEstado(POSTULANTE, 7, {
        estado: EstadoCitaEntrevista.ASISTIO,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('con la ficha finalizada (aunque sin veredicto antiguo) el estado queda congelado', async () => {
    const { servicio, repo } = crearContexto();
    repo.findOne.mockResolvedValue(
      crearEntrevista({
        estado: EstadoCitaEntrevista.ASISTIO,
        fichaFinalizadaEn: new Date(),
      }),
    );
    await expect(
      servicio.cambiarEstado(ADMIN, 7, {
        estado: EstadoCitaEntrevista.NO_ASISTIO,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  describe('CambiarEstadoCitaDto', () => {
    it.each(['FALTO', 'CANCELADA', 'PROGRAMADA'])(
      'rechaza el estado %s',
      async (estado) => {
        const errores = await validate(
          plainToInstance(CambiarEstadoCitaDto, { estado }),
        );
        expect(errores).toHaveLength(1);
      },
    );

    it.each(['ASISTIO', 'NO_ASISTIO', 'REPROGRAMADA'])(
      'acepta el estado %s',
      async (estado) => {
        expect(
          await validate(plainToInstance(CambiarEstadoCitaDto, { estado })),
        ).toHaveLength(0);
      },
    );
  });
});
