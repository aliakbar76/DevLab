import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { evaluateDatabaseUrlGuard } from './database-guard';
import { APPROVED_E2E_DB, E2E_ENV_MARKER } from './constants';

const approvedUrl = `postgresql://${APPROVED_E2E_DB.user}:${APPROVED_E2E_DB.password}@${APPROVED_E2E_DB.host}:${APPROVED_E2E_DB.port}/${APPROVED_E2E_DB.database}?schema=public`;

describe('assertApprovedE2eDatabaseUrl', () => {
  it('accepts the approved E2E URL with marker', () => {
    const result = evaluateDatabaseUrlGuard({
      databaseUrl: approvedUrl,
      envMarker: E2E_ENV_MARKER,
    });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.parsed.database, 'devlab_e2e');
      assert.equal(result.parsed.port, 5435);
      assert.equal(result.parsed.user, 'devlab_e2e');
    }
  });

  it('rejects missing marker', () => {
    const result = evaluateDatabaseUrlGuard({
      databaseUrl: approvedUrl,
      envMarker: null,
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.match(result.reason, /E2E_ENV_MARKER/);
    }
  });

  it('rejects development database URL without connecting', () => {
    const result = evaluateDatabaseUrlGuard({
      databaseUrl: 'postgresql://devlab:devlab@localhost:5434/devlab?schema=public',
      envMarker: E2E_ENV_MARKER,
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.match(result.reason, /Unsafe E2E database configuration/);
    }
  });

  it('rejects test database URL used by Vitest smoke', () => {
    const result = evaluateDatabaseUrlGuard({
      databaseUrl: 'postgresql://devlab:devlab@localhost:5433/devlab_test?schema=public',
      envMarker: E2E_ENV_MARKER,
    });
    assert.equal(result.ok, false);
  });

  it('rejects wrong port even with e2e-looking database name', () => {
    const result = evaluateDatabaseUrlGuard({
      databaseUrl: 'postgresql://devlab_e2e:devlab_e2e@localhost:5434/devlab_e2e?schema=public',
      envMarker: E2E_ENV_MARKER,
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.match(result.reason, /port/);
    }
  });

  it('rejects wrong credentials', () => {
    const result = evaluateDatabaseUrlGuard({
      databaseUrl: 'postgresql://devlab_e2e:wrong@localhost:5435/devlab_e2e?schema=public',
      envMarker: E2E_ENV_MARKER,
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.match(result.reason, /password/);
    }
  });

  it('rejects wrong user', () => {
    const result = evaluateDatabaseUrlGuard({
      databaseUrl: 'postgresql://devlab:devlab_e2e@localhost:5435/devlab_e2e?schema=public',
      envMarker: E2E_ENV_MARKER,
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.match(result.reason, /user/);
    }
  });
});
