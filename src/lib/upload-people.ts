/**
 * Project code, PO requester and "on behalf of" are typed by the uploader, never read from the PDF:
 * names printed on a PO (contact, ship-to attention) are not reliably the creator or requisitioner.
 */
export function uploadPeople(entered: { projectCode: string; requester: string; onBehalfOf: string; uploader?: string }) {
  return {
    project_code: entered.projectCode.trim(),
    raised_by: entered.requester.trim(),
    on_behalf_of: entered.onBehalfOf.trim(),
    uploaded_by: entered.uploader?.trim() || "",
  };
}

/** Required manual details before a PO can be saved. Returns field -> message. */
export function manualDetailErrors(entered: { projectCode: string; requester: string }) {
  const errs: { project_code?: string; raised_by?: string } = {};
  if (!entered.projectCode.trim()) errs.project_code = "Type the Project / WBS code";
  if (!entered.requester.trim()) errs.raised_by = "Type who raised this PO";
  return errs;
}
