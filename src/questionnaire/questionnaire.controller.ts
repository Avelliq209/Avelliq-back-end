import { Body, Controller, HttpCode, HttpStatus, Put } from '@nestjs/common';

import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { SubmitQuestionnaireDto } from './dto/submit-questionnaire.dto';
import { QuestionnaireService } from './questionnaire.service';

/** The answers a client gives before their dashboard opens. */
@Roles('CLIENT')
@Controller('client/questionnaire')
export class QuestionnaireController {
  constructor(private readonly questionnaire: QuestionnaireService) {}

  @Put()
  @HttpCode(HttpStatus.NO_CONTENT)
  submit(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SubmitQuestionnaireDto,
  ): Promise<void> {
    return this.questionnaire.submit(user.id, dto);
  }
}
