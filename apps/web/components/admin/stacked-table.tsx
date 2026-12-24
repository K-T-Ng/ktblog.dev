// Below 640px each row of an admin list stacks into a block. The tables set
// explicit roles, which keep the table semantics that some browsers drop once
// `display` changes.
export const stackedRow =
  "max-sm:flex max-sm:flex-col max-sm:gap-1 max-sm:py-3";
export const stackedCell = "max-sm:p-0";
export const stackedDateCell = `${stackedCell} text-muted-foreground font-mono text-sm`;

export function ColumnLabel({ children }: { children: string }) {
  return <span className="sm:hidden">{children} </span>;
}
