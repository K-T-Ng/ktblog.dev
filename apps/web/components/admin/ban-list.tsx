import { redirect } from "next/navigation";

import { EmptyState } from "@/components/empty-state";
import { Pagination } from "@/components/pagination";
import { fetchBanPage } from "@/lib/api/admin";

import { BanTable } from "./ban-table";

const PATH = "/admin/comments/bans";

export const bansPagePath = (page: number) =>
  page === 0 ? PATH : `${PATH}?page=${page}`;

/** One page of the bans, newest first. */
export async function BanList({ page }: { page: number }) {
  const { items, totalPages } = await fetchBanPage(page);

  // Lifting the last ban of the last page leaves it past the end.
  if (page > 0 && page >= totalPages) {
    redirect(bansPagePath(Math.max(totalPages - 1, 0)));
  }
  if (items.length === 0) return <EmptyState>Nobody is banned.</EmptyState>;

  return (
    <>
      <div className="border-y">
        <BanTable bans={items} path={bansPagePath(page)} />
      </div>
      <Pagination page={page} totalPages={totalPages} basePath={PATH} />
    </>
  );
}
