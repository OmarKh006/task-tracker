import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import { SESSION_COOKIE } from './auth/auth.guard';
import { env } from './env';
import { ApiExceptionFilter } from './error.filter';

/** Everything the running app and the integration tests must configure the same way. */
export function configureApp(app: INestApplication) {
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new ApiExceptionFilter());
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
    .setTitle(`${env('APP_NAME')} API`)
    .addCookieAuth(SESSION_COOKIE)
    .build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));
}
