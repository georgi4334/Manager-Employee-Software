import type { DashboardWidget } from '@intime/contracts';
import {
  type LucideIcon,
  ChartNoAxesCombined,
  Activity,
  Wallet,
  PieChart as PieChartIcon,
  CalendarRange,
  Building2,
  MapPin,
  Grid3x3,
  KanbanSquare,
  HeartPulse,
  Flag,
  ClipboardCheck,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { AbsenceTypesCard } from './absence-types-card';
import { AwayCard } from './away-card';
import { BudgetsCard } from './budgets-card';
import { DepartmentsCard } from './departments-card';
import { GoalStatusCard } from './goal-status-card';
import { HoursTrendCard } from './hours-trend-card';
import { ProjectHealthCard } from './project-health-card';
import { ReviewCycleCard } from './review-cycle-card';
import { TaskFlowCard } from './task-flow-card';
import { TopProjectsCard } from './top-projects-card';
import { WorkModeCard } from './work-mode-card';
import { WorkloadHeatmapCard } from './workload-heatmap-card';

export interface ChartWidgetDef {
  id: DashboardWidget;
  icon: LucideIcon;
  permission: string;
  Component: () => ReactNode;
}

/** The chart widgets, registered in `WIDGETS` (widgets.tsx). */
export const CHART_WIDGETS = {
  chart_hours_trend: {
    icon: ChartNoAxesCombined,
    permission: 'analytics.view_team',
    Component: HoursTrendCard,
  },
  chart_top_projects: {
    icon: Activity,
    permission: 'analytics.view_team',
    Component: TopProjectsCard,
  },
  chart_budgets: { icon: Wallet, permission: 'time.report_project', Component: BudgetsCard },
  chart_absence_types: {
    icon: PieChartIcon,
    permission: 'analytics.view_team',
    Component: AbsenceTypesCard,
  },
  chart_away: { icon: CalendarRange, permission: 'leave.view', Component: AwayCard },
  chart_departments: {
    icon: Building2,
    permission: 'analytics.view_team',
    Component: DepartmentsCard,
  },
  chart_work_mode: { icon: MapPin, permission: 'analytics.view_team', Component: WorkModeCard },
  chart_workload_heatmap: {
    icon: Grid3x3,
    permission: 'capacity.view',
    Component: WorkloadHeatmapCard,
  },
  chart_task_flow: { icon: KanbanSquare, permission: 'task.view', Component: TaskFlowCard },
  chart_project_health: {
    icon: HeartPulse,
    permission: 'project.view',
    Component: ProjectHealthCard,
  },
  chart_goal_status: {
    icon: Flag,
    permission: 'analytics.view_company',
    Component: GoalStatusCard,
  },
  chart_review_cycle: {
    icon: ClipboardCheck,
    permission: 'analytics.view_company',
    Component: ReviewCycleCard,
  },
} as const;
