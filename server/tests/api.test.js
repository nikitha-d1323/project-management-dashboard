process.env.DATABASE_FILE = ':memory:';
process.env.JWT_SECRET = 'test-secret';

const request = require('supertest');
const app = require('../index');

let admin, member, outsider, projectId, taskId;
const auth = (u) => ({ Authorization: `Bearer ${u.token}` });

async function register(name, email) {
  const res = await request(app).post('/api/auth/register').send({ name, email, password: 'secret123' });
  return { ...res.body.user, token: res.body.token, status: res.statusCode };
}

describe('Authentication', () => {
  test('first user becomes admin, later users are members', async () => {
    admin = await register('Alice', 'alice@example.com');
    member = await register('Bob', 'bob@example.com');
    outsider = await register('Carol', 'carol@example.com');
    expect(admin.status).toBe(201);
    expect(admin.role).toBe('admin');
    expect(member.role).toBe('member');
  });

  test('rejects duplicate email and invalid input', async () => {
    const dup = await request(app).post('/api/auth/register')
      .send({ name: 'X', email: 'ALICE@example.com', password: 'secret123' });
    expect(dup.statusCode).toBe(409);
    const bad = await request(app).post('/api/auth/register').send({ name: '', email: 'nope', password: '1' });
    expect(bad.statusCode).toBe(400);
    expect(bad.body.errors.length).toBe(3);
  });

  test('login works and wrong password fails', async () => {
    const ok = await request(app).post('/api/auth/login').send({ email: 'alice@example.com', password: 'secret123' });
    expect(ok.statusCode).toBe(200);
    expect(ok.body.token).toBeTruthy();
    const bad = await request(app).post('/api/auth/login').send({ email: 'alice@example.com', password: 'wrong' });
    expect(bad.statusCode).toBe(401);
  });

  test('protected routes need a valid token', async () => {
    expect((await request(app).get('/api/projects')).statusCode).toBe(401);
    expect((await request(app).get('/api/projects').set('Authorization', 'Bearer junk')).statusCode).toBe(401);
    const me = await request(app).get('/api/auth/me').set(auth(admin));
    expect(me.body.email).toBe('alice@example.com');
  });
});

describe('Projects and roles', () => {
  test('admin can create a project, member cannot', async () => {
    const res = await request(app).post('/api/projects').set(auth(admin))
      .send({ name: 'Website Redesign', description: 'New landing page', member_ids: [member.id] });
    expect(res.statusCode).toBe(201);
    expect(res.body.members.length).toBe(2);
    projectId = res.body.id;

    const denied = await request(app).post('/api/projects').set(auth(member)).send({ name: 'Nope' });
    expect(denied.statusCode).toBe(403);
  });

  test('members only see their own projects', async () => {
    const mine = await request(app).get('/api/projects').set(auth(member));
    expect(mine.body.length).toBe(1);
    const none = await request(app).get('/api/projects').set(auth(outsider));
    expect(none.body.length).toBe(0);
    const blocked = await request(app).get(`/api/projects/${projectId}`).set(auth(outsider));
    expect(blocked.statusCode).toBe(404);
  });

  test('admin can add and remove members, owner cannot be removed', async () => {
    const add = await request(app).post(`/api/projects/${projectId}/members`).set(auth(admin)).send({ user_id: outsider.id });
    expect(add.body.length).toBe(3);
    const remove = await request(app).delete(`/api/projects/${projectId}/members/${outsider.id}`).set(auth(admin));
    expect(remove.body.length).toBe(2);
    const owner = await request(app).delete(`/api/projects/${projectId}/members/${admin.id}`).set(auth(admin));
    expect(owner.statusCode).toBe(400);
  });
});

