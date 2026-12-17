import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  assertResetPermitted,
  databaseUrlFromEnvText,
  evaluateDemoDatabaseUrl,
  readExpectedDemoPort,
  type DemoDatabaseProof,
} from './seed-guard';

const demoUrl = 'postgresql://devlab:devlab@localhost:5434/devlab?schema=public';

function proof(allowReset: boolean): DemoDatabaseProof {
  const parsed = evaluateDemoDatabaseUrl(demoUrl, 5434);
  if (!parsed.ok) {
    throw new Error(parsed.reason);
  }
  return {
    parsed: parsed.parsed,
    currentDatabase: 'devlab',
    currentUser: 'devlab',
    allowReset,
  };
}

describe('demo database URL guard', () => {
  it('accepts localhost and loopback demo URLs on the .env port', () => {
    const localhost = evaluateDemoDatabaseUrl(demoUrl, 5434);
    const loopback = evaluateDemoDatabaseUrl(
      'postgresql://devlab:secret@127.0.0.1:5434/devlab',
      5434,
    );
    assert.equal(localhost.ok, true);
    assert.equal(loopback.ok, true);
    if (localhost.ok) {
      assert.equal(localhost.parsed.database, 'devlab');
      assert.equal(localhost.parsed.user, 'devlab');
      assert.equal(localhost.parsed.port, 5434);
    }
  });

  it('rejects the e2e database, the test database, and prod names without connecting', () => {
    const cases = [
      'postgresql://devlab_e2e:devlab_e2e@localhost:5435/devlab_e2e',
      'postgresql://devlab:devlab@localhost:5434/devlab_test',
      'postgresql://devlab:devlab@localhost:5434/devlab_e2e',
      'postgresql://devlab:devlab@localhost:5434/production',
      'postgresql://devlab:devlab@localhost:5434/devlab_prod',
    ];
    for (const databaseUrl of cases) {
      const result = evaluateDemoDatabaseUrl(databaseUrl, 5434);
      assert.equal(result.ok, false, databaseUrl);
    }
  });

  it('rejects port 5435 even when the expected port matches it', () => {
    const result = evaluateDemoDatabaseUrl(
      'postgresql://devlab:devlab@localhost:5435/devlab',
      5435,
    );
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.match(result.reason, /5435/);
    }
  });

  it('rejects a non-local host, the wrong user, and a port that drifts from .env', () => {
    const host = evaluateDemoDatabaseUrl(
      'postgresql://devlab:devlab@db.internal:5434/devlab',
      5434,
    );
    const user = evaluateDemoDatabaseUrl(
      'postgresql://postgres:devlab@localhost:5434/devlab',
      5434,
    );
    const port = evaluateDemoDatabaseUrl('postgresql://devlab:devlab@localhost:5432/devlab', 5434);
    assert.equal(host.ok, false);
    assert.equal(user.ok, false);
    assert.equal(port.ok, false);
    if (!port.ok) {
      assert.match(port.reason, /port/i);
    }
  });

  it('reads DATABASE_URL from env text and ignores comments', () => {
    const value = databaseUrlFromEnvText(`
# comment
OTHER=1
DATABASE_URL="postgresql://devlab:devlab@localhost:5434/devlab?schema=public"
`);
    assert.equal(value, 'postgresql://devlab:devlab@localhost:5434/devlab?schema=public');
  });

  it('reads the repository demo port and refuses the e2e port', () => {
    const port = readExpectedDemoPort();
    assert.equal(port, 5434);
    assert.notEqual(port, 5435);
  });

  it('permits reset only for an approved proof with allowReset', () => {
    assert.doesNotThrow(() => assertResetPermitted(proof(true)));
    assert.throws(() => assertResetPermitted(proof(false)), /allowReset/);
    const unsafe = proof(true);
    unsafe.currentDatabase = 'devlab_e2e';
    assert.throws(() => assertResetPermitted(unsafe), /devlab_e2e/);
  });
});
