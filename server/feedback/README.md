# Feedback endpoint

Deployment notes for the endpoint behind the feedback form. It is self-hosted, runs on your own server behind your reverse proxy, and is set up once.

## What it does

Page form -> this container -> issue in a private GitHub repository.

The GitHub token stays off the page: it exists only in this container's environment, so visitors and their browsers never see it. Each issue carries the message, details like the app version and browser, and an email address to reply to when the visitor gave one. Visitor text is wrapped in fenced code blocks, so it cannot ping anyone or load images on GitHub. Screenshots (up to three PNG, JPEG or WebP files of at most 1 MB each, checked by their first bytes) are committed to `feedback-images/` in the same repository and shown in the issue. The container publishes no ports; only the reverse proxy reaches it.

## Setup

1. On GitHub, create the private repository that will receive the feedback.
2. Create a fine-grained personal access token. Give it access to that repository only, with the permissions "Issues: read and write" and "Contents: read and write" (screenshots people add are stored in the `feedback-images/` folder of that repository). Note the expiry date, because the form stops working when the token expires.
3. Create a `.env` file beside `compose.yml` and never commit it. It needs three lines: `GITHUB_TOKEN=<the token from step 2>`, `FEEDBACK_REPO=owner/name` and `PROXY_NETWORK=<the existing Docker network your reverse proxy can reach>`.
4. In `compose.yml`, set `ALLOWED_ORIGIN` to the site the form lives on, and `CLIENT_IP_HEADER` to the request header your reverse proxy sets to the visitor's address, for example `x-real-ip`.
5. Run `docker compose up -d --build`.
6. Expose it through your reverse proxy: container `feedback`, port `8080`, publicly and with no login required, because visitors are anonymous. The page posts to the address set in `ENDPOINT` in `src/ui/feedback.ts`.
7. Test from the live page and confirm the message arrives as an issue in the private repository.

Note: a plain request to the public address answers `{"ok":false}`, which is expected, since only the allowed site may post.

**Important:** have this endpoint running and reachable before you publish the page, otherwise the form shows an error to everyone.

## Limits

The caps live in `compose.yml`: `PER_IP_PER_HOUR` is how many messages one visitor may send per hour, and `PER_DAY` is how many messages everyone together may send per day, the hard stop that keeps a flood out of the inbox. Raise a cap there if real feedback hits it.

Counts are kept in memory, so a restart resets them. A caller reaching the server without the reverse proxy can fake the visitor header, so `PER_DAY` is the real limit. While `PER_DAY` is reached, nobody can send until the day resets.

## Interrupted sends

Update the endpoint first. New pages send an optional random `requestId` in the same JSON body and set `retry` after an uncertain result. Older servers ignore these fields and can still create duplicates. Old pages still work. For those pages the endpoint can only match identical unfinished submissions from the same IP. After success it treats another message without an ID as new.

The browser allows two minutes. The endpoint allows 60 seconds to receive the body and up to 50 seconds for GitHub, with each call limited to 10 seconds. Allow for both phases at the proxy. The page keeps the draft until success or a reload. Editing the message, email, kind, stars or pictures starts a new submission.

Run a single instance. It remembers up to 256 deliveries for one hour after the last attempt. Each record holds a digest or random identifier, progress and private screenshot links. It keeps no copy of the message or image bytes after processing. Up to eight requests can wait on one delivery. Joining ongoing work and replaying success cost no extra quota. Each new attempt that contacts GitHub, including a lookup, counts toward both limits. A full table rejects new submissions until space is available.

A retry reuses successful uploads. New pages use a stable digest and screenshot number as the filename so the endpoint can find the same file after a restart. Older pages keep the date prefix. Use the repository history to check upload dates. After a lost upload reply, the endpoint can verify the file at the same path by its Git blob hash. Abandoned uploads can remain in the private repository and its history.

If issue creation might have succeeded, the next attempt checks for a hidden marker in open and closed issues. Leave the marker in place. The check starts five minutes before the first attempt. If the endpoint has no record of that attempt, the browser supplies the elapsed time in `ageMs`. Without a valid age, the search starts with the latest issues and has no date filter.

A match confirms delivery. The endpoint checks up to three pages of 100 results, skipping pull requests and empty descriptions. If the search fails or the last page is still full, delivery stays uncertain. A negative check allows another POST only after a 30-second grace period and only on a manual retry. A delayed or edited issue, an older endpoint or independent instances can still lead to duplicates.

## Working with feedback

Issues arrive in the private repository. GitHub cannot transfer an issue from a private repository to a public one, so track a fix in the private repository, or copy the issue by hand to a public one, leaving out any email address it contains. The email the visitor gave, if any, is on the "Reply to" line of the issue.

## Troubleshooting

Read the logs with `docker compose logs`. At startup they name the Node version, repository, allowed origin, limits and client IP header; each new issue adds one line with its kind and screenshot count. Errors carry status codes or a generic failure message. Logs omit private links, request IDs and visitor text.

- `feedback: GitHub answered 401`: the token is wrong or expired. Put a fresh token in the `.env` file and run `docker compose up -d` again. Until then, the form shows an error on the page.
- `feedback: rate limit reached`: one of the caps was hit. If it blocks real feedback, raise the cap in `compose.yml`.
