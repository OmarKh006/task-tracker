import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { env } from './env';
import { configureApp } from './setup';

async function bootstrap() {
  env('APP_USERNAME');
  env('APP_PASSWORD', 8);
  env('APP_NAME');

  const app = await NestFactory.create(AppModule);
  configureApp(app);
  await app.listen(3001);
}
void bootstrap();
