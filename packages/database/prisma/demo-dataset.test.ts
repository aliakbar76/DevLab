import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildDemoDataset } from './demo-dataset';

describe('demo dataset', () => {
  it('builds a stable educational catalog around the baseline ids', () => {
    const dataset = buildDemoDataset();
    const again = buildDemoDataset();

    assert.equal(dataset.users.length, 20);
    assert.equal(dataset.projects.length, 14);
    assert.equal(dataset.tasks.length, 120);
    assert.ok(dataset.memberships.length >= 50 && dataset.memberships.length <= 60);

    assert.equal(dataset.users[0]?.id, 'clseeduser000000000000001');
    assert.equal(dataset.users[0]?.name, 'Ava Chen');
    assert.ok(dataset.projects.some((project) => project.id === 'clseedproj000000000000001'));
    assert.ok(dataset.projects.some((project) => project.name === 'Developer Experience'));

    const avaProjects = dataset.memberships.filter(
      (membership) => membership.userId === 'clseeduser000000000000001',
    );
    assert.ok(avaProjects.length >= 8);

    const empty = dataset.projects.filter(
      (project) => !dataset.tasks.some((task) => task.projectId === project.id),
    );
    assert.equal(empty.length, 2);
    assert.ok(dataset.tasks.some((task) => task.assigneeId === null));

    assert.deepEqual(
      dataset.tasks.map((task) => [task.id, task.updatedAt.toISOString()]),
      again.tasks.map((task) => [task.id, task.updatedAt.toISOString()]),
    );
  });
});
