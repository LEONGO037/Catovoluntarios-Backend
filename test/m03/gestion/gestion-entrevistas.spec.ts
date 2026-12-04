import { EvaluacionPsicologicaEntity } from '../../../src/modules/entrevistas/entities/evaluacion-psicologica.entity';
import {
  DictamenEntrevista,
  DictamenPsicologico,
  EstadoCitaEntrevista,
  PoblacionSugerida,
} from '../../../src/modules/entrevistas/enums/entrevistas.enums';
import {
  ADMIN,
  CATOLIDER_DOS,
  CATOLIDER_UNO,
  crearContexto,
  crearEntrevista,
  crearPostulante,
} from '../dobles/entrevistas.dobles';
import { crearPsicologia } from '../dobles/psicologia.dobles';

/** La postulación 1 es de 2/2026 y la 2 de 1/2027. */
function postulantesPorGestion(ids: number[]) {
  return new Map(
    ids.map((id) => [
      id,
      crearPostulante({
        postulacionId: id,
        gestion: id === 2 ? '1/2027' : '2/2026',
        nombreCompleto: id === 1 ? 'Ana Pérez' : 'Luis Rojas',
        ci: `100000${id}`,
      }),
    ]),
  );
}

describe('Gestión seleccionada en M03 (unitarias)', () => {
  it('las citas del día usan la gestión indicada y descartan las de otra gestión', async () => {
    const { servicio, repo, lecturas } = crearContexto();
    repo.find.mockResolvedValue([
      crearEntrevista({ id: 1, postulacionId: 1 }),
      crearEntrevista({ id: 2, postulacionId: 2 }),
    ]);
    lecturas.obtenerPostulantes.mockImplementation(async (ids: number[]) =>
      postulantesPorGestion(ids),
    );

    const dia = await servicio.citasDelDia(ADMIN, '2026-11-23', '2/2026');

    expect(lecturas.resolverGestion).toHaveBeenCalledWith('2/2026');
    expect(lecturas.listarCatoliderActivos).toHaveBeenCalledWith('2/2026');
    expect(dia.gestion).toBe('2/2026');
    expect(dia.citas.map((c) => c.id)).toEqual([1]);
  });

  it('sin gestión indicada se usa la gestión activa', async () => {
    const { servicio, lecturas } = crearContexto();
    await servicio.citasDelDia(ADMIN, '2026-11-23');
    expect(lecturas.resolverGestion).toHaveBeenCalledWith(undefined);
  });

  describe('Listado de fichas (P-08)', () => {
    it('el Catolíder ve todas las citas de la gestión (por entrevistar y entrevistadas), no solo las suyas', async () => {
      const { servicio, repo, lecturas } = crearContexto();
      repo.find.mockResolvedValue([
        crearEntrevista({
          id: 1,
          postulacionId: 1,
          estado: EstadoCitaEntrevista.PROGRAMADA,
        }),
        crearEntrevista({
          id: 3,
          postulacionId: 3,
          estado: EstadoCitaEntrevista.ASISTIO,
          catoliderId: 3,
        }),
        crearEntrevista({
          id: 2,
          postulacionId: 2,
          estado: EstadoCitaEntrevista.ASISTIO,
        }),
      ]);
      lecturas.obtenerPostulantes.mockImplementation(async (ids: number[]) =>
        postulantesPorGestion(ids),
      );

      const fichas = await servicio.listarFichas(CATOLIDER_UNO, '2/2026');

      const where = repo.find.mock.calls[0][0].where;
      expect(where).not.toHaveProperty('catoliderId');
      expect(fichas.map((f) => f.id)).toEqual([1, 3]);
    });

    it('trae entrevistador (o pendiente), proyecto sugerido, veredicto y permisos', async () => {
      const { servicio, repo, lecturas } = crearContexto();
      repo.find.mockResolvedValue([
        crearEntrevista({ id: 1, postulacionId: 1 }),
        crearEntrevista({
          id: 3,
          postulacionId: 3,
          estado: EstadoCitaEntrevista.ASISTIO,
          catoliderId: 3,
          proyectoReceptorSugeridoId: 5,
          dictamen: DictamenEntrevista.RECOMENDADO_CON_OBSERVACION,
          fichaFinalizadaEn: new Date(),
        }),
      ]);
      lecturas.obtenerPostulantes.mockImplementation(async (ids: number[]) =>
        postulantesPorGestion(ids),
      );

      const [pendiente, finalizada] = await servicio.listarFichas(
        CATOLIDER_DOS,
        '2/2026',
      );

      expect(pendiente).toMatchObject({
        catoliderId: null,
        catoliderNombre: null,
        dictamen: null,
        puedeEntrevistar: true,
        puedeEditarFicha: false,
      });
      expect(finalizada).toMatchObject({
        catoliderNombre: 'Usuario 3',
        proyectoSugeridoNombre: 'Proyecto 5',
        dictamen: 'RECOMENDADO_CON_OBSERVACION',
        fichaFinalizada: true,
        puedeEntrevistar: false,
        puedeEditarFicha: false,
      });
    });

    it('busca por nombre sin distinguir tildes ni mayúsculas, o por CI', async () => {
      const { servicio, repo, lecturas } = crearContexto();
      repo.find.mockResolvedValue([
        crearEntrevista({ id: 1, postulacionId: 1 }),
        crearEntrevista({ id: 3, postulacionId: 3 }),
      ]);
      lecturas.obtenerPostulantes.mockImplementation(async (ids: number[]) =>
        postulantesPorGestion(ids),
      );

      expect(
        (await servicio.listarFichas(ADMIN, '2/2026', 'PEREZ')).map(
          (f) => f.id,
        ),
      ).toEqual([1]);
      expect(
        (await servicio.listarFichas(ADMIN, '2/2026', '1000003')).map(
          (f) => f.id,
        ),
      ).toEqual([3]);
      expect(
        (await servicio.listarFichas(ADMIN, '2/2026', '  ')).map((f) => f.id),
      ).toEqual([1, 3]);
    });
  });

  describe('P-09', () => {
    it('la consulta de evaluaciones (insumo de Ubicación) filtra por población y por gestión', async () => {
      const { servicio, evaluaciones, lecturas } = crearPsicologia();
      const consulta = {
        orderBy: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([
          Object.assign(new EvaluacionPsicologicaEntity(), {
            id: 1,
            postulacionId: 1,
            dictamen: DictamenPsicologico.APROBADO,
            poblacionesSugeridas: [PoblacionSugerida.ADULTOS_MAYORES],
            puntajeGlobalEsre: 80,
          }),
          Object.assign(new EvaluacionPsicologicaEntity(), {
            id: 2,
            postulacionId: 2,
            dictamen: DictamenPsicologico.APROBADO,
            poblacionesSugeridas: [PoblacionSugerida.ADULTOS_MAYORES],
            puntajeGlobalEsre: 75,
          }),
        ]),
      };
      evaluaciones.createQueryBuilder.mockReturnValue(consulta);
      lecturas.obtenerPostulantes.mockImplementation(async (ids: number[]) =>
        postulantesPorGestion(ids),
      );

      const resultado = await servicio.listarEvaluaciones({
        poblacion: PoblacionSugerida.ADULTOS_MAYORES,
        semestre: '2/2026',
      });

      expect(consulta.andWhere).toHaveBeenCalledWith(
        'CAST(:poblacion AS poblacion_sugerida_enum) = ANY(ev.poblaciones_sugeridas)',
        { poblacion: 'ADULTOS_MAYORES' },
      );
      expect(resultado.map((r) => r.id)).toEqual([1]);
    });

    it('los postulantes de la etapa psicológica se piden con la gestión indicada', async () => {
      const { servicio, dias } = crearPsicologia();
      await servicio.listarPostulantes('1/2027');
      expect(dias.postulantesAptos).toHaveBeenCalledWith('1/2027');
    });
  });
});
