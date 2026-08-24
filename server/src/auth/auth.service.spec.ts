import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthService, SocialProfile } from './auth.service';
import { User } from '../user/entities/user.entity';
import { SocialLogin } from './entities/social-login.entity';
import { MailService } from './mail.service';

const EMAIL = 'user@test.com';
const USER_NUM = 1;
const CODE_TTL_MS = 5 * 60 * 1000;

const mockRepo = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  findOneBy: jest.fn(),
  create: jest.fn((data: unknown) => data),
  save: jest.fn((data: unknown) => data),
  delete: jest.fn(),
});

const mockJwt = () => ({
  sign: jest.fn(() => 'signed.jwt.token'),
});

const mockMail = () => ({
  sendVerificationCode: jest.fn(),
});

const socialProfile = (over: Partial<SocialProfile> = {}): SocialProfile => ({
  provider: 'google',
  providerId: 'google-123',
  email: EMAIL,
  name: '홍길동',
  profileImg: null,
  ...over,
});

describe('AuthService', () => {
  let service: AuthService;
  let userRepo: ReturnType<typeof mockRepo>;
  let socialRepo: ReturnType<typeof mockRepo>;
  let mail: ReturnType<typeof mockMail>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: getRepositoryToken(User), useFactory: mockRepo },
        { provide: getRepositoryToken(SocialLogin), useFactory: mockRepo },
        { provide: JwtService, useFactory: mockJwt },
        { provide: MailService, useFactory: mockMail },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    userRepo = module.get(getRepositoryToken(User));
    socialRepo = module.get(getRepositoryToken(SocialLogin));
    mail = module.get(MailService);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  // 인증코드는 서비스 내부 Map에 저장돼 외부에서 읽을 수 없다.
  // mailService로 전달된 코드를 가로채 실제 발급된 값을 얻는다
  const issueCode = async (email = EMAIL): Promise<string> => {
    userRepo.findOneBy.mockResolvedValue(null);
    await service.sendVerification(email);
    const calls = mail.sendVerificationCode.mock.calls as [string, string][];
    return calls[0][1];
  };

  // ── 이메일 인증 ───────────────────────────────────────────────────────────

  describe('sendVerification', () => {
    it('이미 가입된 이메일이면 ConflictException을 던지고 메일을 보내지 않는다', async () => {
      userRepo.findOneBy.mockResolvedValue({ userNum: USER_NUM });

      await expect(service.sendVerification(EMAIL)).rejects.toThrow(
        ConflictException,
      );
      // 외부 메일 API 비용이 발생하므로 사전 차단이 중요하다
      expect(mail.sendVerificationCode).not.toHaveBeenCalled();
    });

    it('6자리 숫자 코드를 발급해 메일로 보낸다', async () => {
      const code = await issueCode();

      expect(code).toMatch(/^\d{6}$/);
      expect(mail.sendVerificationCode).toHaveBeenCalledWith(EMAIL, code);
    });
  });

  describe('verifyCode', () => {
    it('코드를 요청한 적 없으면 BadRequestException을 던진다', () => {
      expect(() => service.verifyCode(EMAIL, '123456')).toThrow(
        BadRequestException,
      );
    });

    it('코드가 틀리면 BadRequestException을 던진다', async () => {
      const code = await issueCode();
      const wrong = code === '000000' ? '111111' : '000000';

      expect(() => service.verifyCode(EMAIL, wrong)).toThrow(
        BadRequestException,
      );
    });

    it('올바른 코드면 통과한다', async () => {
      const code = await issueCode();

      expect(() => service.verifyCode(EMAIL, code)).not.toThrow();
    });

    it('만료된 코드는 거부한다', async () => {
      const code = await issueCode();

      // 발급 후 TTL을 넘긴 시점으로 이동 — 시간 의존 로직은 가짜 타이머로 검증한다
      jest.useFakeTimers();
      jest.setSystemTime(Date.now() + CODE_TTL_MS + 1000);

      expect(() => service.verifyCode(EMAIL, code)).toThrow(
        BadRequestException,
      );
    });

    it('만료된 코드는 폐기돼 재사용할 수 없다', async () => {
      const code = await issueCode();
      jest.useFakeTimers();
      jest.setSystemTime(Date.now() + CODE_TTL_MS + 1000);

      expect(() => service.verifyCode(EMAIL, code)).toThrow();
      // 만료 시 엔트리를 지우므로 시간을 되돌려도 '요청한 적 없음'이 된다
      jest.setSystemTime(Date.now() - CODE_TTL_MS - 2000);
      expect(() => service.verifyCode(EMAIL, code)).toThrow(
        BadRequestException,
      );
    });
  });

  // ── 회원가입 ──────────────────────────────────────────────────────────────

  describe('register', () => {
    const dto = { name: '홍길동', email: EMAIL, pw: 'password123' };

    it('이메일 인증을 거치지 않으면 가입할 수 없다', async () => {
      await expect(service.register(dto)).rejects.toThrow(BadRequestException);
      expect(userRepo.save).not.toHaveBeenCalled();
    });

    it('코드를 발급만 받고 검증하지 않으면 가입할 수 없다', async () => {
      await issueCode();
      // verifyCode를 호출하지 않은 상태 — verified 플래그가 서지 않는다

      await expect(service.register(dto)).rejects.toThrow(BadRequestException);
      expect(userRepo.save).not.toHaveBeenCalled();
    });

    it('닉네임이 중복되면 ConflictException을 던진다', async () => {
      const code = await issueCode();
      service.verifyCode(EMAIL, code);
      userRepo.findOneBy
        .mockResolvedValueOnce(null) // 이메일 중복 없음
        .mockResolvedValueOnce({ userNum: 2 }); // 닉네임 중복

      await expect(service.register(dto)).rejects.toThrow(ConflictException);
      expect(userRepo.save).not.toHaveBeenCalled();
    });

    it('비밀번호를 평문이 아닌 해시로 저장한다', async () => {
      const code = await issueCode();
      service.verifyCode(EMAIL, code);
      userRepo.findOneBy.mockResolvedValue(null);

      await service.register(dto);

      const created = userRepo.create.mock.calls[0][0] as { pw: string };
      expect(created.pw).not.toBe(dto.pw);
      // bcrypt 해시로 검증 가능해야 한다
      await expect(bcrypt.compare(dto.pw, created.pw)).resolves.toBe(true);
    });

    it('가입 후 인증 항목을 폐기해 같은 코드로 재가입할 수 없다', async () => {
      const code = await issueCode();
      service.verifyCode(EMAIL, code);
      userRepo.findOneBy.mockResolvedValue(null);
      await service.register(dto);

      // 두 번째 가입 시도 — 인증 항목이 지워져 실패해야 한다
      await expect(service.register(dto)).rejects.toThrow(BadRequestException);
    });
  });

  // ── 로그인 ────────────────────────────────────────────────────────────────

  describe('login', () => {
    const dto = { email: EMAIL, pw: 'password123' };

    it('존재하지 않는 이메일이면 UnauthorizedException을 던진다', async () => {
      userRepo.findOneBy.mockResolvedValue(null);

      await expect(service.login(dto)).rejects.toThrow(UnauthorizedException);
    });

    it('가입 여부를 메시지로 구분할 수 없다', async () => {
      // 계정 열거(user enumeration) 방지 — 없는 계정과 틀린 비밀번호가 같은 메시지여야 한다
      userRepo.findOneBy.mockResolvedValue(null);
      const notFound = await service.login(dto).catch((e: Error) => e.message);

      userRepo.findOneBy.mockResolvedValue({
        userNum: USER_NUM,
        pw: await bcrypt.hash('other-password', 10),
      });
      const wrongPw = await service.login(dto).catch((e: Error) => e.message);

      expect(notFound).toBe(wrongPw);
    });

    it('소셜 전용 계정(pw=null)은 일반 로그인할 수 없다', async () => {
      userRepo.findOneBy.mockResolvedValue({ userNum: USER_NUM, pw: null });

      await expect(service.login(dto)).rejects.toThrow(UnauthorizedException);
    });

    it('비밀번호가 틀리면 토큰을 발급하지 않는다', async () => {
      userRepo.findOneBy.mockResolvedValue({
        userNum: USER_NUM,
        pw: await bcrypt.hash('correct-password', 10),
      });

      await expect(service.login(dto)).rejects.toThrow(UnauthorizedException);
    });

    it('비밀번호가 맞으면 토큰을 발급한다', async () => {
      userRepo.findOneBy.mockResolvedValue({
        userNum: USER_NUM,
        email: EMAIL,
        pw: await bcrypt.hash(dto.pw, 10),
      });

      await expect(service.login(dto)).resolves.toEqual({
        accessToken: 'signed.jwt.token',
      });
    });

    // 정지 계정 — 비밀번호가 맞아도 토큰이 나가면 안 된다
    it('정지된 계정은 비밀번호가 맞아도 토큰을 발급하지 않는다', async () => {
      userRepo.findOneBy.mockResolvedValue({
        userNum: USER_NUM,
        email: EMAIL,
        pw: await bcrypt.hash(dto.pw, 10),
        suspendedUntil: new Date(Date.now() + 86_400_000),
      });

      await expect(service.login(dto)).rejects.toThrow(ForbiddenException);
    });

    it('정지가 만료된 계정은 다시 로그인할 수 있다', async () => {
      userRepo.findOneBy.mockResolvedValue({
        userNum: USER_NUM,
        email: EMAIL,
        pw: await bcrypt.hash(dto.pw, 10),
        // 어제 만료 — 별도 해제 작업 없이 자동으로 풀려야 한다
        suspendedUntil: new Date(Date.now() - 86_400_000),
      });

      await expect(service.login(dto)).resolves.toEqual({
        accessToken: 'signed.jwt.token',
      });
    });
  });

  // ── 소셜 로그인 ───────────────────────────────────────────────────────────

  describe('socialLogin', () => {
    // 정지 검사가 sign()에 있어 소셜 경로에서도 동일하게 막혀야 한다
    it('정지된 계정은 소셜 로그인도 차단한다', async () => {
      socialRepo.findOne.mockResolvedValue({
        user: {
          userNum: USER_NUM,
          suspendedUntil: new Date(Date.now() + 86_400_000),
        },
      });

      await expect(
        service.socialLogin({
          provider: 'google',
          providerId: 'gid',
          email: EMAIL,
          name: '홍길동',
          profileImg: null,
        } as SocialProfile),
      ).rejects.toThrow(ForbiddenException);
    });

    it('이미 연동된 소셜 계정이면 새 계정을 만들지 않는다', async () => {
      socialRepo.findOne.mockResolvedValue({
        user: { userNum: USER_NUM },
      });

      await service.socialLogin(socialProfile());

      expect(userRepo.save).not.toHaveBeenCalled();
      expect(socialRepo.save).not.toHaveBeenCalled();
    });

    it('같은 이메일 계정이 있으면 새로 만들지 않고 연동만 추가한다', async () => {
      socialRepo.findOne.mockResolvedValue(null);
      userRepo.findOneBy.mockResolvedValue({ userNum: USER_NUM, email: EMAIL });

      await service.socialLogin(socialProfile());

      // 계정 중복 생성 방지 — 이메일이 같으면 기존 계정에 붙인다
      expect(userRepo.save).not.toHaveBeenCalled();
      expect(socialRepo.save).toHaveBeenCalled();
    });

    it('신규 사용자는 pw=null로 생성한다', async () => {
      socialRepo.findOne.mockResolvedValue(null);
      userRepo.findOneBy.mockResolvedValue(null);

      await service.socialLogin(socialProfile());

      const created = userRepo.create.mock.calls[0][0] as {
        pw: unknown;
        isVerified: boolean;
      };
      expect(created.pw).toBeNull();
      expect(created.isVerified).toBe(true);
    });

    it('이메일이 없는 프로필도 가입시킨다', async () => {
      socialRepo.findOne.mockResolvedValue(null);
      userRepo.findOneBy.mockResolvedValue(null);

      await service.socialLogin(socialProfile({ email: null }));

      const created = userRepo.create.mock.calls[0][0] as { email: unknown };
      expect(created.email).toBeNull();
    });

    it('닉네임이 중복되면 숫자 접미사를 붙인다', async () => {
      socialRepo.findOne.mockResolvedValue(null);
      userRepo.findOneBy
        .mockResolvedValueOnce(null) // 이메일 조회 — 신규
        .mockResolvedValueOnce({ userNum: 2 }) // '홍길동' 사용 중
        .mockResolvedValueOnce(null); // '홍길동2' 사용 가능

      await service.socialLogin(socialProfile());

      const created = userRepo.create.mock.calls[0][0] as { name: string };
      expect(created.name).toBe('홍길동2');
    });

    it('닉네임이 15자를 넘지 않도록 자른다', async () => {
      socialRepo.findOne.mockResolvedValue(null);
      userRepo.findOneBy.mockResolvedValue(null);

      await service.socialLogin(
        socialProfile({ name: '가나다라마바사아자차카타파하거너' }),
      );

      const created = userRepo.create.mock.calls[0][0] as { name: string };
      // tb_user.name은 VARCHAR(15) — 초과하면 저장 시점에 터진다
      expect(created.name.length).toBeLessThanOrEqual(15);
    });

    it('이름이 비어있으면 기본 닉네임을 쓴다', async () => {
      socialRepo.findOne.mockResolvedValue(null);
      userRepo.findOneBy.mockResolvedValue(null);

      await service.socialLogin(socialProfile({ name: '' }));

      const created = userRepo.create.mock.calls[0][0] as { name: string };
      expect(created.name).toBe('여행자');
    });
  });

  // ── 소셜 연동 코드 ────────────────────────────────────────────────────────

  describe('generateLinkCode / isValidLinkCode', () => {
    it('발급한 코드는 유효하다', () => {
      const code = service.generateLinkCode(USER_NUM);

      expect(service.isValidLinkCode(code)).toBe(true);
    });

    it('발급하지 않은 코드는 무효하다', () => {
      expect(service.isValidLinkCode('아무코드')).toBe(false);
    });

    it('추측 불가능한 랜덤 코드를 발급한다', () => {
      const a = service.generateLinkCode(USER_NUM);
      const b = service.generateLinkCode(USER_NUM);

      // randomBytes(16) → hex 32자. 예측 가능하면 타인 계정에 소셜을 붙일 수 있다
      expect(a).toMatch(/^[0-9a-f]{32}$/);
      expect(a).not.toBe(b);
    });

    it('만료된 코드는 무효하다', () => {
      const code = service.generateLinkCode(USER_NUM);

      jest.useFakeTimers();
      jest.setSystemTime(Date.now() + CODE_TTL_MS + 1000);

      expect(service.isValidLinkCode(code)).toBe(false);
    });
  });

  describe('linkSocial', () => {
    it('유효하지 않은 코드면 BadRequestException을 던진다', async () => {
      await expect(
        service.linkSocial('없는코드', socialProfile()),
      ).rejects.toThrow(BadRequestException);
      expect(socialRepo.save).not.toHaveBeenCalled();
    });

    it('코드는 1회용이라 재사용할 수 없다', async () => {
      const code = service.generateLinkCode(USER_NUM);
      socialRepo.findOne.mockResolvedValue(null);
      userRepo.findOneBy.mockResolvedValue({ userNum: USER_NUM });

      await service.linkSocial(code, socialProfile());

      // 재사용이 되면 코드를 탈취당했을 때 반복 연동이 가능해진다
      await expect(service.linkSocial(code, socialProfile())).rejects.toThrow(
        BadRequestException,
      );
    });

    it('다른 계정에 이미 연동된 소셜 ID는 거부한다', async () => {
      const code = service.generateLinkCode(USER_NUM);
      socialRepo.findOne.mockResolvedValue({ socialNum: 1 });

      await expect(service.linkSocial(code, socialProfile())).rejects.toThrow(
        ConflictException,
      );
      expect(socialRepo.save).not.toHaveBeenCalled();
    });

    it('같은 provider가 이미 연동돼 있으면 거부한다', async () => {
      const code = service.generateLinkCode(USER_NUM);
      socialRepo.findOne
        .mockResolvedValueOnce(null) // 다른 계정 연동 없음
        .mockResolvedValueOnce({ socialNum: 1 }); // 이 계정에 이미 google 연동

      await expect(service.linkSocial(code, socialProfile())).rejects.toThrow(
        ConflictException,
      );
    });

    it('만료된 코드는 거부한다', async () => {
      const code = service.generateLinkCode(USER_NUM);

      jest.useFakeTimers();
      jest.setSystemTime(Date.now() + CODE_TTL_MS + 1000);

      await expect(service.linkSocial(code, socialProfile())).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('unlinkSocial', () => {
    it('비밀번호가 없고 소셜이 1개뿐이면 해제할 수 없다', async () => {
      userRepo.findOneBy.mockResolvedValue({ userNum: USER_NUM, pw: null });
      socialRepo.find.mockResolvedValue([{ provider: 'google' }]);

      // 해제하면 로그인 수단이 사라져 계정에 영영 접근할 수 없게 된다
      await expect(service.unlinkSocial(USER_NUM, 'google')).rejects.toThrow(
        BadRequestException,
      );
      expect(socialRepo.delete).not.toHaveBeenCalled();
    });

    it('비밀번호가 있으면 마지막 소셜도 해제할 수 있다', async () => {
      userRepo.findOneBy.mockResolvedValue({
        userNum: USER_NUM,
        pw: 'hashed',
      });
      socialRepo.find.mockResolvedValue([{ provider: 'google' }]);

      await service.unlinkSocial(USER_NUM, 'google');

      expect(socialRepo.delete).toHaveBeenCalled();
    });

    it('소셜이 2개면 비밀번호가 없어도 해제할 수 있다', async () => {
      userRepo.findOneBy.mockResolvedValue({ userNum: USER_NUM, pw: null });
      socialRepo.find.mockResolvedValue([
        { provider: 'google' },
        { provider: 'kakao' },
      ]);

      await service.unlinkSocial(USER_NUM, 'google');

      expect(socialRepo.delete).toHaveBeenCalled();
    });
  });
});
