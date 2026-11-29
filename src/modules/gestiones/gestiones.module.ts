import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SemestreEntity } from './entities/semestre.entity';
import { GestionesController } from './gestiones.controller';
import { GestionesService } from './gestiones.service';

@Module({
  imports: [TypeOrmModule.forFeature([SemestreEntity])],
  controllers: [GestionesController],
  providers: [GestionesService],
  exports: [GestionesService],
})
export class GestionesModule {}
