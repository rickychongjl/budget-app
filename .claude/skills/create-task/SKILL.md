---
name: create-task
description: Create a task in Ricky's Notion task database with Type, Priority, Due Date and Assigned to AI set, and the page body filled from this skill's template. Use when Ricky says /create-task or asks to log a bug, feature, enhancement or refactor.
---

# Create a task

Creates one page in the Notion database named in `.env.example`, with its properties set and its
body written from `template.md` (beside this file). `$ARGUMENTS` is what Ricky wants the task to
be about; it may be a sentence or a full description.

## 1. Check the prerequisites, and stop if one fails

Check all three before writing anything, and report every failure at once, in one short message
that says what is missing and how to fix it. Do not create a task with missing properties.

1. **The Notion connector is connected.** Its tools (`notion-fetch`, `notion-create-pages`) are
   in your tool list, loading them with tool search if they are deferred. If not: "Connect the
   Notion connector, then run this again."
2. **The database and property names are set and match.** Read `.env.example` at the repo root.
   Every key in the table below must have a value; name each empty one. Then fetch
   `collection://<NOTION_TASKS_DATA_SOURCE_ID>` and check that each property exists with the type
   shown, and that Type and Priority have the options listed in step 2. Name any that does not.
   These are IDs and names, not secrets, which is why they live in the committed `.env.example`;
   never put a Notion token or any other secret there.
3. **The template is present.** `template.md` exists beside this file and holds the five
   headings in step 3. If not, name the file.

| Key | Property type |
|---|---|
| `NOTION_TASKS_DATA_SOURCE_ID` | The database's data source |
| `NOTION_PROP_TYPE` | Select |
| `NOTION_PROP_PRIORITY` | Select |
| `NOTION_PROP_DUE_DATE` | Date |
| `NOTION_PROP_ASSIGNED_TO_AI` | Checkbox |

The title property and `Status` (which starts at Backlog) need no key.

## 2. Work out the properties

From `$ARGUMENTS` and the conversation:

- **Name:** a short title in sentence case that says what changes.
- **Type:** one of Bug, Feature, Enhancement, Refactor. A broken behaviour is a Bug; something
  new is a Feature; an improvement to something that works is an Enhancement; a code change with
  no behaviour change is a Refactor.
- **Priority:** one of Critical, High, Medium, Low.
- **Due Date:** `YYYY-MM-DD`, only if Ricky gave one. Never invent a date.
- **Assigned to AI:** placeholder for now: leave it unchecked unless Ricky says otherwise.

Ask Ricky in one message for any of Type or Priority you cannot tell from what he wrote. Do not
guess Priority.

## 3. Fill the template

Read `template.md` and replace each `{placeholder}` with its content. Keep the template exactly
as written otherwise: each heading is a bold H2, its content on the next line, and a `<p />`
(an empty line in Notion) between one heading's group and the next. Keep every heading in order,
even when a section does not apply: write "N/A" under it (for example, Steps to reproduce on a
Feature). Write plain, specific sentences; put steps to reproduce as a numbered list.

The body is Notion-flavored Markdown: escape a literal `<` in content as `\<`, and put file paths
and code in backticks, or Notion turns a name like `template.md` into a link to a website.

## 4. Confirm, then create

Show Ricky the name, Type, Priority, Due Date, Assigned to AI and the filled body, and create the
task only after he says yes. Then call `notion-create-pages` with the parent
`{"data_source_id": "<NOTION_TASKS_DATA_SOURCE_ID>"}` and one page:

- `properties`: the title property (from the fetched schema) set to the name;
  `<NOTION_PROP_TYPE>` and `<NOTION_PROP_PRIORITY>` set to the option names;
  `date:<NOTION_PROP_DUE_DATE>:start` set to the date and `date:<NOTION_PROP_DUE_DATE>:is_datetime`
  to `0`, only when there is a date; `<NOTION_PROP_ASSIGNED_TO_AI>` set to `__YES__` or `__NO__`.
- `content`: the filled template.

If Notion refuses a property, say which key in `.env.example` it came from. Do not retry
without it.

Reply with the page's link and its properties in one line.
