import type { ChartNode } from '@intime/contracts';
import { Select, type SelectProps } from './select';

/** A select of active employees (from the chart data) with an empty choice. */
export function PersonSelect({
  people,
  emptyLabel,
  exclude,
  ...props
}: SelectProps & { people: readonly ChartNode[]; emptyLabel: string; exclude?: string }) {
  return (
    <Select {...props}>
      <option value="">{emptyLabel}</option>
      {people
        .filter((person) => person.id !== exclude)
        .map((person) => (
          <option key={person.id} value={person.id}>
            {person.firstName} {person.lastName}
          </option>
        ))}
    </Select>
  );
}
