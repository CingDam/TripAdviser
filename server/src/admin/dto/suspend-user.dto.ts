import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

// 정지 기간 상한 — 3650일(약 10년)이면 사실상 영구 정지다.
// 별도 '영구' 플래그를 두지 않아 판정 로직이 suspendedUntil 하나로 유지된다
const MAX_SUSPEND_DAYS = 3650;

export class SuspendUserDto {
  // 정지 일수. 0이면 정지 해제
  @IsInt()
  @Min(0)
  @Max(MAX_SUSPEND_DAYS)
  days!: number;

  // 감사 로그(tb_admin_log.reason)에 기록된다
  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;
}
