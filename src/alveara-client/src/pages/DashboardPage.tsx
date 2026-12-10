import { PageHeader } from "../components/PageHeader";
import { useAuth } from "../contexts/AuthContext";
import { sessionToday } from "../time/practiceTime";
import { PracticeOwnerNotice } from "./dashboard/PracticeOwnerNotice";
import { SetupDashboardEntry } from "./setup/SetupEntry";
import { MyFollowUpsWidget, TodayScheduleWidget, UnreadMessagesWidget } from "./dashboard/DashboardWidgets";
import "./dashboard/Dashboard.css";

/**
 * ALV-N027 S3-01 (F-008, U-045; Amendment A3 R02): the real dashboard. Each widget renders only for a viewer who holds its permission, so it never calls an endpoint its viewer
 * lacks: Today's schedule (ViewSchedule), My follow-ups due (ViewFollowUps), Unread messages (every signed-in user). The Practice Owner notice is the existing conditional setup
 * notice, unchanged. There is no safety, generic-notification or backup widget (owner decision 01). "Today" is the practice day, never the browser's.
 */
export function DashboardPage() {
  const { hasPermission } = useAuth();
  const today = sessionToday();
  return (
    <>
      <PageHeader title="Dashboard" />
      <PracticeOwnerNotice />
      <SetupDashboardEntry />
      <div className="alv-dashboard-grid">
        {hasPermission("ViewSchedule") && <TodayScheduleWidget today={today} />}
        {hasPermission("ViewFollowUps") && <MyFollowUpsWidget today={today} />}
        <UnreadMessagesWidget />
      </div>
    </>
  );
}
