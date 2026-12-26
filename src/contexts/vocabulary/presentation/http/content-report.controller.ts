import { Body, Controller, Post } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../../../shared/presentation/decorators/current-user.decorator';
import { SignedIn } from '../../../../shared/presentation/decorators/signed-in.decorator';
import { CreateContentReportCommand } from '../../application/commands/content-report.handlers';
import { CreateContentReportDto } from '../../application/dtos/content-report.dto';

@ApiTags('Vocabulary')
@ApiBearerAuth()
@Controller('vocabulary/reports')
export class ContentReportController {
  constructor(private readonly commandBus: CommandBus) {}

  @Post()
  @SignedIn()
  @ApiOperation({ summary: 'Report an error in a vocabulary word' })
  @ApiResponse({ status: 201 })
  async createReport(
    @CurrentUser() userId: string,
    @Body() dto: CreateContentReportDto,
  ): Promise<void> {
    await this.commandBus.execute(
      new CreateContentReportCommand(
        userId,
        dto.wordId,
        dto.reason,
        dto.note ?? null,
      ),
    );
  }
}
