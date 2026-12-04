import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  FinalizarFichaEntrevistaDto,
  RegistrarFichaEntrevistaDto,
} from '../../../src/modules/entrevistas/dtos/ficha-entrevista.dto';
import {
  DiaSemana,
  DictamenEntrevista,
  EstadoCitaEntrevista,
} from '../../../src/modules/entrevistas/enums/entrevistas.enums';
import {
  ADMIN,
  CATOLIDER_DOS,
  CATOLIDER_UNO,
  crearContexto,
  crearEntrevista,
} from '../dobles/entrevistas.dobles';

const FICHA: FinalizarFichaEntrevistaDto = {
  observacionesMotivacion: 'Motivado',
  manejoTransporte: 'Minibús',
  tiempoSemanal: '6 horas',
  horariosDisponibles: [
    { dia: DiaSemana.LUNES, horaInicio: '14:00', horaFin: '18:00' },
  ],
  aperturaReligiosaEscala: 8,
  proyectoReceptorSugeridoId: 5,
  dictamen: DictamenEntrevista.RECOMENDADO,
};

/** Cita ya tomada por el Catolíder Uno (id 2) con "Entrevistar". */
const tomadaPorUno = () =>
  crearEntrevista({ estado: EstadoCitaEntrevista.ASISTIO, catoliderId: 2 });

describe('EntrevistasService — ficha digital P-08: borrador y finalizar (unitarias)', () => {
  it('guarda el borrador del entrevistador asignado sin bloquear la ficha', async () => {
    const { servicio, repo } = crearContexto();
    repo.findOne.mockResolvedValue(tomadaPorUno());

    const detalle = await servicio.registrarFicha(CATOLIDER_UNO, 7, {
      observacionesMotivacion: 'A medias',
    });

    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        observacionesMotivacion: 'A medias',
        dictamen: null,
        fichaFinalizadaEn: null,
      }),
    );
    expect(detalle.ficha.finalizadaEn).toBeNull();
    expect(detalle.cita.puedeEditarFicha).toBe(true);
  });

  it('finaliza la ficha con proyecto sugerido y veredicto, y la deja en solo lectura', async () => {
    const { servicio, repo } = crearContexto();
    repo.findOne.mockResolvedValue(tomadaPorUno());

    const detalle = await servicio.finalizarFicha(CATOLIDER_UNO, 7, FICHA);

    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        aperturaReligiosaEscala: 8,
        proyectoReceptorSugeridoId: 5,
        dictamen: 'RECOMENDADO',
        fichaFinalizadaEn: expect.any(Date),
      }),
    );
    expect(detalle.ficha.proyectoReceptorSugeridoNombre).toBe('Proyecto 5');
    expect(detalle.cita.fichaFinalizada).toBe(true);
    expect(detalle.cita.puedeEditarFicha).toBe(false);
    expect(detalle.cita.puedeEntrevistar).toBe(false);
  });

  it.each([
    ['guardar borrador', 'registrarFicha'],
    ['volver a finalizar', 'finalizarFicha'],
  ] as const)(
    'una ficha finalizada no se puede %s (409)',
    async (_caso, metodo) => {
      const { servicio, repo } = crearContexto();
      repo.findOne.mockResolvedValue(
        crearEntrevista({ ...tomadaPorUno(), fichaFinalizadaEn: new Date() }),
      );
      await expect(servicio[metodo](ADMIN, 7, FICHA)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(repo.save).not.toHaveBeenCalled();
    },
  );

  it.each([
    EstadoCitaEntrevista.PROGRAMADA,
    EstadoCitaEntrevista.NO_ASISTIO,
    EstadoCitaEntrevista.REPROGRAMADA,
  ])(
    'no permite la ficha si la cita está en %s (hay que pulsar Entrevistar)',
    async (estado) => {
      const { servicio, repo } = crearContexto();
      repo.findOne.mockResolvedValue(
        crearEntrevista({ estado, catoliderId: 2 }),
      );
      await expect(
        servicio.registrarFicha(CATOLIDER_UNO, 7, FICHA),
      ).rejects.toBeInstanceOf(BadRequestException);
    },
  );

  it('rechaza un Proyecto Receptor inexistente o inactivo', async () => {
    const { servicio, repo, lecturas } = crearContexto();
    repo.findOne.mockResolvedValue(tomadaPorUno());
    lecturas.obtenerProyectoReceptor.mockResolvedValue(null);
    await expect(
      servicio.finalizarFicha(CATOLIDER_UNO, 7, FICHA),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza un horario cuya hora de fin no es posterior a la de inicio', async () => {
    const { servicio, repo } = crearContexto();
    repo.findOne.mockResolvedValue(tomadaPorUno());
    await expect(
      servicio.registrarFicha(CATOLIDER_UNO, 7, {
        ...FICHA,
        horariosDisponibles: [
          { dia: DiaSemana.MARTES, horaInicio: '18:00', horaFin: '14:00' },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('un Catolíder que no es el entrevistador no puede llenar la ficha', async () => {
    const { servicio, repo } = crearContexto();
    repo.findOne.mockResolvedValue(tomadaPorUno());
    await expect(
      servicio.registrarFicha(CATOLIDER_DOS, 7, FICHA),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('Administración Pastoral puede completar la ficha de otro entrevistador', async () => {
    const { servicio, repo } = crearContexto();
    repo.findOne.mockResolvedValue(tomadaPorUno());
    await expect(
      servicio.finalizarFicha(ADMIN, 7, FICHA),
    ).resolves.toBeDefined();
  });

  describe('DTOs', () => {
    it('el borrador acepta una ficha vacía', async () => {
      expect(
        await validate(plainToInstance(RegistrarFichaEntrevistaDto, {})),
      ).toHaveLength(0);
    });

    it('finalizar exige apertura, proyecto sugerido y veredicto', async () => {
      const errores = await validate(
        plainToInstance(FinalizarFichaEntrevistaDto, {}),
      );
      expect(errores.map((e) => e.property).sort()).toEqual([
        'aperturaReligiosaEscala',
        'dictamen',
        'proyectoReceptorSugeridoId',
      ]);
    });
  });
});