describe('Tasks', () => {
  test('member can create a task and it gets defaults', async () => {
    const res = await request(app).post(`/api/projects/${projectId}/tasks`).set(auth(member))
      .send({ title: 'Design homepage', priority: 'high', assignee_id: member.id, due_date: '2026-12-20' });
    expect(res.statusCode).toBe(201);
    expect(res.body.status).toBe('todo');
    expect(res.body.assignee_name).toBe('Bob');
    taskId = res.body.id;
  });

  test('validation rejects bad input and non-member assignees', async () => {
    const bad = await request(app).post(`/api/projects/${projectId}/tasks`).set(auth(member))
      .send({ title: '', priority: 'urgent', due_date: '20-12-2026', assignee_id: outsider.id });
    expect(bad.statusCode).toBe(400);
    expect(bad.body.errors.length).toBe(4);
  });

  test('outsider cannot touch tasks', async () => {
    const get = await request(app).get(`/api/tasks/${taskId}`).set(auth(outsider));
    expect(get.statusCode).toBe(404);
    const create = await request(app).post(`/api/projects/${projectId}/tasks`).set(auth(outsider)).send({ title: 'Hack' });
    expect(create.statusCode).toBe(404);
  });

  test('update changes fields; status change moves it to the bottom of the new column', async () => {
    const second = await request(app).post(`/api/projects/${projectId}/tasks`).set(auth(admin))
      .send({ title: 'Write copy', status: 'in_progress' });
    const res = await request(app).put(`/api/tasks/${taskId}`).set(auth(member))
      .send({ status: 'in_progress', priority: 'low' });
    expect(res.body.status).toBe('in_progress');
    expect(res.body.priority).toBe('low');
    expect(res.body.position).toBe(second.body.position + 1);
  });

  test('move places a task at the requested index and renumbers columns', async () => {
    const t3 = await request(app).post(`/api/projects/${projectId}/tasks`).set(auth(admin)).send({ title: 'QA pass' });
    const res = await request(app).patch(`/api/tasks/${t3.body.id}/move`).set(auth(member))
      .send({ status: 'in_progress', index: 0 });
    expect(res.statusCode).toBe(200);
    const col = res.body.filter((t) => t.status === 'in_progress');
    expect(col.map((t) => t.title)).toEqual(['QA pass', 'Write copy', 'Design homepage']);
    expect(col.map((t) => t.position)).toEqual([0, 1, 2]);
    expect(res.body.filter((t) => t.status === 'todo').length).toBe(0);
  });

  test('invalid move status is rejected', async () => {
    const res = await request(app).patch(`/api/tasks/${taskId}/move`).set(auth(member)).send({ status: 'archived' });
    expect(res.statusCode).toBe(400);
  });

  test('filters work', async () => {
    const res = await request(app).get(`/api/projects/${projectId}/tasks?search=copy`).set(auth(member));
    expect(res.body.length).toBe(1);
    const high = await request(app).get(`/api/projects/${projectId}/tasks?priority=low`).set(auth(member));
    expect(high.body.length).toBe(1);
  });

  test('only admin can delete tasks', async () => {
    expect((await request(app).delete(`/api/tasks/${taskId}`).set(auth(member))).statusCode).toBe(403);
    expect((await request(app).delete(`/api/tasks/${taskId}`).set(auth(admin))).statusCode).toBe(204);
    expect((await request(app).get(`/api/tasks/${taskId}`).set(auth(admin))).statusCode).toBe(404);
  });

  test('removing a member unassigns their tasks', async () => {
    const t = await request(app).post(`/api/projects/${projectId}/tasks`).set(auth(admin))
      .send({ title: 'Assigned to Bob', assignee_id: member.id });
    await request(app).delete(`/api/projects/${projectId}/members/${member.id}`).set(auth(admin));
    const after = await request(app).get(`/api/tasks/${t.body.id}`).set(auth(admin));
    expect(after.body.assignee_id).toBeNull();
  });
});

describe('User roles and cleanup', () => {
  test('admin can promote a user; last admin cannot be demoted', async () => {
    const promote = await request(app).put(`/api/users/${member.id}/role`).set(auth(admin)).send({ role: 'admin' });
    expect(promote.body.role).toBe('admin');
    await request(app).put(`/api/users/${member.id}/role`).set(auth(admin)).send({ role: 'member' });
    const last = await request(app).put(`/api/users/${admin.id}/role`).set(auth(admin)).send({ role: 'member' });
    expect(last.statusCode).toBe(400);
    const denied = await request(app).put(`/api/users/${admin.id}/role`).set(auth(member)).send({ role: 'member' });
    expect(denied.statusCode).toBe(403);
  });

  test('deleting a project removes its tasks', async () => {
    expect((await request(app).delete(`/api/projects/${projectId}`).set(auth(admin))).statusCode).toBe(204);
    expect((await request(app).get(`/api/projects/${projectId}`).set(auth(admin))).statusCode).toBe(404);
  });

  test('bad JSON gets a 400 and unknown routes a 404', async () => {
    const bad = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{oops');
    expect(bad.statusCode).toBe(400);
    expect((await request(app).get('/api/nothing')).statusCode).toBe(404);
  });
});
