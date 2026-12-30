import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../../common/errors.js';
import { RateLimiter } from '../../common/rate-limiter.js';
import type { Env } from '../../config/env.js';
import {
  type Me,
  type User,
  UsersRepository,
} from '../users/users.repository.js';
import { CurrentUser, Public } from './auth.decorators.js';
import { CunexClient, type CunexProfile } from '../cunex/cunex.client.js';
import { MOCK_CUNEX_USERS } from '../cunex/mock-cunex.client.js';
import { safeReturnTo } from './return-to.js';
import { SESSION_COOKIE, SessionService } from './session.service.js';

// Remembers returnTo across the round trip through the CUNEX login page.
const RETURN_TO_COOKIE = 'return_to';

// A CUNEX login for a different account than the one in this browser waits here
// until the user confirms it on the web app's /login/switch page.
const PENDING_COOKIE = 'pending_sid';
const PENDING_SECONDS = 10 * 60;

const loginQuery = z.object({
  returnTo: z.string().optional(),
  mockUser: z.string().optional(),
});

const callbackQuery = z.object({
  token: z.string().max(256).optional(),
  returnTo: z.string().optional(),
});

const devLoginBody = z.object({ role: z.enum(['user', 'admin']) });

@Controller()
export class AuthController {
  private readonly appOrigin: string;
  private readonly bootstrapAdmins: Set<string>;
  private readonly devLoginEnabled: boolean;

  constructor(
    private readonly cunex: CunexClient,
    private readonly sessions: SessionService,
    private readonly users: UsersRepository,
    private readonly limiter: RateLimiter,
    config: ConfigService<Env, true>,
  ) {
    this.appOrigin = new URL(config.get('APP_ORIGIN')).origin;
    this.bootstrapAdmins = new Set(config.get('ADMIN_BOOTSTRAP_CUNEX_IDS'));
    // Anyone can become admin through it, so it needs both: a local environment
    // and the fake CUNEX.
    this.devLoginEnabled =
      ['development', 'test'].includes(config.get('APP_ENV')) &&
      config.get('CUNEX_MODE') === 'mock';
  }

