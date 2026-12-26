import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { createHash, timingSafeEqual } from 'crypto';
import type { Response } from 'express';
import { env } from '../env';
import { Public, SESSION_COOKIE } from './auth.guard';

export class LoginDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(100) username!: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(200) password!: string;
}

/** Constant-time comparison, so response timing reveals nothing about the secret. */
const matches = (a: string, b: string) =>
  timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());

const cookie = { httpOnly: true, sameSite: 'strict', path: '/' } as const;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly jwt: JwtService) {}

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('login')
  @HttpCode(204)
  @ApiOperation({ summary: 'Log in and receive a session cookie (5 attempts per minute)' })
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const userOk = matches(dto.username, env('APP_USERNAME'));
    const passOk = matches(dto.password, env('APP_PASSWORD'));
    if (!userOk || !passOk) throw new UnauthorizedException('Wrong username or password');
    res.cookie(SESSION_COOKIE, await this.jwt.signAsync({ sub: 'owner' }), {
      ...cookie,
      maxAge: WEEK_MS,
    });
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(SESSION_COOKIE, cookie);
  }

  @Get('me')
  @ApiOperation({ summary: 'Check the current session' })
  me() {
    return { authenticated: true };
  }
}
