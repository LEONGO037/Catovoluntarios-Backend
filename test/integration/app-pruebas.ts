/**
 * Levanta la aplicación NestJS REAL (AppModule completo) contra el PostgreSQL
 * desechable de pg-local.ts, con la misma configuración global que main.ts.
 *
 * Aislamiento:
 *  - Las variables DATABASE_* apuntan al servidor local de pruebas (process.env
 *    tiene prioridad sobre el .env, así que nunca se toca Supabase).
 *  - StorageService se reemplaza por un almacén en memoria: no se sube nada a
 *    Cloudflare R2 ni se escriben archivos en ./uploads.
 *  - InformesPsicologicosStorage (que escribe en ./uploads-private) también se
 *    reemplaza por memoria: la prueba no deja archivos en el repositorio.
 *  - RESEND_API_KEY vacío: los correos solo se simulan en consola.
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { IT_DB, IT_PORT } from './pg-local';

Object.assign(process.env, {
  NODE_ENV: 'test',
  DATABASE_HOST: 'localhost',
  DATABASE_PORT: String(IT_PORT),
  DATABASE_USER: 'postgres',
  DATABASE_PASSWORD: 'postgres',
  DATABASE_NAME: IT_DB,
  DATABASE_SSL: 'false',
  DATABASE_SYNCHRONIZE: 'false',
  JWT_SECRET: 'jwt-solo-para-pruebas-de-integracion',
  RESEND_API_KEY: '',
  R2_ACCOUNT_ID: '',
  R2_ACCESS_KEY_ID: '',
  R2_SECRET_ACCESS_KEY: '',
  R2_ENDPOINT: '',
});

/** Almacén en memoria con la misma interfaz pública que StorageService. */
export class AlmacenEnMemoria {
  readonly archivos = new Map<string, Buffer>();

  isConfigured(): boolean {
    return true;
  }

  async uploadFile(
    file: Express.Multer.File,
    folder = 'documentos',
    privado = false,
  ) {
    const key = `${privado ? 'privado' : 'publico'}/${folder}/${this.archivos.size + 1}-${file.originalname}`;
    this.archivos.set(key, file.buffer);
    return Promise.resolve({
      url: `memoria://${key}`,
      key,
      nombreArchivo: file.originalname,
      tamanioBytes: file.size,
      mimeType: file.mimetype,
    });
  }

  async leerDocumento(referencia: string): Promise<Buffer> {
    const key = referencia.replace(/^memoria:\/\//, '');
    return Promise.resolve(
      this.archivos.get(key) ?? Buffer.from('%PDF-1.4 vacio'),
    );
  }

  async eliminarDocumento(referencia: string): Promise<void> {
    this.archivos.delete(referencia.replace(/^memoria:\/\//, ''));
    return Promise.resolve();
  }

  async deleteFile(referencia: string): Promise<boolean> {
    return Promise.resolve(
      this.archivos.delete(referencia.replace(/^memoria:\/\//, '')),
    );
  }
}

/** Sustituto en memoria de InformesPsicologicosStorage (misma interfaz pública). */
export class InformesEnMemoria {
  readonly archivos = new Map<string, Buffer>();

  async guardar(
    postulacionId: number,
    extension: string,
    contenido: Buffer,
  ): Promise<string> {
    const referencia = `memoria:psicologia/${postulacionId}/${this.archivos.size + 1}.${extension}`;
    this.archivos.set(referencia, contenido);
    return Promise.resolve(referencia);
  }

  async leer(
    referencia: string,
  ): Promise<{ contenido: Buffer; referencia: string }> {
    const contenido = this.archivos.get(referencia);
    if (!contenido)
      throw new Error(`Informe ${referencia} no existe en memoria`);
    return Promise.resolve({ contenido, referencia });
  }

  async eliminar(referencia: string): Promise<void> {
    this.archivos.delete(referencia);
    return Promise.resolve();
  }
}

export async function crearApp(): Promise<{
  app: INestApplication<App>;
  almacen: AlmacenEnMemoria;
  informes: InformesEnMemoria;
}> {
  // Import diferido: AppModule debe leer process.env DESPUÉS de fijar las variables de arriba.
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { AppModule } =
    require('../../src/app.module') as typeof import('../../src/app.module');
  const { StorageService } =
    require('../../src/modules/storage/storage.service') as typeof import('../../src/modules/storage/storage.service');
  const { InformesPsicologicosStorage } =
    require('../../src/modules/entrevistas/almacenamiento/informes-psicologicos.storage') as typeof import('../../src/modules/entrevistas/almacenamiento/informes-psicologicos.storage');
  const { AllExceptionsFilter } =
    require('../../src/common/filters/http-exception.filter') as typeof import('../../src/common/filters/http-exception.filter');
  /* eslint-enable @typescript-eslint/no-require-imports */

  const almacen = new AlmacenEnMemoria();
  const informes = new InformesEnMemoria();
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(StorageService)
    .useValue(almacen)
    .overrideProvider(InformesPsicologicosStorage)
    .useValue(informes)
    .compile();

  const app = modulo.createNestApplication<INestApplication<App>>({
    logger: ['error'],
  });
  app.setGlobalPrefix('api');
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  await app.init();
  return { app, almacen, informes };
}

/** Cliente HTTP con token opcional. */
export function cliente(app: INestApplication<App>, token?: string) {
  const conToken = (r: request.Test) =>
    token ? r.set('Authorization', `Bearer ${token}`) : r;
  const server = app.getHttpServer();
  return {
    get: (url: string) => conToken(request(server).get(`/api${url}`)),
    post: (url: string) => conToken(request(server).post(`/api${url}`)),
    put: (url: string) => conToken(request(server).put(`/api${url}`)),
    patch: (url: string) => conToken(request(server).patch(`/api${url}`)),
    delete: (url: string) => conToken(request(server).delete(`/api${url}`)),
  };
}

export async function login(
  app: INestApplication<App>,
  email: string,
  password: string,
): Promise<string> {
  const r = await request(app.getHttpServer())
    .post('/api/auth/login')
    .send({ email, password });
  if (r.status !== 200 && r.status !== 201)
    throw new Error(
      `Login fallido para ${email}: ${r.status} ${JSON.stringify(r.body)}`,
    );
  return (r.body as { accessToken: string }).accessToken;
}
