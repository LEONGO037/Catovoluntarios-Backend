import { PASSWORD_POLICY_REGEX } from './password-policy';

describe('PASSWORD_POLICY_REGEX', () => {
  it.each([
    'Definitiva#2026',
    'Abcdefgh1234!',
    'xY9_xY9_xY9_',
    'Contraseña-Larga-9',
  ])('acepta %s', (pw) => {
    expect(PASSWORD_POLICY_REGEX.test(pw)).toBe(true);
  });

  it.each([
    ['menos de 12 caracteres', 'Abc1!xyz'],
    ['sin mayúscula', 'definitiva#2026'],
    ['sin minúscula', 'DEFINITIVA#2026'],
    ['sin número', 'Definitiva#Larga'],
    ['sin carácter especial', 'Definitiva2026'],
    ['vacía', ''],
  ])('rechaza una contraseña %s', (_motivo, pw) => {
    expect(PASSWORD_POLICY_REGEX.test(pw)).toBe(false);
  });

  it('exactamente 12 caracteres es el mínimo aceptado', () => {
    expect(PASSWORD_POLICY_REGEX.test('Abcdefgh12!x')).toBe(true);
    expect(PASSWORD_POLICY_REGEX.test('Abcdefg12!x')).toBe(false);
  });
});
