import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import type { PipelineEventInput, Trace } from '@dock/contracts';
import { PipelineService } from './pipeline.service';
import { PipelineEventDto, RecalculateDto, SimulateDto } from './pipeline.dto';
import { Roles } from '../../shared/roles.decorator';

@Controller()
export class PipelineController {
  constructor(private readonly pipeline: PipelineService) {}

  @Post('pipeline/events')
  @Roles('analyst')
  ingest(@Body() body: PipelineEventDto): Trace {
    return this.pipeline.processEvent(body as PipelineEventInput);
  }

  @Post('pipeline/simulate')
  @Roles('analyst')
  simulate(@Body() body: SimulateDto): Trace {
    return this.pipeline.simulate(body.scenario);
  }

  @Get('pipeline/traces')
  traces(
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.pipeline.getTraces({ status, page, pageSize });
  }

  @Get('pipeline/traces/:traceId')
  trace(@Param('traceId') traceId: string): Trace {
    return this.pipeline.getTrace(traceId);
  }

  @Post('pipeline/traces/:traceId/replay')
  @Roles('analyst')
  replay(@Param('traceId') traceId: string): Trace {
    return this.pipeline.replay(traceId);
  }

  @Post('pipeline/recalculate')
  @Roles('analyst')
  recalculate(@Body() body: RecalculateDto) {
    return this.pipeline.recalculate(body.ruleVersionId);
  }

  @Get('jobs/:id')
  job(@Param('id') id: string) {
    return this.pipeline.getJob(id);
  }
}
