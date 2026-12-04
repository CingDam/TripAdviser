import { IsOptional, IsString, MaxLength } from 'class-validator';

// 소셜 전용 계정(비밀번호 없음)이 탈퇴할 때 직접 입력해야 하는 글자
export const DELETE_CONFIRM_TEXT = '탈퇴';

// 탈퇴 본인 확인 — 비밀번호가 있는 계정은 password, 소셜 전용 계정은 confirmText
export class DeleteAccountDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  password?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  confirmText?: string;
}
