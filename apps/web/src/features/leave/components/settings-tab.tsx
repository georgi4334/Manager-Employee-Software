import { AdjustSection } from './adjust-section';
import { HolidaysSection } from './holidays-section';
import { TypesSection } from './types-section';
import { WorkspaceSection } from './workspace-section';

/** HR/Admin: leave types and policies, holidays, privacy and balance corrections. */
export function SettingsTab({ currentYear }: { currentYear: number }) {
  return (
    <div className="space-y-4">
      <TypesSection />
      <HolidaysSection currentYear={currentYear} />
      <WorkspaceSection />
      <AdjustSection currentYear={currentYear} />
    </div>
  );
}
