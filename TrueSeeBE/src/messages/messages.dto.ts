import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ChatUserPublicDto } from '../conversations/conversations.dto.js';

export class MessageMediaDto {
  @ApiPropertyOptional()
  id?: string;

  @ApiProperty()
  cloudinaryPublicId!: string;

  @ApiProperty()
  secureUrl!: string;

  @ApiProperty({ enum: ['image', 'video'] })
  resourceType!: string;

  @ApiPropertyOptional({ nullable: true })
  durationSeconds?: number | null;

  @ApiPropertyOptional({ nullable: true })
  width?: number | null;

  @ApiPropertyOptional({ nullable: true })
  height?: number | null;
}

export class MessageReadSummaryDto {
  @ApiProperty()
  readCount!: number;

  @ApiProperty()
  eligibleMemberCount!: number;

  @ApiProperty({ type: [ChatUserPublicDto] })
  readers!: ChatUserPublicDto[];
}

export class MessageDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  conversationId!: string;

  @ApiProperty()
  senderId!: string;

  @ApiProperty()
  clientMessageId!: string;

  @ApiProperty({ enum: ['TEXT', 'IMAGE', 'VIDEO'] })
  kind!: string;

  @ApiPropertyOptional({ nullable: true })
  body!: string | null;

  @ApiProperty({ type: [MessageMediaDto] })
  media!: MessageMediaDto[];

  @ApiProperty()
  createdAt!: string;

  @ApiPropertyOptional()
  delivery?: { deliveredCount: number; deliveredToMe: boolean };

  @ApiPropertyOptional({ type: MessageReadSummaryDto })
  read?: MessageReadSummaryDto;

  @ApiPropertyOptional({ type: ChatUserPublicDto })
  sender?: ChatUserPublicDto;
}

export class MessagePageDto {
  @ApiProperty({ type: [MessageDto] })
  items!: MessageDto[];

  @ApiPropertyOptional({ nullable: true })
  nextCursor!: string | null;
}
