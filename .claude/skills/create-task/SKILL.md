---
name: create-task
description: Create a task in Ricky's Notion task database with Type, Priority, Due Date and Assigned to AI set, and the page body filled from this skill's template. Asks critical questions first when the task is unclear. Use when Ricky says /create-task or asks to log a bug, feature, enhancement or refactor.
---

# Create a task

Creates one page in the Notion database named in `.env.example`, with its properties set and its
body written from `template.md` (beside this file). `$ARGUMENTS` is what Ricky wants the task to
be about; it may be a sentence or a full description. An unclear ask gets questions before a
draft (step 2).

## 1. Check the prerequisites, and stop if one fails

Check all three before writing anything, and report every failure at once, in one short message
that says what is missing and how to fix it. Do not create a task with missing properties.

1. **The Notion connector is connected.** Its tools (`notion-fetch`, `notion-create-pages`) are
   in your tool list, loading them with tool search if they are deferred. If not: "Connect the
   Notion connector, then run this again."
2. **The database and property names are set and match.** Read `.env.example` at the repo root.
   Every key in the table below must have a value; name each empty one. Then fetch
   `collection://<NOTION_TASKS_DATA_SOURCE_ID>` and check that each property exists with the type
   shown, and that Type and Priority have the options listed in step 3. Name any that does not.
   These are IDs and names, not secrets, which is why they live in the committed `.env.example`;
   never put a Notion token or any other secret there.
3. **The template is present.** `template.md` exists beside this file and holds the five
   headings in step 4. If not, name the file.

| Key | Property type |
|---|---|
| `NOTION_TASKS_DATA_SOURCE_ID` | The database's data source |
| `NOTION_PROP_TYPE` | Select |
| `NOTION_PROP_PRIORITY` | Select |
| `NOTION_PROP_DUE_DATE` | Date |
| `NOTION_PROP_ASSIGNED_TO_AI` | Checkbox |

The title property and `Status` (which starts at Backlog) need no key.

## 2. Challenge the task until it is clear

Before drafting anything, read what Ricky wrote as a reviewer would: a task that two people could
build differently is not ready. Be critical. Do not fill a gap with a guess, and do not draft a
task that only restates a vague ask.

First answer what you can yourself, so you only ask what only Ricky knows: read the code, the
screen or endpoint the ask is about, `AGENTS.md`, `design-system/budget/MASTER.md` (and the page
file, for a screen), `docs/solution-design.md` and `docs/user-stories.md` as the ask needs.

Then check the ask against each of these, and note each one it leaves open:

- **Goal:** what problem it solves and for whom. "Make the Home page better" has no goal.
- **Scope:** which screens, endpoints or parts it touches, and what is out.
- **Behaviour:** what the user sees and does, specifically enough to test. For a Bug, the steps,
  what happens and what should happen instead; ask for the steps if they are missing.
- **Edge cases** that apply: offline, a past cycle, an empty state, the demo user, dark mode,
  small screens, a second device.
- **Design:** for a UI change, where it sits, which existing pattern it uses, and whether it
  matches MASTER and ports to iOS (`docs/ios-native-mapping.md`).
- **Rules:** whether it conflicts with an `AGENTS.md` rule or one of the "Decisions not to
  re-litigate". Say so plainly, and do not quietly design around a conflict.
- **Size:** whether it fits one PR of about 400 changed lines. If not, propose how to split it
  into several tasks.

If anything is open, ask before drafting, in one message:

- Number the questions, most important first, and ask at most five per round.
- Give each question your recommended answer or the options you see, so Ricky can reply "yes" or
  "2b". Say why when a choice has a cost.
- Push back where the ask looks wrong, too big or in conflict with a rule, and say what you would
  do instead.

Repeat until the goal, the behaviour and the scope are clear. If Ricky says to draft it anyway,
draft it and list what is still open under the Tech hint heading as "Open questions:".

## 3. Work out the properties

From `$ARGUMENTS` and the answers:

- **Name:** a short title in sentence case that says what changes.
- **Type:** one of Bug, Feature, Enhancement, Refactor. A broken behaviour is a Bug; something
  new is a Feature; an improvement to something that works is an Enhancement; a code change with
  no behaviour change is a Refactor.
- **Priority:** one of Critical, High, Medium, Low.
- **Due Date:** `YYYY-MM-DD`, only if Ricky gave one. Never invent a date.
- **Assigned to AI:** placeholder for now: leave it unchecked unless Ricky says otherwise.

Ask for Type or Priority with the step 2 questions when you cannot tell them from what Ricky
wrote. Do not guess Priority.

## 4. Fill the template

Read `template.md` and replace each `{placeholder}` with its content. Keep the template exactly
as written otherwise: each heading is a bold H2, its content on the next line, and a `<p />`
(an empty line in Notion) between one heading's group and the next. Keep every heading in order,
even when a section does not apply: write "N/A" under it (for example, Steps to reproduce on a
Feature). Write plain, specific sentences from the answers, never filler; put steps to reproduce as a
numbered list.

The body is Notion-flavored Markdown: escape a literal `<` in content as `\<`, and put file paths
and code in backticks, or Notion turns a name like `template.md` into a link to a website.

## 5. Confirm, then create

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
