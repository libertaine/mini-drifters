# GitHub Environment Setup Guide — `standalone-release-staging` (`R3D-1`)

**Repository:** `https://github.com/libertaine/mini-drifters`  
**Audit date:** December 7, 2026  
**Scope:** Required owner-administered GitHub repository environment configuration before dispatching `.github/workflows/stage-standalone-release.yml`.  
**Constraint respected:** No GitHub repository settings, environments, branch protections, or workflows were modified remotely during DECK-R3D.

---

## 1. Independently Verified Repository & Plan Facts

Verified read-only via `gh api` on December 7, 2026 (`baseline-repro/github-repo.json`, `github-environments.json`, `github-collaborators.json`, `github-main-protection.json`):

| Property | Live Verified Value |
| --- | --- |
| Repository | `libertaine/mini-drifters` |
| Visibility | **`public`** (`private: false`) |
| Owner | `libertaine` (`type: User`) |
| Collaborators | Solo maintainer: `libertaine` (`role_name: admin`, full permissions) |
| Default branch | `main` (protected: required status check `test`, `enforce_admins: true`, force pushes & deletions disabled) |
| Existing environments | `1` total: `github-pages` only (`custom_branch_policies: true`, allows branch `main`, `can_admins_bypass: true`) |
| `standalone-release-staging` environment | **DOES NOT EXIST YET** (must be created manually before merging or dispatching `stage-standalone-release.yml`) |
| Repository rulesets | `[]` (none) |

### Supported Protection Rules on This Repository

Because `libertaine/mini-drifters` is a **public** GitHub repository, **all standard GitHub Actions Environment deployment protection rules are supported on GitHub Free (and Pro/Team/Enterprise)**:

1. **Required reviewers** (up to 6 users/teams).
2. **Prevent self-review** (available, **but see solo-owner operational warning below**).
3. **Allow administrators to bypass configured protection rules** (can be **unchecked** so `can_admins_bypass: false`).
4. **Deployment branches and tags** -> **Selected branches and tags** (restricts environment access to specific branch/tag patterns such as `main` and `v*`).

> **CRITICAL: Do NOT dispatch `stage-standalone-release.yml` before creating this environment.**  
> If a workflow referencing `environment: standalone-release-staging` runs before the environment exists, GitHub automatically creates an **unprotected** environment with zero reviewers and no branch/tag restrictions.

> **CRITICAL SOLO-OWNER SETTING (`Prevent self-review`):**  
> Because `libertaine` is currently the **only** collaborator on `libertaine/mini-drifters`, **leave "Prevent self-review" UNCHECKED** while operating as a solo maintainer. Checking "Prevent self-review" on a 1-person repository blocks `libertaine` from approving their own manual `workflow_dispatch` runs (deadlocking deployment).  
> With **Required reviewers = `libertaine`**, **Allow administrators to bypass = UNCHECKED**, and **Prevent self-review = UNCHECKED**:
> - Every staging run still pauses in **`Waiting`** state and requires an explicit second confirmation (**Review deployments** -> **Approve and deploy**) before the job receives `contents: write` or runs a single step.
> - No automated trigger, pull request, non-reviewer, or non-matching branch/tag can enter the environment.
> - If a second trusted maintainer/reviewer account is later added as a repository collaborator, check **Prevent self-review** and add both accounts as required reviewers for strict dual-control separation of duties.

---

## 2. Exact Owner Setup Procedure (GitHub Web UI — Recommended)

Perform these steps as the repository owner (`libertaine`) **before** merging `stage-standalone-release.yml` to `main` or dispatching it:

1. Open **`https://github.com/libertaine/mini-drifters/settings/environments`**.
2. Click **New environment**.
3. Enter the exact name:
   ```text
   standalone-release-staging
   ```
   and click **Configure environment**.
4. Under **Deployment protection rules**:
   - Check **Required reviewers** and add **`libertaine`**.
   - **Uncheck** **Allow administrators to bypass configured protection rules** (so `can_admins_bypass` is `false`).
   - Leave **Prevent self-review** **unchecked** while `libertaine` is the sole collaborator *(check it only after adding a second reviewer account)*.
   - Leave **Wait timer** unchecked (optional; not required when Required reviewers is active).
   - Click **Save protection rules**.
