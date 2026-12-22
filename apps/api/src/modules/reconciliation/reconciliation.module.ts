import { Controller, Get, Injectable, Module, NotFoundException, Param, Post } from '@nestjs/common';
import type { ReconciliationSummary } from '@dock/contracts';
import { DatabaseService } from '../../shared/database.service';
import { GovernanceModule, GovernanceService } from '../governance/governance.module';
import { computeReconciliation } from '../../shared/reconciliation';
import { Roles } from '../../shared/roles.decorator';

@Injectable()
export class ReconciliationService {
  constructor(
    private readonly db: DatabaseService,
    private readonly governance: GovernanceService,
  ) {}

  private lastRunAt(): string | null {
    const row = this.db.get<{ created_at: string }>(
      'SELECT created_at FROM reconciliation_runs ORDER BY id DESC LIMIT 1',
    );
    return row?.created_at ?? null;
  }

  summary(): ReconciliationSummary {
    const active = this.governance.activeRule();
    return { ...computeReconciliation(this.db.db, active.id), lastRunAt: this.lastRunAt() };
  }

  run(): ReconciliationSummary {
    const active = this.governance.activeRule();
    const summary = computeReconciliation(this.db.db, active.id);
    const now = new Date().toISOString();
    this.db.run(
      'INSERT INTO reconciliation_runs (status, summary_json, created_at) VALUES (?, ?, ?)',
      [summary.status, JSON.stringify(summary), now],
    );
    return { ...summary, lastRunAt: now };
  }

  getRun(id: number): ReconciliationSummary & { id: number; createdAt: string } {
    const row = this.db.get<{ id: number; summary_json: string; created_at: string }>(
      'SELECT id, summary_json, created_at FROM reconciliation_runs WHERE id = ?',
      [id],
    );
    if (!row) throw new NotFoundException('对账记录不存在');
    return { ...(JSON.parse(row.summary_json) as ReconciliationSummary), lastRunAt: row.created_at, id: row.id, createdAt: row.created_at };
  }
}

@Controller('reconciliation')
export class ReconciliationController {
  constructor(private readonly reconciliation: ReconciliationService) {}

  @Get('summary')
  summary(): ReconciliationSummary {
    return this.reconciliation.summary();
  }

  @Post('runs')
  @Roles('analyst')
  run(): ReconciliationSummary {
    return this.reconciliation.run();
  }

  @Get('runs/:id')
  getRun(@Param('id') id: string) {
    return this.reconciliation.getRun(Number(id));
  }
}

@Module({
  imports: [GovernanceModule],
  controllers: [ReconciliationController],
  providers: [ReconciliationService],
  exports: [ReconciliationService],
})
export class ReconciliationModule {}
