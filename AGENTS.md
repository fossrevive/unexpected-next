# AGENTS.md — unexpected-keyboard-next

FOSSRevive fork of Unexpected Keyboard (`io.github.fossrevive.unexpectednext` / `.dev`, coexisting side-by-side with `juloo.keyboard2`).

## Host Guards (MANDATORY)
- **GitHub API:** Use Python `urllib` + `git credential fill` (or `GITHUB_TOKEN` env) **ONLY**. NEVER invoke `gh.exe`.
- **Android / Gradle:** NEVER run local Android Gradle builds on JDK 27. Run tests and APK builds on GitHub Actions CI.
- **Secrets:** NEVER commit, print, or log keystores, signing passwords, API keys, or tokens.
- **Package IDs:** Keep side-by-side `io.github.fossrevive.unexpectednext` / `.dev` isolation intact; never change `applicationId` without explicit owner approval.
- **Release Tracks:** `nightly-*` builds are Obtainium-only and strictly excluded from F-Droid repos (`/repo` and `/dev/repo`).
- **Permanent Logs:** NEVER touch permanent `agy/logs/weekly/` or Gemini 9+1 logs.
- **Auth Safety:** NEVER automate Google OAuth login or account cycling.
- **RAM / Colibri:** Keep `colibri` off.

## Workflow Notes
- Default branch for fork work is `dev`; keep `gen_prefs.py` / generated resources in sync with `check-generated.yml`.
