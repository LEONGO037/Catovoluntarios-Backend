import { EstadoCitaEntrevista as E } from '../enums/entrevistas.enums';
import { esTransicionValida } from './transiciones-cita.util';

describe('esTransicionValida (estado de la cita de entrevista)', () => {
  it.each([
    [E.PROGRAMADA, E.ASISTIO],
    [E.PROGRAMADA, E.NO_ASISTIO],
    [E.PROGRAMADA, E.REPROGRAMADA],
    [E.ASISTIO, E.NO_ASISTIO],
    [E.NO_ASISTIO, E.ASISTIO],
    [E.NO_ASISTIO, E.REPROGRAMADA],
  ])('permite %s → %s mientras no haya ficha', (origen, destino) => {
    expect(esTransicionValida(origen, destino, false)).toBe(true);
  });

  it.each([
    [E.ASISTIO, E.PROGRAMADA],
    [E.ASISTIO, E.REPROGRAMADA],
    [E.NO_ASISTIO, E.PROGRAMADA],
    [E.PROGRAMADA, E.PROGRAMADA],
  ])('rechaza %s → %s', (origen, destino) => {
    expect(esTransicionValida(origen, destino, false)).toBe(false);
  });

  it('REPROGRAMADA es un estado final', () => {
    for (const destino of Object.values(E))
      expect(esTransicionValida(E.REPROGRAMADA, destino, false)).toBe(false);
  });

  it('con la ficha registrada ninguna transición es válida', () => {
    for (const origen of Object.values(E))
      for (const destino of Object.values(E))
        expect(esTransicionValida(origen, destino, true)).toBe(false);
  });
});
