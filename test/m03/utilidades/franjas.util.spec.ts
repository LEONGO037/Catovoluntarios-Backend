import type { AgendaConfig } from '../../../src/modules/entrevistas/config/agenda.config';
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
} from '../../../src/modules/entrevistas/utils/franjas.util';

const CONFIG: AgendaConfig = {
  dias: [1, 2, 3, 4, 5],
  horaInicio: '12:00',
  horaFin: '17:00',
  duracionMinutos: 30,
  zonaHoraria: '-04:00',
};

describe('franjas.util — utilidades de la agenda (unitarias)', () => {
  it('genera bloques de 30 minutos de 12:00 a 16:30', () => {
    const horas = horasDeFranja(CONFIG);
    expect(horas).toHaveLength(10);
    expect(horas[0]).toBe('12:00');
    expect(horas[1]).toBe('12:30');
    expect(horas[horas.length - 1]).toBe('16:30');
  });

  it('no genera un bloque que se pasaría de la hora de fin', () => {
    expect(horasDeFranja({ ...CONFIG, horaFin: '13:15' })).toEqual(['12:00', '12:30']);
  });

  it('convierte fecha y hora locales de La Paz al instante UTC correcto', () => {
    expect(instanteLocal('2026-11-23', '12:00', '-04:00').toISOString()).toBe('2026-11-23T16:00:00.000Z');
  });

  it('obtiene fecha y hora locales de un instante UTC', () => {
    const instante = new Date('2026-11-24T02:30:00.000Z'); // 23/11 22:30 en La Paz
    expect(fechaLocal(instante, '-04:00')).toBe('2026-11-23');
    expect(horaLocal(instante, '-04:00')).toBe('22:30');
  });

  it('calcula el día ISO y el lunes de la semana', () => {
    expect(diaIso('2026-11-23')).toBe(1); // lunes
    expect(diaIso('2026-11-29')).toBe(7); // domingo
    expect(lunesDeSemana('2026-11-29')).toBe('2026-11-23');
    expect(lunesDeSemana('2026-11-23')).toBe('2026-11-23');
  });

  it('suma días cruzando mes y año', () => {
    expect(sumarDias('2026-11-30', 1)).toBe('2026-12-01');
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(sumarDias('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('el rango del día cubre 24 horas locales', () => {
    const { desde, hasta } = rangoDelDia('2026-11-23', '-04:00');
    expect(desde.toISOString()).toBe('2026-11-23T04:00:00.000Z');
    expect(hasta.getTime() - desde.getTime()).toBe(24 * 60 * 60 * 1000);
  });

  describe('esInicioDeFranja', () => {
    it('acepta el inicio exacto de un bloque', () => {
      expect(esInicioDeFranja(new Date('2026-11-23T16:30:00.000Z'), CONFIG)).toBe(true);
    });
    it('rechaza un minuto que no es inicio de bloque', () => {
      expect(esInicioDeFranja(new Date('2026-11-23T16:10:00.000Z'), CONFIG)).toBe(false);
    });
    it('rechaza horarios con segundos', () => {
      expect(esInicioDeFranja(new Date('2026-11-23T16:00:05.000Z'), CONFIG)).toBe(false);
    });
    it('rechaza fines de semana', () => {
      expect(esInicioDeFranja(new Date('2026-11-28T16:00:00.000Z'), CONFIG)).toBe(false);
    });
    it('rechaza horas fuera del horario de atención', () => {
      expect(esInicioDeFranja(new Date('2026-11-23T21:00:00.000Z'), CONFIG)).toBe(false); // 17:00 local
    });
  });

  it('valida fechas con formato y calendario reales', () => {
    expect(esFechaValida('2026-11-23')).toBe(true);
    expect(esFechaValida('2026-02-30')).toBe(false);
    expect(esFechaValida('23/11/2026')).toBe(false);
  });
});
