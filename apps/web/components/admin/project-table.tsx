"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import Link from "next/link";

import { DateLabel } from "@/components/date-label";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useProjectMoves } from "@/lib/admin/use-project-moves";
import type { AdminProjectSummary } from "@/lib/api/admin";
import { PostStatus } from "./post-status";
import { PublicationNotices } from "./publication-notices";
import {
  ColumnLabel,
  stackedCell,
  stackedDateCell,
  stackedRow,
} from "./stacked-table";

export function ProjectTable({
  projects,
  startsList,
  endsList,
}: {
  projects: AdminProjectSummary[];
  /** Whether the first and last rows here are those of the whole list. */
  startsList: boolean;
  endsList: boolean;
}) {
  const { moving, move, notices } = useProjectMoves();

  const moveButton = (
    project: AdminProjectSummary,
    direction: "up" | "down",
    atEnd: boolean,
  ) => (
    <Button
      variant="outline"
      size="icon"
      aria-label={`Move ${project.name || "Untitled"} ${direction}`}
      disabled={moving || atEnd}
      // A keyboard user keeps their place while the move runs.
      focusableWhenDisabled
      className="aria-disabled:opacity-50"
      onClick={() => move(project, direction)}
    >
      {direction === "up" ? <ArrowUp /> : <ArrowDown />}
    </Button>
  );

  return (
    <>
      <PublicationNotices publication={notices} />
      <div className="border-y">
        <Table role="table" className="max-sm:block">
          <TableHeader role="rowgroup" className="max-sm:sr-only">
            <TableRow role="row">
              <TableHead role="columnheader">Name</TableHead>
              <TableHead role="columnheader">Status</TableHead>
              <TableHead role="columnheader">Last change</TableHead>
              <TableHead role="columnheader">Order</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody role="rowgroup" className="max-sm:block">
            {projects.map((project, index) => (
              <TableRow key={project.id} role="row" className={stackedRow}>
                <TableCell
                  role="cell"
                  className={`${stackedCell} font-heading font-bold whitespace-normal`}
                >
                  <Link
                    href={`/admin/projects/${project.id}`}
                    className="hover:text-primary"
                  >
                    {project.name || "Untitled"}
                  </Link>
                </TableCell>
                <TableCell role="cell" className={stackedCell}>
                  <PostStatus status={project.status} />
                </TableCell>
                <TableCell role="cell" className={stackedDateCell}>
                  <ColumnLabel>changed</ColumnLabel>
                  <DateLabel isoDate={project.changedAt} />
                </TableCell>
                <TableCell role="cell" className={stackedCell}>
                  <div className="flex gap-2">
                    {moveButton(project, "up", startsList && index === 0)}
                    {moveButton(
                      project,
                      "down",
                      endsList && index === projects.length - 1,
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
