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
      audit_log: {
        Row: {
          acao: string
          created_at: string
          detalhes: string | null
          entidade: string | null
          id: string
          user_id: string | null
          user_nome: string | null
        }
        ComputedFields: never
        Insert: {
          acao: string
          created_at?: string
          detalhes?: string | null
          entidade?: string | null
          id?: string
          user_id?: string | null
          user_nome?: string | null
        }
        Update: {
          acao?: string
          created_at?: string
          detalhes?: string | null
          entidade?: string | null
          id?: string
          user_id?: string | null
          user_nome?: string | null
        }
        Relationships: []
      }
      carga_history: {
        Row: {
          acao: string
          alteracao: string
          carga_id: string
          created_at: string
          id: string
          user_id: string | null
          user_nome: string | null
        }
        ComputedFields: never
        Insert: {
          acao: string
          alteracao: string
          carga_id: string
          created_at?: string
          id?: string
          user_id?: string | null
          user_nome?: string | null
        }
        Update: {
          acao?: string
          alteracao?: string
          carga_id?: string
          created_at?: string
          id?: string
          user_id?: string | null
          user_nome?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "carga_history_carga_id_fkey"
            columns: ["carga_id"]
            isOneToOne: false
            referencedRelation: "cargas"
            referencedColumns: ["id"]
          },
        ]
      }
      cargas: {
        Row: {
          agendamentos: string | null
          cidade_destino: string | null
          created_at: string
          created_by: string | null
          data_efetiva: string | null
          data_programada: string
          estado_destino: string
          id: string
          km: number
          metros_cubicos: number
          motorista: string
          motorista_id: string | null
          numero: string
          observacoes: string | null
          percentual: number
          status: Database["public"]["Enums"]["carga_status"]
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          agendamentos?: string | null
          cidade_destino?: string | null
          created_at?: string
          created_by?: string | null
          data_efetiva?: string | null
          data_programada: string
          estado_destino: string
          id?: string
          km?: number
          metros_cubicos?: number
          motorista: string
          motorista_id?: string | null
          numero: string
          observacoes?: string | null
          percentual?: number
          status?: Database["public"]["Enums"]["carga_status"]
          updated_at?: string
          valor?: number
        }
        Update: {
          agendamentos?: string | null
          cidade_destino?: string | null
          created_at?: string
          created_by?: string | null
          data_efetiva?: string | null
          data_programada?: string
          estado_destino?: string
          id?: string
          km?: number
          metros_cubicos?: number
          motorista?: string
          motorista_id?: string | null
          numero?: string
          observacoes?: string | null
          percentual?: number
          status?: Database["public"]["Enums"]["carga_status"]
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "cargas_motorista_id_fkey"
            columns: ["motorista_id"]
            isOneToOne: false
            referencedRelation: "motoristas"
            referencedColumns: ["id"]
          },
        ]
      }
      destinatarios_whatsapp: {
        Row: {
          ativo: boolean | null
          criado_em: string
          id: string
          nome: string | null
          numero: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          criado_em?: string
          id?: string
          nome?: string | null
          numero: string
        }
        Update: {
          ativo?: boolean | null
          criado_em?: string
          id?: string
          nome?: string | null
          numero?: string
        }
        Relationships: []
      }
      feriados: {
        Row: {
          cidade: string | null
          created_at: string
          created_by: string | null
          data: string
          id: string
          nome: string
          observacoes: string | null
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cidade?: string | null
          created_at?: string
          created_by?: string | null
          data: string
          id?: string
          nome: string
          observacoes?: string | null
          tipo?: string
          updated_at?: string
        }
        Update: {
          cidade?: string | null
          created_at?: string
          created_by?: string | null
          data?: string
          id?: string
          nome?: string
          observacoes?: string | null
          tipo?: string
          updated_at?: string
        }
        Relationships: []
      }
      notificacoes_whatsapp_carga: {
        Row: {
          carga_id: string
          chave_idempotencia: string | null
          criado_em: string
          enviado_em: string | null
          erro: string | null
          evento: string
          id: string
          mensagem: string | null
          metragem_cubica: number | null
          motorista: string | null
          numero: string
          regiao: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          carga_id: string
          chave_idempotencia?: string | null
          criado_em?: string
          enviado_em?: string | null
          erro?: string | null
          evento?: string
          id?: string
          mensagem?: string | null
          metragem_cubica?: number | null
          motorista?: string | null
          numero: string
          regiao?: string | null
          status?: string
        }
        Update: {
          carga_id?: string
          chave_idempotencia?: string | null
          criado_em?: string
          enviado_em?: string | null
          erro?: string | null
          evento?: string
          id?: string
          mensagem?: string | null
          metragem_cubica?: number | null
          motorista?: string | null
          numero?: string
          regiao?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "notificacoes_whatsapp_carga_carga_id_fkey"
            columns: ["carga_id"]
            isOneToOne: false
            referencedRelation: "cargas"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          lida: boolean
          mensagem: string
          para_admin: boolean
          para_user: string | null
          payload: Json | null
          tipo: string
          titulo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          lida?: boolean
          mensagem: string
          para_admin?: boolean
          para_user?: string | null
          payload?: Json | null
          tipo: string
          titulo: string
        }
        Update: {
          created_at?: string
          id?: string
          lida?: boolean
          mensagem?: string
          para_admin?: boolean
          para_user?: string | null
          payload?: Json | null
          tipo?: string
          titulo?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          id: string
          nome: string
          status: Database["public"]["Enums"]["user_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id: string
          nome: string
          status?: Database["public"]["Enums"]["user_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          nome?: string
          status?: Database["public"]["Enums"]["user_status"]
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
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
      entregas: {
        Row: {
          atualizado_em: string
          carga_id: string
          canhoto_path: string | null
          cidade: string | null
          cliente: string
          conclusao_latitude: number | null
          conclusao_longitude: number | null
          concluida_em: string | null
          contato_whatsapp: string | null
          criado_em: string
          distancia_km: number | null
          endereco: string
          estado: string | null
          id: string
          latitude: number | null
          longitude: number | null
          observacoes: string | null
          ordem: number
          status: string
          tempo_minutos: number | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          carga_id: string
          canhoto_path?: string | null
          cidade?: string | null
          cliente: string
          conclusao_latitude?: number | null
          conclusao_longitude?: number | null
          concluida_em?: string | null
          contato_whatsapp?: string | null
          criado_em?: string
          distancia_km?: number | null
          endereco: string
          estado?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          observacoes?: string | null
          ordem: number
          status?: string
          tempo_minutos?: number | null
        }
        Update: {
          atualizado_em?: string
          carga_id?: string
          canhoto_path?: string | null
          cidade?: string | null
          cliente?: string
          conclusao_latitude?: number | null
          conclusao_longitude?: number | null
          concluida_em?: string | null
          contato_whatsapp?: string | null
          criado_em?: string
          distancia_km?: number | null
          endereco?: string
          estado?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          observacoes?: string | null
          ordem?: number
          status?: string
          tempo_minutos?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "entregas_carga_id_fkey"
            columns: ["carga_id"]
            isOneToOne: false
            referencedRelation: "cargas"
            referencedColumns: ["id"]
          },
        ]
      }
      motoristas: {
        Row: {
          ativo: boolean
          atualizado_em: string
          criado_em: string
          id: string
          nome: string
          telefone: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          id?: string
          nome: string
          telefone?: string | null
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          criado_em?: string
          id?: string
          nome?: string
          telefone?: string | null
        }
        Relationships: []
      }
      user_feature_permissions: {
        Row: {
          feature: string
          granted_at: string
          granted_by: string | null
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          feature: string
          granted_at?: string
          granted_by?: string | null
          id?: string
          user_id: string
        }
        Update: {
          feature?: string
          granted_at?: string
          granted_by?: string | null
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_feature_permissions_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_feature_permissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_templates: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          chave: string
          texto: string
          titulo: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          chave: string
          texto: string
          titulo: string
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          chave?: string
          texto?: string
          titulo?: string
        }
        Relationships: []
      }
      viagens_motorista: {
        Row: {
          carga_id: string
          criado_em: string
          criado_por: string | null
          enviado_em: string | null
          expira_em: string
          id: string
          iniciado_em: string | null
          motorista_id: string
          revogada: boolean
          revogada_em: string | null
          token_hash: string
          token_prefixo: string
        }
        ComputedFields: never
        Insert: {
          carga_id: string
          criado_em?: string
          criado_por?: string | null
          enviado_em?: string | null
          expira_em?: string
          id?: string
          iniciado_em?: string | null
          motorista_id: string
          revogada?: boolean
          revogada_em?: string | null
          token_hash: string
          token_prefixo: string
        }
        Update: {
          carga_id?: string
          criado_em?: string
          criado_por?: string | null
          enviado_em?: string | null
          expira_em?: string
          id?: string
          iniciado_em?: string | null
          motorista_id?: string
          revogada?: boolean
          revogada_em?: string | null
          token_hash?: string
          token_prefixo?: string
        }
        Relationships: [
          {
            foreignKeyName: "viagens_motorista_carga_id_fkey"
            columns: ["carga_id"]
            isOneToOne: true
            referencedRelation: "cargas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "viagens_motorista_motorista_id_fkey"
            columns: ["motorista_id"]
            isOneToOne: false
            referencedRelation: "motoristas"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_edit_cargas: { Args: { _user_id: string }; Returns: boolean }
      concluir_entrega_motorista: {
        Args: {
          _canhoto_path: string
          _entrega_id: string
          _latitude?: number
          _longitude?: number
          _token: string
        }
        Returns: Json
      }
      enfileirar_aviso_cliente: {
        Args: { _carga_id: string; _entrega_id: string; _evento: string }
        Returns: Json
      }
      enfileirar_link_motorista: {
        Args: { _carga_id: string; _mensagem: string }
        Returns: Json
      }
      gerar_link_motorista: {
        Args: {
          _carga_id: string
          _dias_validade?: number
          _motorista_id: string
          _token_hash: string
        }
        Returns: Json
      }
      iniciar_percurso_motorista: {
        Args: { _token: string }
        Returns: Json
      }
      revogar_link_motorista: {
        Args: { _carga_id: string }
        Returns: boolean
      }
      validar_link_motorista: {
        Args: { _token: string }
        Returns: Json
      }
      viagem_por_token: {
        Args: { _token: string }
        Returns: {
          carga_id: string
          criado_em: string
          criado_por: string | null
          enviado_em: string | null
          expira_em: string
          id: string
          iniciado_em: string | null
          motorista_id: string
          revogada: boolean
          revogada_em: string | null
          token_hash: string
          token_prefixo: string
        }
      }
      has_feature_permission: {
        Args: { _feature: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_aprovado: { Args: { _user_id: string }; Returns: boolean }
      notify_admins: {
        Args: {
          _mensagem: string
          _payload?: Json
          _tipo: string
          _titulo: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "especial" | "padrao"
      carga_status: "aberta" | "fechada" | "carregada" | "em_rota" | "finalizada"
      user_status: "pendente" | "aprovado" | "rejeitado"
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
    Enums: {
      app_role: ["admin", "especial", "padrao"],
      carga_status: ["aberta", "fechada", "carregada", "em_rota", "finalizada"],
      user_status: ["pendente", "aprovado", "rejeitado"],
    },
  },
} as const
