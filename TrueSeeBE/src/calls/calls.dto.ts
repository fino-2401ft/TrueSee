import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CallParticipantDto {
  @ApiProperty()
  id!: string;

  @ApiPropertyOptional({ nullable: true })
  username!: string | null;

  @ApiPropertyOptional({ nullable: true })
  displayName!: string | null;

  @ApiPropertyOptional({ nullable: true })
  avatarUrl!: string | null;
}

export class CallDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  conversationId!: string;

  @ApiProperty()
  callerId!: string;

  @ApiProperty()
  calleeId!: string;

  @ApiProperty({ enum: ['VOICE', 'VIDEO'] })
  mediaType!: string;

  @ApiProperty({
    enum: [
      'RINGING',
      'CONNECTING',
      'CONNECTED',
      'ENDED',
      'REJECTED',
      'MISSED',
      'FAILED',
    ],
  })
  status!: string;

  @ApiProperty()
  livekitRoomName!: string;

  @ApiPropertyOptional({ nullable: true })
  startedAt!: string | null;

  @ApiPropertyOptional({ nullable: true })
  endedAt!: string | null;

  @ApiProperty()
  createdAt!: string;

  @ApiPropertyOptional({ type: CallParticipantDto })
  caller?: CallParticipantDto;

  @ApiPropertyOptional({ type: CallParticipantDto })
  callee?: CallParticipantDto;
}

export class CallTokenDto {
  @ApiProperty()
  call!: CallDto;

  @ApiProperty()
  token!: string;

  @ApiProperty()
  livekitUrl!: string;
}

export class CallPageDto {
  @ApiProperty({ type: [CallDto] })
  items!: CallDto[];

  @ApiPropertyOptional({ nullable: true })
  nextCursor!: string | null;
}
