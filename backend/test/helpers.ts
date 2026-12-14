import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';

import { configureApp } from '@/src/app-setup';
import { AppModule } from '@/src/app.module';
import { PrismaService } from '@/src/prisma/prisma.service';

export async function resetDatabase(prisma: PrismaService) {
  return prisma.$transaction([
    prisma.document.deleteMany(),
    prisma.order.deleteMany(),
    prisma.article.deleteMany(),
    prisma.car.deleteMany(),
    prisma.client.deleteMany(),
  ]);
}

export async function createTestClientApp(): Promise<
  [TestingModule, INestApplication]
> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app: INestApplication = moduleRef.createNestApplication();

  configureApp(app);

  const configService = app.get(ConfigService);
  await app.init();
  await app.listen(configService.getOrThrow<number>('PORT'));

  return [moduleRef, app];
}

export async function getValidJwt(app: INestApplication) {
  const jwtService = app.get(JwtService);
  const configService = app.get(ConfigService);
  return jwtService.signAsync(
    { sub: 1 },
    {
      expiresIn: '150y',
      secret: configService.getOrThrow<string>('JWT_SECRET'),
    },
  );
}
