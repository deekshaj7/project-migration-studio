/** Explicit upload metadata stays separate; blank names fall back to the PDF. */
export function uploadPeople(
  extracted: { raised_by: string | null; on_behalf_of: string | null },
  entered: { requester: string; onBehalfOf: string; uploader?: string },
) {
  return {
    raised_by: entered.requester.trim() || extracted.raised_by || "",
    on_behalf_of: entered.onBehalfOf.trim() || extracted.on_behalf_of || "",
    uploaded_by: entered.uploader?.trim() || "",
  };
}