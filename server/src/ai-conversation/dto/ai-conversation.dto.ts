import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

// 대화 하나에 담는 메시지 상한 — 넘치면 앞쪽(오래된 것)부터 잘라 저장한다(서비스)
export const MAX_MESSAGES = 100;
// 메시지 글자 상한 — AI 답변이 길어도 이 안에 든다. 문서 크기 폭주 방지
export const MAX_MESSAGE_TEXT = 4000;

export class ConversationMessageDto {
  @IsIn(['user', 'ai'])
  role: 'user' | 'ai';

  // 빈 글자는 스키마 required에서 500이 된다 — 여기서 400으로 막는다
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_MESSAGE_TEXT)
  text: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  timestamp?: string;
}

export class CreateConversationDto {
  @IsInt()
  @Min(1)
  planNum: number;

  @IsArray()
  @ArrayMaxSize(MAX_MESSAGES * 2) // 클라이언트가 조금 넘겨도 400 대신 서비스에서 자른다
  @ValidateNested({ each: true })
  @Type(() => ConversationMessageDto)
  messages: ConversationMessageDto[];
}

export class UpdateConversationDto {
  @IsArray()
  @ArrayMaxSize(MAX_MESSAGES * 2)
  @ValidateNested({ each: true })
  @Type(() => ConversationMessageDto)
  messages: ConversationMessageDto[];
}
