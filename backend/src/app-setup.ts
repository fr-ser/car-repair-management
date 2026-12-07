import { INestApplication, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';

import { GLOBAL_API_PREFIX } from './config';

/** Setup shared by the production server (main.ts) and the e2e tests, so both behave the same */
export function configureApp(app: INestApplication) {
  app.use(cookieParser());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // strips properties not in DTO
      forbidNonWhitelisted: true, // throws error for unknown props
      transform: true, // auto-transforms payloads to DTO class
      transformOptions: {
        enableImplicitConversion: true, // allows type coercion
      },
    }),
  );

  app.setGlobalPrefix(GLOBAL_API_PREFIX);
}
