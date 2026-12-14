import {
  compararGestion,
  nivelPorHoras,
  rangoGestiones,
} from './base-madre.util';

describe('base-madre.util', () => {
  it.each([
    [0, 'JUNIOR'],
    [39.99, 'JUNIOR'],
    [40, 'PRO'],
    [59.5, 'PRO'],
    [60, 'SUPER_PRO'],
    [250, 'SUPER_PRO'],
  ])(
    'nivelPorHoras(%s) = %s (mismos umbrales que el trigger)',
    (horas, nivel) => {
      expect(nivelPorHoras(horas)).toBe(nivel);
    },
  );

  it('compararGestion ordena por año y luego por periodo, no como texto', () => {
    expect(
      ['2/2026', '1/2027', '2/2025', '1/2026'].sort(compararGestion),
    ).toEqual(['2/2025', '1/2026', '2/2026', '1/2027']);
  });

  it('rangoGestiones da el periodo de la primera a la última gestión', () => {
    expect(rangoGestiones(['1/2026', '2/2025', '2/2026'])).toBe(
      '2/2025 a 2/2026',
    );
  });

  it('rangoGestiones con una sola gestión (o repetida) la devuelve sola', () => {
    expect(rangoGestiones(['2/2026', '2/2026'])).toBe('2/2026');
  });

  it('rangoGestiones sin gestiones devuelve null (no inventa una)', () => {
    expect(rangoGestiones([])).toBeNull();
    expect(rangoGestiones([null, undefined, ''])).toBeNull();
  });
});
