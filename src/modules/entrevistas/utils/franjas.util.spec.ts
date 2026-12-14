import { AgendaConfig } from '../config/agenda.config';
import {
  diaIso,
  esFechaValida,
  esInicioDeFranja,
  fechaLocal,
  horaLocal,
  horasDeFranja,
  instanteLocal,
  lunesDeSemana,
  rangoDelDia,
  sumarDias,
} from './franjas.util';

const BOLIVIA = '-04:00';
const agenda: AgendaConfig = {
  dias: [1, 2, 3, 4, 5],
  horaInicio: '12:00',
  horaFin: '14:00',
  duracionMinutos: 30,
  zonaHoraria: BOLIVIA,
};

describe('franjas.util', () => {
  describe('conversión de zona horaria', () => {
    it('instanteLocal interpreta la hora en la zona indicada', () => {
      expect(instanteLocal('2026-03-02', '12:00', BOLIVIA).toISOString()).toBe(
        '2026-03-02T16:00:00.000Z',
      );
    });

    it('fechaLocal / horaLocal devuelven la fecha y hora de Bolivia, no la UTC', () => {
      const instante = new Date('2026-03-03T02:30:00Z'); // 2 mar 22:30 en Bolivia
      expect(fechaLocal(instante, BOLIVIA)).toBe('2026-03-02');
      expect(horaLocal(instante, BOLIVIA)).toBe('22:30');
    });

    it('una zona mal formada se trata como UTC', () => {
      expect(
        horaLocal(new Date('2026-03-02T16:00:00Z'), 'America/La_Paz'),
      ).toBe('16:00');
    });

    it('rangoDelDia cubre 24 h desde la medianoche local', () => {
      const { desde, hasta } = rangoDelDia('2026-03-02', BOLIVIA);
      expect(desde.toISOString()).toBe('2026-03-02T04:00:00.000Z');
      expect(hasta.getTime() - desde.getTime()).toBe(24 * 3600_000);
    });
  });

  describe('calendario', () => {
    it('diaIso: lunes = 1 … domingo = 7', () => {
      expect(diaIso('2026-03-02')).toBe(1);
      expect(diaIso('2026-03-07')).toBe(6);
      expect(diaIso('2026-03-08')).toBe(7);
    });

    it('sumarDias cruza meses, años y años bisiestos', () => {
      expect(sumarDias('2026-01-31', 1)).toBe('2026-02-01');
      expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01');
      expect(sumarDias('2028-02-28', 1)).toBe('2028-02-29');
      expect(sumarDias('2026-03-01', -1)).toBe('2026-02-28');
    });

    it('lunesDeSemana devuelve el lunes de la semana ISO', () => {
      expect(lunesDeSemana('2026-03-02')).toBe('2026-03-02');
      expect(lunesDeSemana('2026-03-05')).toBe('2026-03-02');
      expect(lunesDeSemana('2026-03-08')).toBe('2026-03-02'); // domingo
    });

    it.each([
      ['2026-02-28', true],
      ['2028-02-29', true],
      ['2026-02-29', false],
      ['2026-13-01', false],
      ['2026-3-1', false],
      ['no-es-fecha', false],
    ])('esFechaValida(%s) = %s', (fecha, esperado) => {
      expect(esFechaValida(fecha)).toBe(esperado);
    });
  });

  describe('franjas de entrevista', () => {
    it('horasDeFranja genera solo franjas completas dentro del horario', () => {
      expect(horasDeFranja(agenda)).toEqual([
        '12:00',
        '12:30',
        '13:00',
        '13:30',
      ]);
      expect(horasDeFranja({ ...agenda, duracionMinutos: 45 })).toEqual([
        '12:00',
        '12:45',
      ]);
    });

    it('acepta el inicio exacto de una franja en día hábil', () => {
      expect(
        esInicioDeFranja(instanteLocal('2026-03-02', '12:30', BOLIVIA), agenda),
      ).toBe(true);
    });

    it.each([
      ['fuera del horario', instanteLocal('2026-03-02', '14:00', BOLIVIA)],
      ['a mitad de franja', instanteLocal('2026-03-02', '12:15', BOLIVIA)],
      ['en sábado', instanteLocal('2026-03-07', '12:00', BOLIVIA)],
      [
        'con segundos',
        new Date(
          instanteLocal('2026-03-02', '12:00', BOLIVIA).getTime() + 1000,
        ),
      ],
      ['a las 12:00 UTC (08:00 en Bolivia)', new Date('2026-03-02T12:00:00Z')],
    ])('rechaza un instante %s', (_motivo, instante) => {
      expect(esInicioDeFranja(instante, agenda)).toBe(false);
    });
  });
});
