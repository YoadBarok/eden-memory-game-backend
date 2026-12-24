import { IsIn } from 'class-validator';
import { BOARD_SIZES, BoardSize } from '../game.rules';

export class StartGameDto {
  @IsIn(BOARD_SIZES)
  boardSize!: BoardSize;
}
