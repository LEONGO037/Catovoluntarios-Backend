/**
 * Doble de @nestjs/typeorm solo para las pruebas de M03.
 *
 * @nestjs/typeorm 12 se publica como ESM puro ("type": "module") y el Jest del
 * proyecto lo carga como CommonJS, así que no puede importarse en las pruebas.
 * El equipo usa el mismo recurso en test/mocks/typeorm.mock.ts (que no se toca),
 * pero ese mock no expone InjectDataSource, que M03 necesita. Las pruebas de M03
 * crean los servicios a mano con sus dobles, así que aquí basta con decoradores
 * que inyecten por token.
 */
import { Inject } from '@nestjs/common';

type Entidad = string | { name?: string };

export const getRepositoryToken = (entidad: Entidad): string =>
  typeof entidad === 'string' ? `${entidad}Repository` : `${entidad.name ?? 'Entidad'}Repository`;

export const getDataSourceToken = (): string => 'DataSource';

export const InjectRepository = (entidad: Entidad) => Inject(getRepositoryToken(entidad));

export const InjectDataSource = () => Inject(getDataSourceToken());

export class TypeOrmModule {
  static forFeature(entidades: Entidad[] = []) {
    return {
      module: class TypeOrmFeatureModuleM03 {},
      providers: entidades.map((e) => ({ provide: getRepositoryToken(e), useValue: {} })),
      exports: entidades.map((e) => getRepositoryToken(e)),
    };
  }
}
