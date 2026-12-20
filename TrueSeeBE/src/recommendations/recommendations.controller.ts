import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import {
  CurrentSession,
  type CurrentSessionInfo,
} from '../common/current-session.decorator.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  RecommendedFeedPageDto,
  RecommendedUsersResponseDto,
} from './recommendations.dto.js';
import {
  mapRecommendationIssues,
  recommendedFeedQuerySchema,
  recommendedUsersQuerySchema,
  type RecommendedFeedQueryInput,
  type RecommendedUsersQueryInput,
} from './recommendations.schemas.js';
import { RecommendationsService } from './recommendations.service.js';

@ApiTags('Recommendations')
@ApiBearerAuth()
@Controller('recommendations')
export class RecommendationsController {
  constructor(private readonly recommendations: RecommendationsService) {}

  @Get('feed')
  @ApiOperation({
    summary: 'Get adaptive hybrid-ranked feed with per-post privacy filtering',
  })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'offset', required: false })
  @ApiOkResponse({ type: RecommendedFeedPageDto })
  feed(
    @CurrentSession() session: CurrentSessionInfo,
    @Query(
      new ZodValidationPipe(
        recommendedFeedQuerySchema,
        mapRecommendationIssues,
      ),
    )
    query: RecommendedFeedQueryInput,
  ): Promise<RecommendedFeedPageDto> {
    return this.recommendations.getRecommendedFeed(session.userId, query);
  }

  @Get('users')
  @ApiOperation({
    summary: 'Get People You May Know recommendations (2-hop mutual + profile)',
  })
  @ApiQuery({ name: 'limit', required: false })
  @ApiOkResponse({ type: RecommendedUsersResponseDto })
  users(
    @CurrentSession() session: CurrentSessionInfo,
    @Query(
      new ZodValidationPipe(
        recommendedUsersQuerySchema,
        mapRecommendationIssues,
      ),
    )
    query: RecommendedUsersQueryInput,
  ): Promise<RecommendedUsersResponseDto> {
    return this.recommendations.getRecommendedUsers(session.userId, query);
  }
}

