import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type {
  BadgeInfo,
  IBadgeRepository,
} from '../../application/ports/badge.repository';
import { BadgeEntity } from '../entities/badge.entity';

@Injectable()
export class BadgeRepository implements IBadgeRepository {
  constructor(
    @InjectRepository(BadgeEntity)
    private readonly repo: Repository<BadgeEntity>,
  ) {}

  findAll(): Promise<BadgeInfo[]> {
    return this.repo.find();
  }
}
