# Sokana360 frontend - Codex working agreement

Sokana360 is one integrated healthcare operations platform. Medicaid credentialing, assignments, client workflows, contracts and payments belong to the same product; do not split them into separate products or duplicate the existing implementation.

## Before changing code
- Read the approved task ID, requirements and acceptance criteria from the Sokana Collective Pilot & Technology Governance Tracker. If the tracker is inaccessible, request the task specification; do not invent acceptance criteria.
- Inspect the relevant existing components and tests before implementing. Preserve already implemented Medicaid-readiness indicators, missing-NPI handling, Medicaid assignment enforcement and self-pay assignment behavior.
- Use one isolated branch or Codex worktree per independent task package. Avoid concurrent edits to the same component, routes, shared types or API contracts.
- Keep changes narrowly scoped. Do not perform unrelated refactors, modify secrets, or deploy.

## Implementation and verification
- Use the project's existing TypeScript/Vite/React conventions and package scripts, not outdated README template examples.
- For localized work, run targeted Vitest tests. Before proposing integration, run `npm run build` and the relevant existing checks; report any tests that were not run.
- Use fictional QA data only. Never include patient identifiers, insurance/member IDs, credentials, tokens or PHI in prompts, fixtures, logs, screenshots or PRs.
- If changing API contracts shared with the backend, document the contract and coordinate the paired backend PR before merging.

## Definition of Done
- A small, reviewable pull request references the task IDs and enumerates changed files.
- Include verification commands/results, known limitations, screenshots using fictional data where applicable, and a rollback note.
- Distinguish Implemented, Automated Tests Passed, DEV Verified, Stakeholder UAT Accepted and Production Released. Do not mark a task Done or change the tracker without verification and authorization.
- No direct production deployment, database mutation, real billing transaction or automatic merge. Human approval is required.

## Parallel execution safety
Suitable parallel tasks touch separate surfaces (e.g., UI copy vs notification templates). Never run overlapping changes to authentication, tenant authorization, assignment rules, payment behavior or shared migrations in independent agents without explicit integration coordination.
