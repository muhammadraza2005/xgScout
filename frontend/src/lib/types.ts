export interface HealthResponse {
  status: "ok" | "degraded";
  service: string;
  version: string;
  sqlite_players_count: number;
  chroma_playbook_chunks: number;
  chroma_saved_reports: number;
  checkpoint_db_ready: boolean;
  gemini_api_key_configured: boolean;
  gemini_model: string;
}

export interface PlayerProfile {
  player_name: string;
  nation: string | null;
  pos_group: string | null;
  sub_position: string | null;
  squad: string;
  league: string;
  age: number | null;
  foot: string | null;
  height_in_cm: number | null;
  minutes: number;
  nineties: number | null;
  goals: number;
  assists: number;
  xg_p90: number | null;
  npxg_p90: number | null;
  xag_p90: number | null;
  sca_p90: number | null;
  prog_passes_p90: number | null;
  prog_carries_p90: number | null;
  pass_cmp_pct: number | null;
  succ_takeons_p90: number | null;
  tkl_int_p90: number | null;
  recoveries_p90: number | null;
  aerial_won_pct: number | null;
  yellow_cards: number;
  red_cards: number;
  market_value_eur_m: number | null;
  contract_expiration_date: string | null;
}

export interface PlayersMetadata {
  total_players: number;
  leagues: string[];
  pos_groups: string[];
  sub_positions: string[];
  sortable_metrics: string[];
}

export interface PlayerComparisonResponse {
  players_compared: string[];
  metrics: string[];
  comparison: Record<string, string | number | null>[];
  metric_leaders: Record<
    string,
    {
      leader: string;
      value: number;
      criterion: string;
    }
  >;
}

export interface KnowledgeChunk {
  chunk_id: string;
  source: string;
  doc_type: "playbook" | "past_report";
  role_title: string;
  section: string;
  content: string;
  similarity_score: number;
}

export interface ScoutingBrief {
  raw_request: string;
  target_role: string;
  position: string | null;
  sub_position: string | null;
  max_age: number | null;
  min_minutes: number;
  max_market_value_eur_m: number | null;
  preferred_foot: string | null;
  leagues: string[];
  tactical_system: string | null;
  shortlist_size: number;
}

export interface PlayerCandidate {
  player_name: string;
  squad: string;
  league: string;
  age: number | null;
  sub_position: string | null;
  foot: string | null;
  minutes: number;
  market_value_eur_m: number | null;
  contract_expiration_date: string | null;
  key_metrics: Record<string, number | null>;
  data_scout_rationale: string;
}

export interface TacticalEvaluation {
  player_name: string;
  target_role: string;
  tactical_fit_score: number;
  benchmark_alignment: string[];
  tactical_strengths: string[];
  tactical_concerns: string[];
  system_fit_summary: string;
}

export interface MarketRiskAssessment {
  player_name: string;
  market_value_eur_m: number | null;
  contract_expiration_date: string | null;
  contract_leverage: string;
  availability_status: string;
  injury_and_news_flags: string[];
  value_for_money_score: number;
  risk_level: "low" | "medium" | "high";
  risk_summary: string;
}

export interface RecommendedTarget {
  rank: number;
  player_name: string;
  squad: string;
  league: string;
  age: number | null;
  market_value_eur_m: number | null;
  overall_score: number;
  recommendation_tier: "Priority Sign" | "Strong Alternative" | "Monitor / Developmental";
  candidate_data: PlayerCandidate;
  tactical_evaluation: TacticalEvaluation;
  market_risk: MarketRiskAssessment;
  executive_verdict: string;
}

export interface ScoutingReport {
  brief: ScoutingBrief;
  executive_summary: string;
  recommendations: RecommendedTarget[];
  rejected_or_flagged_notes: string[];
  revision_count: number;
  generated_at: string;
}

export interface SessionSummary {
  thread_id: string;
  report_id: string | null;
  raw_request: string;
  target_role: string | null;
  status: "running" | "completed" | "failed";
  revision_count: number;
  top_recommendation: string | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface SessionDetailResponse {
  session: SessionSummary;
  checkpoint_steps: number;
  brief: ScoutingBrief | null;
  candidates: PlayerCandidate[];
  tactical_evaluations: TacticalEvaluation[];
  market_assessments: MarketRiskAssessment[];
  final_report: ScoutingReport | null;
  activity_log: string[];
  errors: string[];
}

export interface SquadSummary {
  squad: string;
  league: string;
  player_count: number;
  avg_age: number;
  total_goals: number;
  total_market_value_eur_m: number;
}

export interface SquadCompactPlayer {
  player_name: string;
  pos_group: string | null;
  sub_position: string | null;
  age: number | null;
  foot: string | null;
  minutes: number;
  goals: number;
  assists: number;
  npxg_p90: number | null;
  xag_p90: number | null;
  sca_p90: number | null;
  prog_passes_p90: number | null;
  prog_carries_p90: number | null;
  pass_cmp_pct: number | null;
  tkl_int_p90: number | null;
  aerial_won_pct: number | null;
  market_value_eur_m: number | null;
}

export interface SquadTacticalProfile {
  found: boolean;
  squad: string;
  league: string;
  squad_size: number;
  total_goals: number;
  total_market_value_eur_m: number;
  tactical_style_tags: string[];
  outfield_averages: {
    pass_cmp_pct: number;
    prog_passes_p90: number;
    prog_carries_p90: number;
    sca_p90: number;
    tkl_int_p90: number;
    aerial_won_pct: number;
  };
  core_xi: SquadCompactPlayer[];
  top_goal_threats: SquadCompactPlayer[];
  top_progression_hubs: SquadCompactPlayer[];
  top_chance_creators: SquadCompactPlayer[];
  statistical_vulnerabilities: {
    player_name: string;
    sub_position: string;
    trigger_type: string;
    detail: string;
  }[];
}

export interface MatchdayTacticalBriefing {
  opponent_squad: string;
  opponent_league: string;
  our_squad: string | null;
  our_formation: string;
  tactical_focus: string | null;
  tactical_style_tags: string[];
  squad_averages: Record<string, number>;
  opponent_style_summary: string;
  recommended_approach: string;
  in_possession_plan: string[];
  out_of_possession_pressing: string[];
  transition_guardrails: string[];
  key_threats: {
    player_name: string;
    sub_position: string | null;
    threat_category: string;
    evidence_metrics: string;
    availability_note: string;
    neutralization_plan: string;
  }[];
  vulnerabilities: {
    zone_or_phase: string;
    statistical_evidence: string;
    exploitation_plan: string;
  }[];
  live_team_news: Record<string, string | number | null>[];
  generated_at: string;
}

export interface SSEEventPayload {
  event:
    | "session_started"
    | "node_completed"
    | "report_ready"
    | "briefing_ready"
    | "error"
    | "done";
  thread_id: string;
  node: string | null;
  timestamp: string;
  logs: string[];
  errors: string[];
  data: Record<string, unknown>;
}
