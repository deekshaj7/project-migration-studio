import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const MAX_BYTES = 15 * 1024 * 1024;

const inputSchema = z.object({
  filename: z.string().min(1).max(255),
  base64: z.string().min(1).max(Math.ceil((MAX_BYTES * 4) / 3) + 16),
});

const nullableStr = { type: ["string", "null"] } as const;
const nullableNum = { type: ["number", "null"] } as const;

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["po_number", "po_date", "supplier_name", "currency", "supplier_details", "grand_total", "line_items", "uncertain_fields", "document_readable", "notes"],
  properties: {
    po_number: nullableStr,
    po_date: { type: ["string", "null"], description: "ISO date YYYY-MM-DD" },
    supplier_name: nullableStr,
    currency: { type: ["string", "null"], description: "ISO currency code like INR, USD, EUR if stated or clearly implied by a symbol" },
    supplier_details: { type: ["string", "null"], description: "Supplier address, GSTIN, contact, as printed" },
    grand_total: nullableNum,
    line_items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["part_number", "part_description", "hsn_code", "quantity", "unit", "unit_price", "total_price", "other_details"],
        properties: {
          part_number: nullableStr,
          part_description: nullableStr,
          hsn_code: nullableStr,
          quantity: nullableNum,
          unit: { type: ["string", "null"], description: "Unit of measure, e.g. Nos, Kg" },
          other_details: { type: ["string", "null"], description: "Other printed item details: delivery date, drawing no., revision, make, discount, tax" },
          unit_price: nullableNum,
          total_price: nullableNum,
        },
      },
    },
    uncertain_fields: {
      type: "array",
      items: { type: "string" },
      description: "Field keys whose values were hard to read or ambiguous, e.g. 'po_date' or 'line_items.0.hsn_code'",
    },
    document_readable: { type: "boolean", description: "false if the document is not a purchase order or is unreadable" },
    notes: { type: ["string", "null"], description: "Short note about problems reading the document, else null" },
  },
} as const;

export type ExtractedPO = {
  po_number: string | null;
  po_date: string | null;
  supplier_name: string | null;
  currency: string | null;
  supplier_details: string | null;
  grand_total: number | null;
  line_items: {
    part_number: string | null;
    part_description: string | null;
    hsn_code: string | null;
    quantity: number | null;
    unit: string | null;
    other_details: string | null;
    unit_price: number | null;
    total_price: number | null;
  }[];
  uncertain_fields: string[];
  document_readable: boolean;
  notes: string | null;
};

const PROMPT = `You are reading a supplier Purchase Order (PO) PDF for an engineering department.
Extract ONLY what is actually printed in the document. Never guess or invent values: use null when a field is not present.
- po_number: the PO / order number.
- po_date: the PO date, converted to YYYY-MM-DD.
- supplier_name: the supplier / vendor company (not the buyer).
- line_items: one entry per ordered part/item row. Numbers without currency symbols or thousands separators.
- The PDF may be a scan or photo: read the page images carefully (OCR) if there is no selectable text.
- grand_total: the overall PO total if printed.
List in uncertain_fields any value you are not confident about. Return JSON.`;

export const extractPoFromPdf = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => inputSchema.parse(data))
  .handler(async ({ data }): Promise<{ ok: true; result: ExtractedPO } | { ok: false; error: string }> => {
    const { generateResponse, GatewayError } = await import("@lovable.dev/ai-gateway");
    try {
      const res = await generateResponse({
        model: "openai/gpt-6-astra",
        input: [
          {
            role: "user",
            content: [
              { type: "input_file", filename: data.filename, file_data: `data:application/pdf;base64,${data.base64}` },
              { type: "input_text", text: PROMPT },
            ],
          },
        ],
        text: { format: { type: "json_schema", name: "purchase_order", strict: true, schema } },
      });
      let text = "";
      for (const item of (res as { output?: { type: string; content?: { type: string; text?: string }[] }[] }).output ?? []) {
        if (item.type !== "message") continue;
        for (const c of item.content ?? []) if (c.type === "output_text" && c.text) text += c.text;
      }
      if (!text) return { ok: false, error: "The document could not be read. Please try again or check the PDF." };
      return { ok: true, result: JSON.parse(text) as ExtractedPO };
    } catch (e) {
      if (e instanceof GatewayError) {
        console.error("PO extraction gateway error", e.code, e.httpStatus, e.ids);
        if (e.httpStatus === 402) return { ok: false, error: "AI credits are exhausted for this workspace. Add credits and try again." };
        if (e.httpStatus === 429) return { ok: false, error: "Too many requests right now. Please wait a minute and try again." };
        return { ok: false, error: "Automatic extraction failed. Please try again." };
      }
      console.error("PO extraction error", e);
      return { ok: false, error: "Automatic extraction failed. Please try again." };
    }
  });
