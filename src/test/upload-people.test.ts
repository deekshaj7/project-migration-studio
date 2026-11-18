import { describe, expect, it } from "vitest";
import { manualDetailErrors, uploadPeople } from "@/lib/upload-people";

describe("upload people", () => {
  it("uses only the typed project code, requester and on-behalf-of, trimmed", () => {
    expect(uploadPeople({ projectCode: " WBS-77 ", requester: " Deeksha ", onBehalfOf: " Rajesh ", uploader: " Kiran " }))
      .toEqual({ project_code: "WBS-77", raised_by: "Deeksha", on_behalf_of: "Rajesh", uploaded_by: "Kiran" });
  });
  it("leaves blank names blank instead of taking names printed in the PDF", () => {
    expect(uploadPeople({ projectCode: "", requester: " ", onBehalfOf: "" }))
      .toEqual({ project_code: "", raised_by: "", on_behalf_of: "", uploaded_by: "" });
  });
  it("requires project / WBS code and PO requester before saving", () => {
    expect(manualDetailErrors({ projectCode: " ", requester: "" })).toEqual({
      project_code: "Type the Project / WBS code", raised_by: "Type who raised this PO",
    });
    expect(manualDetailErrors({ projectCode: "WBS-1", requester: "Deeksha" })).toEqual({});
  });
});
