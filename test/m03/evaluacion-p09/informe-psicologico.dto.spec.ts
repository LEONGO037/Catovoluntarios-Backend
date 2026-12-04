import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  CitarPostulanteDto,
  GuardarDiaPsicologiaDto,
} from '../../../src/modules/entrevistas/dtos/dias-psicologia.dto';
import { GuardarInformePsicologicoDto } from '../../../src/modules/entrevistas/dtos/informe-psicologico.dto';

describe('DTOs de P-09 (unitarias)', () => {
  describe('GuardarInformePsicologicoDto', () => {
    it.each(['APROBADO', 'OBSERVADO', 'NO_HABILITADO'])(
      'acepta el dictamen %s',
      async (dictamen) => {
        expect(
          await validate(
            plainToInstance(GuardarInformePsicologicoDto, { dictamen }),
          ),
        ).toHaveLength(0);
      },
    );

    it.each(['RECHAZADO', 'APTO', ''])(
      'rechaza el dictamen %s (los valores del enum no se renombran)',
      async (dictamen) => {
        expect(
          await validate(
            plainToInstance(GuardarInformePsicologicoDto, { dictamen }),
          ),
        ).toHaveLength(1);
      },
    );

    it('ya no exige puntaje E-SRE ni poblaciones sugeridas', async () => {
      expect(
        await validate(
          plainToInstance(GuardarInformePsicologicoDto, {
            dictamen: 'APROBADO',
          }),
        ),
      ).toHaveLength(0);
    });
  });

  describe('GuardarDiaPsicologiaDto', () => {
    it('acepta fecha y rango horario', async () => {
      const dto = plainToInstance(GuardarDiaPsicologiaDto, {
        fecha: '2026-12-07',
        horaInicio: '08:30',
        horaFin: '12:30',
      });
      expect(await validate(dto)).toHaveLength(0);
    });

    it('rechaza formatos inválidos', async () => {
      const dto = plainToInstance(GuardarDiaPsicologiaDto, {
        fecha: '07/12/2026',
        horaInicio: '8:30',
        horaFin: '25:00',
      });
      expect((await validate(dto)).map((e) => e.property).sort()).toEqual([
        'fecha',
        'horaFin',
        'horaInicio',
      ]);
    });
  });

  it('CitarPostulanteDto exige un id entero', async () => {
    expect(
      await validate(
        plainToInstance(CitarPostulanteDto, { postulacionId: 'x' }),
      ),
    ).toHaveLength(1);
    expect(
      await validate(
        plainToInstance(CitarPostulanteDto, { postulacionId: 10 }),
      ),
    ).toHaveLength(0);
  });
});
