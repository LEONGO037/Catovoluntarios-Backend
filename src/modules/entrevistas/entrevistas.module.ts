import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotificacionesModule } from '../notificaciones/notificaciones.module';
import { UsersModule } from '../users/users.module';
import { InformesPsicologicosStorage } from './almacenamiento/informes-psicologicos.storage';
import { DiasPsicologiaService } from './dias-psicologia.service';
import { CitaPsicologiaEntity } from './entities/cita-psicologia.entity';
import { DiaPsicologiaEntity } from './entities/dia-psicologia.entity';
import { EntrevistaEntity } from './entities/entrevista.entity';
import { EvaluacionPsicologicaEntity } from './entities/evaluacion-psicologica.entity';
import { EntrevistasController } from './entrevistas.controller';
import { EntrevistasService } from './entrevistas.service';
import { LecturasM03Service } from './lecturas/lecturas-m03.service';
import { NotificadorCitasService } from './notificaciones/notificador-citas.service';
import { PsicologiaController } from './psicologia.controller';
import { PsicologiaService } from './psicologia.service';

/**
 * M03 — Entrevistas (P-07 agenda, P-08 ficha) y Evaluación Psicológica (P-09:
 * días psicológicos, informe Word/PDF, dictamen y alta del Catovoluntario).
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      EntrevistaEntity,
      EvaluacionPsicologicaEntity,
      DiaPsicologiaEntity,
      CitaPsicologiaEntity,
    ]),
    UsersModule,
    NotificacionesModule,
  ],
  controllers: [EntrevistasController, PsicologiaController],
  providers: [
    EntrevistasService,
    PsicologiaService,
    DiasPsicologiaService,
    NotificadorCitasService,
    LecturasM03Service,
    InformesPsicologicosStorage,
  ],
  exports: [EntrevistasService, PsicologiaService],
})
export class EntrevistasModule {}
