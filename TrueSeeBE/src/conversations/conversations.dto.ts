import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ChatUserPublicDto {
  @ApiProperty()
  id!: string;

  @ApiPropertyOptional({ nullable: true })
  username!: string | null;

  @ApiPropertyOptional({ nullable: true })
  displayName!: string | null;

  @ApiPropertyOptional({ nullable: true })
  avatarUrl!: string | null;
}

export class MemberProjectionDto {
  @ApiProperty()
  userId!: string;

  @ApiProperty({ enum: ['OWNER', 'ADMIN', 'MEMBER'] })
  role!: string;

  @ApiPropertyOptional({ nullable: true })
  leftAt!: string | null;

  @ApiProperty({ type: ChatUserPublicDto })
  user!: ChatUserPublicDto;
}

export class MessagePreviewDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ enum: ['TEXT', 'IMAGE', 'VIDEO'] })
  kind!: string;

  @ApiPropertyOptional({ nullable: true })
  body!: string | null;

  @ApiProperty()
  senderId!: string;

  @ApiProperty()
  createdAt!: string;
}

export class ConversationSummaryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ enum: ['DIRECT', 'GROUP'] })
  type!: string;

  @ApiPropertyOptional({ nullable: true })
  title!: string | null;

  @ApiProperty()
  updatedAt!: string;

  @ApiProperty()
  unreadCount!: number;

  @ApiPropertyOptional({ type: MessagePreviewDto, nullable: true })
  lastMessage!: MessagePreviewDto | null;

  @ApiProperty({ type: [MemberProjectionDto] })
  members!: MemberProjectionDto[];

  @ApiPropertyOptional()
  createdById?: string;

  @ApiPropertyOptional({ enum: ['OWNER', 'ADMIN', 'MEMBER'] })
  myRole?: string;
}

export class ConversationPageDto {
  @ApiProperty({ type: [ConversationSummaryDto] })
  items!: ConversationSummaryDto[];

  @ApiPropertyOptional({ nullable: true })
  nextCursor!: string | null;
}
