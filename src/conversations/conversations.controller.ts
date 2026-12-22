import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  type MessageEvent,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Sse,
} from '@nestjs/common';
import type { Observable } from 'rxjs';

import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { ConversationEventsService } from './conversation-events.service';
import { ConversationsService } from './conversations.service';
import type {
  ConversationDto,
  MessageDto,
  MessagePageDto,
} from './dto/conversation.dto';
import { ListMessagesQueryDto } from './dto/list-messages-query.dto';
import { SendMessageDto } from './dto/send-message.dto';

@Roles('CLIENT', 'PROFESSIONAL')
@Controller('conversations')
export class ConversationsController {
  constructor(
    private readonly conversations: ConversationsService,
    private readonly events: ConversationEventsService,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser): Promise<ConversationDto[]> {
    return this.conversations.list(user);
  }

  @Sse('events')
  streamEvents(
    @CurrentUser() user: AuthenticatedUser,
  ): Observable<MessageEvent> {
    return this.events.stream(user.id);
  }

  @Get(':contactId/messages')
  listMessages(
    @CurrentUser() user: AuthenticatedUser,
    @Param('contactId', new ParseUUIDPipe()) contactId: string,
    @Query() { before }: ListMessagesQueryDto,
  ): Promise<MessagePageDto> {
    return this.conversations.listMessages(user.id, contactId, before);
  }

  @Post(':contactId/messages')
  sendMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('contactId', new ParseUUIDPipe()) contactId: string,
    @Body() dto: SendMessageDto,
  ): Promise<MessageDto> {
    return this.conversations.sendMessage(user, contactId, dto);
  }

  @Post(':contactId/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  markRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('contactId', new ParseUUIDPipe()) contactId: string,
  ): Promise<void> {
    return this.conversations.markRead(user, contactId);
  }

  @Put(':contactId/archive')
  @HttpCode(HttpStatus.NO_CONTENT)
  archive(
    @CurrentUser() user: AuthenticatedUser,
    @Param('contactId', new ParseUUIDPipe()) contactId: string,
  ): Promise<void> {
    return this.conversations.setArchived(user.id, contactId, true);
  }

  @Delete(':contactId/archive')
  @HttpCode(HttpStatus.NO_CONTENT)
  unarchive(
    @CurrentUser() user: AuthenticatedUser,
    @Param('contactId', new ParseUUIDPipe()) contactId: string,
  ): Promise<void> {
    return this.conversations.setArchived(user.id, contactId, false);
  }
}
