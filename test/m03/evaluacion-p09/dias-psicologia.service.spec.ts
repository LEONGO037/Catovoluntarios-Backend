import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { CitaPsicologiaEntity } from '../../../src/modules/entrevistas/entities/cita-psicologia.entity';
import { DictamenEntrevista } from '../../../src/modules/entrevistas/enums/entrevistas.enums';
import {
  ADMIN,
  CATOLIDER_UNO,
  crearPostulante,
} from '../dobles/entrevistas.dobles';
import {
  crearDia,
  crearDias,
  entrevistaApta,
} from '../dobles/psicologia.dobles';

const DIA = { fecha: '2026-12-07', horaInicio: '08:30', horaFin: '12:30' };

describe('DiasPsicologiaService — agenda de días psicológicos (unitarias)', () => {
  it('crea el día 1 de la gestión con su rango horario', async () => {
    const { servicio, repoDias } = crearDias();

    const vista = await servicio.guardarDia(ADMIN, 1, DIA, '2/2026');

    expect(repoDias.create).toHaveBeenCalledWith({
      gestion: '2/2026',
      numero: 1,
      creadoPorId: ADMIN.id,
    });
    expect(repoDias.save).toHaveBeenCalledWith(
      expect.objectContaining({ fecha: '2026-12-07', horaInicio: '08:30' }),
    );
    expect(vista).toMatchObject({
      numero: 1,
      gestion: '2/2026',
      horaInicio: '08:30',
      horaFin: '12:30',
      citados: [],
    });
  });

  it('edita el día existente en lugar de crear otro', async () => {
    const { servicio, repoDias } = crearDias();
    repoDias.findOne.mockResolvedValue(crearDia({ id: 4, numero: 2 }));
    await servicio.guardarDia(
      ADMIN,
      2,
      { ...DIA, fecha: '2026-12-08' },
      '2/2026',
    );
    expect(repoDias.create).not.toHaveBeenCalled();
    expect(repoDias.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: 4, fecha: '2026-12-08' }),
    );
  });

  it.each([0, 3])(
    'solo existen los días 1 y 2 (rechaza %s)',
    async (numero) => {
      const { servicio } = crearDias();
      await expect(
        servicio.guardarDia(ADMIN, numero, DIA),
      ).rejects.toBeInstanceOf(BadRequestException);
    },
  );

  it('rechaza un rango horario invertido o una fecha inexistente', async () => {
    const { servicio } = crearDias();
    await expect(
      servicio.guardarDia(ADMIN, 1, { ...DIA, horaFin: '08:00' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      servicio.guardarDia(ADMIN, 1, { ...DIA, fecha: '2026-02-30' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('los dos días no pueden tener la misma fecha', async () => {
    const { servicio, repoDias } = crearDias();
    repoDias.save.mockRejectedValue(
      new QueryFailedError(
        'INSERT',
        [],
        Object.assign(new Error('dup'), { code: '23505' }),
      ),
    );
    await expect(servicio.guardarDia(ADMIN, 2, DIA)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('cita a un postulante Apto en un día', async () => {
    const { servicio, repoDias, repoCitas } = crearDias();
    repoDias.findOne.mockResolvedValue(crearDia());

    await servicio.citar(CATOLIDER_UNO, 1, { postulacionId: 10 });

    expect(repoCitas.save).toHaveBeenCalledWith(
      expect.objectContaining({
        postulacionId: 10,
        diaPsicologiaId: 1,
        asignadoPorId: CATOLIDER_UNO.id,
      }),
    );
  });

  it('si ya estaba citado en el otro día, lo mueve', async () => {
    const { servicio, repoDias, repoCitas } = crearDias();
    repoDias.findOne.mockResolvedValue(crearDia({ id: 2, numero: 2 }));
    repoCitas.findOne.mockResolvedValue(
      Object.assign(new CitaPsicologiaEntity(), {
        id: 5,
        postulacionId: 10,
        diaPsicologiaId: 1,
      }),
    );
    await servicio.citar(ADMIN, 2, { postulacionId: 10 });
    expect(repoCitas.create).not.toHaveBeenCalled();
    expect(repoCitas.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: 5, diaPsicologiaId: 2 }),
    );
  });

  it('cita también a un postulante Observado en un día', async () => {
    const { servicio, repoDias, repoEntrevistas, repoCitas } = crearDias();
    repoDias.findOne.mockResolvedValue(crearDia());
    repoEntrevistas.findOne.mockResolvedValue(
      entrevistaApta({
        dictamen: DictamenEntrevista.RECOMENDADO_CON_OBSERVACION,
      }),
    );

    await servicio.citar(CATOLIDER_UNO, 1, { postulacionId: 10 });

    expect(repoCitas.save).toHaveBeenCalledWith(
      expect.objectContaining({
        postulacionId: 10,
        diaPsicologiaId: 1,
      }),
    );
  });

  it.each([
    [
      'veredicto No Apto',
      entrevistaApta({ dictamen: DictamenEntrevista.NO_RECOMENDADO }),
    ],
    ['ficha sin finalizar', entrevistaApta({ fichaFinalizadaEn: null })],
  ])('no cita a un postulante con %s', async (_caso, entrevista) => {
    const { servicio, repoDias, repoEntrevistas, repoCitas } = crearDias();
    repoDias.findOne.mockResolvedValue(crearDia());
    repoEntrevistas.findOne.mockResolvedValue(entrevista);
    await expect(
      servicio.citar(ADMIN, 1, { postulacionId: 10 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repoCitas.save).not.toHaveBeenCalled();
  });

  it('no cita a un postulante de otra gestión', async () => {
    const { servicio, repoDias, lecturas } = crearDias();
    repoDias.findOne.mockResolvedValue(crearDia());
    lecturas.obtenerPostulante.mockResolvedValue(
      crearPostulante({ gestion: '1/2027' }),
    );
    await expect(
      servicio.citar(ADMIN, 1, { postulacionId: 10 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('404 al citar en un día inexistente o quitar a quien no está citado', async () => {
    const { servicio } = crearDias();
    await expect(
      servicio.citar(ADMIN, 99, { postulacionId: 10 }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(servicio.quitarCita(10)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('los postulantes Aptos son los de veredicto Apto con ficha finalizada de la gestión', async () => {
    const { servicio, repoEntrevistas, lecturas } = crearDias();
    repoEntrevistas.find.mockResolvedValue([
      entrevistaApta({ id: 1, postulacionId: 1 }),
      entrevistaApta({ id: 2, postulacionId: 2 }),
    ]);
    lecturas.obtenerPostulantes.mockImplementation(
      async (ids: number[]) =>
        new Map(
          ids.map((id) => [
            id,
            crearPostulante({
              postulacionId: id,
              gestion: id === 2 ? '1/2027' : '2/2026',
            }),
          ]),
        ),
    );

    const aptos = await servicio.postulantesAptos('2/2026');

    expect(repoEntrevistas.find.mock.calls[0][0].where.dictamen.value).toEqual([
      DictamenEntrevista.RECOMENDADO,
      DictamenEntrevista.RECOMENDADO_CON_OBSERVACION,
    ]);
    expect(aptos.map((a) => a.postulante.postulacionId)).toEqual([1]);
  });

  it('genera la lista de citados en PDF', async () => {
    const { servicio, repoDias, repoCitas } = crearDias();
    repoDias.findOne.mockResolvedValue(crearDia());
    repoCitas.find.mockResolvedValue([
      Object.assign(new CitaPsicologiaEntity(), {
        id: 1,
        postulacionId: 10,
        diaPsicologiaId: 1,
      }),
    ]);

    const { contenido, nombre } = await servicio.listaCitadosPdf(1);

    expect(contenido.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(nombre).toBe('citados-psicologia-2-2026-dia1.pdf');
  });
});
