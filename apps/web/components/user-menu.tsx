"use client";

import { LogOut, PenLine } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { apiMutation } from "@/lib/api/mutation";
import type { CurrentUser } from "@/lib/auth/current-user";

const PROVIDER_NAMES = { github: "GitHub", google: "Google" } as const;

export function initials(name: string): string {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => Array.from(word)[0].toUpperCase())
    .join("");
  return letters || "?";
}

export function UserSummary({ user }: { user: CurrentUser }) {
  return (
    <div className="flex flex-col items-start gap-1 px-1.5 py-1.5">
      <span className="font-heading text-sm font-bold">{user.displayName}</span>
      {user.admin ? <Badge>Admin</Badge> : null}
      <span className="text-muted-foreground font-mono text-xs">
        via {PROVIDER_NAMES[user.provider]}
      </span>
    </div>
  );
}

export function UserMenu({ user }: { user: CurrentUser }) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    setSigningOut(true);
    setFailed(false);
    try {
      const response = await apiMutation("/api/auth/logout", {
        method: "POST",
      });
      if (!response.ok) {
        throw new Error(`POST /api/auth/logout answered ${response.status}`);
      }
      router.refresh();
    } catch {
      setFailed(true);
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Account menu for ${user.displayName}`}
        className="focus-visible:ring-ring/50 rounded-full outline-none focus-visible:ring-3"
      >
        <Avatar className="ring-border size-9 ring-1">
          {user.avatarUrl ? <AvatarImage src={user.avatarUrl} alt="" /> : null}
          <AvatarFallback>{initials(user.displayName)}</AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48">
        <UserSummary user={user} />
        <DropdownMenuSeparator />
        {user.admin ? (
          <DropdownMenuItem render={<Link href="/admin" />}>
            <PenLine aria-hidden="true" />
            Admin
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem
          disabled={signingOut}
          closeOnClick={false}
          onClick={signOut}
        >
          <LogOut aria-hidden="true" />
          {signingOut ? "Signing out…" : "Sign out"}
        </DropdownMenuItem>
        {failed ? (
          <p role="alert" className="text-destructive px-1.5 py-1.5 text-sm">
            Sign out failed. Please try again.
          </p>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
