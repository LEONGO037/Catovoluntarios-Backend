import { NotFoundException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { SemestreEntity } from './entities/semestre.entity';
import { GestionesService } from './gestiones.service';

describe('GestionesService - candado de ubicación y opciones', () => {
  const semestres: SemestreEntity[] = [];
  const semestreRepo = {
    find: jest.fn(async () => [...semestres]),
    findOne: jest.fn(async ({ where }: { where: { id?: number; codigo?: string } }) => {
      if (where.id !== undefined) {
        return semestres.find((s) => s.id === where.id) ?? null;
      }
      if (where.codigo !== undefined) {
        return semestres.find((s) => s.codigo === where.codigo) ?? null;
      }
      return null;
    }),
    save: jest.fn(async (entity: SemestreEntity) => entity),
  };

  const service = new GestionesService(
    semestreRepo as unknown as Repository<SemestreEntity>,
    {} as DataSource,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    semestres.length = 0;
    semestres.push(
      Object.assign(new SemestreEntity(), {
        id: 1,
        codigo: '2/2026',
        nombre: 'Gestión 2/2026',
        fechaInicio: '2026-08-01',
        fechaFin: '2026-12-20',
        fechaInicioConvocatoria: '2026-07-15',
        fechaFinConvocatoria: '2026-12-15',
        convocatoriaActiva: true,
        activo: true,
        ubicacionFinalizada: false,
      }),
      Object.assign(new SemestreEntity(), {
        id: 2,
        codigo: '1/2026',
        nombre: 'Gestión 1/2026',
        fechaInicio: '2026-02-01',
        fechaFin: '2026-06-30',
        fechaInicioConvocatoria: null,
        fechaFinConvocatoria: null,
        convocatoriaActiva: false,
        activo: false,
        ubicacionFinalizada: true,
      }),
    );
  });

  it('finalizarUbicacion y reabrirUbicacion actualizan ubicacionFinalizada correctamente', async () => {
    const finalizada = await service.finalizarUbicacion(1);
    expect(finalizada.ubicacionFinalizada).toBe(true);

    const reabierta = await service.reabrirUbicacion(1);
    expect(reabierta.ubicacionFinalizada).toBe(false);
  });

  it('finalizarUbicacion lanza NotFoundException si la gestión no existe', async () => {
    await expect(service.finalizarUbicacion(999)).rejects.toThrow(NotFoundException);
  });

  it('estaUbicacionFinalizada verifica por código o gestión activa', async () => {
    expect(await service.estaUbicacionFinalizada('1/2026')).toBe(true);
    expect(await service.estaUbicacionFinalizada('2/2026')).toBe(false);
    expect(await service.estaUbicacionFinalizada()).toBe(false);
  });

  it('obtenerOpciones incluye ubicacionFinalizada y mapa por código', async () => {
    const opciones = await service.obtenerOpciones();
    expect(opciones.activa).toBe('2/2026');
    expect(opciones.ubicacionFinalizada).toBe(false);
    expect(opciones.ubicacionFinalizadaPorCodigo).toEqual({
      '2/2026': false,
      '1/2026': true,
    });
  });
});
