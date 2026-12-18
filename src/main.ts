import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as path from 'path';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Configuración de Prefijo Global
  app.setGlobalPrefix('api');

  // Servir archivos locales de respaldo si no hay R2 en desarrollo
  app.useStaticAssets(path.join(process.cwd(), 'uploads'), {
    prefix: '/uploads/',
  });

  // Configuración de CORS para conectar con el Frontend
  const corsOrigins = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map((origin) => origin.trim())
    : ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:3000'];

  app.enableCors({
    origin: corsOrigins,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  // Evitar 404 en consola cuando el navegador solicita automáticamente /favicon.ico
  app.use(
    '/favicon.ico',
    (_req: unknown, res: { status: (code: number) => { end: () => void } }) => {
      res.status(204).end();
    },
  );

  // Filtro Global de Excepciones
  app.useGlobalFilters(new AllExceptionsFilter());

  // Tubería de Validación Global para DTOs
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  const port = process.env.PORT ?? 3000;
  await app.listen(port);

  logger.log(`🚀 Servidor Backend Catovoluntarios corriendo en: http://localhost:${port}/api`);
  logger.log(`🌐 CORS habilitado para los orígenes: ${corsOrigins.join(', ')}`);
}
bootstrap();
