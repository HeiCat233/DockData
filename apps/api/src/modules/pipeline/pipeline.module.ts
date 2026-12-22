import { Module } from '@nestjs/common';
import { DatabaseService } from '../../shared/database.service';
import { GovernanceModule } from '../governance/governance.module';
import { CatalogModule } from '../catalog/catalog.module';
import { PipelineController } from './pipeline.controller';
import { PipelineService } from './pipeline.service';

@Module({
  imports: [GovernanceModule, CatalogModule],
  controllers: [PipelineController],
  providers: [PipelineService],
  exports: [PipelineService],
})
export class PipelineModule {}
