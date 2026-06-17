jest.mock('../db', () => ({ execute: jest.fn() }));
process.env.JWT_SECRET = 'testsecret';

const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../server');
const pool = require('../db');

const token = jwt.sign({ userId: 1 }, 'testsecret');
const auth = { Authorization: `Bearer ${token}` };

describe('GET /api/tasks', () => {
  beforeEach(() => pool.execute.mockReset());

  it('returns 401 without token', async () => {
    const res = await request(app).get('/api/tasks');
    expect(res.status).toBe(401);
  });

  it('returns task list for authenticated user', async () => {
    pool.execute.mockResolvedValueOnce([[
      { id: 1, title: 'Test task', status: 'todo', priority: 'medium' }
    ]]);
    const res = await request(app).get('/api/tasks').set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].title).toBe('Test task');
  });

  it('includes subtask_count and subtask_done in task response', async () => {
    pool.execute.mockResolvedValueOnce([[{
      id: 1, title: 'Task', status: 'todo', priority: 'medium',
      category_name: null, category_color: null,
      tag_ids: null, tag_names: null,
      subtask_count: 3, subtask_done: 1,
    }]]);
    const res = await request(app).get('/api/tasks').set(auth);
    expect(res.status).toBe(200);
    expect(res.body[0].subtask_count).toBe(3);
    expect(res.body[0].subtask_done).toBe(1);
  });
});

describe('POST /api/tasks', () => {
  beforeEach(() => pool.execute.mockReset());

  it('returns 400 when title is missing', async () => {
    const res = await request(app).post('/api/tasks').set(auth).send({ status: 'todo' });
    expect(res.status).toBe(400);
  });

  it('creates a task and returns it with category info', async () => {
    pool.execute
      .mockResolvedValueOnce([{ insertId: 5 }])
      .mockResolvedValueOnce([[{ id: 5, title: 'New task', status: 'todo', priority: 'medium', category_name: null, category_color: null }]]);
    const res = await request(app)
      .post('/api/tasks')
      .set(auth)
      .send({ title: 'New task' });
    expect(res.status).toBe(201);
    expect(res.body.id).toBe(5);
    expect(res.body.title).toBe('New task');
  });
});

describe('PUT /api/tasks/:id/status', () => {
  beforeEach(() => pool.execute.mockReset());

  it('returns 400 for invalid status value', async () => {
    const res = await request(app)
      .put('/api/tasks/1/status')
      .set(auth)
      .send({ status: 'invalid' });
    expect(res.status).toBe(400);
  });

  it('updates status successfully', async () => {
    pool.execute.mockResolvedValueOnce([{ affectedRows: 1 }]);
    const res = await request(app)
      .put('/api/tasks/1/status')
      .set(auth)
      .send({ status: 'done' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('done');
  });

  it('returns 404 when task not found', async () => {
    pool.execute.mockResolvedValueOnce([{ affectedRows: 0 }]);
    const res = await request(app)
      .put('/api/tasks/99/status')
      .set(auth)
      .send({ status: 'done' });
    expect(res.status).toBe(404);
  });
});

describe('DELETE /api/tasks/:id', () => {
  beforeEach(() => pool.execute.mockReset());

  it('returns 204 on successful delete', async () => {
    pool.execute.mockResolvedValueOnce([{ affectedRows: 1 }]);
    const res = await request(app).delete('/api/tasks/1').set(auth);
    expect(res.status).toBe(204);
  });

  it('returns 404 when task not found', async () => {
    pool.execute.mockResolvedValueOnce([{ affectedRows: 0 }]);
    const res = await request(app).delete('/api/tasks/99').set(auth);
    expect(res.status).toBe(404);
  });
});

describe('GET /api/tasks — tags in response', () => {
  beforeEach(() => pool.execute.mockReset());

  it('parses tag_ids and tag_names into tags array', async () => {
    pool.execute.mockResolvedValueOnce([[{
      id: 1, title: 'Task', status: 'todo', priority: 'medium',
      category_name: null, category_color: null,
      tag_ids: '3,7', tag_names: 'bug|||urgent',
    }]]);
    const res = await request(app).get('/api/tasks').set(auth);
    expect(res.status).toBe(200);
    expect(res.body[0].tags).toEqual([
      { id: 3, name: 'bug' },
      { id: 7, name: 'urgent' },
    ]);
  });

  it('returns empty tags array when task has no tags', async () => {
    pool.execute.mockResolvedValueOnce([[{
      id: 1, title: 'Task', status: 'todo', priority: 'medium',
      category_name: null, category_color: null,
      tag_ids: null, tag_names: null,
    }]]);
    const res = await request(app).get('/api/tasks').set(auth);
    expect(res.status).toBe(200);
    expect(res.body[0].tags).toEqual([]);
  });
});

describe('POST /api/tasks — with tags', () => {
  beforeEach(() => pool.execute.mockReset());

  it('saves tags when tags array is provided', async () => {
    pool.execute
      .mockResolvedValueOnce([{ insertId: 5 }])           // INSERT task
      .mockResolvedValueOnce([{}])                          // DELETE task_tags
      .mockResolvedValueOnce([{}])                          // INSERT IGNORE tags (bug)
      .mockResolvedValueOnce([[{ id: 1 }]])                 // SELECT tag id (bug)
      .mockResolvedValueOnce([{}])                          // INSERT IGNORE task_tags (bug)
      .mockResolvedValueOnce([[{
        id: 5, title: 'Task', status: 'todo', priority: 'medium',
        category_name: null, category_color: null,
        tag_ids: '1', tag_names: 'bug',
      }]]);                                                  // TASK_SELECT
    const res = await request(app)
      .post('/api/tasks')
      .set(auth)
      .send({ title: 'Task', tags: ['bug'] });
    expect(res.status).toBe(201);
    expect(res.body.tags).toEqual([{ id: 1, name: 'bug' }]);
  });

  it('does not call saveTags when tags is not provided', async () => {
    pool.execute
      .mockResolvedValueOnce([{ insertId: 5 }])
      .mockResolvedValueOnce([[{
        id: 5, title: 'Task', status: 'todo', priority: 'medium',
        category_name: null, category_color: null,
        tag_ids: null, tag_names: null,
      }]]);
    const res = await request(app)
      .post('/api/tasks')
      .set(auth)
      .send({ title: 'Task' });
    expect(res.status).toBe(201);
    expect(res.body.tags).toEqual([]);
    // pool.execute called exactly twice (INSERT + TASK_SELECT), not more
    expect(pool.execute).toHaveBeenCalledTimes(2);
  });
});
