import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AdminLog } from './entities/admin-log.entity';

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(AdminLog)
    private readonly logRepo: Repository<AdminLog>,
  ) {}

  // 감사 로그 목록 — 최신순. 관리자 본인 확인용이므로 페이지네이션만 제공한다
  async findLogs(
    page: number,
    limit: number,
  ): Promise<{ data: AdminLog[]; total: number }> {
    const [data, total] = await this.logRepo.findAndCount({
      relations: ['admin'],
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { data, total };
  }
}
