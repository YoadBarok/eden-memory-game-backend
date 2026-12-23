import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AdminTokenGuard } from '../common/admin-token.guard';
import { CreateScoreDto } from './dto/create-score.dto';
import { ScoreService } from './score.service';

@Controller('score')
export class ScoreController {
  constructor(private readonly scoreService: ScoreService) {}

  @Post()
  create(@Body() createScoreDto: CreateScoreDto) {
    return this.scoreService.create(createScoreDto);
  }

  @Get()
  findAll() {
    return this.scoreService.findAll();
  }

  @Get('top-ten')
  findTopTen() {
    return this.scoreService.findTopTen();
  }

  @Get(':boardSize/:value')
  getRank(
    @Param('boardSize', ParseIntPipe) boardSize: number,
    @Param('value', ParseIntPipe) value: number,
  ) {
    return this.scoreService.getRank(boardSize, value);
  }

  /** Moderation: remove a leaderboard entry. Needs the x-admin-token header. */
  @Delete(':id')
  @HttpCode(204)
  @UseGuards(AdminTokenGuard)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.scoreService.remove(id);
  }
}
