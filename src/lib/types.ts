export type Role = "student" | "owner" | "admin_counterpart" | "gensec" | "superadmin";
export type Severity = "urgent" | "routine" | "policy";
export type IssueStatus =
  | "open"
  | "in_progress"
  | "resolved_pending_confirmation"
  | "closed"
  | "reopened"
  | "declined";
export type IdeaStatus = "collecting" | "under_review" | "accepted" | "in_progress" | "done" | "declined";

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  batch: string | null;
  hostel: string | null;
  room: string | null;
  phone: string | null;
  role: Role;
  onboarded_at: string | null;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  description: string | null;
  owner_id: string | null;
  admin_counterpart_id: string | null;
  escalation_1_id: string | null;
  escalation_2_label: string;
  escalation_3_label: string;
  active: boolean;
  sort_order: number;
}

export interface Location {
  id: string;
  code: string;
  name: string;
  building: string | null;
  floor: number | null;
  type: "washroom" | "mess_counter" | "common_room" | "gym" | "other";
  active: boolean;
}

export interface PublicIssue {
  id: string;
  ref: string;
  title: string;
  description: string;
  category_id: string;
  category_name: string;
  admin_counterpart_id: string | null;
  category_owner_id: string | null;
  location_id: string | null;
  location_code: string | null;
  location_name: string | null;
  severity: Severity;
  status: IssueStatus;
  is_anonymous: boolean;
  source: "form" | "qr";
  reporter_id: string | null;
  reporter_name: string | null;
  is_mine: boolean;
  photo_url: string | null;
  owner_id: string | null;
  owner_name: string | null;
  due_at: string;
  interim_due_at: string | null;
  interim_replied_at: string | null;
  escalation_level: number;
  resolution_note: string | null;
  decline_reason: string | null;
  resolved_at: string | null;
  confirmed_at: string | null;
  closed_at: string | null;
  reopen_count: number;
  created_at: string;
  updated_at: string;
  is_overdue: boolean;
  interim_overdue: boolean;
  support_count: number;
}

export interface IssueEvent {
  id: number;
  issue_id: string;
  type: string;
  message: string | null;
  created_at: string;
  actor_id: string | null;
  actor_name: string | null;
}

export interface Idea {
  id: string;
  title: string;
  problem: string;
  proposed_change: string;
  who_benefits: string;
  needs_money: boolean;
  estimated_cost: number | null;
  author_id: string;
  status: IdeaStatus;
  vote_count: number;
  decision_note: string | null;
  decision_due_at: string | null;
  reached_threshold_at: string | null;
  decided_at: string | null;
  created_at: string;
}

export interface FundRound {
  id: string;
  name: string;
  budget: number;
  proposals_open_at: string;
  voting_opens_at: string;
  voting_closes_at: string;
  status: "draft" | "active" | "published";
  created_at: string;
}

export interface FundProposal {
  id: string;
  round_id: string;
  idea_id: string | null;
  title: string;
  description: string;
  cost: number;
  cost_verified_by: string | null;
  approved_for_ballot: boolean;
  created_at: string;
}

export interface FundResult {
  proposal_id: string;
  title: string;
  cost: number;
  points: number;
  rank: number;
  funded: boolean;
  budget_left: number;
}

export interface Notification {
  id: number;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export type ActionState = { ok?: boolean; error?: string; message?: string } | undefined;
