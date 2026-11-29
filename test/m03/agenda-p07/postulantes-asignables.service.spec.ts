import { DictamenEntrevista, EstadoCitaEntrevista } from '../../../src/modules/entrevistas/enums/entrevistas.enums';
import { crearContexto, crearEntrevista, crearPostulante } from '../dobles/entrevistas.dobles';

describe('EntrevistasService.postulantesAsignables — filtro del modal de asignación (unitarias)', () => {
  function prepararEscenario() {
    const contexto = crearContexto();
    contexto.lecturas.listarPostulacionesAptas.mockResolvedValue(
      [1, 2, 3, 4, 5, 6].map((id) => crearPostulante({ postulacionId: id, codigoPostulacion: `POST-${id}` })),
    );
    contexto.repo.find.mockResolvedValue([
      crearEntrevista({ id: 101, postulacionId: 1, estado: EstadoCitaEntrevista.PROGRAMADA }),
      crearEntrevista({ id: 102, postulacionId: 2, estado: EstadoCitaEntrevista.ASISTIO }),
      crearEntrevista({ id: 103, postulacionId: 3, estado: EstadoCitaEntrevista.NO_ASISTIO }),
      crearEntrevista({ id: 104, postulacionId: 4, estado: EstadoCitaEntrevista.REPROGRAMADA }),
      crearEntrevista({
        id: 106,
        postulacionId: 6,
        estado: EstadoCitaEntrevista.NO_ASISTIO,
        dictamen: DictamenEntrevista.RECOMENDADO,
      }),
    ]);
    return contexto;
  }

  it('excluye a quien tiene una cita programada o ya asistió', async () => {
    const { servicio } = prepararEscenario();
    const ids = (await servicio.postulantesAsignables('2/2026')).map((p) => p.postulacionId);
    expect(ids).not.toContain(1);
    expect(ids).not.toContain(2);
  });

  it('vuelve a incluir a quien quedó en No asistió o Por reprogramar, con su cita previa', async () => {
    const { servicio } = prepararEscenario();
    const resultado = await servicio.postulantesAsignables('2/2026');
    expect(resultado.find((p) => p.postulacionId === 3)).toMatchObject({
      estadoCitaPrevia: EstadoCitaEntrevista.NO_ASISTIO,
      entrevistaId: 103,
    });
    expect(resultado.find((p) => p.postulacionId === 4)).toMatchObject({
      estadoCitaPrevia: EstadoCitaEntrevista.REPROGRAMADA,
      entrevistaId: 104,
    });
  });

  it('incluye sin cita previa a quien nunca fue agendado', async () => {
    const { servicio } = prepararEscenario();
    const resultado = await servicio.postulantesAsignables('2/2026');
    expect(resultado.find((p) => p.postulacionId === 5)).toMatchObject({ estadoCitaPrevia: null, entrevistaId: null });
  });

  it('excluye una cita con ficha registrada aunque su estado sea reasignable', async () => {
    const { servicio } = prepararEscenario();
    const ids = (await servicio.postulantesAsignables('2/2026')).map((p) => p.postulacionId);
    expect(ids).toEqual([3, 4, 5]);
  });

  it('solo consulta las postulaciones aptas de la gestión indicada', async () => {
    const { servicio, lecturas } = prepararEscenario();
    await servicio.postulantesAsignables('1/2027');
    expect(lecturas.resolverGestion).toHaveBeenCalledWith('1/2027');
    expect(lecturas.listarPostulacionesAptas).toHaveBeenCalledWith('1/2027');
  });

  it('sin postulaciones aptas devuelve una lista vacía sin consultar entrevistas', async () => {
    const { servicio, lecturas, repo } = crearContexto();
    lecturas.listarPostulacionesAptas.mockResolvedValue([]);
    await expect(servicio.postulantesAsignables()).resolves.toEqual([]);
    expect(repo.find).not.toHaveBeenCalled();
  });
});
