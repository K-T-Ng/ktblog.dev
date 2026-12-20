import { SignInLink } from "@/components/sign-in-link";
import { Skeleton } from "@/components/ui/skeleton";
import { UserMenu } from "@/components/user-menu";
import { getCurrentUser } from "@/lib/auth/current-user";

export function AuthSlotSkeleton() {
  return <Skeleton aria-hidden="true" className="h-9 w-20" />;
}

export async function AuthSlot() {
  const user = await getCurrentUser();
  return user ? <UserMenu user={user} /> : <SignInLink />;
}
