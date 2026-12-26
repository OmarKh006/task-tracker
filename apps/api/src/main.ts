import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';
import { SESSION_COOKIE } from './auth/auth.guard';
import { env } from './env';

async function bootstrap() {
  env('APP_USERNAME');
  env('APP_PASSWORD', 8);
  const appName = env('APP_NAME');

  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );

  // Guards don't cover Swagger's own routes, so they are protected here.
  const jwt = app.get(JwtService);
  app.use(
    ['/api/docs', '/api/docs-json', '/api/docs-yaml'],
    (req: Request, res: Response, next: NextFunction) => {
      jwt.verifyAsync(req.cookies?.[SESSION_COOKIE]).then(
        () => next(),
        () => res.status(401).send('Log in first'),
      );
    },
  );
  const config = new DocumentBuilder()
    .setTitle(`${appName} API`)
    .addCookieAuth(SESSION_COOKIE)
    .build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));

  await app.listen(3001);
}
void bootstrap();