  @Public()
  @Get('auth/cunex/login')
  cunexLogin(
    @Query({ schema: loginQuery }) query: z.infer<typeof loginQuery>,
    @Res() res: Response,
  ) {
    res.cookie(RETURN_TO_COOKIE, safeReturnTo(query.returnTo), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 10 * 60 * 1000,
    });
    const loginUrl = this.cunex.loginUrl({ mockUser: query.mockUser });
    if (!loginUrl) {
      // Only the CUNEX app menu can start a login for now.
      return res.redirect(
        302,
        `${this.appOrigin}/login?error=cunex_login_unavailable`,
      );
    }
    res.redirect(302, loginUrl);
  }

  // CUNEX opens this URL with ?token= from its menu, notifications, shared
  // links and "login with CUNEX". It is a browser navigation, so failures go
  // back to the web app's login page instead of returning JSON.
  @Public()
  @Get('auth/cunex/callback')
  async cunexCallback(
    @Query({ schema: callbackQuery }) query: z.infer<typeof callbackQuery>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const returnTo = safeReturnTo(
      query.returnTo ?? (req.cookies?.[RETURN_TO_COOKIE] as unknown),
    );
    res.clearCookie(RETURN_TO_COOKIE, { path: '/' });

    let profile: CunexProfile;
    try {
      if (!query.token) throw new AppError('CUNEX_TOKEN_INVALID', 401);
      profile = await this.cunex.getProfile(query.token);
      // Per account, so it only counts tokens CUNEX accepted.
      await this.limiter.hit(`login:${profile.userId}`, 10, 5 * 60);
    } catch (err) {
      const code = err instanceof AppError ? err.code : undefined;
      const reason =
        code === 'CUNEX_TOKEN_INVALID'
          ? 'token_expired'
          : code === 'RATE_LIMITED'
            ? 'too_many_logins'
            : 'cunex_unavailable';
      return res.redirect(302, `${this.appOrigin}/login?error=${reason}`);
    }

    const user = await this.users.upsertFromCunex(
      profile,
      this.bootstrapAdmins.has(profile.userId),
    );

    // Anyone can send a link carrying their own token. Never swap the account
    // of someone who is logged in without asking them first.
    const current = await this.sessions.userFor(
      req.cookies?.[SESSION_COOKIE] as string | undefined,
    );
    if (current && current.id !== user.id) {
      const pending = await this.sessions.create(user.id, PENDING_SECONDS);
      res.cookie(
        PENDING_COOKIE,
        pending,
        this.sessions.cookieOptions(PENDING_SECONDS),
      );
      return res.redirect(
        302,
        `${this.appOrigin}/login/switch?returnTo=${encodeURIComponent(returnTo)}`,
      );
    }

    await this.startSession(res, user);
    res.redirect(302, `${this.appOrigin}${returnTo}`);
  }

  /** The account waiting to replace the current one, for /login/switch. */
  @Public()
  @Get('auth/switch')
  async pendingSwitch(@Req() req: Request): Promise<Me> {
    return this.getMe(await this.pendingUser(req));
  }

  /** "สลับบัญชี": end the current session and start the waiting one. */
  @Public()
  @Post('auth/switch')
  @HttpCode(HttpStatus.OK)
  async confirmSwitch(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Me> {
    const user = await this.pendingUser(req);
    await this.sessions.destroy(req.cookies?.[SESSION_COOKIE] as string);
    await this.dropPending(req, res);
    await this.startSession(res, user);
    return this.getMe(user);
  }

  /** "ใช้บัญชีเดิมต่อ": forget the waiting account. */
  @Public()
  @Delete('auth/switch')
  @HttpCode(HttpStatus.NO_CONTENT)
  async cancelSwitch(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.dropPending(req, res);
  }

  /** "เลือกบัญชีทดลอง" popup: log in as a fixture user. Local only. */
  @Public()
  @Post('auth/dev/login')
  async devLogin(
    @Body({ schema: devLoginBody }) body: z.infer<typeof devLoginBody>,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Me> {
    if (!this.devLoginEnabled) {
      throw new AppError('NOT_FOUND', HttpStatus.NOT_FOUND, 'Not found');
    }
    const fixture =
      body.role === 'admin'
        ? MOCK_CUNEX_USERS.admin
        : MOCK_CUNEX_USERS['eng-2567'];
    const user = await this.users.upsertFromCunex(
      fixture,
      body.role === 'admin',
    );
    await this.startSession(res, user);
    return this.getMe(user);
  }

  @Public()
  @Post('auth/logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.sessions.destroy(req.cookies?.[SESSION_COOKIE] as string);
    await this.dropPending(req, res);
    res.clearCookie(SESSION_COOKIE, { path: '/' });
  }

  @Get('me')
  me(@CurrentUser() user: User): Promise<Me> {
    return this.getMe(user);
  }

  private async pendingUser(req: Request): Promise<User> {
    const user = await this.sessions.userFor(
      req.cookies?.[PENDING_COOKIE] as string | undefined,
    );
    if (!user) {
      throw new AppError(
        'NO_PENDING_SWITCH',
        HttpStatus.NOT_FOUND,
        'No account is waiting to be switched to',
      );
    }
    return user;
  }

  private async dropPending(req: Request, res: Response) {
    await this.sessions.destroy(req.cookies?.[PENDING_COOKIE] as string);
    res.clearCookie(PENDING_COOKIE, { path: '/' });
  }

  private async startSession(res: Response, user: User) {
    const sid = await this.sessions.create(user.id);
    res.cookie(SESSION_COOKIE, sid, this.sessions.cookieOptions());
  }

  private async getMe(user: User): Promise<Me> {
    const me = await this.users.getMe(user.id);
    if (!me) throw new AppError('UNAUTHENTICATED', HttpStatus.UNAUTHORIZED);
    return me;
  }
}
