-- Dedicated E2E role and database. Privileges are scoped to devlab_e2e only.
-- Runs once on empty volume. Orchestrator also ensures role/db on every cold start.
CREATE ROLE devlab_e2e LOGIN PASSWORD 'devlab_e2e';
CREATE DATABASE devlab_e2e OWNER devlab_e2e;
GRANT CONNECT ON DATABASE devlab_e2e TO devlab_e2e;
