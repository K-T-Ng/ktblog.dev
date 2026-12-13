"use client";

export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <main role="alert" style={{ margin: "4rem auto", maxWidth: "48rem" }}>
          <h1>Something went wrong</h1>
          <p>The site is temporarily unavailable. Please try again.</p>
          <button type="button" onClick={() => retry()}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
