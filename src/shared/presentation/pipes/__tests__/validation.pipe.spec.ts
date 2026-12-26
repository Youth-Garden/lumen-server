import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { IsOptional, IsString } from 'class-validator';
import { ExceptionsFilter } from '../../filters/exception.filter';
import { createUuidParamPipe } from '../uuid-param.pipe';
import { createValidationPipe } from '../validation.pipe';

class TextDto {
  @IsOptional()
  @IsString()
  text?: string;

  @IsOptional()
  items?: unknown;
}

@Controller('texts')
class TextController {
  @Get()
  search(@Query() query: TextDto) {
    return { text: query.text };
  }

  @Get('by-uuid/:id')
  findByUuid(@Param('id', createUuidParamPipe('id')) id: string) {
    return { id };
  }

  @Get(':id')
  find(@Param('id') id: string) {
    return { id };
  }

  @Post()
  save(@Body() dto: TextDto) {
    return dto;
  }
}

describe('createValidationPipe', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [TextController],
    }).compile();
    app = module.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    app.useGlobalPipes(createValidationPipe());
    app.useGlobalFilters(new ExceptionsFilter());
    await app.init();
  });

  afterAll(() => app.close());

  it.each([
    ['a query value', { url: '/texts?text=a%00b' }, 'text'],
    ['a path value', { url: '/texts/a%00b' }, 'id'],
    ['a body value', { payload: { text: 'a\0b' } }, 'text'],
    [
      'a nested body value',
      { payload: { items: ['ok', { name: '\0' }] } },
      'items.1.name',
    ],
    ['a nested body key', { payload: { items: { 'a\0': 1 } } }, 'items'],
  ])('should reject NUL in %s', async (_label, request, field) => {
    const response = await app.inject({
      method: 'payload' in request ? 'POST' : 'GET',
      url: '/texts',
      ...request,
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      code: 'VALIDATION_ERROR',
      errors: [{ field }],
    });
  });

  it('should accept other text, including line breaks and an escaped NUL', async () => {
    const payload = { text: 'Xin chào\n\\u0000', items: [null, 1, true] };

    const response = await app.inject({
      method: 'POST',
      url: '/texts',
      payload,
    });

    expect(response.statusCode).toBe(201);
    expect(response.json()).toEqual(payload);
  });

  it('should still report the fields that fail validation', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/texts',
      payload: { text: 5 },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      code: 'VALIDATION_ERROR',
      errors: [{ field: 'text' }],
    });
  });

  it('should lowercase UUIDs in params, query, and nested body without altering regular text (AC-593)', async () => {
    const mixed = '550E8400-e29b-41D4-A716-446655440000';
    const lower = mixed.toLowerCase();

    const paramResponse = await app.inject({
      method: 'GET',
      url: `/texts/by-uuid/${mixed}`,
    });
    expect(paramResponse.statusCode).toBe(200);
    expect(paramResponse.json()).toEqual({ id: lower });

    const queryResponse = await app.inject({
      method: 'GET',
      url: `/texts?text=${mixed}`,
    });
    expect(queryResponse.statusCode).toBe(200);
    expect(queryResponse.json()).toEqual({ text: lower });

    const bodyResponse = await app.inject({
      method: 'POST',
      url: '/texts',
      payload: {
        text: 'Keep Mixed Case',
        items: [mixed, { userId: mixed.toUpperCase(), note: 'ABC' }],
      },
    });
    expect(bodyResponse.statusCode).toBe(201);
    expect(bodyResponse.json()).toEqual({
      text: 'Keep Mixed Case',
      items: [lower, { userId: lower, note: 'ABC' }],
    });
  });
});
