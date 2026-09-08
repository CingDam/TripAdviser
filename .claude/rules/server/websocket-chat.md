# WebSocket 채팅 규칙 (NestJS + MongoDB)

## 아키텍처

채팅방 메타(생성·멤버)는 MySQL(TypeORM), 채팅 메시지는 MongoDB(Mongoose)로 분리한다.

```
실시간 통신    NestJS + Socket.IO (WebSocket)
채팅방 메타    MySQL — tb_chat_room, tb_chat_room_member (기존 유지)
채팅 기록      MongoDB Atlas — chat_messages 컬렉션
브로커         Redis pub/sub (@socket.io/redis-adapter — RedisIoAdapter)
```

## 모듈 구조

```
src/chat/
├── chat.module.ts
├── chat.gateway.ts       WebSocket 이벤트 수신·발신
├── chat.service.ts       메시지 저장·조회 비즈니스 로직
└── schemas/
    └── message.schema.ts  Mongoose 스키마
```

## Redis 어댑터

`main.ts`에서 `RedisIoAdapter`를 `listen` 전에 연결한다. 브로커가 없으면
A인스턴스에 붙은 사용자와 B인스턴스에 붙은 사용자가 같은 방에서 서로의
메시지를 받지 못한다 (인스턴스 1대인 현재는 동작 차이 없음 — 스케일아웃 대비).

pub/sub은 **전용 연결이 필요하다** — 구독 모드에 들어간 연결은 일반 명령을
받지 못하므로 `RedisModule`의 공용 클라이언트를 재사용할 수 없다.
`duplicate()`로 설정만 물려받아 2개를 새로 만든다.

```typescript
// X — 공용 클라이언트를 그대로 쓰면 다른 Redis 명령이 막힌다
createAdapter(redisClient, redisClient);

// O — duplicate()로 pub/sub 전용 연결을 만든다
const pubClient = base.duplicate();
const subClient = base.duplicate();
```

종료 시에는 **Socket.IO 서버를 먼저 닫고 pub/sub을 끊는다**(`close()`에서
`super.close()` 후 `quit()`). 순서가 반대면 어댑터가 이미 닫힌 연결에
명령을 보내 `Connection is closed`가 난다. 종료 경로의 `quit()` 예외는
무해하므로 삼킨다 — 던지면 정상 종료가 실패로 보인다.

## Mongoose 스키마 규칙

- 메시지 도큐먼트는 `roomNum`(MySQL FK), `userNum`, `content`, `createdAt`을 포함한다
- `_id`는 MongoDB ObjectId 그대로 사용 (별도 PK 불필요)
- 시간순 조회를 위해 `createdAt`에 인덱스를 건다

```typescript
@Schema({ timestamps: true })
export class Message {
  @Prop({ required: true })
  roomNum: number; // MySQL tb_chat_room의 FK

  @Prop({ required: true })
  userNum: number;

  @Prop({ required: true })
  content: string;
}
```

## Gateway 규칙

- Gateway는 이벤트 수신·발신만 담당한다. 로직은 Service에 위임한다
- 클라이언트는 `roomNum` 기준으로 room에 join한다
- JWT 검증은 `@UseGuards` 또는 `handleConnection`에서 처리한다

```typescript
// X — Gateway에 직접 로직
@SubscribeMessage('sendMessage')
async handleMessage(@MessageBody() data: unknown) {
  await this.messageRepo.save({ ...data }); // DB 직접 접근 금지
}

// O — Service에 위임
@SubscribeMessage('sendMessage')
async handleMessage(@MessageBody() dto: SendMessageDto) {
  const message = await this.chatService.saveMessage(dto);
  this.server.to(`room:${dto.roomNum}`).emit('newMessage', message);
}
```

## 이벤트 네이밍 규칙

| 방향 | 이벤트명 | 설명 |
|---|---|---|
| 클라이언트 → 서버 | `joinRoom` | 채팅방 입장 |
| 클라이언트 → 서버 | `leaveRoom` | 채팅방 퇴장 |
| 클라이언트 → 서버 | `sendMessage` | 메시지 전송 |
| 서버 → 클라이언트 | `newMessage` | 새 메시지 수신 |
| 서버 → 클라이언트 | `messageHistory` | 이전 메시지 목록 |

## 환경변수

```env
MONGODB_URI=mongodb+srv://{user}:{password}@{host}/{dbname}?appName={appName}
```

`ConfigService`를 통해서만 접근한다. `process.env` 직접 접근 금지.

## app.module.ts 연결

```typescript
MongooseModule.forRootAsync({
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({
    uri: config.get<string>('MONGODB_URI'),
  }),
}),
```

## CORS

Socket.IO는 별도 CORS 설정이 필요하다. `main.ts`의 `IoAdapter` 또는 Gateway의 `@WebSocketGateway` 옵션에 명시한다.

```typescript
@WebSocketGateway({ cors: { origin: process.env.CLIENT_URL || '*' } })
```
