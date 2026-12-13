import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  CurrentSession,
  type CurrentSessionInfo,
} from '../common/current-session.decorator.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { AppError } from '../common/app-error.js';
import { ErrorCode } from '../common/error-codes.js';
import { SignatureResponseDto } from './uploads.dto.js';
import {
  mapSignatureIssues,
  signatureRequestSchema,
  type SignatureRequestInput,
} from './uploads.schemas.js';
import { UploadsService } from './uploads.service.js';

@ApiTags('Uploads')
@ApiBearerAuth()
@Controller('uploads')
export class UploadsController {
  constructor(private readonly uploads: UploadsService) {}

  @Post('signature')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Issue signed Cloudinary upload parameters' })
  @ApiOkResponse({ type: SignatureResponseDto })
  createSignature(
    @CurrentSession() session: CurrentSessionInfo,
    @Body(new ZodValidationPipe(signatureRequestSchema, mapSignatureIssues))
    body: SignatureRequestInput,
  ): SignatureResponseDto {
    if (body.purpose === 'avatar')
      return this.uploads.createAvatarSignature(session.userId);
    if (body.purpose === 'post_media') {
      return this.uploads.createPostMediaSignature(session.userId, 'image');
    }
    if (body.purpose === 'post_video') {
      return this.uploads.createPostMediaSignature(session.userId, 'video');
    }
    if (body.purpose === 'chat_image') {
      return this.uploads.createChatMediaSignature(session.userId, 'image');
    }
    if (body.purpose === 'chat_video') {
      return this.uploads.createChatMediaSignature(session.userId, 'video');
    }
    throw new AppError(
      ErrorCode.UPLOAD_PURPOSE_UNSUPPORTED,
      HttpStatus.BAD_REQUEST,
      'Upload purpose is not supported',
    );
  }
}
