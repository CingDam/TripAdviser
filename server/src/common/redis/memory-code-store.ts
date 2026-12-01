import { Injectable } from '@nestjs/common';
import { CodeStore } from './code-store';

interface Entry {
  value: string;
  expiresAt: number;
}

// 테스트 전용 — 운영·로컬 실행에서는 쓰지 않는다.
// Redis를 띄우지 않고 서비스 로직만 검증하기 위한 구현이며,
// 만료는 Redis와 동일하게 "읽는 시점에 지났으면 없는 것"으로 취급한다
@Injectable()
export class MemoryCodeStore extends CodeStore {
  private readonly store = new Map<string, Entry>();

  set<T>(key: string, value: T, ttlMs: number): Promise<void> {
    this.store.set(key, {
      value: JSON.stringify(value),
      expiresAt: Date.now() + ttlMs,
    });
    return Promise.resolve();
  }

  get<T>(key: string): Promise<T | null> {
    const entry = this.store.get(key);
    if (!entry) return Promise.resolve(null);
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return Promise.resolve(null);
    }
    return Promise.resolve(JSON.parse(entry.value) as T);
  }

  update<T>(key: string, value: T): Promise<void> {
    const entry = this.store.get(key);
    if (entry !== undefined && Date.now() <= entry.expiresAt) {
      entry.value = JSON.stringify(value);
      return Promise.resolve();
    }
    // 실제 SET ... KEEPTTL은 키가 없으면 TTL 없이 새로 만든다.
    // 조용히 무시하면 인메모리와 Redis 동작이 갈려 테스트가 거짓 통과한다 —
    // update 전에 get으로 존재를 확인하는 현재 흐름이 깨지면 드러나야 한다
    this.store.set(key, {
      value: JSON.stringify(value),
      expiresAt: Number.POSITIVE_INFINITY,
    });
    return Promise.resolve();
  }

  delete(key: string): Promise<void> {
    this.store.delete(key);
    return Promise.resolve();
  }

  async take<T>(key: string): Promise<T | null> {
    const value = await this.get<T>(key);
    this.store.delete(key);
    return value;
  }
}
