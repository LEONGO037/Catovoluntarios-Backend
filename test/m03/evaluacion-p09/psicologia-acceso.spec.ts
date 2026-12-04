import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../../../src/common/decorators/roles.decorator';
import { Role } from '../../../src/common/enums/role.enum';
import { PsicologiaController } from '../../../src/modules/entrevistas/psicologia.controller';

/**
 * Se lee la metadata declarada por M03; el guard de roles es de M01 y no se ejecuta aquí.
 * P-09 (incluido el archivo del informe) es solo para Administración Pastoral y Catolíderes:
 * VOLUNTARIO y POSTULANTE nunca tienen acceso.
 */
describe('Acceso a P-09 — Administración Pastoral y Catolíderes (unitarias)', () => {
  const reflector = new Reflector();
  const rolesDe = (metodo: keyof PsicologiaController): Role[] =>
    reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      PsicologiaController.prototype[metodo] as () => unknown,
      PsicologiaController,
    ]);

  it('el controlador de psicología permite el acceso a ADMIN_PASTORAL y CATOLIDER', () => {
    expect(reflector.get(ROLES_KEY, PsicologiaController)).toEqual([
      Role.ADMIN_PASTORAL,
      Role.CATOLIDER,
    ]);
  });

  it('ningún endpoint de psicología abre el acceso a VOLUNTARIO, POSTULANTE u otros roles', () => {
    const metodos = Object.getOwnPropertyNames(
      PsicologiaController.prototype,
    ).filter((m) => m !== 'constructor') as (keyof PsicologiaController)[];
    expect(metodos.length).toBeGreaterThan(0);
    for (const metodo of metodos) {
      const roles = rolesDe(metodo);
      expect({
        metodo,
        ok: roles.every(
          (r) => r === Role.ADMIN_PASTORAL || r === Role.CATOLIDER,
        ),
      }).toEqual({
        metodo,
        ok: true,
      });
    }
  });

  it('la descarga del informe psicológico no está abierta a VOLUNTARIO ni POSTULANTE', () => {
    const roles = rolesDe('descargarInforme');
    expect(roles).not.toContain(Role.VOLUNTARIO);
    expect(roles).not.toContain(Role.POSTULANTE);
  });

  it('solo Administración Pastoral define los días psicológicos', () => {
    expect(rolesDe('guardarDia')).toEqual([Role.ADMIN_PASTORAL]);
  });

  it('ambos roles citan postulantes y descargan la lista en PDF', () => {
    expect(rolesDe('citar')).toEqual([Role.ADMIN_PASTORAL, Role.CATOLIDER]);
    expect(rolesDe('listaCitadosPdf')).toEqual([
      Role.ADMIN_PASTORAL,
      Role.CATOLIDER,
    ]);
  });
});
