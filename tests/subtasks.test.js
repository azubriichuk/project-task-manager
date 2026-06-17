jest.mock('../db', () => ({ execute: jest.fn() }));
process.env.JWT_SECRET = 'testsecret';

const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../server');
const pool = require('../db');

const token = jwt.sign({ userId: 1 }, 'testsecret');
const auth = { Authorization: `Bearer ${token}` };

describe('GET /api/tasks/:taskId/subtasks', () => {
  beforeEach(() => pool.execute.mockReset());

  it('returns 401 without token', async () => {
    const res = await request(app).get('/api/tasks/1/subtasks');
    expect(res.status).toBe(401);
  });

  it('returns 404 when task not owned by user', async () => {
    pool.execute.mockResolvedValueOnce([[]]); // getTask: not found
    const res = await request(app).get('/api/tasks/1/subtasks').set(auth);
    expect(res.status).toBe(404);
  });

  it('returns subtasks ordered by position', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])   // getTask
      .mockResolvedValueOnce([[
        { id: 1, title: 'First',  status: 'done', position: 0 },
        { id: 2, title: 'Second', status: 'todo', position: 1 },
      ]]);
    const res = await request(app).get('/api/tasks/1/subtasks').set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0].title).toBe('First');
    expect(res.body[1].position).toBe(1);
  });
});

describe('POST /api/tasks/:taskId/subtasks', () => {
  beforeEach(() => pool.execute.mockReset());

  it('returns 400 without title', async () => {
    const res = await request(app).post('/api/tasks/1/subtasks').set(auth).send({});
    expect(res.status).toBe(400);
  });

  it('creates a subtask at next position', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])       // getTask
      .mockResolvedValueOnce([[{ maxPos: 1 }]])   // MAX(position)
      .mockResolvedValueOnce([{ insertId: 5 }]);  // INSERT
    const res = await request(app)
      .post('/api/tasks/1/subtasks').set(auth).send({ title: 'New subtask' });
    expect(res.status).toBe(201);
    expect(res.body.title).toBe('New subtask');
    expect(res.body.status).toBe('todo');
    expect(res.body.position).toBe(2);
  });
});

describe('PUT /api/tasks/:taskId/subtasks/:id', () => {
  beforeEach(() => pool.execute.mockReset());

  it('toggles status from todo to done', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])
      .mockResolvedValueOnce([[{ id: 3, title: 'Test', status: 'todo', position: 0 }]])
      .mockResolvedValueOnce([{}]);
    const res = await request(app)
      .put('/api/tasks/1/subtasks/3').set(auth).send({ status: 'done' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('done');
    expect(res.body.title).toBe('Test');
  });

  it('returns 404 when subtask not found on task', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])
      .mockResolvedValueOnce([[]]); // SELECT subtask: not found
    const res = await request(app).put('/api/tasks/1/subtasks/99').set(auth).send({ status: 'done' });
    expect(res.status).toBe(404);
  });
});

describe('DELETE /api/tasks/:taskId/subtasks/:id', () => {
  beforeEach(() => pool.execute.mockReset());

  it('deletes a subtask', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }]);
    const res = await request(app).delete('/api/tasks/1/subtasks/3').set(auth);
    expect(res.status).toBe(204);
  });

  it('returns 404 when subtask not found', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])
      .mockResolvedValueOnce([{ affectedRows: 0 }]);
    const res = await request(app).delete('/api/tasks/1/subtasks/99').set(auth);
    expect(res.status).toBe(404);
  });
});

describe('PUT /api/tasks/:taskId/subtasks/reorder', () => {
  beforeEach(() => pool.execute.mockReset());

  it('reorders subtasks and returns ok', async () => {
    pool.execute
      .mockResolvedValueOnce([[{ id: 1 }]])  // getTask
      .mockResolvedValueOnce([{}])            // UPDATE item 1
      .mockResolvedValueOnce([{}]);           // UPDATE item 2
    const res = await request(app)
      .put('/api/tasks/1/subtasks/reorder')
      .set(auth)
      .send([{ id: 1, position: 1 }, { id: 2, position: 0 }]);
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });
});
