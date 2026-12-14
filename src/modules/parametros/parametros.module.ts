import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ParametroSistemaEntity } from './entities/parametro-sistema.entity';
import { ParametrosService } from './parametros.service';

@Module({
  imports: [TypeOrmModule.forFeature([ParametroSistemaEntity])],
  providers: [ParametrosService],
  exports: [ParametrosService],
})
export class ParametrosModule {}
