import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { AppError, errorHandler } from '../src/middleware/errorHandler.js';

function makeRes() {
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    headersSent: false,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
  };
  return res as unknown as Response & { statusCode: number; body: unknown };
}

const req = {} as Request;
const next = vi.fn() as unknown as NextFunction;

describe('errorHandler', () => {
  it('preserves statusCode and code on decorated service errors', () => {
    const res = makeRes();
    const error = Object.assign(new Error('Teacher already has a class at this time'), {
      statusCode: 409,
      code: 'TEACHER_CONFLICT',
    });

    errorHandler(error, req, res, next);

    expect(res.statusCode).toBe(409);
    expect(res.body).toMatchObject({
      success: false,
      message: 'Teacher already has a class at this time',
      code: 'TEACHER_CONFLICT',
    });
  });

  it('preserves code on AppError', () => {
    const res = makeRes();
    errorHandler(new AppError(404, 'Not found', { code: 'ACADEMIC_YEAR_NOT_FOUND' }), req, res, next);

    expect(res.statusCode).toBe(404);
    expect(res.body).toMatchObject({ success: false, code: 'ACADEMIC_YEAR_NOT_FOUND' });
  });

  it('returns 500 with no code for unrecognised errors', () => {
    const res = makeRes();
    errorHandler(new Error('boom'), req, res, next);

    expect(res.statusCode).toBe(500);
    expect(res.body).toMatchObject({ success: false });
    expect((res.body as { code?: string }).code).toBeUndefined();
  });

  it('returns HTTP 409 with code through a real Express app', async () => {
    const app = express();
    app.get('/conflict', () => {
      throw Object.assign(new Error('Teacher already has a class at this time'), {
        statusCode: 409,
        code: 'TEACHER_CONFLICT',
      });
    });
    app.use(errorHandler);

    const response = await request(app).get('/conflict');
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({
      success: false,
      code: 'TEACHER_CONFLICT',
      message: 'Teacher already has a class at this time',
    });
  });
});