# Repository rulesets

These JSON files are **applyable payloads** for GitHub **repository rulesets**
(`POST /repos/{owner}/{repo}/rulesets`). They are **not** read automatically by
GitHub — a file under `.github/rulesets/` has no effect until you apply it (via
the API or **Settings → Rules**). They exist so the policy is version-controlled
and reviewable.

| File | Target | Scope | Purpose |
|---|---|---|---|
| `main-protection.json` | branch | `main` / default | mirror branch: no delete; direct pushes restricted to admins; force update allowed so admins can re-sync with upstream |
| `dev-protection.json` | branch | `dev` | trunk: PR + ≥1 approval, linear history (squash/rebase), no force/delete, CodeQL gate; admin bypass for PRs |
| `tag-protection.json` | tag | all tags | immutable tags: no delete / no move; admins may manage |

## Prerequisites

- `dev-protection.json` includes a `code_scanning` (CodeQL) rule. It is only
  satisfiable if CodeQL runs — the `CodeQL` workflow
  (`.github/workflows/codeql.yml`) provides that. If you do not enable CodeQL,
  remove the `code_scanning` rule before applying.
- `RepositoryRole` `actor_id` `5` = repository **admin** (the bypass actor).

## Apply

```bash
# See what is currently enforced on the fork
gh api repos/choozm/n8n-nodes-playwright-automation/rulesets

# Create (apply) each payload
gh api --method POST repos/choozm/n8n-nodes-playwright-automation/rulesets \
  --input .github/rulesets/main-protection.json
gh api --method POST repos/choozm/n8n-nodes-playwright-automation/rulesets \
  --input .github/rulesets/dev-protection.json
gh api --method POST repos/choozm/n8n-nodes-playwright-automation/rulesets \
  --input .github/rulesets/tag-protection.json
```

To replace an existing ruleset instead of creating a duplicate, `PUT .../rulesets/<id>`
with the same payload, or delete the old one first:

```bash
gh api --method DELETE repos/choozm/n8n-nodes-playwright-automation/rulesets/<id>
```

> These files intentionally omit the response-only `id` / `source` / `source_type`
> fields, so they can be posted directly.
