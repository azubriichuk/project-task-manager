jest.mock('../db', () => ({ execute: jest.fn() }));
jest.mock('bcryptjs', () => ({
  hash: jest.fn().mockResolvedValue('$2a$10$hashedpassword'),
  compare: jest.fn(),
}));
process.env.JWT_SECRET = 'testsecret';

const request = require('supertest');
const app = require('../server');
const pool = require('../db');
const bcrypt = require('bcryptjs');

describe('POST /api/auth/register', () => {
  beforeEach(() => {
    pool.execute.mockReset();
    bcrypt.hash.mockResolvedValue('$2a$10$hashedpassword');
  });

  it('returns 400 when fields are missing', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'a@b.com' });
    expect(res.status).toBe(400);
  });

  it('returns 201 with token on success', async () => {
    pool.execute.mockResolvedValueOnce([{ insertId: 1 }]);
    const res = await request(app)
      .post('/api/auth/register')
      .send({ username: 'alice', email: 'alice@example.com', password: 'pass123' });
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('token');
  });

  it('returns 409 on duplicate email/username', async () => {
    const err = new Error('dup'); err.code = 'ER_DUP_ENTRY';
    pool.execute.mockRejectedValueOnce(err);
    const res = await request(app)
      .post('/api/auth/register')
      .send({ username: 'bob', email: 'dup@example.com', password: 'pass123' });
    expect(res.status).toBe(409);
  });
});

describe('POST /api/auth/login', () => {
  beforeEach(() => {
    pool.execute.mockReset();
    bcrypt.compare.mockReset();
  });

  it('returns 400 when fields are missing', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'a@b.com' });
    expect(res.status).toBe(400);
  });

  it('returns 401 if user not found', async () => {
    pool.execute.mockResolvedValueOnce([[]]);
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'pass' });
    expect(res.status).toBe(401);
  });

  it('returns 200 with token on successful login', async () => {
    pool.execute.mockResolvedValueOnce([[{ id: 1, email: 'alice@example.com', password_hash: '$2a$10$hashedpassword' }]]);
    bcrypt.compare.mockResolvedValueOnce(true);
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alice@example.com', password: 'pass123' });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('token');
  });

  it('returns 401 when password is wrong', async () => {
    pool.execute.mockResolvedValueOnce([[{ id: 1, email: 'alice@example.com', password_hash: '$2a$10$hashedpassword' }]]);
    bcrypt.compare.mockResolvedValueOnce(false);
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alice@example.com', password: 'wrongpass' });
    expect(res.status).toBe(401);
  });

  it('returns 500 on database error', async () => {
    pool.execute.mockRejectedValueOnce(new Error('DB connection failed'));
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alice@example.com', password: 'pass123' });
    expect(res.status).toBe(500);
  });
});
