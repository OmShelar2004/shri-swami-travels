# Security policy

## Reporting a vulnerability

Please do not post security vulnerabilities in public issues. Use GitHub's private vulnerability reporting for this repository, or contact the repository owner directly with a clear description and reproduction steps.

## Supported version

Only the latest version deployed from the protected default branch is supported.

## Security controls in this repository

- Production dependency auditing, tests, linting, and builds run in GitHub Actions.
- Gitleaks scans commits and full history for accidentally committed credentials.
- Dependabot creates update pull requests for npm packages and GitHub Actions.
- `.env*` files are ignored. Production secrets must be stored only in the deployment platform's secret manager.

## Maintainer checklist

- Require multi-factor authentication for GitHub, hosting, Supabase, email, and domain registrar accounts.
- Protect the default branch and require the security workflow to pass before merge.
- Review dependency update pull requests before merging them.
- Rotate credentials immediately if they are exposed or if access changes.
