import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';

import type { AuthenticatedUser } from '../common/auth/authenticated-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { SearchDto, type SearchResultsDto } from './dto/search.dto';
import { SearchService } from './search.service';

@Controller('search')
export class SearchController {
  constructor(private readonly searches: SearchService) {}

  /** A POST because people search by name, and names must stay out of URLs and request logs. */
  @Roles('CLIENT', 'PROFESSIONAL')
  @Post()
  @HttpCode(HttpStatus.OK)
  search(
    @CurrentUser() user: AuthenticatedUser,
    @Body() { query }: SearchDto,
  ): Promise<SearchResultsDto> {
    return user.role === 'CLIENT'
      ? this.searches.searchAsClient(user.id, query)
      : this.searches.searchAsProfessional(user.id, query);
  }
}
