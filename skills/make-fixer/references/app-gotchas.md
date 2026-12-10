# App Gotchas

Load before finalizing Google Sheets, Gmail, other Google app, or Fireberry (`powerlink:*`) modules. These mistakes save cleanly and only
fail, or silently misbehave, at run time. (Make AI Tools model slugs are in `references/ai.md`; monday.com is
covered by the `monday-make-modules` skill.)

## Google Sheets

- `valueInputOption` is required on add/update row and lives in **`mapper`**, not `parameters`. Use
  `"USER_ENTERED"`.
- On add row, also set `"insertDataOption": "INSERT_ROWS"`, or each run can overwrite the same fixed row.
- Row values are keyed by **zero-based column index**: `"values": {"0": "…", "1": "…"}`.
  - Column letters don't error; they write to the wrong place.
  - The app's own row-search filters *do* use letters. That's a different field, so don't apply one rule to
    the other.
- Read columns as ``{{1.`0`}}`` (A) and ``{{1.`1`}}`` (B).
  - Header-named fields exist with `includesHeaders`, but they break when a header is renamed.
  - Row metadata (`{{1.__ROW_NUMBER__}}`, `__SHEET__`, `__SPREADSHEET_ID__`) is how you write back to the
    row a trigger produced.
- Spreadsheet and sheet IDs are account data. Never guess an ID or assume `Sheet1`; take it from an existing
  blueprint or ask.

## Gmail vs other Google apps

Gmail (`google-email:*`) uses a **different connection type** from Sheets, Calendar and Drive. Being
connected to Google for Sheets does not cover Gmail. Some Gmail modules name the connection parameter
`account` instead of `__IMTCONN__`, so check an existing blueprint.

## Fireberry dropdowns

Fireberry (`powerlink:*`) modules output a dropdown's **value** in the field itself (`{{1.pcfStatus}}` → `4`)
and its **label** in a separate `<field>name` field (`{{1.pcfStatusname}}`).

- When writing a dropdown back, map the value field directly. Never build a label→value `switch()`; it only
  looks right while it falls through to its default.
- Don't infer the module's output from the raw Fireberry REST query, which returns labels. Check the
  module's `metadata.interface`.

### Query Objects (`powerlink:plquery`) on Query v3 since 9 Dec 2026

On 9 Dec 2026 Make moved Query Objects to Fireberry Query v3. When the module has a Fields list
(`mapper.fields` is an array, or any string other than `"*"`, including `"*,accountid_x"`):

- The list is ignored: every field comes back, plus `_id` and label companion fields.
- Dropdowns return the **code**, not the label (`statuscode` "לקוח פעיל" → `2`). The label is in a
  companion: `<field>name` for custom fields (`pcfsystemfield140name`), or the name without `code` for
  system code fields (`statuscode` → `status`, `gendercode` → `gender`). Lookups still return the GUID.
- Linked-record fields (names with `_`, e.g. `accountid_accountname`) come back **empty**, with no error.

IDs, dates, filters, sort and the single empty bundle on no match are unchanged. Runs stay green, so the
breakage is silent: filters and `util:Switcher`/`switch()`/`if()` comparing to label text stop matching,
and labels sent to messages, notes, Sheets or HTTP bodies become numbers or empty.

- Where a label is expected, map `{{ifempty(5.pcfXname; 5.pcfX)}}` (system fields:
  `{{ifempty(5.status; 5.statuscode)}}`). Where a Fireberry dropdown field wants the code, map the raw field.
- For linked-record data, add a second Query Objects on the related object filtered by its ID (no match
  still returns one empty bundle, so the route continues), or use Query v3 with explicit related fields.
  Don't rely on `_` fields from Query Objects.
- To audit: `make-fixer search --organization <id> --query "powerlink:plquery"`, then check modules with
  `mapper.fields` and everything downstream. To see whether a scenario changed, compare one run before and
  one after with `make-fixer executions ... --bundles` (module output, not run status). A regex for bare
  `5.pcfX` also flags already-fixed `ifempty(5.pcfXname; 5.pcfX)`; read the whole expression.

## Dates

- There is no `startOfDay()`/`endOfDay()`. Build day boundaries as `{{formatDate(now; "YYYY-MM-DD")}}T00:00:00Z`
  and `…T23:59:59Z`.
- Pass `formatNumber` both separators explicitly. Its defaults are a comma decimal and a period thousands
  separator.
