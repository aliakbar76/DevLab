import { Injectable } from '@nestjs/common';
import { toPublicUser } from '../auth/user-mapper';
import { userNotFoundException } from '../errors/domain-errors';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const users = await this.prisma.user.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        mobile: true,
        isAdmin: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    return users.map(toPublicUser);
  }

  async getById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        mobile: true,
        isAdmin: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!user) {
      throw userNotFoundException();
    }
    return toPublicUser(user);
  }
}
