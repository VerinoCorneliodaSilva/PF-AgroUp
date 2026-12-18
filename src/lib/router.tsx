import { useSyncExternalStore, type ReactNode, type MouseEvent } from "react";

function getHash() {
  return window.location.hash.replace(/^#/, "") || "/";
}

function subscribe(cb: () => void) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}

export function usePath() {
  return useSyncExternalStore(subscribe, getHash, getHash);
}

export function useSegments() {
  const path = usePath();
  const [pathname] = path.split("?");
  return pathname.split("/").filter(Boolean);
}

export function useQuery() {
  const path = usePath();
  return new URLSearchParams(path.split("?")[1] ?? "");
}

export function navigate(to: string, replace = false) {
  if (replace) {
    const url = `${window.location.pathname}${window.location.search}#${to}`;
    window.history.replaceState(null, "", url);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  } else {
    window.location.hash = to;
  }
  const main = document.getElementById("main-scroll");
  if (main) main.scrollTo({ top: 0 });
  else window.scrollTo({ top: 0 });
}

export function Link({
  to,
  children,
  className,
  title,
}: {
  to: string;
  children: ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <a
      href={`#${to}`}
      className={className}
      title={title}
      onClick={(e: MouseEvent) => {
        if (e.metaKey || e.ctrlKey) return;
        e.preventDefault();
        navigate(to);
      }}
    >
      {children}
    </a>
  );
}
