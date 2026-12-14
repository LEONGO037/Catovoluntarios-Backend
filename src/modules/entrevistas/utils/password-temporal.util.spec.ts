import { PASSWORD_POLICY_REGEX } from '../../../common/validators/password-policy';
import { generarPasswordTemporal } from './password-temporal.util';

describe('generarPasswordTemporal', () => {
  const muestras = Array.from({ length: 500 }, () => generarPasswordTemporal());

  it('siempre cumple la política de contraseñas', () => {
    for (const pw of muestras)
      expect(PASSWORD_POLICY_REGEX.test(pw)).toBe(true);
  });

  it('tiene exactamente 12 caracteres', () => {
    for (const pw of muestras) expect(pw).toHaveLength(12);
  });

  it('no usa caracteres ambiguos (0, O, 1, l, I, o)', () => {
    for (const pw of muestras) expect(pw).not.toMatch(/[0O1lIo]/);
  });

  it('solo usa el alfabeto permitido', () => {
    for (const pw of muestras) expect(pw).toMatch(/^[A-Za-z2-9!@#$%*?\-_]+$/);
  });

  it('no se repite (aleatoriedad criptográfica)', () => {
    expect(new Set(muestras).size).toBe(muestras.length);
  });
});
