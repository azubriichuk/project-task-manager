jest.mock('../db', () => ({ execute: jest.fn() }));
process.env.JWT_SECRET = 'testsecret';

const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../server');
const pool = require('../db');

const token = jwt.sign({ userId: 1 }, 'testsecret');
const auth = { Authorization: `Bearer ${token}` };

describe('GET /api/categories', () => {
  beforeEach(() => pool.execute.mockReset());

  it('returns 401 without token', async () => {
    const res = await request(app).get('/api/categories');
    expect(res.status).toBe(401);
  });

  it('returns categories for authenticated user', async () => {
    pool.execute.mockResolvedValueOnce([[
      { id: 1, user_id: 1, name: 'Work', color: '#3B82F6' }
    ]]);
    const res = await request(app).get('/api/categories').set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].name).toBe('Work');
  });
});

describe('POST /api/categories', () => {
  beforeEach(() => pool.execute.mockReset());

  it('returns 400 when name or color is missing', async () => {
    const res = await request(app).post('/api/categories').set(auth).send({ name: 'Work' });
    expect(res.status).toBe(400);
  });

  it('creates a category and returns it', async () => {
    pool.execute.mockResolvedValueOnce([{ insertId: 2 }]);
    const res = await request(app)
      .post('/api/categories')
      .set(auth)
      .send({ name: 'Work', color: '#3B82F6' });
    expect(res.status).toBe(201);
    expect(res.body.id).toBe(2);
    expect(res.body.name).toBe('Work');
  });
});

describe('DELETE /api/categories/:id', () => {
  beforeEach(() => pool.execute.mockReset());

  it('returns 404 when category not found or belongs to another user', async () => {
    pool.execute.mockResolvedValueOnce([{ affectedRows: 0 }]);
    const res = await request(app).delete('/api/categories/99').set(auth);
    expect(res.status).toBe(404);
  });

  it('returns 204 on successful delete', async () => {
    pool.execute.mockResolvedValueOnce([{ affectedRows: 1 }]);
    const res = await request(app).delete('/api/categories/1').set(auth);
    expect(res.status).toBe(204);
  });
});
