# GitHub review publication

Use this procedure when no connected integration supports the complete review. Required tools: authenticated `gh` and a JSON serializer. All placeholders below are validated values, not literal commands to copy with raw user input. Store temporary artifacts outside the repository; preserve JSON newlines with file-writing tools, never shell interpolation.

## Read a complete snapshot

For a public GitHub URL, use `github.com`; for Enterprise use the validated, explicitly supplied host. Do not rely on `gh`'s implicit repository selection.

```bash
gh auth status --hostname <host>
gh api --hostname <host> user
gh api --hostname <host> repos/<owner>/<repo>/pulls/<number>
gh api --hostname <host> --paginate repos/<owner>/<repo>/pulls/<number>/files?per_page=100
gh api --hostname <host> -H 'Accept: application/vnd.github.v3.diff' repos/<owner>/<repo>/pulls/<number>
gh api --hostname <host> --paginate repos/<owner>/<repo>/pulls/<number>/reviews?per_page=100
gh api --hostname <host> --paginate repos/<owner>/<repo>/pulls/<number>/comments?per_page=100
gh api --hostname <host> --paginate repos/<owner>/<repo>/issues/<number>/comments?per_page=100
gh api --hostname <host> --paginate repos/<owner>/<repo>/commits/<head-sha>/check-runs?per_page=100
gh api --hostname <host> --paginate repos/<owner>/<repo>/commits/<head-sha>/statuses?per_page=100
```

Use subprocess argument arrays where available. If using a shell, quote the complete validated endpoint (especially query strings) and all other arguments. Do not print credentials or token-bearing remote URLs. Compare the authenticated login with `user.login` in the PR metadata before attempting approval/request-changes; GitHub does not permit those reviews on one's own PR.

Compare retrieved file counts with `changed_files`. API pagination alone does not remove provider file/diff limits. For missing patches or incomplete content, retrieve files at the base/head SHAs or inspect a temporary repository using the correct merge-base-to-head diff. For fork PRs, use the actual head repository/SHA; deleted files use the base snapshot. Never assume the local checkout matches. If completeness cannot be established, stop without publishing.

### Identify unresolved discussions

The flat REST comment list does not reliably identify resolved threads. Query GraphQL `repository.pullRequest.reviewThreads(first: 100, after: $cursor)` for `id`, `isResolved`, `isOutdated`, `path`, `line`, and `comments(first: 100)` with `body`, `url`, and `author { login }`. Request `pageInfo { hasNextPage endCursor }` for both connections; paginate threads and, separately, any truncated thread comments. Use `gh api graphql --hostname <host>` with a query file and structured variables or a serialized JSON input file; never interpolate PR text into the query.

Only describe a thread as unresolved when `isResolved` is false. Revalidate its finding against the current SHA; an outdated anchor does not itself prove the defect remains or was fixed. When thread resolution metadata is unavailable, state that limitation, assess the underlying concern from current code, and retain only independently confirmed findings. Do not treat every historical comment as an open blocker. See the [GitHub GraphQL pull request reference](https://docs.github.com/en/graphql/reference/pulls).

## Prepare one payload

Serialize an object like the following to a temporary JSON file. The sample SHA and paths are illustrative; replace them from the actual reviewed snapshot. Compute `event` according to the skill, rather than copying it from this example.

```json
{
  "commit_id": "0123456789abcdef0123456789abcdef01234567",
  "event": "REQUEST_CHANGES",
  "body": "<!-- code-review:0123456789abcdef0123456789abcdef01234567 -->\nSolicito alterações: foi identificado um problema de autorização.\n\nValidação: revisão estática; testes de runtime não executados.",
  "comments": [
    {
      "path": "src/resources/update.ts",
      "line": 42,
      "side": "RIGHT",
      "body": "issue (blocking, security): Valide o proprietário antes de atualizar\n\nO filtro usa apenas o ID enviado pelo cliente. Inclua o proprietário autenticado e teste a tentativa de alterar dados de outra conta."
    }
  ]
}
```

For approval without findings, use `event: "APPROVE"`, a meaningful summary and `comments: []`. Do not add fake inline comments to an otherwise clean PR.

Use the new path and new-file line numbering on `RIGHT`; for deleted files use the deleted path and old-file lines on `LEFT`. For a range, supply `start_line` and `start_side` only when the range is valid and contained in the same diff hunk. Prefer a single line otherwise. Findings outside commentable hunks go in the summary and still affect the event. Avoid the legacy `position` field.

## Submit and confirm

Refresh PR metadata and reviews just before the POST. Validate state, SHA, duplicate marker/account and absence of an existing pending review. Submit only if publication was requested:

```bash
gh api --hostname <host> --method POST \
  -H 'Accept: application/vnd.github+json' \
  repos/<owner>/<repo>/pulls/<number>/reviews \
  --input <absolute-temporary-payload.json>
```

Read back the review and its comments (paginated), using the returned review ID:

```bash
gh api --hostname <host> repos/<owner>/<repo>/pulls/<number>/reviews/<review-id>
gh api --hostname <host> --paginate repos/<owner>/<repo>/pulls/<number>/reviews/<review-id>/comments?per_page=100
```

Check returned `state`, `commit_id`, `html_url` and comment count/content against the intended payload. A successful local command without confirmed server state is not sufficient evidence of publication. Apply the stopping/retry policy from `SKILL.md`; retain the prepared review locally on failure and report its path. Clean up only temporary resources created by this run after successful delivery.

## Protocol references

- [OpenCode commands](https://opencode.ai/docs/commands/) and [agents](https://opencode.ai/docs/agents/) document the command/profile connection.
- [GitHub review API](https://docs.github.com/en/rest/pulls/reviews#create-a-review-for-a-pull-request) defines review events, payload fields and response states.
- [Conventional Comments](https://conventionalcomments.org/) defines labels and decorations; the stricter decision policy lives in `SKILL.md`.
