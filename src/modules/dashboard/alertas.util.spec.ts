import { diasHabilesEntre, tiempoTranscurrido } from './alertas.util';

describe('alertas.util', () => {
  describe('diasHabilesEntre', () => {
    it('no cuenta sábados ni domingos', () => {
      // Viernes 4 → lunes 7 de diciembre de 2026: 1 día hábil.
      expect(
        diasHabilesEntre(new Date(2026, 11, 4, 10), new Date(2026, 11, 7, 9)),
      ).toBe(1);
    });

    it('cuenta una semana completa como 5 días hábiles', () => {
      expect(
        diasHabilesEntre(new Date(2026, 11, 7), new Date(2026, 11, 14)),
      ).toBe(5);
    });

    it('devuelve 0 si la fecha final no es posterior', () => {
      expect(
        diasHabilesEntre(new Date(2026, 11, 7), new Date(2026, 11, 7)),
      ).toBe(0);
      expect(
        diasHabilesEntre(new Date(2026, 11, 8), new Date(2026, 11, 7)),
      ).toBe(0);
    });
  });

  describe('tiempoTranscurrido', () => {
    const ahora = new Date(2026, 11, 12, 12);

    it('usa minutos, horas o días según la antigüedad', () => {
      expect(tiempoTranscurrido(new Date(2026, 11, 12, 11, 30), ahora)).toBe(
        'hace un momento',
      );
      expect(tiempoTranscurrido(new Date(2026, 11, 12, 7), ahora)).toBe(
        'hace 5 horas',
      );
      expect(tiempoTranscurrido(new Date(2026, 11, 11, 12), ahora)).toBe(
        'hace 1 día',
      );
      expect(tiempoTranscurrido(new Date(2026, 11, 2, 12), ahora)).toBe(
        'hace 10 días',
      );
    });
  });
});
