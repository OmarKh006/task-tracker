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
import { ChallengesService } from './challenges.service';
import { TasksService } from './tasks.service';
import { WeeksService } from './weeks.service';

@ApiTags('planning')
@Controller()
export class PlanningController {
  constructor(
    private readonly weeks: WeeksService,
    private readonly tasks: TasksService,
    private readonly challenges: ChallengesService,
  ) {}

  @Get('weeks/current') current() {
    return this.weeks.currentWeek();
  }
  @Get('weeks/:startDate') week(@Param('startDate') s: string) {
    return this.weeks.getWeek(s);
  }
  @Post('weeks/:startDate/tasks') addTask(@Param('startDate') s: string, @Body() b: TitleDto) {
    return this.tasks.addTask(s, b.title);
  }
  @Post('weeks/:startDate/confirm') @HttpCode(200) confirm(@Param('startDate') s: string) {
    return this.tasks.confirm(s);
  }
  @Put('days/:date/method') method(@Param('date') d: string, @Body() b: MethodDto) {
    return this.tasks.setMethod(d, b.method);
  }
  @Patch('tasks/:id') update(@Param('id', Int) id: number, @Body() b: UpdateTaskDto) {
    return this.tasks.updateTask(id, b);
  }
  @Delete('tasks/:id') @HttpCode(204) remove(@Param('id', Int) id: number) {
    return this.tasks.deleteTask(id);
  }
  @Put('tasks/:id/completion') tick(@Param('id', Int) id: number) {
    return this.tasks.completeTask(id);
  }
  @Delete('tasks/:id/completion') untick(@Param('id', Int) id: number) {
    return this.tasks.uncompleteTask(id);
  }
  @Post('weeks/:startDate/challenges') addChallenge(
    @Param('startDate') s: string,
    @Body() b: TitleDto,
  ) {
    return this.challenges.addChallenge(s, b.title);
  }
  @Delete('challenges/:id') @HttpCode(204) removeChallenge(@Param('id', Int) id: number) {
    return this.challenges.deleteChallenge(id);
  }
  @Post('challenges/:id/stop') @HttpCode(200) stopChallenge(@Param('id', Int) id: number) {
    return this.challenges.stopChallenge(id);
  }
  @Put('challenge-entries/:id/completion') tickEntry(@Param('id', Int) id: number) {
    return this.challenges.setEntry(id, true);
  }
  @Delete('challenge-entries/:id/completion') untickEntry(@Param('id', Int) id: number) {
    return this.challenges.setEntry(id, false);
  }
}
