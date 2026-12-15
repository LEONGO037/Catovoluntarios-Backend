import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ParametroSistemaEntity } from './entities/parametro-sistema.entity';
import { ParametrosController } from './parametros.controller';
import { ParametrosService } from './parametros.service';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([ParametroSistemaEntity])],
  controllers: [ParametrosController],
  providers: [ParametrosService],
  exports: [ParametrosService],
})
export class ParametrosModule {}
