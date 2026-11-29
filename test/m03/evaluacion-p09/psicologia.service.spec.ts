import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import type { CrearEvaluacionPsicologicaDto } from '../../../src/modules/entrevistas/dtos/evaluacion-psicologica.dto';
import { EntrevistaEntity } from '../../../src/modules/entrevistas/entities/entrevista.entity';
import { EvaluacionPsicologicaEntity } from '../../../src/modules/entrevistas/entities/evaluacion-psicologica.entity';
import {
  DictamenPsicologico,
  EstadoCitaEntrevista,
  PoblacionSugerida,
} from '../../../src/modules/entrevistas/enums/entrevistas.enums';
import { ArchivoSubido, PsicologiaService } from '../../../src/modules/entrevistas/psicologia.service';
import type { AlmacenamientoLocalService } from '../../../src/simulados-m03/almacenamiento-local.service';
import type { LecturasExternasService } from '../../../src/simulados-m03/lecturas-externas.service';
import { ADMIN, crearEntrevista, crearPostulante } from '../dobles/entrevistas.dobles';

const DTO: CrearEvaluacionPsicologicaDto = {
  postulacionId: 10,
  puntajeGlobalEsre: 82.5,
  socializacion: 20,
  eficacia: 21,
  dictamen: DictamenPsicologico.APROBADO,
  poblacionesSugeridas: [PoblacionSugerida.ADULTOS_MAYORES, PoblacionSugerida.NINEZ_PRIMERA_INFANCIA],
  observacionesConfidenciales: 'Reservado',
};

function pdf(parcial: Partial<ArchivoSubido> = {}): ArchivoSubido {
  const buffer = Buffer.from('%PDF-1.4 contenido de prueba');
  return { originalname: 'Informe_Psicologico_1000004.pdf', mimetype: 'application/pdf', size: buffer.length, buffer, ...parcial };
}

function crearPsicologia() {
  const evaluaciones = {
    exists: jest.fn().mockResolvedValue(false),
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((datos: Partial<EvaluacionPsicologicaEntity>) => Object.assign(new EvaluacionPsicologicaEntity(), datos)),
    save: jest.fn(async (e: EvaluacionPsicologicaEntity) => ({ ...e, id: e.id ?? 30 }) as EvaluacionPsicologicaEntity),
  };
  const entrevistas = {
    findOne: jest.fn().mockResolvedValue(crearEntrevista({ estado: EstadoCitaEntrevista.ASISTIO })),
  };
  const lecturas = {
    obtenerPostulante: jest.fn().mockResolvedValue(crearPostulante()),
    obtenerNombresUsuarios: jest.fn(async (ids: number[]) => new Map(ids.map((id) => [id, `Usuario ${id}`]))),
  };
  const almacenamiento = {
    guardar: jest.fn(async (carpeta: string, nombre: string) => `local:${carpeta}/${nombre}`),
  };
  const servicio = new PsicologiaService(
    evaluaciones as unknown as Repository<EvaluacionPsicologicaEntity>,
    entrevistas as unknown as Repository<EntrevistaEntity>,
    lecturas as unknown as LecturasExternasService,
    almacenamiento as unknown as AlmacenamientoLocalService,
  );
  return { servicio, evaluaciones, entrevistas, almacenamiento };
}

describe('PsicologiaService — evaluación E-SRE P-09 (unitarias, almacenamiento simulado)', () => {
  it('registra la evaluación, guarda el PDF y deja al admin como "Registrado por"', async () => {
    const { servicio, almacenamiento, evaluaciones } = crearPsicologia();

    const vista = await servicio.crear(ADMIN, DTO, pdf());

    expect(almacenamiento.guardar).toHaveBeenCalledWith('psicologia/10', 'Informe_Psicologico_1000004.pdf', expect.any(Buffer));
    expect(evaluaciones.save).toHaveBeenCalledWith(
      expect.objectContaining({
        registradoPorId: ADMIN.id,
        informePdfUrl: 'local:psicologia/10/Informe_Psicologico_1000004.pdf',
        poblacionesSugeridas: ['ADULTOS_MAYORES', 'NINEZ_PRIMERA_INFANCIA'],
      }),
    );
    expect(vista).toMatchObject({ registradoPorNombre: 'Usuario 1', nombreInforme: 'Informe_Psicologico_1000004.pdf' });
  });

  it.each([
    ['sin PDF', undefined],
    ['con un nombre distinto al exigido', pdf({ originalname: 'informe.pdf' })],
    ['con tipo que no es PDF', pdf({ mimetype: 'image/png' })],
    ['sin la firma %PDF-', pdf({ buffer: Buffer.from('no soy un pdf') })],
  ])('rechaza el informe %s', async (_caso, archivo) => {
    const { servicio, almacenamiento } = crearPsicologia();
    await expect(servicio.crear(ADMIN, DTO, archivo)).rejects.toBeInstanceOf(BadRequestException);
    expect(almacenamiento.guardar).not.toHaveBeenCalled();
  });

  it('no se evalúa a quien no asistió a la entrevista', async () => {
    const { servicio, entrevistas } = crearPsicologia();
    entrevistas.findOne.mockResolvedValue(crearEntrevista({ estado: EstadoCitaEntrevista.NO_ASISTIO }));
    await expect(servicio.crear(ADMIN, DTO, pdf())).rejects.toBeInstanceOf(BadRequestException);
  });

  it('no permite una segunda evaluación del mismo postulante', async () => {
    const { servicio, evaluaciones } = crearPsicologia();
    evaluaciones.exists.mockResolvedValue(true);
    await expect(servicio.crear(ADMIN, DTO, pdf())).rejects.toBeInstanceOf(ConflictException);
  });

  it('al editar conserva las subdimensiones no enviadas y el PDF es opcional', async () => {
    const { servicio, evaluaciones, almacenamiento } = crearPsicologia();
    evaluaciones.findOne.mockResolvedValue(
      Object.assign(new EvaluacionPsicologicaEntity(), {
        id: 30,
        postulacionId: 10,
        registradoPorId: 1,
        puntajeGlobalEsre: 82.5,
        subdimensionesEsre: { socializacion: 20, eficacia: 21, proactividad: 19, gestionPersonal: 22 },
        dictamen: DictamenPsicologico.APROBADO,
        poblacionesSugeridas: [PoblacionSugerida.ADULTOS_MAYORES],
        observacionesConfidenciales: null,
        informePdfUrl: 'local:psicologia/10/Informe_Psicologico_1000004.pdf',
      }),
    );

    const vista = await servicio.actualizar(30, { dictamen: DictamenPsicologico.OBSERVADO, eficacia: 15 }, undefined);

    expect(almacenamiento.guardar).not.toHaveBeenCalled();
    expect(vista.dictamen).toBe(DictamenPsicologico.OBSERVADO);
    expect(vista.subdimensionesEsre).toEqual({ socializacion: 20, eficacia: 15, proactividad: 19, gestionPersonal: 22 });
  });
});
