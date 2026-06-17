jest.mock('../db', () => ({ execute: jest.fn() }));
process.env.JWT_SECRET = 'testsecret';

const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../server');
const pool = require('../db');

const token = jwt.sign({ userId: 1 }, 'testsecret');
const auth = { Authorization: `Bearer ${token}` };

describe('GET /api/tasks/:taskId/comments', () => {
  beforeEach(() => pool.execute.mockReset());

  it('returns 401 without token', async () => {
    const res = await request(app).get('/api/tasks/1/comments');
    expect(res.status).toBe(401);
  });

  it('returns 404 when task not owned', async () => {
    pool.execute.mockResolvedValueOnce([[]]); // getTask: not found
    const res = await request(app).get('/api/tasks/1/comments').set(auth);
    expect(res.status).toBe(404);
  });

  it('returns comments ordered by created_at', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])
      .mockResolvedValueOnce([[
        { id: 1, body: 'Hello', user_id: 1, created_at: '2026-01-01', updated_at: '2026-01-01' },
      ]]);
    const res = await request(app).get('/api/tasks/1/comments').set(auth);
    expect(res.status).toBe(200);
    expect(res.body[0].body).toBe('Hello');
  });
});

describe('POST /api/tasks/:taskId/comments', () => {
  beforeEach(() => pool.execute.mockReset());

  it('returns 400 without body', async () => {
    const res = await request(app).post('/api/tasks/1/comments').set(auth).send({});
    expect(res.status).toBe(400);
  });

  it('creates a comment and returns it', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])      // getTask
      .mockResolvedValueOnce([{ insertId: 7 }])  // INSERT
      .mockResolvedValueOnce([[{ id: 7, body: 'Hello', user_id: 1, created_at: '2026-06-17', updated_at: '2026-06-17' }]]);
    const res = await request(app)
      .post('/api/tasks/1/comments').set(auth).send({ body: 'Hello' });
    expect(res.status).toBe(201);
    expect(res.body.body).toBe('Hello');
    expect(res.body.user_id).toBe(1);
  });
});

describe('PUT /api/tasks/:taskId/comments/:id', () => {
  beforeEach(() => pool.execute.mockReset());

  it('returns 403 when editing another users comment', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])              // getTask
      .mockResolvedValueOnce([[{ id: 5, user_id: 2 }]]); // comment owned by user 2
    const res = await request(app)
      .put('/api/tasks/1/comments/5').set(auth).send({ body: 'Hacked' });
    expect(res.status).toBe(403);
  });

  it('edits own comment', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])              // getTask
      .mockResolvedValueOnce([[{ id: 5, user_id: 1 }]]) // comment owned by user 1
      .mockResolvedValueOnce([{}])                        // UPDATE
      .mockResolvedValueOnce([[{ id: 5, body: 'Updated', user_id: 1, created_at: '2026-06-17', updated_at: '2026-06-17' }]]);
    const res = await request(app)
      .put('/api/tasks/1/comments/5').set(auth).send({ body: 'Updated' });
    expect(res.status).toBe(200);
    expect(res.body.body).toBe('Updated');
  });
});

describe('DELETE /api/tasks/:taskId/comments/:id', () => {
  beforeEach(() => pool.execute.mockReset());

  it('returns 403 when deleting another users comment', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])
      .mockResolvedValueOnce([[{ id: 5, user_id: 2 }]]);
    const res = await request(app).delete('/api/tasks/1/comments/5').set(auth);
    expect(res.status).toBe(403);
  });

  it('deletes own comment and returns 204', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])
      .mockResolvedValueOnce([[{ id: 5, user_id: 1 }]])
      .mockResolvedValueOnce([{}]);
    const res = await request(app).delete('/api/tasks/1/comments/5').set(auth);
    expect(res.status).toBe(204);
  });
});
