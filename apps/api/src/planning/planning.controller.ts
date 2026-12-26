import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe as Int,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { MethodDto, TitleDto, UpdateTaskDto } from './dto';
import { PlanningService } from './planning.service';

@ApiTags('planning')
@Controller()
export class PlanningController {
  constructor(private readonly planning: PlanningService) {}

  @Get('weeks/current') current() {
    return this.planning.currentWeek();
  }
  @Get('weeks/:startDate') week(@Param('startDate') s: string) {
    return this.planning.getWeek(s);
  }
  @Post('weeks/:startDate/tasks') addTask(@Param('startDate') s: string, @Body() b: TitleDto) {
    return this.planning.addTask(s, b.title);
  }
  @Post('weeks/:startDate/confirm') confirm(@Param('startDate') s: string) {
    return this.planning.confirm(s);
  }
  @Put('days/:date/method') method(@Param('date') d: string, @Body() b: MethodDto) {
    return this.planning.setMethod(d, b.method);
  }
  @Patch('tasks/:id') update(@Param('id', Int) id: number, @Body() b: UpdateTaskDto) {
    return this.planning.updateTask(id, b);
  }
  @Delete('tasks/:id') @HttpCode(204) remove(@Param('id', Int) id: number) {
    return this.planning.deleteTask(id);
  }
  @Put('tasks/:id/completion') tick(@Param('id', Int) id: number) {
    return this.planning.completeTask(id);
  }
  @Delete('tasks/:id/completion') untick(@Param('id', Int) id: number) {
    return this.planning.uncompleteTask(id);
  }
  @Post('weeks/:startDate/challenges') addChallenge(
    @Param('startDate') s: string,
    @Body() b: TitleDto,
  ) {
    return this.planning.addChallenge(s, b.title);
  }
  @Delete('challenges/:id') @HttpCode(204) removeChallenge(@Param('id', Int) id: number) {
    return this.planning.deleteChallenge(id);
  }
  @Post('challenges/:id/stop') stopChallenge(@Param('id', Int) id: number) {
    return this.planning.stopChallenge(id);
  }
  @Put('challenge-entries/:id/completion') tickEntry(@Param('id', Int) id: number) {
    return this.planning.setEntry(id, true);
  }
  @Delete('challenge-entries/:id/completion') untickEntry(@Param('id', Int) id: number) {
    return this.planning.setEntry(id, false);
  }
}
