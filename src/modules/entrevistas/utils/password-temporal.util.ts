import { randomInt } from 'crypto';
import { PASSWORD_POLICY_REGEX } from '../../../common/validators/password-policy';

// Sin caracteres ambiguos (0/O, 1/l/I) para que la clave se pueda copiar del correo sin errores.
const MAYUSCULAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const MINUSCULAS = 'abcdefghijkmnpqrstuvwxyz';
const DIGITOS = '23456789';
const ESPECIALES = '!@#$%*?-_';
const TODOS = MAYUSCULAS + MINUSCULAS + DIGITOS + ESPECIALES;
const LONGITUD = 12;

function elegir(alfabeto: string): string {
  return alfabeto[randomInt(alfabeto.length)];
}

/**
 * Contraseña temporal aleatoria (crypto) que cumple PASSWORD_POLICY_REGEX:
 * 12 caracteres con al menos una mayúscula, una minúscula, un dígito y un especial.
 */
export function generarPasswordTemporal(): string {
  const caracteres = [
    elegir(MAYUSCULAS),
    elegir(MINUSCULAS),
    elegir(DIGITOS),
    elegir(ESPECIALES),
  ];
  while (caracteres.length < LONGITUD) caracteres.push(elegir(TODOS));
  // Fisher-Yates con randomInt para no dejar los obligatorios al inicio.
  for (let i = caracteres.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [caracteres[i], caracteres[j]] = [caracteres[j], caracteres[i]];
  }
  const password = caracteres.join('');
  if (!PASSWORD_POLICY_REGEX.test(password)) {
    // No debería ocurrir: los cuatro tipos están garantizados.
    return generarPasswordTemporal();
  }
  return password;
}
