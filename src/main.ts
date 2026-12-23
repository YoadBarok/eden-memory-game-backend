import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  // Vercel (and most hosts) provide the port; 8080 for local development.
  await app.listen(process.env.PORT ?? 8080);
}
bootstrap();
