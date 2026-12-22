import { IsIn, IsInt, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import type { Scenario } from '@dock/contracts';

export class PipelineEventDto {
  @IsOptional()
  @IsString()
  eventId?: string;

  @IsString()
  userId!: string;

  @IsInt()
  videoId!: number;

  @IsIn(['view', 'like', 'dislike'])
  type!: 'view' | 'like' | 'dislike';

  @IsOptional()
  @IsNumber()
  @Min(0)
  watchMs?: number;

  @IsOptional()
  @IsString()
  occurredAt?: string;
}

export class SimulateDto {
  @IsIn(['normal', 'duplicate', 'invalid', 'failure', 'late'])
  scenario!: Scenario;
}

export class RecalculateDto {
  @IsOptional()
  @IsInt()
  ruleVersionId?: number;
}
