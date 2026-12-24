import { INestApplication, ValidationPipe } from '@nestjs/common';

/** Shared by main.ts and the HTTP tests so both run the same setup. */
export const configureApp = (app: INestApplication) => {
  app.enableCors({
    origin: process.env.FRONTEND_URL,
    methods: ['GET', 'POST', 'DELETE'],
  });
  // Reject unknown fields and wrong types on every request body.
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
  );
};
