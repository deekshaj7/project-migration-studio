import { describe, expect, it } from "vitest";
import { uploadPeople } from "@/lib/upload-people";

describe("upload people", () => {
  it("allows upload without an uploader name and never invents one", () => {
    expect(uploadPeople({ raised_by: "Deeksha", on_behalf_of: "Rajesh" },
      { requester: "", onBehalfOf: "" }))
      .toEqual({ raised_by: "Deeksha", on_behalf_of: "Rajesh", uploaded_by: "" });
  });
  it("keeps PO requester, requesting on behalf of and uploader separate", () => {
    expect(uploadPeople({ raised_by: "PDF Creator", on_behalf_of: "PDF Beneficiary" },
      { requester: " Deeksha ", onBehalfOf: " Rajesh ", uploader: " Kiran " }))
      .toEqual({ raised_by: "Deeksha", on_behalf_of: "Rajesh", uploaded_by: "Kiran" });
  });
  it("uses printed names when the optional upload names are blank", () => {
    expect(uploadPeople({ raised_by: "Creator", on_behalf_of: "Beneficiary" },
      { requester: " ", onBehalfOf: "", uploader: "Kiran" }))
      .toEqual({ raised_by: "Creator", on_behalf_of: "Beneficiary", uploaded_by: "Kiran" });
  });
  it("never substitutes uploader for either missing requester", () => {
    expect(uploadPeople({ raised_by: null, on_behalf_of: null },
      { requester: "", onBehalfOf: "", uploader: "Kiran" }))
      .toEqual({ raised_by: "", on_behalf_of: "", uploaded_by: "Kiran" });
  });
});