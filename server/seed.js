// Fills the database with a demo team, 3 projects and 23 tasks.
// WARNING: this deletes ALL existing users, projects and tasks first.
// Run from the server folder:  node seed.js
require('dotenv').config({ quiet: true });

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to run: this script deletes every user, project and task.');
  process.exit(1);
}
const bcrypt = require('bcryptjs');
const db = require('./db');

const PASSWORD = 'password123';

const localDate = (d) => d.toLocaleDateString('en-CA');
const inDays = (n) => {
  if (n === null) return null;
  const d = new Date();
  d.setDate(d.getDate() + n);
  return localDate(d);
};

const USERS = [
  { key: 'nikitha', name: 'Nikitha D', email: 'admin@example.com', role: 'admin' },
  { key: 'arjun', name: 'Arjun K', email: 'arjun@example.com', role: 'member' },
  { key: 'priya', name: 'Priya S', email: 'priya@example.com', role: 'member' },
  { key: 'rahul', name: 'Rahul M', email: 'rahul@example.com', role: 'member' },
];

// task: [title, description, status, priority, due (days from today), assignee]
const PROJECTS = [
  {
    name: 'Website Redesign',
    description: 'Refresh the company website with a new look, faster pages and better accessibility.',
    members: ['nikitha', 'arjun', 'priya'],
    tasks: [
      ['Research competitor sites', 'Review five competitor websites and note what works well.', 'done', 'medium', -12, 'arjun'],
      ['Define brand guidelines', 'Colors, fonts and tone of voice for the new site.', 'done', 'high', -9, 'priya'],
      ['Wireframes for homepage', 'Low-fidelity layouts for desktop and mobile.', 'done', 'high', -6, 'priya'],
      ['Design homepage mockup', 'High-fidelity mockup based on the approved wireframes.', 'review', 'high', 1, 'priya'],
      ['Review accessibility checklist', 'Check contrast, keyboard navigation and alt text.', 'review', 'medium', 2, 'arjun'],
      ['Build responsive navbar', 'Collapsing menu for mobile with keyboard support.', 'in_progress', 'high', 3, 'arjun'],
      ['Write landing page copy', 'Headline, product blurbs and call-to-action text.', 'in_progress', 'medium', -2, 'nikitha'],
      ['Set up analytics', 'Add page view and conversion tracking.', 'todo', 'medium', 6, 'arjun'],
      ['Create contact form', 'Form with validation and spam protection.', 'todo', 'low', 10, 'arjun'],
      ['SEO audit', 'Meta tags, sitemap and page speed review.', 'todo', 'medium', 14, null],
    ],
  },
  {
    name: 'Mobile App Launch',
    description: 'Ship version 1.0 of the mobile app to both app stores.',
    members: ['nikitha', 'priya', 'rahul'],
    tasks: [
      ['Finalize app requirements', 'Sign off the feature list for version 1.0.', 'done', 'high', -14, 'nikitha'],
      ['Set up CI pipeline', 'Automated builds and tests on every pull request.', 'done', 'medium', -8, 'rahul'],
      ['Implement login screen', 'Email login with error handling and a reset link.', 'in_progress', 'high', 2, 'rahul'],
      ['Push notification service', 'Send reminders for due tasks.', 'in_progress', 'medium', -1, 'rahul'],
      ['App store screenshots', 'Five screenshots per device size.', 'review', 'low', 4, 'priya'],
      ['Beta tester onboarding', 'Invite 20 testers and collect feedback.', 'todo', 'medium', 9, 'priya'],
      ['Performance testing', 'Measure start-up time and memory use.', 'todo', 'high', 12, null],
      ['Write release notes', 'Plain-language summary of what is new.', 'todo', 'low', 16, 'nikitha'],
    ],
  },
  {
    name: 'Internal Tools Migration',
    description: 'Move the team off the old internal tools onto the new platform.',
    members: ['nikitha', 'arjun', 'rahul'],
    tasks: [
      ['Inventory existing tools', 'List every tool, owner and monthly cost.', 'done', 'low', -20, 'arjun'],
      ['Migrate reporting dashboard', 'Rebuild the weekly report on the new platform.', 'in_progress', 'high', 5, 'arjun'],
      ['Data export scripts', 'Export old records to CSV for import.', 'todo', 'medium', -3, 'rahul'],
      ['Train support team', 'Two workshops with recorded walkthroughs.', 'todo', 'medium', 21, 'nikitha'],
      ['Decommission old server', 'Shut down and archive the legacy server.', 'todo', 'low', 30, null],
    ],
  },
];

const seed = db.transaction(() => {
  db.exec(`
    DELETE FROM tasks;
    DELETE FROM project_members;
    DELETE FROM projects;
    DELETE FROM users;
    DELETE FROM sqlite_sequence;
  `);

  const hash = bcrypt.hashSync(PASSWORD, 10);
  const ids = {};
  const addUser = db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)');
  for (const u of USERS) ids[u.key] = Number(addUser.run(u.name, u.email, hash, u.role).lastInsertRowid);

  const addProject = db.prepare('INSERT INTO projects (name, description, owner_id) VALUES (?, ?, ?)');
  const addMember = db.prepare('INSERT INTO project_members (project_id, user_id) VALUES (?, ?)');
  const addTask = db.prepare(`
    INSERT INTO tasks (project_id, title, description, status, priority, due_date, assignee_id, position)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const project of PROJECTS) {
    const projectId = Number(addProject.run(project.name, project.description, ids.nikitha).lastInsertRowid);
    project.members.forEach((key) => addMember.run(projectId, ids[key]));

    const nextPosition = {};
    for (const [title, description, status, priority, due, who] of project.tasks) {
      const position = (nextPosition[status] = (nextPosition[status] ?? -1) + 1);
      addTask.run(projectId, title, description, status, priority, inDays(due), who ? ids[who] : null, position);
    }
  }
});

seed();

const taskCount = db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n;
console.log(`Demo data added: ${USERS.length} users, ${PROJECTS.length} projects, ${taskCount} tasks.\n`);
console.log('Log in with any of these (password for all: ' + PASSWORD + '):');
for (const u of USERS) console.log(`  ${u.role.padEnd(6)} ${u.email}`);
