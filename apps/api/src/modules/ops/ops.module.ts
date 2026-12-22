import { Controller, Get, Injectable, Module, Post } from '@nestjs/common';
import { DatabaseService } from '../../shared/database.service';
import { Roles } from '../../shared/roles.decorator';
import { nowIso } from '../../shared/time';

@Injectable()
export class OpsService {
  constructor(private readonly db: DatabaseService) {}

  health(): { status: string; db: string; time: string } {
    return { status: 'ok', db: 'sqlite', time: nowIso() };
  }

  resetDemo(): { ok: boolean } {
    this.db.resetAndSeed();
    return { ok: true };
  }
}

@Controller()
export class OpsController {
  constructor(private readonly ops: OpsService) {}

  @Get('health')
  health() {
    return this.ops.health();
  }

  @Post('ops/reset-demo')
  @Roles('analyst')
  resetDemo() {
    return this.ops.resetDemo();
  }
}

@Module({
  controllers: [OpsController],
  providers: [OpsService],
})
export class OpsModule {}
