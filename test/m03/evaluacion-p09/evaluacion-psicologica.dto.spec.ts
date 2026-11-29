// class-transformer necesita la API de metadatos; en las otras suites la carga Nest.
import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  ActualizarEvaluacionPsicologicaDto,
  CrearEvaluacionPsicologicaDto,
} from '../../../src/modules/entrevistas/dtos/evaluacion-psicologica.dto';

/** Igual que el ValidationPipe global: los campos multipart llegan como texto. */
function construir<T extends object>(clase: new () => T, datos: Record<string, unknown>): T {
  return plainToInstance(clase, datos, { enableImplicitConversion: true });
}

const BASE = {
  postulacionId: '10',
  puntajeGlobalEsre: '82.5',
  dictamen: 'APROBADO',
  poblacionesSugeridas: ['ADULTOS_MAYORES'],
};

async function camposConError(datos: Record<string, unknown>, clase: new () => object = CrearEvaluacionPsicologicaDto) {
  return (await validate(construir(clase, datos))).map((e) => e.property);
}

describe('DTO de evaluación psicológica E-SRE (unitarias)', () => {
  it('acepta una evaluación completa enviada como multipart', async () => {
    expect(await camposConError(BASE)).toEqual([]);
  });

  it('convierte poblaciones enviadas como texto separado por comas', async () => {
    const dto = construir(CrearEvaluacionPsicologicaDto, { ...BASE, poblacionesSugeridas: 'ADULTOS_MAYORES, DISCAPACIDAD' });
    expect(dto.poblacionesSugeridas).toEqual(['ADULTOS_MAYORES', 'DISCAPACIDAD']);
    expect(await validate(dto)).toHaveLength(0);
  });

  it('exige al menos una población sugerida', async () => {
    expect(await camposConError({ ...BASE, poblacionesSugeridas: [] })).toContain('poblacionesSugeridas');
    expect(await camposConError({ ...BASE, poblacionesSugeridas: undefined })).toContain('poblacionesSugeridas');
  });

  it('rechaza poblaciones repetidas o fuera del catálogo', async () => {
    expect(await camposConError({ ...BASE, poblacionesSugeridas: ['ADULTOS_MAYORES', 'ADULTOS_MAYORES'] })).toContain(
      'poblacionesSugeridas',
    );
    expect(await camposConError({ ...BASE, poblacionesSugeridas: ['PSIQUIATRIA'] })).toContain('poblacionesSugeridas');
  });

  it.each(['APTO', 'NO_APTO', 'aprobado'])('rechaza el dictamen %s (los valores de la API no se renombran)', async (dictamen) => {
    expect(await camposConError({ ...BASE, dictamen })).toContain('dictamen');
  });

  it.each(['APROBADO', 'OBSERVADO', 'NO_HABILITADO'])('acepta el dictamen %s', async (dictamen) => {
    expect(await camposConError({ ...BASE, dictamen })).toEqual([]);
  });

  it.each([
    ['negativo', '-1'],
    ['mayor al tope de DECIMAL(5,2)', '1000'],
    ['con más de 2 decimales', '80.123'],
    ['no numérico', 'alto'],
  ])('rechaza un puntaje global %s', async (_caso, puntajeGlobalEsre) => {
    expect(await camposConError({ ...BASE, puntajeGlobalEsre })).toContain('puntajeGlobalEsre');
  });

  it('el puntaje global es obligatorio al crear y opcional al editar', async () => {
    expect(await camposConError({ ...BASE, puntajeGlobalEsre: undefined })).toContain('puntajeGlobalEsre');
    expect(await camposConError({ dictamen: 'OBSERVADO' }, ActualizarEvaluacionPsicologicaDto)).toEqual([]);
  });

  it('valida el rango de las subdimensiones', async () => {
    expect(await camposConError({ ...BASE, socializacion: '20', eficacia: '-3' })).toEqual(['eficacia']);
  });
});
