import { IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateScoreDto {
  @IsUUID()
  gameId!: string;

  /** Fully checked (length, characters, rude words) in ScoreService. */
  @IsString()
  @MaxLength(100)
  name!: string;
}
