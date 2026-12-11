import { CierreSemestralController } from './cierre-semestral.controller';
import { CertificadosOficialesService } from './certificados-oficiales.service';
import { SolicitudCertificadoEntity } from './entities/solicitud-certificado.entity';
import { GestionesModule } from '../gestiones/gestiones.module';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SemaforosController } from './semaforos.controller';
import { SemaforosService } from './semaforos.service';
import { ReporteSemaforoEntity } from './entities/reporte-semaforo.entity';
import { PremioHistoricoEntity } from './entities/premio-historico.entity';
import { PostulacionPremioEntity } from './entities/postulacion-premio.entity';
import { EvaluacionProyectoEntity } from './entities/evaluacion-proyecto.entity';
import { CertificadoFundacionEntity } from './entities/certificado-fundacion.entity';
import { UserEntity } from '../users/entities/user.entity';
import { AsignacionUbicacionEntity } from '../ubicacion/entities/asignacion-ubicacion.entity';
import { ProyectoReceptorEntity } from '../proyectos/entities/proyecto-receptor.entity';
import { StorageModule } from '../storage/storage.module';
import { NotificacionesModule } from '../notificaciones/notificaciones.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SolicitudCertificadoEntity,
      ReporteSemaforoEntity,
      PremioHistoricoEntity,
      PostulacionPremioEntity,
      EvaluacionProyectoEntity,
      CertificadoFundacionEntity,
      UserEntity,
      AsignacionUbicacionEntity,
      ProyectoReceptorEntity,
    ]),
    GestionesModule,
    StorageModule,
    NotificacionesModule,
  ],
  controllers: [SemaforosController, CierreSemestralController],
  providers: [SemaforosService, CertificadosOficialesService],
  exports: [SemaforosService],
})
export class SemaforosModule {}
