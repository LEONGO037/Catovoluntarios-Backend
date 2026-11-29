import { EstadoCitaEntrevista } from '../../../src/modules/entrevistas/enums/entrevistas.enums';
import { esTransicionValida } from '../../../src/modules/entrevistas/utils/transiciones-cita.util';

const { PROGRAMADA, ASISTIO, NO_ASISTIO, REPROGRAMADA } = EstadoCitaEntrevista;

describe('Transiciones de estado de cita (unitarias)', () => {
  it('los estados de cita son exactamente los del documento', () => {
    expect(Object.values(EstadoCitaEntrevista)).toEqual(['PROGRAMADA', 'ASISTIO', 'NO_ASISTIO', 'REPROGRAMADA']);
  });

  it.each([
    [PROGRAMADA, ASISTIO],
    [PROGRAMADA, NO_ASISTIO],
    [PROGRAMADA, REPROGRAMADA],
    [ASISTIO, NO_ASISTIO],
    [NO_ASISTIO, ASISTIO],
    [NO_ASISTIO, REPROGRAMADA],
  ])('permite pasar de %s a %s sin ficha', (origen, destino) => {
    expect(esTransicionValida(origen, destino, false)).toBe(true);
  });

  it.each([
    [PROGRAMADA, PROGRAMADA],
    [ASISTIO, REPROGRAMADA],
    [ASISTIO, PROGRAMADA],
    [NO_ASISTIO, PROGRAMADA],
    [REPROGRAMADA, ASISTIO],
    [REPROGRAMADA, NO_ASISTIO],
    [REPROGRAMADA, PROGRAMADA],
  ])('rechaza pasar de %s a %s', (origen, destino) => {
    expect(esTransicionValida(origen, destino, false)).toBe(false);
  });

  it('con la ficha registrada ningún cambio es válido', () => {
    for (const origen of Object.values(EstadoCitaEntrevista)) {
      for (const destino of Object.values(EstadoCitaEntrevista)) {
        expect(esTransicionValida(origen, destino, true)).toBe(false);
      }
    }
  });
});
