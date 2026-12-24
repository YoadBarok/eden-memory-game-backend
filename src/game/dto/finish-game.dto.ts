import { IsInt, Max, Min } from 'class-validator';
import { MAX_ATTEMPTS } from '../game.rules';

export class FinishGameDto {
  @IsInt()
  @Min(1)
  @Max(MAX_ATTEMPTS)
  attempts!: number;
}
