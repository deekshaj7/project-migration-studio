<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

<!-- AGENT-MEMORY:BEGIN -->
- PO data access and file storage live in src/lib/po.ts; `fileStorage` is isolated so OneDrive can replace it later.
- No sign-in yet: purchase_orders, po_line_items and the private po-documents bucket allow public read/insert only; PDFs open via short-lived signed links.
- PO extraction runs server-only in src/lib/extract.functions.ts (AI Gateway call with the PDF attached, reads scanned pages); never move it to the browser.
- Search/filter logic lives in src/lib/search.ts (AND of conditions) and report formats in src/lib/export.ts; both use the full matching set, not visible rows.
- POs and line items save together through the create_po_with_items database function so a PO is never stored without its parts.
- PDF previews use client-loaded PDF.js canvases fed by signed-URL bytes (not native frames) to avoid sandboxed PDF-plugin limits; downloads use validated PDF blobs.
- PO list reads paginate through every database page before filtering/exporting so row limits cannot truncate reports.
- Project code, PO requester and on-behalf-of are typed by the uploader (src/lib/upload-people.ts), never read from the PDF, because printed contact/ship-to names are unreliable.
- Search box + filters live in src/components/po-search-controls.tsx and are shared by Search and Invoices/PO status; suggestions are per PO so choosing one opens that PO.
- PO checklist/comments live in src/lib/status.ts + po-status-panel.tsx; tick timestamps are set by a database trigger, and section grouping is groupByStatus (tested).
- App was migrated from an external archive; migration status is tracked in .lovable/migrate-external-project/ledger.json.
<!-- AGENT-MEMORY:END -->
