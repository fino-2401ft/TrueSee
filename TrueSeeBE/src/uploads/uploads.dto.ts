import { ApiProperty } from '@nestjs/swagger';

export class SignatureRequestDto {
  @ApiProperty({ enum: ['avatar', 'post_media'] })
  purpose: 'avatar' | 'post_media';
}

export class SignatureResponseDto {
  @ApiProperty()
  cloudName: string;

  @ApiProperty({ description: 'Public API key only — not the secret' })
  apiKey: string;

  @ApiProperty()
  timestamp: number;

  @ApiProperty()
  signature: string;

  @ApiProperty({ description: 'e.g. truesee/avatars/{userId}' })
  folder: string;

  @ApiProperty()
  publicId: string;

  @ApiProperty({ format: 'uri' })
  uploadUrl: string;
}
