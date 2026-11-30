import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../../../src/common/decorators/roles.decorator';
import { Role } from '../../../src/common/enums/role.enum';
import { PsicologiaController } from '../../../src/modules/entrevistas/psicologia.controller';

/** Se lee la metadata declarada por M03; el guard de roles es de M01 y no se ejecuta aquí. */
describe('Acceso a P-09 — solo Administración Pastoral (unitarias)', () => {
  const reflector = new Reflector();

  it('el controlador de psicología permite el acceso a ADMIN_PASTORAL y CATOLIDER', () => {
    expect(reflector.get(ROLES_KEY, PsicologiaController)).toEqual([Role.ADMIN_PASTORAL, Role.CATOLIDER]);
  });

  it('ningún endpoint de psicología abre el acceso a otros roles', () => {
    const metodos = Object.getOwnPropertyNames(PsicologiaController.prototype).filter((m) => m !== 'constructor');
    expect(metodos.length).toBeGreaterThan(0);
    for (const metodo of metodos) {
      const manejador = PsicologiaController.prototype[metodo as keyof PsicologiaController] as () => unknown;
      const roles = reflector.getAllAndOverride<Role[]>(ROLES_KEY, [manejador, PsicologiaController]);
      expect({ metodo, roles }).toEqual({ metodo, roles: [Role.ADMIN_PASTORAL, Role.CATOLIDER] });
    }
  });
});
