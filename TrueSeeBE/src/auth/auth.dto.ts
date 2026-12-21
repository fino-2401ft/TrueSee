import { ApiProperty } from '@nestjs/swagger';

export class RegisterRequestDto {
  @ApiProperty({ format: 'email', maxLength: 254 })
  email: string;

  @ApiProperty({
    minLength: 8,
    maxLength: 128,
    description: 'At least one letter (A-Z, a-z) and one digit (0-9)',
  })
  password: string;
}

export class LoginRequestDto {
  @ApiProperty({ minLength: 1, maxLength: 254 })
  email: string;

  @ApiProperty({ minLength: 1, maxLength: 128 })
  password: string;
}

export class RefreshRequestDto {
  @ApiProperty({ minLength: 1, maxLength: 128 })
  refreshToken: string;
}

export class UserDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'email', description: 'Normalized (lowercase)' })
  email: string;

  @ApiProperty({ nullable: true, required: false })
  username: string | null;

  @ApiProperty({ nullable: true, required: false })
  displayName: string | null;

  @ApiProperty({ nullable: true, required: false })
  avatarUrl: string | null;

  @ApiProperty({ nullable: true, required: false })
  coverUrl: string | null;

  @ApiProperty({ nullable: true, required: false })
  bio: string | null;

  @ApiProperty({ nullable: true, required: false })
  category: string | null;

  @ApiProperty({ nullable: true, required: false })
  location: string | null;

  @ApiProperty({ nullable: true, required: false })
  website: string | null;

  @ApiProperty({ nullable: true, required: false })
  work: string | null;

  @ApiProperty()
  isVerified: boolean;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;
}

export class TokenPairDto {
  @ApiProperty()
  accessToken: string;

  @ApiProperty({ format: 'date-time' })
  accessTokenExpiresAt: string;

  @ApiProperty()
  refreshToken: string;

  @ApiProperty({ format: 'date-time' })
  refreshTokenExpiresAt: string;
}

export class WebTokensDto {
  @ApiProperty()
  accessToken: string;

  @ApiProperty({ format: 'date-time' })
  accessTokenExpiresAt: string;
}

export class WebAuthResponseDto {
  @ApiProperty({ type: UserDto })
  user: UserDto;

  @ApiProperty({
    type: WebTokensDto,
    description: 'The refresh token is only in the HttpOnly cookie',
  })
  tokens: WebTokensDto;
}

export class AuthResponseDto {
  @ApiProperty({ type: UserDto })
  user: UserDto;

  @ApiProperty({ type: TokenPairDto })
  tokens: TokenPairDto;
}
