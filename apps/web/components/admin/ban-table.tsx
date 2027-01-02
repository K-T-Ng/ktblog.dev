import { DateLabel } from "@/components/date-label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Ban } from "@/lib/api/admin";
import { PROVIDER_NAMES } from "@/lib/provider-names";

import { LiftBanButton } from "./lift-ban-button";
import {
  ColumnLabel,
  stackedCell,
  stackedDateCell,
  stackedRow,
} from "./stacked-table";

/** `path` is where this table is shown, for the way back after signing in. */
export function BanTable({ bans, path }: { bans: Ban[]; path: string }) {
  return (
    <Table role="table" className="max-sm:block">
      <TableHeader role="rowgroup" className="max-sm:sr-only">
        <TableRow role="row">
          <TableHead role="columnheader">User</TableHead>
          <TableHead role="columnheader">Provider</TableHead>
          <TableHead role="columnheader">Banned on</TableHead>
          <TableHead role="columnheader">
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody role="rowgroup" className="max-sm:block">
        {bans.map(({ id, displayName, provider, createdAt }) => (
          <TableRow key={id} role="row" className={stackedRow}>
            <TableCell role="cell" className={`${stackedCell} break-all`}>
              {displayName ?? (
                <span className="text-muted-foreground italic">
                  Deleted account
                </span>
              )}
            </TableCell>
            <TableCell
              role="cell"
              className={`${stackedCell} text-muted-foreground font-mono text-xs`}
            >
              via {PROVIDER_NAMES[provider]}
            </TableCell>
            <TableCell role="cell" className={stackedDateCell}>
              <ColumnLabel>Banned on</ColumnLabel>
              <DateLabel isoDate={createdAt} />
            </TableCell>
            <TableCell role="cell" className={`${stackedCell} sm:text-right`}>
              <LiftBanButton
                banId={id}
                name={displayName ?? "a deleted account"}
                returnPath={path}
              />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
