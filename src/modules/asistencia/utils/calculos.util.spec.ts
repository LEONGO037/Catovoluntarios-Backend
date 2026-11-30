import {
  calcularHoras,
  calcularNivel,
  horasParaSiguienteNivel,
  mensajeMotivacional,
  montoEnLetras,
  rangoMes,
} from './calculos.util';

describe('M06 · calculos.util', () => {
  describe('calcularHoras', () => {
    it('calcula la duración exacta de una jornada', () => {
      expect(calcularHoras('08:30', '12:30')).toBe(4);
      expect(calcularHoras('08:15', '12:00')).toBe(3.75);
      expect(calcularHoras('09:00:00', '13:20:00')).toBe(4.33);
    });

    it('rechaza rangos vacíos o invertidos', () => {
      expect(calcularHoras('12:00', '12:00')).toBeNull();
      expect(calcularHoras('14:00', '09:00')).toBeNull();
    });
  });

  describe('calcularNivel (RF-21)', () => {
    it.each([
      [0, 'JUNIOR'],
      [39.99, 'JUNIOR'],
      [40, 'PRO'],
      [59.5, 'PRO'],
      [60, 'SUPER_PRO'],
      [120, 'SUPER_PRO'],
    ])('%s h → %s', (horas, nivel) => {
      expect(calcularNivel(horas)).toBe(nivel);
    });

    it('indica cuántas horas faltan para el siguiente nivel', () => {
      expect(horasParaSiguienteNivel(37)).toBe(3);
      expect(horasParaSiguienteNivel(45.5)).toBe(14.5);
      expect(horasParaSiguienteNivel(80)).toBe(0);
    });
  });

  describe('rangoMes', () => {
    it('devuelve el primer y último día, incluido febrero bisiesto', () => {
      expect(rangoMes(11, 2026)).toEqual({
        desde: '2026-11-01',
        hasta: '2026-11-30',
      });
      expect(rangoMes(2, 2028)).toEqual({
        desde: '2028-02-01',
        hasta: '2028-02-29',
      });
      expect(rangoMes(12, 2026)).toEqual({
        desde: '2026-12-01',
        hasta: '2026-12-31',
      });
    });
  });

  describe('montoEnLetras (Recibí Conforme)', () => {
    it.each([
      [0, 'Cero 00/100 Bolivianos'],
      [15, 'Quince 00/100 Bolivianos'],
      [21, 'Veintiuno 00/100 Bolivianos'],
      [54, 'Cincuenta y cuatro 00/100 Bolivianos'],
      [100, 'Cien 00/100 Bolivianos'],
      [120, 'Ciento veinte 00/100 Bolivianos'],
      [1000, 'Mil 00/100 Bolivianos'],
      [2877, 'Dos mil ochocientos setenta y siete 00/100 Bolivianos'],
      [21000, 'Veintiún mil 00/100 Bolivianos'],
      [45.5, 'Cuarenta y cinco 50/100 Bolivianos'],
    ])('%s → %s', (monto, texto) => {
      expect(montoEnLetras(monto)).toBe(texto);
    });
  });

  describe('mensajeMotivacional (P-18)', () => {
    it('felicita al cumplir la meta y anima al empezar', () => {
      expect(mensajeMotivacional('Lucía', 42, 40)).toContain('crack');
      expect(mensajeMotivacional('Lucía', 0, 40)).toContain('primera jornada');
      expect(mensajeMotivacional('Lucía', 32, 40)).toContain('80%');
    });
  });
});