5. Under **Deployment branches and tags**:
   - Change the dropdown from `All branches and tags` to **Selected branches and tags**.
   - Click **Add deployment branch or tag rule**:
     - Select **Branch**, enter `main`, click **Add rule**.
   - Click **Add deployment branch or tag rule** again:
     - Select **Tag**, enter `v*`, click **Add rule**.
6. Leave **Environment secrets** and **Environment variables** empty (the workflow uses only the scoped job `GITHUB_TOKEN` with `contents: write` and `actions: read`).

---

## 3. Read-Only Verification Command (Run After Setup)

After creating the environment in the Web UI, verify every protection rule with read-only `gh api` calls:

```bash
# 1. Verify environment exists, required reviewer is configured, and admin bypass is disabled
gh api repos/libertaine/mini-drifters/environments/standalone-release-staging \
  --jq '{
    name,
    can_admins_bypass,
    prevent_self_review,
    protection_rules: [.protection_rules[] | {type, reviewers: [(.reviewers // [])[] | .reviewer.login]}],
    deployment_branch_policy
  }'

# 2. Verify exact branch and tag rules (expect branch "main" and tag "v*")
gh api repos/libertaine/mini-drifters/environments/standalone-release-staging/deployment-branch-policies \
  --jq '[.branch_policies[] | {type, name}]'
```

Expected verified output:
- `name`: `"standalone-release-staging"`
- `can_admins_bypass`: `false`
- `protection_rules`: contains `{"type": "required_reviewers", "reviewers": ["libertaine"]}` and `{"type": "branch_policy"}`
- `deployment_branch_policy`: `{"protected_branches": false, "custom_branch_policies": true}`
- `branch_policies`: `[{"type": "branch", "name": "main"}, {"type": "tag", "name": "v*"}]`

---

## 4. Alternative Enforceable Approval Mechanism (If Visibility Changes to Private on GitHub Free)

GitHub disables Environment deployment protection rules (Required reviewers and custom branch/tag policies) on **private** repositories under the GitHub Free plan. While `libertaine/mini-drifters` is **public** (so native environment protection works directly), if the repository were ever made private without upgrading to GitHub Enterprise:

1. **Workflow-level safeguards remain enforced unconditionally** in `.github/workflows/stage-standalone-release.yml`:
   - Manual `workflow_dispatch` only (never triggered on push/PR).
   - Hard ref gate (`github.ref == 'refs/heads/main' || github.ref == format('refs/tags/{0}', inputs.release_tag)`).
   - Mandatory 4-way provenance binding (`release_tag` + `expected_source_sha` + passing `qualification_run_id` + `expected_archive_sha256` + peeled Git tag commit check).
   - Draft-only output (`--draft` + post-stage `isDraft == true` verification) and immutable uploads (no `--clobber`).
2. **Enforceable human approval fallback for private Free repos:**
   - Do **not** grant `stage-standalone-release.yml` unattended promotion authority; instead, stage the draft release directly from the owner's authenticated workstation after downloading and verifying the exact `standalone-linux.yml` artifact locally:
     ```bash
     # Download exact passing qualification artifact and verify SHA-256 locally
     gh run download <QUALIFICATION_RUN_ID> -n mini-drifters-v0.12.0-linux-x64 -D staged-release
     (cd staged-release && sha256sum -c mini-drifters-v0.12.0-linux-x64.tar.gz.sha256)
     # Create immutable DRAFT release bound to exact commit (never publishes)
     gh release create v0.12.0 \
       staged-release/mini-drifters-v0.12.0-linux-x64.tar.gz \
       staged-release/mini-drifters-v0.12.0-linux-x64.tar.gz.sha256 \
       staged-release/mini-drifters-v0.12.0-linux-x64.manifest.json \
       staged-release/THIRD-PARTY-LICENSES.md \
       --draft --target <EXPECTED_SOURCE_SHA> --title "Mini Drifters v0.12.0" --notes-file docs/RELEASE-v0.12.0.md
     ```
   - Final publication from Draft -> Published Release always remains an explicit manual owner action in GitHub Releases regardless of staging path.
