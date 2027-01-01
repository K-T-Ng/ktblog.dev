"use client";

import { useSearchParams } from "next/navigation";
import { useEffect } from "react";

function revealTarget() {
  document.querySelector("[data-target]")?.removeAttribute("data-target");
  const id = window.location.hash.slice(1);
  if (!id.startsWith("comment-")) return;
  const comment = document.getElementById(id);
  if (!comment) return;
  comment.dataset.target = "";
  comment.scrollIntoView();
}

/**
 * Opens the page at the comment its address names. The browser cannot do it:
 * comments stream in after it has looked for the fragment, and a navigation
 * inside the app does not set `:target`.
 */
export function CommentTarget() {
  const search = useSearchParams().toString();

  useEffect(() => {
    revealTarget();
    window.addEventListener("hashchange", revealTarget);
    return () => window.removeEventListener("hashchange", revealTarget);
  }, [search]);

  return null;
}
