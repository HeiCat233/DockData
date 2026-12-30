import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { DatabaseModule } from './shared/database.module';
import { AuthGuard } from './shared/auth.guard';
import { AuthModule } from './modules/auth/auth.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { GovernanceModule } from './modules/governance/governance.module';
import { PipelineModule } from './modules/pipeline/pipeline.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { ReconciliationModule } from './modules/reconciliation/reconciliation.module';
import { ReportingModule } from './modules/reporting/reporting.module';
import { OpsModule } from './modules/ops/ops.module';

import { CreatorController } from './douyin';

@Module({
  controllers: [CreatorController],
  imports: [
    DatabaseModule,
    AuthModule,
    CatalogModule,
    GovernanceModule,
    PipelineModule,
    AnalyticsModule,
    ReconciliationModule,
    ReportingModule,
    OpsModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}
