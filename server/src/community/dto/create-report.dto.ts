import { IsOptional, IsString, MaxLength } from 'class-validator';

// 신고 사유 — tb_report.reason이 VARCHAR(200)이라 상한을 맞춘다
export class CreateReportDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;
}
