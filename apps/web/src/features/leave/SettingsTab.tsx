import { AdjustSection } from './AdjustSection';
import { HolidaysSection } from './HolidaysSection';
import { TypesSection } from './TypesSection';
import { WorkspaceSection } from './WorkspaceSection';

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
