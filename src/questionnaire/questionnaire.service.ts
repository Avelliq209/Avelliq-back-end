import { Injectable } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import type { SubmitQuestionnaireDto } from './dto/submit-questionnaire.dto';

@Injectable()
export class QuestionnaireService {
  constructor(private readonly prisma: PrismaService) {}

  async submit(userId: string, answers: SubmitQuestionnaireDto): Promise<void> {
    await this.prisma.clientQuestionnaire.upsert({
      where: { userId },
      create: { userId, ...answers },
      update: answers,
    });
  }
}
