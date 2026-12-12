# What's New

Before committing, check whether the changes affect people using Lithobox Creator. If they do, update `CHANGES` in `src/changes.ts` without waiting for a reminder.

- Describe what people can do or what now works better. Use short, everyday sentences. Familiar 3D printing terms are fine. Leave out programming terms and details of the fix.
- Include only changes that matter to people using the app. Skip internal work, tests, maintenance tasks and documentation-only edits.
- Keep the newest date first. Add to an existing day when appropriate. Write every item and any headline in English, German, French, Spanish and Italian.
- Check the wording against the actual behavior. Run the news tests and check the rendered list in each language.

Keep `CLAUDE.md` as a relative symlink to this file.

# Publishing changes

Wait for the user's final approval to commit and push. For routine changes, merge the approved work locally into `main`, test the combined result, then push `main` directly. For large changes, discuss the scope with the user and agree on a pull request before publishing.
