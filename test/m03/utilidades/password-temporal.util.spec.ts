import { PASSWORD_POLICY_REGEX } from '../../../src/common/validators/password-policy';
import { generarPasswordTemporal } from '../../../src/modules/entrevistas/utils/password-temporal.util';

describe('generarPasswordTemporal (unitarias)', () => {
  it('cumple la política de contraseñas en cada generación', () => {
    for (let i = 0; i < 200; i++) {
      expect(generarPasswordTemporal()).toMatch(PASSWORD_POLICY_REGEX);
    }
  });

  it('no repite claves', () => {
    const claves = new Set(
      Array.from({ length: 200 }, () => generarPasswordTemporal()),
    );
    expect(claves.size).toBe(200);
  });

  it('no usa caracteres ambiguos (0, O, 1, l, I)', () => {
    for (let i = 0; i < 100; i++) {
      expect(generarPasswordTemporal()).not.toMatch(/[0O1lI]/);
    }
  });
});
