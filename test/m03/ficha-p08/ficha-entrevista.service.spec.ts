import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { RegistrarFichaEntrevistaDto } from '../../../src/modules/entrevistas/dtos/ficha-entrevista.dto';
import { DiaSemana, DictamenEntrevista, EstadoCitaEntrevista } from '../../../src/modules/entrevistas/enums/entrevistas.enums';
import { CATOLIDER_DOS, CATOLIDER_UNO, crearContexto, crearEntrevista } from '../dobles/entrevistas.dobles';

const FICHA: RegistrarFichaEntrevistaDto = {
  observacionesMotivacion: 'Motivado',
  manejoTransporte: 'Minibús',
  tiempoSemanal: '6 horas',
  horariosDisponibles: [{ dia: DiaSemana.LUNES, horaInicio: '14:00', horaFin: '18:00' }],
  aperturaReligiosaEscala: 8,
  proyectoReceptorSugeridoId: 5,
  dictamen: DictamenEntrevista.RECOMENDADO,
};

describe('EntrevistasService.registrarFicha — ficha digital P-08 (unitarias)', () => {
  it('guarda la ficha de una cita en Asistió', async () => {
    const { servicio, repo } = crearContexto();
    repo.findOne.mockResolvedValue(crearEntrevista({ estado: EstadoCitaEntrevista.ASISTIO }));

    const detalle = await servicio.registrarFicha(CATOLIDER_UNO, 7, FICHA);

    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ aperturaReligiosaEscala: 8, proyectoReceptorSugeridoId: 5, dictamen: 'RECOMENDADO' }),
    );
    expect(detalle.ficha.proyectoReceptorSugeridoNombre).toBe('Proyecto Receptor A');
  });

  it.each([EstadoCitaEntrevista.PROGRAMADA, EstadoCitaEntrevista.NO_ASISTIO, EstadoCitaEntrevista.REPROGRAMADA])(
    'no permite la ficha si la cita está en %s',
    async (estado) => {
      const { servicio, repo } = crearContexto();
      repo.findOne.mockResolvedValue(crearEntrevista({ estado }));
      await expect(servicio.registrarFicha(CATOLIDER_UNO, 7, FICHA)).rejects.toBeInstanceOf(BadRequestException);
    },
  );

  it('rechaza un Proyecto Receptor inexistente o inactivo', async () => {
    const { servicio, repo, lecturas } = crearContexto();
    repo.findOne.mockResolvedValue(crearEntrevista({ estado: EstadoCitaEntrevista.ASISTIO }));
    lecturas.obtenerProyectoReceptor.mockResolvedValue(null);
    await expect(servicio.registrarFicha(CATOLIDER_UNO, 7, FICHA)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza un horario cuya hora de fin no es posterior a la de inicio', async () => {
    const { servicio, repo } = crearContexto();
    repo.findOne.mockResolvedValue(crearEntrevista({ estado: EstadoCitaEntrevista.ASISTIO }));
    await expect(
      servicio.registrarFicha(CATOLIDER_UNO, 7, {
        ...FICHA,
        horariosDisponibles: [{ dia: DiaSemana.MARTES, horaInicio: '18:00', horaFin: '14:00' }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('un Catolíder que no es el entrevistador no puede llenar la ficha', async () => {
    const { servicio, repo } = crearContexto();
    repo.findOne.mockResolvedValue(crearEntrevista({ estado: EstadoCitaEntrevista.ASISTIO, catoliderId: 2 }));
    await expect(servicio.registrarFicha(CATOLIDER_DOS, 7, FICHA)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
