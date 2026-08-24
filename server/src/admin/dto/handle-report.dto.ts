import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export const REPORT_ACTIONS = ['delete', 'dismiss'] as const;
export type ReportAction = (typeof REPORT_ACTIONS)[number];

export class HandleReportDto {
  // delete — 신고 대상을 소프트 삭제 / dismiss — 문제없음으로 판단해 신고만 종결
  @IsIn(REPORT_ACTIONS)
  action!: ReportAction;

  // 감사 로그(tb_admin_log.reason)에 그대로 기록된다
  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;
}
