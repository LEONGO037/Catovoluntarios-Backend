import { EstadoCitaEntrevista } from '../../../src/modules/entrevistas/enums/entrevistas.enums';
import {
  ADMIN,
  LUNES_12_00,
  LUNES_12_30,
  POSTULANTE,
  crearContexto,
  crearEntrevista,
  crearPostulante,
  fijarAhora,
} from '../dobles/entrevistas.dobles';

describe('EntrevistasService.disponibilidad — ocupación por bloque (unitarias)', () => {
  beforeEach(() => fijarAhora());
  afterEach(() => jest.restoreAllMocks());

  function prepararSemana() {
    const contexto = crearContexto();
    contexto.repo.find.mockResolvedValue([
      crearEntrevista({ id: 1, postulacionId: 1, catoliderId: 2, fechaHoraProgramada: new Date(LUNES_12_00) }),
      crearEntrevista({ id: 2, postulacionId: 2, catoliderId: 2, fechaHoraProgramada: new Date(LUNES_12_30) }),
      crearEntrevista({
        id: 3,
        postulacionId: 3,
        catoliderId: 3,
        fechaHoraProgramada: new Date(LUNES_12_30),
        estado: EstadoCitaEntrevista.ASISTIO,
      }),
      // Cita de otra gestión en el lunes 13:00: no debe contar.
      crearEntrevista({ id: 4, postulacionId: 4, catoliderId: 3, fechaHoraProgramada: new Date('2026-11-23T17:00:00.000Z') }),
    ]);
    contexto.lecturas.obtenerPostulantes.mockImplementation(
      async (ids: number[]) =>
        new Map(ids.map((id) => [id, crearPostulante({ postulacionId: id, gestion: id === 4 ? '1/2026' : '2/2026' })])),
    );
    return contexto;
  }

  it('devuelve 5 días de 10 bloques de 30 minutos', async () => {
    const { servicio } = prepararSemana();
    const semana = await servicio.disponibilidad(ADMIN, '2026-11-25', '2/2026');
    expect(semana.semanaInicio).toBe('2026-11-23');
    expect(semana.duracionMinutos).toBe(30);
    expect(semana.dias).toHaveLength(5);
    expect(semana.dias.every((d) => d.franjas.length === 10)).toBe(true);
  });

  it('calcula ocupadas, libres y capacidad de un bloque parcial', async () => {
    const { servicio } = prepararSemana();
    const lunes = (await servicio.disponibilidad(ADMIN, '2026-11-23', '2/2026')).dias[0];
    expect(lunes.franjas[0]).toMatchObject({
      hora: '12:00',
      capacidad: 2,
      ocupadas: 1,
      libres: 1,
      pasada: false,
      disponible: true,
    });
  });

  it('un bloque con todos los entrevistadores ocupados no está disponible', async () => {
    const { servicio } = prepararSemana();
    const bloque = (await servicio.disponibilidad(ADMIN, '2026-11-23', '2/2026')).dias[0].franjas[1];
    expect(bloque).toMatchObject({ hora: '12:30', ocupadas: 2, libres: 0, disponible: false });
  });

  it('informa al personal qué entrevistadores ocupan cada bloque', async () => {
    const { servicio } = prepararSemana();
    const bloque = (await servicio.disponibilidad(ADMIN, '2026-11-23', '2/2026')).dias[0].franjas[1];
    expect(bloque.entrevistadoresOcupados).toEqual([
      { catoliderId: 2, nombreCompleto: 'Catolíder Uno', estado: EstadoCitaEntrevista.PROGRAMADA },
      { catoliderId: 3, nombreCompleto: 'Catolíder Dos', estado: EstadoCitaEntrevista.ASISTIO },
    ]);
  });

  it('no cuenta citas de otra gestión', async () => {
    const { servicio } = prepararSemana();
    const bloque = (await servicio.disponibilidad(ADMIN, '2026-11-23', '2/2026')).dias[0].franjas[2];
    expect(bloque).toMatchObject({ hora: '13:00', ocupadas: 0, libres: 2 });
  });

  it('los bloques pasados quedan como no disponibles y los de más tarde siguen libres', async () => {
    // "Ahora" es el viernes 20/11 a las 08:00 en La Paz: de lunes a jueves ya pasó,
    // pero los bloques del viernes (desde las 12:00) aún son futuros.
    const { servicio } = crearContexto();
    const semana = await servicio.disponibilidad(ADMIN, '2026-11-16', '2/2026');
    const antesDelViernes = semana.dias.filter((d) => d.fecha < '2026-11-20').flatMap((d) => d.franjas);
    const viernes = semana.dias.find((d) => d.fecha === '2026-11-20');

    expect(antesDelViernes).toHaveLength(40);
    expect(antesDelViernes.every((f) => f.pasada && !f.disponible)).toBe(true);
    expect(viernes?.franjas.every((f) => !f.pasada && f.disponible)).toBe(true);
  });

  it('al Postulante no se le muestran entrevistadores y usa la gestión de su postulación', async () => {
    const { servicio, lecturas } = prepararSemana();
    lecturas.obtenerPostulacionActivaDeUsuario.mockResolvedValue(crearPostulante({ gestion: '2/2026' }));
    const semana = await servicio.disponibilidad(POSTULANTE, '2026-11-23', '1/2030');

    expect(semana.gestion).toBe('2/2026');
    expect(semana.catolideres).toEqual([]);
    expect(semana.dias.flatMap((d) => d.franjas).every((f) => f.entrevistadoresOcupados.length === 0)).toBe(true);
    expect(semana.dias[0].franjas[1].ocupadas).toBe(2);
  });
});
