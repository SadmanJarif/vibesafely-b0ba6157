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
      admin_audit: {
        Row: {
          action: string
          admin_id: string | null
          created_at: string
          id: string
          payload: Json
          target_user_id: string | null
        }
        Insert: {
          action: string
          admin_id?: string | null
          created_at?: string
          id?: string
          payload?: Json
          target_user_id?: string | null
        }
        Update: {
          action?: string
          admin_id?: string | null
          created_at?: string
          id?: string
          payload?: Json
          target_user_id?: string | null
        }
        Relationships: []
      }
      api_keys: {
        Row: {
          created_at: string
          hash: string
          id: string
          last_used_at: string | null
          name: string
          prefix: string
          revoked_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          hash: string
          id?: string
          last_used_at?: string | null
          name: string
          prefix: string
          revoked_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          hash?: string
          id?: string
          last_used_at?: string | null
          name?: string
          prefix?: string
          revoked_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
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
      billing_tiers: {
        Row: {
          active: boolean
          created_at: string
          creem_product_id: string | null
          description: string | null
          features: Json
          id: string
          interval: string
          max_api_keys: number
          monthly_scans: number
          name: string
          org_seats: number
          price_cents: number
          priority_queue: boolean
          scheduled_scans: boolean
          slug: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          creem_product_id?: string | null
          description?: string | null
          features?: Json
          id?: string
          interval?: string
          max_api_keys?: number
          monthly_scans?: number
          name: string
          org_seats?: number
          price_cents?: number
          priority_queue?: boolean
          scheduled_scans?: boolean
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          creem_product_id?: string | null
          description?: string | null
          features?: Json
          id?: string
          interval?: string
          max_api_keys?: number
          monthly_scans?: number
          name?: string
          org_seats?: number
          price_cents?: number
          priority_queue?: boolean
          scheduled_scans?: boolean
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      blocked_attempts: {
        Row: {
          created_at: string
          host: string
          id: string
          ip: string | null
          reason: string
          source: string
          url: string
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          host: string
          id?: string
          ip?: string | null
          reason: string
          source?: string
          url: string
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          host?: string
          id?: string
          ip?: string | null
          reason?: string
          source?: string
          url?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      contact_submissions: {
        Row: {
          created_at: string
          email: string
          id: string
          message: string
          status: string
          topic: string
          updated_at: string
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          message: string
          status?: string
          topic?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          message?: string
          status?: string
          topic?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      coupon_redemptions: {
        Row: {
          amount_cents: number
          coupon_id: string
          id: string
          order_id: string | null
          redeemed_at: string
          user_id: string
        }
        Insert: {
          amount_cents?: number
          coupon_id: string
          id?: string
          order_id?: string | null
          redeemed_at?: string
          user_id: string
        }
        Update: {
          amount_cents?: number
          coupon_id?: string
          id?: string
          order_id?: string | null
          redeemed_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coupon_redemptions_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
        ]
      }
      coupons: {
        Row: {
          active: boolean
          applies_to_plan_slug: string | null
          assigned_user_id: string | null
          code: string
          created_at: string
          created_by: string | null
          description: string | null
          discount_type: string
          discount_value: number
          expires_at: string | null
          free_plan_days: number | null
          id: string
          max_per_user: number
          max_redemptions: number | null
          updated_at: string
        }
        Insert: {
          active?: boolean
          applies_to_plan_slug?: string | null
          assigned_user_id?: string | null
          code: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          discount_type: string
          discount_value?: number
          expires_at?: string | null
          free_plan_days?: number | null
          id?: string
          max_per_user?: number
          max_redemptions?: number | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          applies_to_plan_slug?: string | null
          assigned_user_id?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          discount_type?: string
          discount_value?: number
          expires_at?: string | null
          free_plan_days?: number | null
          id?: string
          max_per_user?: number
          max_redemptions?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      credit_grants: {
        Row: {
          amount: number
          created_at: string
          granted_by: string | null
          id: string
          note: string | null
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          granted_by?: string | null
          id?: string
          note?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          granted_by?: string | null
          id?: string
          note?: string | null
          user_id?: string
        }
        Relationships: []
      }
      csp_reports: {
        Row: {
          blocked_uri: string | null
          column_number: number | null
          created_at: string
          disposition: string | null
          document_uri: string | null
          effective_directive: string | null
          id: string
          ip_hash: string | null
          line_number: number | null
          referrer: string | null
          script_sample: string | null
          source_file: string | null
          status_code: number | null
          user_agent: string | null
          violated_directive: string | null
        }
        Insert: {
          blocked_uri?: string | null
          column_number?: number | null
          created_at?: string
          disposition?: string | null
          document_uri?: string | null
          effective_directive?: string | null
          id?: string
          ip_hash?: string | null
          line_number?: number | null
          referrer?: string | null
          script_sample?: string | null
          source_file?: string | null
          status_code?: number | null
          user_agent?: string | null
          violated_directive?: string | null
        }
        Update: {
          blocked_uri?: string | null
          column_number?: number | null
          created_at?: string
          disposition?: string | null
          document_uri?: string | null
          effective_directive?: string | null
          id?: string
          ip_hash?: string | null
          line_number?: number | null
          referrer?: string | null
          script_sample?: string | null
          source_file?: string | null
          status_code?: number | null
          user_agent?: string | null
          violated_directive?: string | null
        }
        Relationships: []
      }
      finding_overrides: {
        Row: {
          created_at: string
          finding_key: string
          host: string
          id: string
          reason: string | null
          state: string
          title: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          finding_key: string
          host: string
          id?: string
          reason?: string | null
          state: string
          title?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          finding_key?: string
          host?: string
          id?: string
          reason?: string | null
          state?: string
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ip_blocks: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          ip: string
          reason: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          ip: string
          reason?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          ip?: string
          reason?: string | null
        }
        Relationships: []
      }
      ip_events: {
        Row: {
          city: string | null
          country: string | null
          created_at: string
          event_type: string
          id: string
          ip: string
          meta: Json
          region: string | null
          ua: string | null
          user_id: string | null
        }
        Insert: {
          city?: string | null
          country?: string | null
          created_at?: string
          event_type: string
          id?: string
          ip: string
          meta?: Json
          region?: string | null
          ua?: string | null
          user_id?: string | null
        }
        Update: {
          city?: string | null
          country?: string | null
          created_at?: string
          event_type?: string
          id?: string
          ip?: string
          meta?: Json
          region?: string | null
          ua?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      newsletter_subscribers: {
        Row: {
          created_at: string
          email: string
          id: string
          source: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          source?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          source?: string | null
        }
        Relationships: []
      }
      notification_settings: {
        Row: {
          alert_severities: string[]
          created_at: string
          in_app_enabled: boolean
          updated_at: string
          user_id: string
          webhook_enabled: boolean
          webhook_url: string | null
        }
        Insert: {
          alert_severities?: string[]
          created_at?: string
          in_app_enabled?: boolean
          updated_at?: string
          user_id: string
          webhook_enabled?: boolean
          webhook_url?: string | null
        }
        Update: {
          alert_severities?: string[]
          created_at?: string
          in_app_enabled?: boolean
          updated_at?: string
          user_id?: string
          webhook_enabled?: boolean
          webhook_url?: string | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          read_at: string | null
          scan_id: string | null
          severity: string | null
          title: string
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          read_at?: string | null
          scan_id?: string | null
          severity?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          read_at?: string | null
          scan_id?: string | null
          severity?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_scan_id_fkey"
            columns: ["scan_id"]
            isOneToOne: false
            referencedRelation: "scans"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          active: boolean
          created_at: string
          description: string | null
          features: Json
          id: string
          interval: Database["public"]["Enums"]["plan_interval"]
          name: string
          price_cents: number
          slug: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          description?: string | null
          features?: Json
          id?: string
          interval?: Database["public"]["Enums"]["plan_interval"]
          name: string
          price_cents?: number
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string | null
          features?: Json
          id?: string
          interval?: Database["public"]["Enums"]["plan_interval"]
          name?: string
          price_cents?: number
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          banned: boolean
          created_at: string
          credits: number
          display_name: string | null
          email: string
          updated_at: string
          user_id: string
        }
        Insert: {
          banned?: boolean
          created_at?: string
          credits?: number
          display_name?: string | null
          email: string
          updated_at?: string
          user_id: string
        }
        Update: {
          banned?: boolean
          created_at?: string
          credits?: number
          display_name?: string | null
          email?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      purchases: {
        Row: {
          amount_cents: number
          coupon_id: string | null
          created_at: string
          creem_order_id: string | null
          currency: string
          id: string
          meta: Json
          plan_slug: string | null
          status: string
          user_id: string
        }
        Insert: {
          amount_cents?: number
          coupon_id?: string | null
          created_at?: string
          creem_order_id?: string | null
          currency?: string
          id?: string
          meta?: Json
          plan_slug?: string | null
          status?: string
          user_id: string
        }
        Update: {
          amount_cents?: number
          coupon_id?: string | null
          created_at?: string
          creem_order_id?: string | null
          currency?: string
          id?: string
          meta?: Json
          plan_slug?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchases_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
        ]
      }
      roasts: {
        Row: {
          breakdown: Json | null
          categories: Json
          counts: Json
          created_at: string
          findings_count: number
          grade: string
          host: string
          id: string
          is_public: boolean
          score: number
          technical_fact: string
          url: string
          user_id: string | null
          verdict: string
        }
        Insert: {
          breakdown?: Json | null
          categories?: Json
          counts?: Json
          created_at?: string
          findings_count?: number
          grade: string
          host: string
          id?: string
          is_public?: boolean
          score: number
          technical_fact: string
          url: string
          user_id?: string | null
          verdict: string
        }
        Update: {
          breakdown?: Json | null
          categories?: Json
          counts?: Json
          created_at?: string
          findings_count?: number
          grade?: string
          host?: string
          id?: string
          is_public?: boolean
          score?: number
          technical_fact?: string
          url?: string
          user_id?: string | null
          verdict?: string
        }
        Relationships: []
      }
      scan_audit: {
        Row: {
          action: string
          created_at: string
          id: string
          scan_id: string | null
          type: string
          url: string
          user_id: string | null
        }
        Insert: {
          action: string
          created_at?: string
          id?: string
          scan_id?: string | null
          type: string
          url: string
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          scan_id?: string | null
          type?: string
          url?: string
          user_id?: string | null
        }
        Relationships: []
      }
      scan_schedules: {
        Row: {
          consecutive_failures: number
          created_at: string
          enabled: boolean
          frequency: string
          host: string
          id: string
          last_critical: number
          last_grade: string | null
          last_high: number
          last_risk_level: string | null
          last_run_at: string | null
          last_scan_id: string | null
          last_score: number | null
          next_run_at: string
          scan_type: Database["public"]["Enums"]["scan_type"]
          updated_at: string
          url: string
          user_id: string
        }
        Insert: {
          consecutive_failures?: number
          created_at?: string
          enabled?: boolean
          frequency?: string
          host: string
          id?: string
          last_critical?: number
          last_grade?: string | null
          last_high?: number
          last_risk_level?: string | null
          last_run_at?: string | null
          last_scan_id?: string | null
          last_score?: number | null
          next_run_at?: string
          scan_type?: Database["public"]["Enums"]["scan_type"]
          updated_at?: string
          url: string
          user_id: string
        }
        Update: {
          consecutive_failures?: number
          created_at?: string
          enabled?: boolean
          frequency?: string
          host?: string
          id?: string
          last_critical?: number
          last_grade?: string | null
          last_high?: number
          last_risk_level?: string | null
          last_run_at?: string | null
          last_scan_id?: string | null
          last_score?: number | null
          next_run_at?: string
          scan_type?: Database["public"]["Enums"]["scan_type"]
          updated_at?: string
          url?: string
          user_id?: string
        }
        Relationships: []
      }
      scan_shares: {
        Row: {
          created_at: string
          created_by: string
          expires_at: string
          id: string
          revoked_at: string | null
          scan_id: string
          token: string
        }
        Insert: {
          created_at?: string
          created_by: string
          expires_at: string
          id?: string
          revoked_at?: string | null
          scan_id: string
          token: string
        }
        Update: {
          created_at?: string
          created_by?: string
          expires_at?: string
          id?: string
          revoked_at?: string | null
          scan_id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "scan_shares_scan_id_fkey"
            columns: ["scan_id"]
            isOneToOne: false
            referencedRelation: "scans"
            referencedColumns: ["id"]
          },
        ]
      }
      scanner_presets: {
        Row: {
          config: Json
          created_at: string
          description: string | null
          id: string
          is_default: boolean
          name: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          config: Json
          created_at?: string
          description?: string | null
          id?: string
          is_default?: boolean
          name: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          config?: Json
          created_at?: string
          description?: string | null
          id?: string
          is_default?: boolean
          name?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      scans: {
        Row: {
          authorization_ack_at: string | null
          correlated_findings: Json
          created_at: string
          engine_versions: Json
          engines_failed: Json
          error: string | null
          finished_at: string | null
          grade: string | null
          id: string
          next_run_at: string | null
          preset_id: string | null
          progress: Json
          results: Json | null
          score: number | null
          started_at: string | null
          status: Database["public"]["Enums"]["scan_status"]
          type: Database["public"]["Enums"]["scan_type"]
          updated_at: string
          url: string
          user_id: string
        }
        Insert: {
          authorization_ack_at?: string | null
          correlated_findings?: Json
          created_at?: string
          engine_versions?: Json
          engines_failed?: Json
          error?: string | null
          finished_at?: string | null
          grade?: string | null
          id?: string
          next_run_at?: string | null
          preset_id?: string | null
          progress?: Json
          results?: Json | null
          score?: number | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["scan_status"]
          type?: Database["public"]["Enums"]["scan_type"]
          updated_at?: string
          url: string
          user_id: string
        }
        Update: {
          authorization_ack_at?: string | null
          correlated_findings?: Json
          created_at?: string
          engine_versions?: Json
          engines_failed?: Json
          error?: string | null
          finished_at?: string | null
          grade?: string | null
          id?: string
          next_run_at?: string | null
          preset_id?: string | null
          progress?: Json
          results?: Json | null
          score?: number | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["scan_status"]
          type?: Database["public"]["Enums"]["scan_type"]
          updated_at?: string
          url?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scans_preset_id_fkey"
            columns: ["preset_id"]
            isOneToOne: false
            referencedRelation: "scanner_presets"
            referencedColumns: ["id"]
          },
        ]
      }
      security_fix_audit: {
        Row: {
          action: string
          admin_email: string | null
          admin_user_id: string
          changes: Json
          created_at: string
          finding_key: string
          host: string | null
          id: string
          scan_id: string | null
          scanner_name: string | null
          severity: string | null
          summary: string | null
          title: string | null
        }
        Insert: {
          action?: string
          admin_email?: string | null
          admin_user_id: string
          changes?: Json
          created_at?: string
          finding_key: string
          host?: string | null
          id?: string
          scan_id?: string | null
          scanner_name?: string | null
          severity?: string | null
          summary?: string | null
          title?: string | null
        }
        Update: {
          action?: string
          admin_email?: string | null
          admin_user_id?: string
          changes?: Json
          created_at?: string
          finding_key?: string
          host?: string | null
          id?: string
          scan_id?: string | null
          scanner_name?: string | null
          severity?: string | null
          summary?: string | null
          title?: string | null
        }
        Relationships: []
      }
      trust_slugs: {
        Row: {
          created_at: string
          host: string
          id: string
          slug: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          host: string
          id?: string
          slug: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          host?: string
          id?: string
          slug?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      usage_periods: {
        Row: {
          created_at: string
          id: string
          period_end: string
          period_start: string
          scans_used: number
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          period_end: string
          period_start: string
          scans_used?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          period_end?: string
          period_start?: string
          scans_used?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_subscriptions: {
        Row: {
          cancel_at_period_end: boolean
          created_at: string
          creem_customer_id: string | null
          creem_subscription_id: string | null
          current_period_end: string | null
          current_period_start: string | null
          grace_used_this_period: boolean
          legacy_free: boolean
          status: string
          tier_slug: string
          updated_at: string
          user_id: string
        }
        Insert: {
          cancel_at_period_end?: boolean
          created_at?: string
          creem_customer_id?: string | null
          creem_subscription_id?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          grace_used_this_period?: boolean
          legacy_free?: boolean
          status?: string
          tier_slug?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cancel_at_period_end?: boolean
          created_at?: string
          creem_customer_id?: string | null
          creem_subscription_id?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          grace_used_this_period?: boolean
          legacy_free?: boolean
          status?: string
          tier_slug?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_subscriptions_tier_slug_fkey"
            columns: ["tier_slug"]
            isOneToOne: false
            referencedRelation: "billing_tiers"
            referencedColumns: ["slug"]
          },
        ]
      }
    }
    Views: {
      admin_mrr_v: {
        Row: {
          active_subs: number | null
          mrr_cents: number | null
        }
        Relationships: []
      }
      admin_revenue_daily_v: {
        Row: {
          day: string | null
          orders: number | null
          revenue_cents: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      consume_scan_quota: { Args: { _user_id: string }; Returns: Json }
      get_user_tier: {
        Args: { _user_id: string }
        Returns: {
          active: boolean
          created_at: string
          creem_product_id: string | null
          description: string | null
          features: Json
          id: string
          interval: string
          max_api_keys: number
          monthly_scans: number
          name: string
          org_seats: number
          price_cents: number
          priority_queue: boolean
          scheduled_scans: boolean
          slug: string
          sort_order: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "billing_tiers"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
    }
    Enums: {
      app_role: "user" | "admin" | "superadmin" | "pro"
      plan_interval: "once" | "month" | "free"
      scan_status: "pending" | "running" | "complete" | "error" | "cancelled"
      scan_type: "starter" | "deep" | "continuous"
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
      app_role: ["user", "admin", "superadmin", "pro"],
      plan_interval: ["once", "month", "free"],
      scan_status: ["pending", "running", "complete", "error", "cancelled"],
      scan_type: ["starter", "deep", "continuous"],
    },
  },
} as const
