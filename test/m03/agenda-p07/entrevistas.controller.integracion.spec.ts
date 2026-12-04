/**
 * Integración (controlador real + ValidationPipe + rutas de Nest, servicio simulado).
 * Se justifica porque ejercita solo código de M03 y del framework: no usa base de
 * datos ni datos de otros módulos. Los guards de M01 se reemplazan por dobles.
 */
import {
  ExecutionContext,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '../../../src/common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../src/common/guards/roles.guard';
import { EntrevistasController } from '../../../src/modules/entrevistas/entrevistas.controller';
import { EntrevistasService } from '../../../src/modules/entrevistas/entrevistas.service';
import { ADMIN } from '../dobles/entrevistas.dobles';

describe('EntrevistasController — validación y rutas (integración)', () => {
  let app: INestApplication;
  const servicio = {
    disponibilidad: jest.fn().mockResolvedValue({ dias: [] }),
    postulantesAsignables: jest.fn().mockResolvedValue([]),
    agendar: jest.fn().mockResolvedValue({ id: 1 }),
    citasDelDia: jest.fn().mockResolvedValue({ citas: [] }),
    listarFichas: jest.fn().mockResolvedValue([]),
    detalle: jest.fn().mockResolvedValue({}),
    cambiarEstado: jest.fn().mockResolvedValue({ id: 1 }),
    proyectosReceptores: jest.fn().mockResolvedValue([]),
    entrevistar: jest.fn().mockResolvedValue({}),
    registrarFicha: jest.fn().mockResolvedValue({}),
    finalizarFicha: jest.fn().mockResolvedValue({}),
  };

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      controllers: [EntrevistasController],
      providers: [{ provide: EntrevistasService, useValue: servicio }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (ctx: ExecutionContext) => {
          ctx.switchToHttp().getRequest().user = ADMIN;
          return true;
        },
      })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = modulo.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => jest.clearAllMocks());

  it('postulantes-asignables no se confunde con la ruta :id y recibe la gestión', async () => {
    await request(app.getHttpServer())
      .get('/api/entrevistas/postulantes-asignables?semestre=2/2026')
      .expect(200);
    expect(servicio.postulantesAsignables).toHaveBeenCalledWith('2/2026');
    expect(servicio.detalle).not.toHaveBeenCalled();
  });

  it('rechaza una gestión con formato inválido', async () => {
    await request(app.getHttpServer())
      .get('/api/entrevistas/postulantes-asignables?semestre=2026')
      .expect(400);
    expect(servicio.postulantesAsignables).not.toHaveBeenCalled();
  });

  it('disponibilidad recibe usuario, semana y gestión', async () => {
    await request(app.getHttpServer())
      .get('/api/entrevistas/disponibilidad?semana=2026-11-23&semestre=2/2026')
      .expect(200);
    expect(servicio.disponibilidad).toHaveBeenCalledWith(
      ADMIN,
      '2026-11-23',
      '2/2026',
    );
  });

  it('agendar recibe fecha, hora y postulante, y pasa la gestión del query', async () => {
    await request(app.getHttpServer())
      .post('/api/entrevistas/agendar?semestre=2/2026')
      .send({ fechaHora: '2026-11-23T16:00:00.000Z', postulacionId: 10 })
      .expect(201);
    expect(servicio.agendar).toHaveBeenCalledWith(
      ADMIN,
      { fechaHora: '2026-11-23T16:00:00.000Z', postulacionId: 10 },
      '2/2026',
    );
  });

  it('agendar ya no acepta elegir entrevistador ni campos desconocidos', async () => {
    await request(app.getHttpServer())
      .post('/api/entrevistas/agendar')
      .send({
        fechaHora: '2026-11-23T16:00:00.000Z',
        postulacionId: 10,
        catoliderId: 2,
      })
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/entrevistas/agendar')
      .send({
        fechaHora: '2026-11-23T16:00:00.000Z',
        postulacionId: 10,
        estado: 'ASISTIO',
      })
      .expect(400);
    expect(servicio.agendar).not.toHaveBeenCalled();
  });

  it('el marcado rápido rechaza el estado antiguo FALTO', async () => {
    await request(app.getHttpServer())
      .patch('/api/entrevistas/1/estado')
      .send({ estado: 'FALTO' })
      .expect(400);
    await request(app.getHttpServer())
      .patch('/api/entrevistas/1/estado')
      .send({ estado: 'NO_ASISTIO' })
      .expect(200);
    expect(servicio.cambiarEstado).toHaveBeenCalledTimes(1);
  });

  it('fichas recibe la búsqueda por nombre y la gestión', async () => {
    await request(app.getHttpServer())
      .get('/api/entrevistas/fichas?semestre=2/2026&buscar=ana')
      .expect(200);
    expect(servicio.listarFichas).toHaveBeenCalledWith(ADMIN, '2/2026', 'ana');
  });

  it('proyectos-receptores no se confunde con la ruta :id', async () => {
    await request(app.getHttpServer())
      .get('/api/entrevistas/proyectos-receptores?semestre=2/2026')
      .expect(200);
    expect(servicio.proyectosReceptores).toHaveBeenCalledWith('2/2026');
    expect(servicio.detalle).not.toHaveBeenCalled();
  });

  it('entrevistar responde 200 con el detalle', async () => {
    await request(app.getHttpServer())
      .post('/api/entrevistas/7/entrevistar')
      .expect(200);
    expect(servicio.entrevistar).toHaveBeenCalledWith(ADMIN, 7);
  });

  it('finalizar exige los campos obligatorios', async () => {
    await request(app.getHttpServer())
      .post('/api/entrevistas/7/finalizar')
      .send({})
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/entrevistas/7/finalizar')
      .send({
        aperturaReligiosaEscala: 8,
        proyectoReceptorSugeridoId: 5,
        dictamen: 'RECOMENDADO',
      })
      .expect(200);
    expect(servicio.finalizarFicha).toHaveBeenCalledTimes(1);
  });

  it('el borrador acepta una ficha incompleta', async () => {
    await request(app.getHttpServer())
      .post('/api/entrevistas/7/ficha')
      .send({ observacionesMotivacion: 'Primeras notas' })
      .expect(201);
    expect(servicio.registrarFicha).toHaveBeenCalledWith(ADMIN, 7, {
      observacionesMotivacion: 'Primeras notas',
    });
  });

  it('las citas del día exigen una fecha válida', async () => {
    await request(app.getHttpServer())
      .get('/api/entrevistas?fecha=23-11-2026')
      .expect(400);
    await request(app.getHttpServer())
      .get('/api/entrevistas?fecha=2026-11-23&semestre=2/2026')
      .expect(200);
    expect(servicio.citasDelDia).toHaveBeenCalledWith(
      ADMIN,
      '2026-11-23',
      '2/2026',
    );
  });
});
