import type { Repository } from 'typeorm';
import { EntrevistaEntity } from '../../../src/modules/entrevistas/entities/entrevista.entity';
import { EvaluacionPsicologicaEntity } from '../../../src/modules/entrevistas/entities/evaluacion-psicologica.entity';
import {
  DictamenPsicologico,
  EstadoCitaEntrevista,
  PoblacionSugerida,
} from '../../../src/modules/entrevistas/enums/entrevistas.enums';
import { PsicologiaService } from '../../../src/modules/entrevistas/psicologia.service';
import type { AlmacenamientoLocalService } from '../../../src/simulados-m03/almacenamiento-local.service';
import type { LecturasExternasService } from '../../../src/simulados-m03/lecturas-externas.service';
import { ADMIN, CATOLIDER_UNO, crearContexto, crearEntrevista, crearPostulante } from '../dobles/entrevistas.dobles';

/** La postulación 1 es de 2/2026 y la 2 de 1/2027. */
function postulantesPorGestion(ids: number[]) {
  return new Map(ids.map((id) => [id, crearPostulante({ postulacionId: id, gestion: id === 2 ? '1/2027' : '2/2026' })]));
}

describe('Gestión seleccionada en M03 (unitarias)', () => {
  it('las citas del día usan la gestión indicada y descartan las de otra gestión', async () => {
    const { servicio, repo, lecturas } = crearContexto();
    repo.find.mockResolvedValue([crearEntrevista({ id: 1, postulacionId: 1 }), crearEntrevista({ id: 2, postulacionId: 2 })]);
    lecturas.obtenerPostulantes.mockImplementation(async (ids: number[]) => postulantesPorGestion(ids));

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

  it('las fichas del Catolíder se filtran por gestión y por entrevistador', async () => {
    const { servicio, repo, lecturas } = crearContexto();
    repo.find.mockResolvedValue([
      crearEntrevista({ id: 1, postulacionId: 1, estado: EstadoCitaEntrevista.ASISTIO }),
      crearEntrevista({ id: 2, postulacionId: 2, estado: EstadoCitaEntrevista.ASISTIO }),
    ]);
    lecturas.obtenerPostulantes.mockImplementation(async (ids: number[]) => postulantesPorGestion(ids));

    const fichas = await servicio.listarFichas(CATOLIDER_UNO, '1/2027');

    expect(repo.find.mock.calls[0][0].where).toMatchObject({ estado: EstadoCitaEntrevista.ASISTIO, catoliderId: 2 });
    expect(fichas.map((f) => f.id)).toEqual([2]);
  });

  describe('P-09', () => {
    function crearPsicologia() {
      const entrevistas = {
        find: jest.fn().mockResolvedValue([
          crearEntrevista({ id: 1, postulacionId: 1, estado: EstadoCitaEntrevista.ASISTIO }),
          crearEntrevista({ id: 2, postulacionId: 2, estado: EstadoCitaEntrevista.ASISTIO }),
        ]),
      };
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
      const evaluaciones = { find: jest.fn().mockResolvedValue([]), createQueryBuilder: jest.fn(() => consulta) };
      const lecturas = {
        resolverGestion: jest.fn(async (codigo?: string) => ({ id: 1, codigo: codigo ?? '2/2026' })),
        obtenerPostulantes: jest.fn(async (ids: number[]) => postulantesPorGestion(ids)),
      };
      const servicio = new PsicologiaService(
        evaluaciones as unknown as Repository<EvaluacionPsicologicaEntity>,
        entrevistas as unknown as Repository<EntrevistaEntity>,
        lecturas as unknown as LecturasExternasService,
        {} as AlmacenamientoLocalService,
      );
      return { servicio, consulta, lecturas };
    }

    it('los postulantes evaluables son solo los de la gestión indicada', async () => {
      const { servicio } = crearPsicologia();
      expect((await servicio.listarPostulantes('1/2027')).map((p) => p.postulacionId)).toEqual([2]);
    });

    it('la consulta de evaluaciones filtra por población y por gestión', async () => {
      const { servicio, consulta } = crearPsicologia();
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
  });
});
