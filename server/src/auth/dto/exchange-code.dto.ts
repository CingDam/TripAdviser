import { IsHexadecimal, Length } from 'class-validator';

// 소셜 로그인 교환 코드 — randomBytes(32).toString('hex') 형식만 받는다
export class ExchangeCodeDto {
  @IsHexadecimal()
  @Length(64, 64)
  code!: string;
}
