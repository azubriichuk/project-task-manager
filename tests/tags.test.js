jest.mock('../db', () => ({ execute: jest.fn() }));
process.env.JWT_SECRET = 'testsecret';

const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../server');
const pool = require('../db');

const token = jwt.sign({ userId: 1 }, 'testsecret');
const auth = { Authorization: `Bearer ${token}` };

describe('GET /api/tags', () => {
  beforeEach(() => pool.execute.mockReset());

  it('returns 401 without token', async () => {
    const res = await request(app).get('/api/tags');
    expect(res.status).toBe(401);
  });

  it('returns tags for authenticated user', async () => {
    pool.execute.mockResolvedValueOnce([[
      { id: 1, name: 'bug' },
      { id: 2, name: 'urgent' },
    ]]);
    const res = await request(app).get('/api/tags').set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0].name).toBe('bug');
  });

  it('returns empty array when user has no tags', async () => {
    pool.execute.mockResolvedValueOnce([[]]);
    const res = await request(app).get('/api/tags').set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });
});
