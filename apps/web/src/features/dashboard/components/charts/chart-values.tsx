/** A screen-reader-only list of every value a chart shows (the "table view" of a figure). */
export function ChartValues({ label, items }: { label: string; items: string[] }) {
  return (
    <ul aria-label={label} className="sr-only">
      {items.map((text, i) => (
        <li key={i}>{text}</li>
      ))}
    </ul>
  );
}
