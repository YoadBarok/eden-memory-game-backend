import { Body, Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { FinishGameDto } from './dto/finish-game.dto';
import { StartGameDto } from './dto/start-game.dto';
import { GameService } from './game.service';

@Controller('games')
export class GameController {
  constructor(private readonly gameService: GameService) {}

  @Post()
  start(@Body() { boardSize }: StartGameDto) {
    return this.gameService.start(boardSize);
  }

  @Post(':id/finish')
  finish(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() { attempts }: FinishGameDto,
  ) {
    return this.gameService.finish(id, attempts);
  }
}
