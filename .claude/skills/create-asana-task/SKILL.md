---
name: create-asana-task
description: Create a task on Ricky's Asana board with Type, Priority, Due date and Assigned to AI set, and the description filled from this skill's template. Use when Ricky says /create-asana-task or asks to log a bug, feature, enhancement or refactor in Asana.
---

# Create an Asana task

Creates one task on the board named in `.env.example`, with its properties set and its
description written from `template.md` (beside this file). `$ARGUMENTS` is what Ricky wants the
task to be about; it may be a sentence or a full description.

## 1. Check the prerequisites, and stop if one fails

Check all three before writing anything, and report every failure at once, in one short message
that says what is missing and how to fix it. Do not create a task with missing properties.

1. **The Asana connector is connected.** Its tools (`create_tasks`, `get_project`) are in your
   tool list, loading them with tool search if they are deferred, and `get_project` answers for
   `ASANA_PROJECT_GID`. If not: "Connect the Asana connector, then run this again."
2. **The project and property GIDs are set.** Read `.env.example` at the repo root. Every key
   under the `# Asana` heading must have a value except those marked optional below. Name each
   empty key. GIDs are not secrets, which is why they live in the committed `.env.example`; never
   put an Asana token or any other secret there.
3. **The template is present.** `template.md` exists beside this file and holds the five
   headings in step 3. If not, name the file.

| Key | What it is |
|---|---|
| `ASANA_PROJECT_GID` | The board |
| `ASANA_SECTION_GID` | Optional: section new tasks land in; empty means the board's first section |
| `ASANA_FIELD_TYPE_GID` | The Type dropdown |
| `ASANA_TYPE_BUG_GID`, `_FEATURE_GID`, `_ENHANCEMENT_GID`, `_REFACTOR_GID` | Its options |
| `ASANA_FIELD_PRIORITY_GID` | The Priority dropdown |
| `ASANA_PRIORITY_CRITICAL_GID`, `_HIGH_GID`, `_MEDIUM_GID`, `_LOW_GID` | Its options |
| `ASANA_FIELD_ASSIGNED_TO_AI_GID` | Optional for now: the Assigned to AI field |
| `ASANA_ASSIGNED_TO_AI_YES_GID`, `_NO_GID` | Optional for now: its options |

Due date is the task's own due date (`due_on`), so it needs no GID.

## 2. Work out the properties

From `$ARGUMENTS` and the conversation:

- **Name:** a short title in sentence case that says what changes.
- **Type:** one of Bug, Feature, Enhancement, Refactor. A broken behaviour is a Bug; something
  new is a Feature; an improvement to something that works is an Enhancement; a code change with
  no behaviour change is a Refactor.
- **Priority:** one of Critical, High, Medium, Low.
- **Due date:** `YYYY-MM-DD`, only if Ricky gave one. Never invent a date.
- **Assigned to AI:** placeholder for now. Set it to No when its GIDs are set, and leave it
  unset when they are not.

Ask Ricky in one message for any of Type or Priority you cannot tell from what he wrote. Do not
guess Priority.

## 3. Fill the template

Read `template.md` and replace each `{placeholder}` with its content. Keep every heading in the
template's order, even when a section does not apply: write "N/A" under it (for example, Steps to
reproduce on a Feature). Write plain, specific sentences; put steps to reproduce as a numbered
list.

Send it as `html_notes`. Each heading is an H2 in bold, its content on the next line, and a blank
line between one heading's group and the next:

```
<body><h2><strong>Overview</strong></h2>The high level overview.

<h2><strong>Current behavior</strong></h2>...

<h2><strong>Steps to reproduce</strong></h2><ol><li>...</li></ol>

<h2><strong>Expected behavior</strong></h2>...

<h2><strong>Tech hint</strong></h2>...</body>
```

`html_notes` must be well-formed XML with one `<body>` root, and only Asana's allowed elements
(`h1`, `h2`, `strong`, `em`, `u`, `s`, `code`, `ol`, `ul`, `li`, `a`, `blockquote`, `pre`, `hr`).
Escape `&`, `<` and `>` in content.

## 4. Confirm, then create

Show Ricky the name, Type, Priority, Due date and the filled description, and create the task
only after he says yes. Then call `create_tasks` with:

- `default_project`: `ASANA_PROJECT_GID`
- the task's `name`, `html_notes`, `due_on` (when set), `section_id` (when `ASANA_SECTION_GID`
  is set), and `custom_fields` mapping each field GID to its option GID, for example
  `{"<ASANA_FIELD_TYPE_GID>": "<ASANA_TYPE_BUG_GID>", "<ASANA_FIELD_PRIORITY_GID>": "<ASANA_PRIORITY_HIGH_GID>"}`

If Asana refuses a custom field (a GID that is not on the board, or an option of another field),
say which key in `.env.example` is wrong. Do not retry without it.

Reply with the task's link (`permalink_url`) and its properties in one line.
