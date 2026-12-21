import { Injectable } from '@nestjs/common';

import { ClientDevice, parseUserAgent } from '@/src/common/device';
import { PrismaService } from '@/src/prisma/prisma.service';

@Injectable()
export class LastPageLoadService {
  constructor(private prisma: PrismaService) {}

  /** Keeps the device as the latest page load of the user, replacing the earlier one */
  async record(
    userName: string,
    userAgent: string | undefined,
    device: ClientDevice,
  ): Promise<void> {
    const data = {
      ...parseUserAgent(userAgent, device.touchPoints),
      // listed one by one, so that nothing else in the request body reaches the database
      screenWidth: device.screenWidth,
      screenHeight: device.screenHeight,
      windowWidth: device.windowWidth,
      windowHeight: device.windowHeight,
      pixelRatio: device.pixelRatio,
      touchPoints: device.touchPoints,
      userAgent: userAgent || null,
    };
    await this.prisma.lastPageLoad.upsert({
      where: { userName },
      create: { userName, ...data },
      update: data,
    });
  }
}
