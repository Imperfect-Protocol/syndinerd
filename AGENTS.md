# Syndinerd Agent Workflow

## Task Bookkeeping

This project keeps a written trail of every task. Follow it for **every** task, before writing any code.

### Before starting a task

1. Choose a short, kebab-case task name, e.g. `navbar-centre-button`.
2. Open `docs/tasks/WORK.md` and append a new chapter for the task:
   ```md
   ## <Task name>

   - **Who:** <agent or person doing the task, e.g. Big Pickle>
   - **Started:** <YYYY-MM-DD>
   - **Status:** In progress
   - **Details:** [docs/tasks/<task-name>.md](<task-name>.md)
   ```
3. Write the detailed description of the task to `docs/tasks/<task-name>.md`. It must be specific enough to work from on its own: the goal, the current behaviour, the expected result, constraints, and any files or areas likely involved.
4. Point to that document from the `docs/tasks/WORK.md` chapter (the `Details` link above).

### While working

- Keep the chapter's `Status` honest: `In progress`, `Blocked` (with the reason), or `Done`.
- If the scope of the task changes materially, update the chapter and `docs/tasks/<task-name>.md` instead of starting a second chapter.

### When the task is complete

- Set the chapter's `Status` to `Done` and add a `Completed` date.
- Add a one-line summary of what actually changed.
- Never delete or rewrite a finished chapter; later tasks get their own chapter below it.

## WORK.md Structure

`docs/tasks/WORK.md` is a flat, chronological list of chapters — one per task, newest last. Each chapter has the same fields (`Who`, `Started`, `Status`, `Details`, `Completed` when done), so the file reads as a simple project log.
