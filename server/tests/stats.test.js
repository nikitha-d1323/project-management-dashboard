process.env.DATABASE_FILE = ':memory:';
process.env.JWT_SECRET = 'test-secret';

const request = require('supertest');
const app = require('../index');

const day = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toLocaleDateString('en-CA');
};

let admin, member, projectA, projectB;
const auth = (u) => ({ Authorization: `Bearer ${u.token}` });

async function register(name, email) {
  const res = await request(app).post('/api/auth/register').send({ name, email, password: 'secret123' });
  return { ...res.body.user, token: res.body.token };
}

async function task(project, user, body) {
  const res = await request(app).post(`/api/projects/${project}/tasks`).set(auth(user)).send(body);
  expect(res.statusCode).toBe(201);
  return res.body;
}

beforeAll(async () => {
  admin = await register('Alice', 'alice@example.com');
  member = await register('Bob', 'bob@example.com');

  projectA = (await request(app).post('/api/projects').set(auth(admin))
    .send({ name: 'Project A', member_ids: [member.id] })).body.id;
  projectB = (await request(app).post('/api/projects').set(auth(admin)).send({ name: 'Project B' })).body.id;

  await task(projectA, admin, { title: 'Finished', status: 'done', due_date: day(-5), assignee_id: member.id });
  await task(projectA, admin, { title: 'Late', status: 'todo', due_date: day(-1), priority: 'high' });
  await task(projectA, admin, { title: 'Soon', status: 'in_progress', due_date: day(1), assignee_id: member.id });
  await task(projectA, admin, { title: 'Someday', status: 'review' });
  await task(projectB, admin, { title: 'Other project', status: 'todo', priority: 'low', due_date: day(30) });
});

describe('GET /api/stats', () => {
  test('requires login', async () => {
    expect((await request(app).get('/api/stats')).statusCode).toBe(401);
  });

  test('admin sees totals across every project', async () => {
    const { body } = (await request(app).get('/api/stats').set(auth(admin)));
    expect(body.totals).toEqual({
      projects: 2, tasks: 5, done: 1, open: 4, overdue: 1, due_soon: 1, completion_rate: 20,
    });
    expect(body.by_status.find((s) => s.status === 'todo').count).toBe(2);
    expect(body.by_status.find((s) => s.status === 'done').count).toBe(1);
    expect(body.by_priority.find((p) => p.priority === 'high').count).toBe(1);
    expect(body.by_project.map((p) => [p.name, p.total, p.done])).toEqual([['Project A', 4, 1], ['Project B', 1, 0]]);
  });

  test('overdue and upcoming lists are correct', async () => {
    const { body } = await request(app).get('/api/stats').set(auth(admin));
    expect(body.overdue_tasks.map((t) => t.title)).toEqual(['Late']);
    expect(body.upcoming_tasks.map((t) => t.title)).toEqual(['Soon']);
  });

  test('workload groups tasks by person, with unassigned', async () => {
    const { body } = await request(app).get('/api/stats').set(auth(admin));
    const bob = body.workload.find((w) => w.name === 'Bob');
    const none = body.workload.find((w) => w.name === 'Unassigned');
    expect(bob).toMatchObject({ open: 1, done: 1 });
    expect(none).toMatchObject({ open: 3, done: 0 });
  });

  test('can focus on a single project', async () => {
    const { body } = await request(app).get(`/api/stats?project=${projectA}`).set(auth(admin));
    expect(body.totals.tasks).toBe(4);
    expect(body.totals.projects).toBe(1);
  });

  test('members only see their own projects', async () => {
    const { body } = await request(app).get('/api/stats').set(auth(member));
    expect(body.totals.projects).toBe(1);
    expect(body.totals.tasks).toBe(4);
    const blocked = await request(app).get(`/api/stats?project=${projectB}`).set(auth(member));
    expect(blocked.statusCode).toBe(404);
  });

  test('a user with no projects gets zeros, not an error', async () => {
    const carol = await register('Carol', 'carol@example.com');
    const { body, statusCode } = await request(app).get('/api/stats').set(auth(carol));
    expect(statusCode).toBe(200);
    expect(body.totals.tasks).toBe(0);
    expect(body.totals.completion_rate).toBe(0);
    expect(body.workload).toEqual([]);
  });
});
