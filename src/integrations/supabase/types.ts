export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      po_comments: {
        Row: {
          author: string | null
          body: string
          created_at: string
          id: string
          purchase_order_id: string
        }
        ComputedFields: never
        Insert: {
          author?: string | null
          body: string
          created_at?: string
          id?: string
          purchase_order_id: string
        }
        Update: {
          author?: string | null
          body?: string
          created_at?: string
          id?: string
          purchase_order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "po_comments_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      po_custom_statuses: {
        Row: {
          active: boolean
          created_at: string
          description: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          description?: string
          id?: string
          name: string
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      po_line_items: {
        Row: {
          created_at: string
          hsn_code: string | null
          id: string
          line_no: number
          other_details: string | null
          part_description: string | null
          part_number: string | null
          purchase_order_id: string
          quantity: number | null
          total_price: number | null
          unit: string | null
          unit_price: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hsn_code?: string | null
          id?: string
          line_no?: number
          other_details?: string | null
          part_description?: string | null
          part_number?: string | null
          purchase_order_id: string
          quantity?: number | null
          total_price?: number | null
          unit?: string | null
          unit_price?: number | null
        }
        Update: {
          created_at?: string
          hsn_code?: string | null
          id?: string
          line_no?: number
          other_details?: string | null
          part_description?: string | null
          part_number?: string | null
          purchase_order_id?: string
          quantity?: number | null
          total_price?: number | null
          unit?: string | null
          unit_price?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "po_line_items_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      po_projects: {
        Row: {
          active: boolean
          code: string
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      po_status: {
        Row: {
          current_stage: string
          custom_status_id: string | null
          grn_closed: boolean
          grn_closed_at: string | null
          invoice_date: string | null
          invoice_filename: string | null
          invoice_number: string | null
          invoice_pdf_path: string | null
          invoice_submitted: boolean
          invoice_submitted_at: string | null
          materials_received: boolean
          materials_received_at: string | null
          purchase_order_id: string
          receipt_date: string | null
          receipt_type: string
          receipt_unit: string | null
          received_quantity: number | null
          remark: string | null
          total_quantity: number | null
          updated_at: string
          updated_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          current_stage?: string
          custom_status_id?: string | null
          grn_closed?: boolean
          grn_closed_at?: string | null
          invoice_date?: string | null
          invoice_filename?: string | null
          invoice_number?: string | null
          invoice_pdf_path?: string | null
          invoice_submitted?: boolean
          invoice_submitted_at?: string | null
          materials_received?: boolean
          materials_received_at?: string | null
          purchase_order_id: string
          receipt_date?: string | null
          receipt_type?: string
          receipt_unit?: string | null
          received_quantity?: number | null
          remark?: string | null
          total_quantity?: number | null
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          current_stage?: string
          custom_status_id?: string | null
          grn_closed?: boolean
          grn_closed_at?: string | null
          invoice_date?: string | null
          invoice_filename?: string | null
          invoice_number?: string | null
          invoice_pdf_path?: string | null
          invoice_submitted?: boolean
          invoice_submitted_at?: string | null
          materials_received?: boolean
          materials_received_at?: string | null
          purchase_order_id?: string
          receipt_date?: string | null
          receipt_type?: string
          receipt_unit?: string | null
          received_quantity?: number | null
          remark?: string | null
          total_quantity?: number | null
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "po_status_custom_status_id_fkey"
            columns: ["custom_status_id"]
            isOneToOne: false
            referencedRelation: "po_custom_statuses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "po_status_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: true
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      po_status_history: {
        Row: {
          actor: string | null
          actor_user_id: string | null
          created_at: string
          current_stage: string
          event_name: string
          id: string
          previous_stage: string | null
          purchase_order_id: string
          remark: string | null
          snapshot: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          actor_user_id?: string | null
          created_at?: string
          current_stage: string
          event_name: string
          id?: string
          previous_stage?: string | null
          purchase_order_id: string
          remark?: string | null
          snapshot?: NonNullable<Json>
        }
        Update: {
          actor?: string | null
          actor_user_id?: string | null
          created_at?: string
          current_stage?: string
          event_name?: string
          id?: string
          previous_stage?: string | null
          purchase_order_id?: string
          remark?: string | null
          snapshot?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "po_status_history_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          created_at: string
          currency: string | null
          hsn_code: string | null
          id: string
          notes: string | null
          on_behalf_of: string | null
          original_filename: string | null
          part_description: string | null
          part_number: string | null
          pdf_path: string | null
          po_date: string | null
          po_number: string
          project_code: string
          project_name: string | null
          quantity: number | null
          raised_by: string | null
          requestor: string | null
          review_fields: string[]
          supplier_details: string | null
          supplier_name: string
          total_price: number | null
          unit_price: number | null
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string | null
          hsn_code?: string | null
          id?: string
          notes?: string | null
          on_behalf_of?: string | null
          original_filename?: string | null
          part_description?: string | null
          part_number?: string | null
          pdf_path?: string | null
          po_date?: string | null
          po_number: string
          project_code: string
          project_name?: string | null
          quantity?: number | null
          raised_by?: string | null
          requestor?: string | null
          review_fields?: string[]
          supplier_details?: string | null
          supplier_name: string
          total_price?: number | null
          unit_price?: number | null
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          currency?: string | null
          hsn_code?: string | null
          id?: string
          notes?: string | null
          on_behalf_of?: string | null
          original_filename?: string | null
          part_description?: string | null
          part_number?: string | null
          pdf_path?: string | null
          po_date?: string | null
          po_number?: string
          project_code?: string
          project_name?: string | null
          quantity?: number | null
          raised_by?: string | null
          requestor?: string | null
          review_fields?: string[]
          supplier_details?: string | null
          supplier_name?: string
          total_price?: number | null
          unit_price?: number | null
          uploaded_by?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      correct_po_status: {
        Args: {
          p_custom_status_id: string
          p_expected_version: number
          p_invoice_number: string
          p_po_id: string
          p_remark: string
          p_stage: string
          p_updated_by: string
        }
        Returns: undefined
      }
      create_po_with_items: { Args: { items: Json; po: Json }; Returns: string }
      update_po_workflow: {
        Args: { p_expected_version: number; p_po_id: string; p_update: Json }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
