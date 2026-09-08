import { INestApplicationContext } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';
import { Server, ServerOptions } from 'socket.io';
import { REDIS_CLIENT } from './redis.constants';

// Socket.IO를 Redis pub/sub으로 묶는 어댑터.
// 브로커가 없으면 A인스턴스에 붙은 사용자와 B인스턴스에 붙은 사용자가
// 같은 방에서 서로의 메시지를 받지 못한다 (인스턴스 1대인 현재는 차이 없음 — 스케일아웃 대비)
export class RedisIoAdapter extends IoAdapter {
  private adapterConstructor?: ReturnType<typeof createAdapter>;
  private clients: Redis[] = [];

  constructor(private readonly app: INestApplicationContext) {
    super(app);
  }

  // pub/sub은 전용 연결이 필요하다 — 구독 모드에 들어간 연결은 일반 명령을 받지 못해
  // RedisModule의 공용 클라이언트(REDIS_CLIENT)를 재사용할 수 없다. duplicate()로 설정만 물려받는다
  async connect(): Promise<void> {
    const base = this.app.get<Redis>(REDIS_CLIENT);
    const pubClient = base.duplicate();
    const subClient = base.duplicate();

    await Promise.all([pubClient.ping(), subClient.ping()]);

    this.clients = [pubClient, subClient];
    this.adapterConstructor = createAdapter(pubClient, subClient);
  }

  // Nest가 종료 시 호출한다. Socket.IO 서버를 먼저 닫은 뒤 pub/sub 연결을 끊어야 한다 —
  // 순서가 반대면 어댑터가 이미 닫힌 연결에 명령을 보내 "Connection is closed"가 난다
  async close(server: Server): Promise<void> {
    await super.close(server);
    // 이미 끊긴 연결에 quit를 보내면 "Connection is closed"가 난다.
    // 종료 경로라 무해하므로 삼킨다 — 여기서 던지면 정상 종료가 실패로 보인다
    await Promise.all(this.clients.map((c) => c.quit().catch(() => undefined)));
    this.clients = [];
  }

  createIOServer(port: number, options?: ServerOptions): Server {
    const server = super.createIOServer(port, options) as Server;
    if (this.adapterConstructor) server.adapter(this.adapterConstructor);
    return server;
  }
}
