import { redirect } from "next/navigation";

// Inherits the root layout's metadata: this route only redirects, and
// /admin/posts applies the access rule.
export default function AdminPage() {
  redirect("/admin/posts");
}
