import { randomUUID } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { v2 as cloudinary } from 'cloudinary';
import { AppError } from '../common/app-error.js';
import { ErrorCode } from '../common/error-codes.js';
import { AppConfigService } from '../config/config.module.js';
import type { SignatureResponseDto } from './uploads.dto.js';

@Injectable()
export class UploadsService {
  constructor(private readonly config: AppConfigService) {}

  createAvatarSignature(userId: string): SignatureResponseDto {
    return this.createSignatureForFolder(`truesee/avatars/${userId}`);
  }

  createPostMediaSignature(
    userId: string,
    kind: 'image' | 'video' = 'image',
  ): SignatureResponseDto {
    return this.createSignatureForFolder(
      `truesee/posts/${userId}/${kind}`,
      kind,
    );
  }

  createChatMediaSignature(
    userId: string,
    kind: 'image' | 'video',
  ): SignatureResponseDto {
    return this.createSignatureForFolder(
      `truesee/chat/${userId}/${kind}`,
      kind,
    );
  }

  private createSignatureForFolder(
    folder: string,
    resource: 'image' | 'video' = 'image',
  ): SignatureResponseDto {
    const cloudName = this.config.get('CLOUDINARY_CLOUD_NAME');
    const apiKey = this.config.get('CLOUDINARY_API_KEY');
    const apiSecret = this.config.get('CLOUDINARY_API_SECRET');
    if (!cloudName || !apiKey || !apiSecret) {
      throw new AppError(
        ErrorCode.UPLOAD_CONFIG_MISSING,
        HttpStatus.SERVICE_UNAVAILABLE,
        'Avatar upload is not configured on this server',
      );
    }

    const publicId = `${folder}/${randomUUID()}`;
    const timestamp = Math.floor(Date.now() / 1000);

    // Sign only public_id + timestamp so the delivery path stays under folder/{uuid}.
    const signature = cloudinary.utils.api_sign_request(
      { public_id: publicId, timestamp },
      apiSecret,
    );

    return {
      cloudName,
      apiKey,
      timestamp,
      signature,
      folder,
      publicId,
      uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/${resource}/upload`,
    };
  }
}
