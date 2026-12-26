import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { randomUUID } from 'crypto';
import {
  ListAdminFoldersDto,
  MoveFolderWordsDto,
  ReorderTopicsDto,
  SaveAdminFolderDto,
  UpdateAdminTopicDto,
} from '../admin-folder.dto';

describe('Admin folder and topic DTOs', () => {
  it('should accept valid folder creation payload and reject missing Vietnamese name', async () => {
    const valid = plainToInstance(SaveAdminFolderDto, {
      name: { en: 'Core 1000', vi: '1000 từ cốt lõi' },
      category: { en: 'General', vi: 'Tổng quát' },
      description: { en: 'Essential words', vi: 'Từ thiết yếu' },
      imageUrl: null,
    });
    expect(await validate(valid)).toHaveLength(0);

    const missingVi = plainToInstance(SaveAdminFolderDto, {
      name: { en: 'Core 1000', vi: '   ' },
      category: { en: 'General', vi: 'Tổng quát' },
    });
    expect((await validate(missingVi)).length).toBeGreaterThan(0);
  });

  it('should reject unknown sort field on folder list', async () => {
    const invalid = plainToInstance(ListAdminFoldersDto, { sort: 'wordCount' });
    expect((await validate(invalid)).length).toBeGreaterThan(0);

    const valid = plainToInstance(ListAdminFoldersDto, { sort: '-updatedAt' });
    expect(await validate(valid)).toHaveLength(0);
  });

  it('should reject duplicate topicIds case-insensitively when reordering', async () => {
    const id = randomUUID();
    const dup = plainToInstance(ReorderTopicsDto, {
      topicIds: [id.toLowerCase(), id.toUpperCase()],
    });
    expect((await validate(dup)).length).toBeGreaterThan(0);

    const valid = plainToInstance(ReorderTopicsDto, {
      topicIds: [id, randomUUID()],
    });
    expect(await validate(valid)).toHaveLength(0);
  });

  it('should allow null topicId when moving words out of a topic and require version on topic update', async () => {
    const moveNull = plainToInstance(MoveFolderWordsDto, {
      selection: { ids: [randomUUID()] },
      topicId: null,
    });
    expect(await validate(moveNull)).toHaveLength(0);

    const badVersion = plainToInstance(UpdateAdminTopicDto, {
      name: { en: 'Food', vi: 'Đồ ăn' },
      version: 0,
    });
    expect((await validate(badVersion)).length).toBeGreaterThan(0);
  });
});
