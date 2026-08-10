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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value: Json
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Relationships: []
      }
      deposit_transactions: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          id: string
          lease_id: string
          method: string | null
          notes: string | null
          reason: string | null
          reference: string | null
          refund_status: string | null
          tenant_id: string
          transaction_date: string
          transaction_type: string
          updated_at: string
        }
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          lease_id: string
          method?: string | null
          notes?: string | null
          reason?: string | null
          reference?: string | null
          refund_status?: string | null
          tenant_id: string
          transaction_date?: string
          transaction_type: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          lease_id?: string
          method?: string | null
          notes?: string | null
          reason?: string | null
          reference?: string | null
          refund_status?: string | null
          tenant_id?: string
          transaction_date?: string
          transaction_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "deposit_transactions_lease_id_fkey"
            columns: ["lease_id"]
            isOneToOne: false
            referencedRelation: "leases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_transactions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          category: string
          created_at: string
          id: string
          mime_type: string | null
          notes: string | null
          size_bytes: number | null
          storage_path: string
          tenant_id: string
          title: string
          updated_at: string
          uploaded_by: string | null
        }
        Insert: {
          category?: string
          created_at?: string
          id?: string
          mime_type?: string | null
          notes?: string | null
          size_bytes?: number | null
          storage_path: string
          tenant_id: string
          title: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          mime_type?: string | null
          notes?: string | null
          size_bytes?: number | null
          storage_path?: string
          tenant_id?: string
          title?: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      gala_deposit_transactions: {
        Row: {
          amount: number
          buyer_id: string
          created_at: string
          created_by: string | null
          id: string
          method: string | null
          notes: string | null
          reason: string | null
          reference: string | null
          refund_status: string | null
          sale_id: string
          transaction_date: string
          transaction_type: string
          updated_at: string
        }
        Insert: {
          amount: number
          buyer_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          method?: string | null
          notes?: string | null
          reason?: string | null
          reference?: string | null
          refund_status?: string | null
          sale_id: string
          transaction_date?: string
          transaction_type: string
          updated_at?: string
        }
        Update: {
          amount?: number
          buyer_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          method?: string | null
          notes?: string | null
          reason?: string | null
          reference?: string | null
          refund_status?: string | null
          sale_id?: string
          transaction_date?: string
          transaction_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gala_deposit_transactions_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "gala_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      gala_loan_payments: {
        Row: {
          amount: number
          buyer_id: string
          created_at: string
          due_date: string
          id: string
          installment_no: number | null
          interest_component: number
          loan_id: string
          method: string | null
          notes: string | null
          paid_amount: number | null
          paid_date: string | null
          payment_type: string
          penalty_amount: number
          principal_component: number
          reference: string | null
          status: string
          updated_at: string
        }
        Insert: {
          amount: number
          buyer_id: string
          created_at?: string
          due_date: string
          id?: string
          installment_no?: number | null
          interest_component?: number
          loan_id: string
          method?: string | null
          notes?: string | null
          paid_amount?: number | null
          paid_date?: string | null
          payment_type?: string
          penalty_amount?: number
          principal_component?: number
          reference?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          buyer_id?: string
          created_at?: string
          due_date?: string
          id?: string
          installment_no?: number | null
          interest_component?: number
          loan_id?: string
          method?: string | null
          notes?: string | null
          paid_amount?: number | null
          paid_date?: string | null
          payment_type?: string
          penalty_amount?: number
          principal_component?: number
          reference?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gala_loan_payments_loan_id_fkey"
            columns: ["loan_id"]
            isOneToOne: false
            referencedRelation: "gala_loans"
            referencedColumns: ["id"]
          },
        ]
      }
      gala_loans: {
        Row: {
          buyer_id: string
          closed_at: string | null
          closed_reason: string | null
          created_at: string
          emi_amount: number
          id: string
          interest_method: string
          interest_rate: number
          notes: string | null
          outstanding_principal: number | null
          principal: number
          purpose: string | null
          sale_id: string
          start_date: string
          status: string
          tenure_months: number
          total_penalty: number
          updated_at: string
        }
        Insert: {
          buyer_id: string
          closed_at?: string | null
          closed_reason?: string | null
          created_at?: string
          emi_amount?: number
          id?: string
          interest_method?: string
          interest_rate?: number
          notes?: string | null
          outstanding_principal?: number | null
          principal: number
          purpose?: string | null
          sale_id: string
          start_date?: string
          status?: string
          tenure_months?: number
          total_penalty?: number
          updated_at?: string
        }
        Update: {
          buyer_id?: string
          closed_at?: string | null
          closed_reason?: string | null
          created_at?: string
          emi_amount?: number
          id?: string
          interest_method?: string
          interest_rate?: number
          notes?: string | null
          outstanding_principal?: number | null
          principal?: number
          purpose?: string | null
          sale_id?: string
          start_date?: string
          status?: string
          tenure_months?: number
          total_penalty?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gala_loans_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "gala_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      gala_sales: {
        Row: {
          booking_amount: number
          buyer_id: string
          created_at: string
          gala_id: string
          id: string
          notes: string | null
          sale_date: string
          sale_price: number
          status: string
          updated_at: string
        }
        Insert: {
          booking_amount?: number
          buyer_id: string
          created_at?: string
          gala_id: string
          id?: string
          notes?: string | null
          sale_date?: string
          sale_price?: number
          status?: string
          updated_at?: string
        }
        Update: {
          booking_amount?: number
          buyer_id?: string
          created_at?: string
          gala_id?: string
          id?: string
          notes?: string | null
          sale_date?: string
          sale_price?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gala_sales_gala_id_fkey"
            columns: ["gala_id"]
            isOneToOne: false
            referencedRelation: "galas"
            referencedColumns: ["id"]
          },
        ]
      }
      galas: {
        Row: {
          area_sqft: number
          created_at: string
          description: string | null
          floor: string | null
          gala_number: string
          id: string
          sale_price: number
          status: string
          updated_at: string
        }
        Insert: {
          area_sqft?: number
          created_at?: string
          description?: string | null
          floor?: string | null
          gala_number: string
          id?: string
          sale_price?: number
          status?: string
          updated_at?: string
        }
        Update: {
          area_sqft?: number
          created_at?: string
          description?: string | null
          floor?: string | null
          gala_number?: string
          id?: string
          sale_price?: number
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      leases: {
        Row: {
          created_at: string
          end_date: string | null
          id: string
          monthly_rent: number
          notes: string | null
          room_id: string
          security_deposit: number
          start_date: string
          status: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          end_date?: string | null
          id?: string
          monthly_rent: number
          notes?: string | null
          room_id: string
          security_deposit?: number
          start_date: string
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          end_date?: string | null
          id?: string
          monthly_rent?: number
          notes?: string | null
          room_id?: string
          security_deposit?: number
          start_date?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leases_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leases_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      loan_applications: {
        Row: {
          admin_note: string | null
          amount: number
          created_at: string
          eligibility_check: Json | null
          id: string
          notes: string | null
          purpose: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["loan_application_status"]
          tenant_id: string
          tenure_months: number
          updated_at: string
        }
        Insert: {
          admin_note?: string | null
          amount: number
          created_at?: string
          eligibility_check?: Json | null
          id?: string
          notes?: string | null
          purpose: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["loan_application_status"]
          tenant_id: string
          tenure_months: number
          updated_at?: string
        }
        Update: {
          admin_note?: string | null
          amount?: number
          created_at?: string
          eligibility_check?: Json | null
          id?: string
          notes?: string | null
          purpose?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["loan_application_status"]
          tenant_id?: string
          tenure_months?: number
          updated_at?: string
        }
        Relationships: []
      }
      loan_payments: {
        Row: {
          amount: number
          created_at: string
          due_date: string
          id: string
          installment_no: number | null
          interest_component: number
          loan_id: string
          method: string | null
          notes: string | null
          paid_amount: number | null
          paid_date: string | null
          payment_type: string
          penalty_amount: number
          principal_component: number
          reference: string | null
          status: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          amount: number
          created_at?: string
          due_date: string
          id?: string
          installment_no?: number | null
          interest_component?: number
          loan_id: string
          method?: string | null
          notes?: string | null
          paid_amount?: number | null
          paid_date?: string | null
          payment_type?: string
          penalty_amount?: number
          principal_component?: number
          reference?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          due_date?: string
          id?: string
          installment_no?: number | null
          interest_component?: number
          loan_id?: string
          method?: string | null
          notes?: string | null
          paid_amount?: number | null
          paid_date?: string | null
          payment_type?: string
          penalty_amount?: number
          principal_component?: number
          reference?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "loan_payments_loan_id_fkey"
            columns: ["loan_id"]
            isOneToOne: false
            referencedRelation: "loans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loan_payments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      loans: {
        Row: {
          closed_at: string | null
          closed_reason: string | null
          created_at: string
          emi_amount: number
          id: string
          interest_method: string
          interest_rate: number
          notes: string | null
          outstanding_principal: number | null
          principal: number
          purpose: string | null
          renewed_from_loan_id: string | null
          start_date: string
          status: string
          tenant_id: string
          tenure_months: number
          total_penalty: number
          updated_at: string
        }
        Insert: {
          closed_at?: string | null
          closed_reason?: string | null
          created_at?: string
          emi_amount?: number
          id?: string
          interest_method?: string
          interest_rate?: number
          notes?: string | null
          outstanding_principal?: number | null
          principal: number
          purpose?: string | null
          renewed_from_loan_id?: string | null
          start_date: string
          status?: string
          tenant_id: string
          tenure_months?: number
          total_penalty?: number
          updated_at?: string
        }
        Update: {
          closed_at?: string | null
          closed_reason?: string | null
          created_at?: string
          emi_amount?: number
          id?: string
          interest_method?: string
          interest_rate?: number
          notes?: string | null
          outstanding_principal?: number | null
          principal?: number
          purpose?: string | null
          renewed_from_loan_id?: string | null
          start_date?: string
          status?: string
          tenant_id?: string
          tenure_months?: number
          total_penalty?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "loans_renewed_from_loan_id_fkey"
            columns: ["renewed_from_loan_id"]
            isOneToOne: false
            referencedRelation: "loans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loans_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      phone_otps: {
        Row: {
          attempts: number
          code: string
          created_at: string
          expires_at: string
          id: string
          phone: string
          user_id: string
          verified: boolean
        }
        Insert: {
          attempts?: number
          code: string
          created_at?: string
          expires_at: string
          id?: string
          phone: string
          user_id: string
          verified?: boolean
        }
        Update: {
          attempts?: number
          code?: string
          created_at?: string
          expires_at?: string
          id?: string
          phone?: string
          user_id?: string
          verified?: boolean
        }
        Relationships: []
      }
      profiles: {
        Row: {
          address: string | null
          avatar_url: string | null
          blacklist_notes: string | null
          blacklisted: boolean
          company_name: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          kyc_status: Database["public"]["Enums"]["kyc_status"]
          nominee_name: string | null
          nominee_phone: string | null
          nominee_relation: string | null
          occupation: string | null
          office_address: string | null
          phone: string | null
          previous_rental_history: string | null
          reference_person_name: string | null
          reference_person_phone: string | null
          reference_person_relation: string | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          avatar_url?: string | null
          blacklist_notes?: string | null
          blacklisted?: boolean
          company_name?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          kyc_status?: Database["public"]["Enums"]["kyc_status"]
          nominee_name?: string | null
          nominee_phone?: string | null
          nominee_relation?: string | null
          occupation?: string | null
          office_address?: string | null
          phone?: string | null
          previous_rental_history?: string | null
          reference_person_name?: string | null
          reference_person_phone?: string | null
          reference_person_relation?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          avatar_url?: string | null
          blacklist_notes?: string | null
          blacklisted?: boolean
          company_name?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          kyc_status?: Database["public"]["Enums"]["kyc_status"]
          nominee_name?: string | null
          nominee_phone?: string | null
          nominee_relation?: string | null
          occupation?: string | null
          office_address?: string | null
          phone?: string | null
          previous_rental_history?: string | null
          reference_person_name?: string | null
          reference_person_phone?: string | null
          reference_person_relation?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      properties: {
        Row: {
          address: string | null
          amenities: string[]
          area_sqft: number
          booking_amount: number
          building: string | null
          code: string
          created_at: string
          created_by: string | null
          description: string | null
          floor: string | null
          gallery: Json
          id: string
          is_archived: boolean
          is_public: boolean
          max_down_payment: number | null
          min_down_payment: number
          name: string
          price_per_sqft: number
          public_slug: string | null
          status: string
          total_price: number
          type_id: string | null
          unit_number: string | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          amenities?: string[]
          area_sqft?: number
          booking_amount?: number
          building?: string | null
          code: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          floor?: string | null
          gallery?: Json
          id?: string
          is_archived?: boolean
          is_public?: boolean
          max_down_payment?: number | null
          min_down_payment?: number
          name: string
          price_per_sqft?: number
          public_slug?: string | null
          status?: string
          total_price?: number
          type_id?: string | null
          unit_number?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          amenities?: string[]
          area_sqft?: number
          booking_amount?: number
          building?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          floor?: string | null
          gallery?: Json
          id?: string
          is_archived?: boolean
          is_public?: boolean
          max_down_payment?: number | null
          min_down_payment?: number
          name?: string
          price_per_sqft?: number
          public_slug?: string | null
          status?: string
          total_price?: number
          type_id?: string | null
          unit_number?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "properties_type_id_fkey"
            columns: ["type_id"]
            isOneToOne: false
            referencedRelation: "property_types"
            referencedColumns: ["id"]
          },
        ]
      }
      property_audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity: string
          entity_id: string | null
          id: string
          meta: Json
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: string
          meta?: Json
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: string
          meta?: Json
        }
        Relationships: []
      }
      property_bookings: {
        Row: {
          admin_note: string | null
          booking_amount: number
          booking_date: string
          buyer_id: string
          created_at: string
          id: string
          notes: string | null
          property_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
        }
        Insert: {
          admin_note?: string | null
          booking_amount?: number
          booking_date?: string
          buyer_id: string
          created_at?: string
          id?: string
          notes?: string | null
          property_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          admin_note?: string | null
          booking_amount?: number
          booking_date?: string
          buyer_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          property_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_bookings_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_bookings_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      property_documents: {
        Row: {
          category: string
          created_at: string
          id: string
          mime_type: string | null
          owner_id: string
          property_id: string | null
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          sale_id: string | null
          size_bytes: number | null
          status: string
          storage_path: string
          title: string
          updated_at: string
          uploaded_by: string | null
        }
        Insert: {
          category: string
          created_at?: string
          id?: string
          mime_type?: string | null
          owner_id: string
          property_id?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sale_id?: string | null
          size_bytes?: number | null
          status?: string
          storage_path: string
          title: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          mime_type?: string | null
          owner_id?: string
          property_id?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          sale_id?: string | null
          size_bytes?: number | null
          status?: string
          storage_path?: string
          title?: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "property_documents_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_documents_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_documents_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "property_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      property_installments: {
        Row: {
          amount: number
          buyer_id: string
          created_at: string
          due_date: string
          id: string
          installment_no: number
          interest_component: number
          notes: string | null
          paid_amount: number
          paid_date: string | null
          penalty_amount: number
          principal_component: number
          sale_id: string
          status: string
          updated_at: string
        }
        Insert: {
          amount?: number
          buyer_id: string
          created_at?: string
          due_date: string
          id?: string
          installment_no: number
          interest_component?: number
          notes?: string | null
          paid_amount?: number
          paid_date?: string | null
          penalty_amount?: number
          principal_component?: number
          sale_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          buyer_id?: string
          created_at?: string
          due_date?: string
          id?: string
          installment_no?: number
          interest_component?: number
          notes?: string | null
          paid_amount?: number
          paid_date?: string | null
          penalty_amount?: number
          principal_component?: number
          sale_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_installments_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_installments_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "property_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      property_ledger_entries: {
        Row: {
          buyer_id: string
          created_at: string
          credit: number
          debit: number
          description: string | null
          entry_date: string
          entry_type: string
          id: string
          reference_id: string | null
          sale_id: string
        }
        Insert: {
          buyer_id: string
          created_at?: string
          credit?: number
          debit?: number
          description?: string | null
          entry_date?: string
          entry_type: string
          id?: string
          reference_id?: string | null
          sale_id: string
        }
        Update: {
          buyer_id?: string
          created_at?: string
          credit?: number
          debit?: number
          description?: string | null
          entry_date?: string
          entry_type?: string
          id?: string
          reference_id?: string | null
          sale_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_ledger_entries_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_ledger_entries_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "property_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      property_notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          kind: string
          link: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          kind?: string
          link?: string | null
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          kind?: string
          link?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      property_payments: {
        Row: {
          amount: number
          buyer_id: string
          created_at: string
          created_by: string | null
          id: string
          installment_id: string | null
          interest_component: number
          mode: string | null
          notes: string | null
          payment_date: string
          payment_type: string
          penalty_component: number
          principal_component: number
          receipt_no: string | null
          reference: string | null
          sale_id: string
          status: string
          updated_at: string
        }
        Insert: {
          amount: number
          buyer_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          installment_id?: string | null
          interest_component?: number
          mode?: string | null
          notes?: string | null
          payment_date?: string
          payment_type?: string
          penalty_component?: number
          principal_component?: number
          receipt_no?: string | null
          reference?: string | null
          sale_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          buyer_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          installment_id?: string | null
          interest_component?: number
          mode?: string | null
          notes?: string | null
          payment_date?: string
          payment_type?: string
          penalty_component?: number
          principal_component?: number
          receipt_no?: string | null
          reference?: string | null
          sale_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_payments_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_payments_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "property_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_payments_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "property_sales"
            referencedColumns: ["id"]
          },
        ]
      }
      property_sales: {
        Row: {
          agreement_no: string | null
          booking_amount: number
          booking_id: string | null
          buyer_id: string
          created_at: string
          custom_interval_months: number | null
          discount: number
          down_payment: number
          financed_amount: number
          frequency: string
          grace_days: number
          id: string
          installment_amount: number
          interest_method: string
          interest_rate: number
          notes: string | null
          penalty_type: string
          penalty_value: number
          processing_fee: number
          property_id: string
          sale_price: number
          start_date: string
          status: string
          tenure_count: number
          updated_at: string
        }
        Insert: {
          agreement_no?: string | null
          booking_amount?: number
          booking_id?: string | null
          buyer_id: string
          created_at?: string
          custom_interval_months?: number | null
          discount?: number
          down_payment?: number
          financed_amount?: number
          frequency?: string
          grace_days?: number
          id?: string
          installment_amount?: number
          interest_method?: string
          interest_rate?: number
          notes?: string | null
          penalty_type?: string
          penalty_value?: number
          processing_fee?: number
          property_id: string
          sale_price: number
          start_date?: string
          status?: string
          tenure_count?: number
          updated_at?: string
        }
        Update: {
          agreement_no?: string | null
          booking_amount?: number
          booking_id?: string | null
          buyer_id?: string
          created_at?: string
          custom_interval_months?: number | null
          discount?: number
          down_payment?: number
          financed_amount?: number
          frequency?: string
          grace_days?: number
          id?: string
          installment_amount?: number
          interest_method?: string
          interest_rate?: number
          notes?: string | null
          penalty_type?: string
          penalty_value?: number
          processing_fee?: number
          property_id?: string
          sale_price?: number
          start_date?: string
          status?: string
          tenure_count?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "property_sales_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "property_bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_sales_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "property_sales_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      property_types: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          slug: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      rent_payments: {
        Row: {
          amount: number
          created_at: string
          due_date: string
          id: string
          lease_id: string
          method: string | null
          notes: string | null
          paid_date: string | null
          reference: string | null
          status: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          amount: number
          created_at?: string
          due_date: string
          id?: string
          lease_id: string
          method?: string | null
          notes?: string | null
          paid_date?: string | null
          reference?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          due_date?: string
          id?: string
          lease_id?: string
          method?: string | null
          notes?: string | null
          paid_date?: string | null
          reference?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rent_payments_lease_id_fkey"
            columns: ["lease_id"]
            isOneToOne: false
            referencedRelation: "leases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rent_payments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rooms: {
        Row: {
          created_at: string
          description: string | null
          floor: string | null
          id: string
          monthly_rent: number
          room_number: string
          security_deposit: number
          status: string
          type: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          floor?: string | null
          id?: string
          monthly_rent?: number
          room_number: string
          security_deposit?: number
          status?: string
          type?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          floor?: string | null
          id?: string
          monthly_rent?: number
          room_number?: string
          security_deposit?: number
          status?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      tenant_family_members: {
        Row: {
          age: number | null
          created_at: string
          id: string
          name: string
          notes: string | null
          phone: string | null
          relation: string | null
          tenant_id: string
          updated_at: string
        }
        Insert: {
          age?: number | null
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          relation?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          age?: number | null
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          relation?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_family_members_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "tenant" | "buyer"
      kyc_status: "pending" | "verified" | "rejected"
      loan_application_status: "pending" | "approved" | "rejected" | "cancelled"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "tenant", "buyer"],
      kyc_status: ["pending", "verified", "rejected"],
      loan_application_status: ["pending", "approved", "rejected", "cancelled"],
    },
  },
} as const
