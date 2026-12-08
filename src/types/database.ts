export type UserRole = 'employee' | 'manager';

export type Sentiment = 'positive' | 'neutral' | 'concerned' | 'at_risk';

export interface Employee {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  manager_id: string | null;
}

export interface Checkin {
  id: string;
  employee_id: string;
  month: string;
  goals_progress: string;
  achievements: string;
  blockers: string;
  self_rating: number;
  created_at: string;
}

export interface AiSummary {
  id: string;
  checkin_id: string;
  summary: string;
  sentiment: Sentiment;
  flags: string[];
  action_items: string[];
  created_at: string;
}

export interface CheckinWithSummary extends Checkin {
  ai_summaries: AiSummary | AiSummary[] | null;
}

export interface TeamMemberPulse {
  employee: Employee;
  checkin: Checkin | null;
  aiSummary: AiSummary | null;
  previousCheckin: Checkin | null;
}
