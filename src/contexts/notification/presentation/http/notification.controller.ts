import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { SignedIn } from '../../../../shared/presentation/decorators/signed-in.decorator';
import { CurrentUser } from '../../../../shared/presentation/decorators/current-user.decorator';
import { RequirePermissions } from '../../../../shared/presentation/decorators/require-permissions.decorator';
import { Permission } from '../../../../shared/constants/enums';
import { createUuidParamPipe } from '../../../../shared/presentation/pipes/uuid-param.pipe';
import { GetNotificationsQuery } from '../../application/queries/get-notifications.query';
import { MarkNotificationReadCommand } from '../../application/commands/mark-notification-read.command';
import { MarkAllNotificationsReadCommand } from '../../application/commands/mark-all-notifications-read.command';
import { CreateNotificationCommand } from '../../application/commands/create-notification.command';
import { CreateNotificationDto } from '../../application/dtos/create-notification.dto';
import { ListNotificationsDto } from '../../application/dtos/list-notifications.dto';
import { NotificationResponseDto } from '../../application/responses/notification.response.dto';

import { toI18nString } from '../../../../shared/utils';

@ApiTags('Notifications')
@Controller('notifications')
export class NotificationController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  @SignedIn()
  @ApiOperation({ summary: 'Get all notifications for the current user' })
  @ApiResponse({ type: [NotificationResponseDto], status: 200 })
  async getNotifications(
    @CurrentUser() userId: string,
    @Query() queryDto: ListNotificationsDto,
  ): Promise<NotificationResponseDto[]> {
    return this.queryBus.execute<
      GetNotificationsQuery,
      NotificationResponseDto[]
    >(new GetNotificationsQuery(userId, queryDto.page, queryDto.limit));
  }

  @Patch(':id/read')
  @SignedIn()
  @ApiOperation({ summary: 'Mark a single notification as read' })
  @ApiParam({ name: 'id', description: 'Notification UUID' })
  @ApiResponse({ status: 200, description: 'Notification marked as read.' })
  @ApiResponse({ status: 400, description: 'The id is not a UUID.' })
  async markAsRead(
    @Param('id', createUuidParamPipe('id')) id: string,
    @CurrentUser() userId: string,
  ): Promise<void> {
    await this.commandBus.execute<MarkNotificationReadCommand, void>(
      new MarkNotificationReadCommand(id, userId),
    );
  }

  @Patch('read-all')
  @SignedIn()
  @ApiOperation({ summary: 'Mark all notifications as read' })
  @ApiResponse({
    status: 200,
    description: 'All notifications marked as read.',
  })
  async markAllAsRead(@CurrentUser() userId: string): Promise<void> {
    await this.commandBus.execute<MarkAllNotificationsReadCommand, void>(
      new MarkAllNotificationsReadCommand(userId),
    );
  }

  @Post('debug')
  @RequirePermissions(Permission.NOTIFICATION_SEND)
  @ApiOperation({
    summary: '[DEBUG] Create a test notification for the current user',
  })
  @ApiResponse({ status: 201, description: 'Notification created.' })
  async createDebugNotification(
    @Body() dto: CreateNotificationDto,
    @CurrentUser() userId: string,
  ): Promise<void> {
    await this.commandBus.execute<CreateNotificationCommand, void>(
      new CreateNotificationCommand(
        userId,
        toI18nString(dto.title),
        toI18nString(dto.description),
      ),
    );
  }
}
