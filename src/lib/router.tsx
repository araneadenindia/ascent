import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type RouterState = {
  pathname: string;
  search: string;
  hash: string;
};

type NavigateOptions = {
  replace?: boolean;
};

type RouterContextValue = RouterState & {
  navigate: (to: string, options?: NavigateOptions) => void;
};

const RouterContext = createContext<RouterContextValue | null>(null);

function readLocation(): RouterState {
  if (typeof window === "undefined") {
    return { pathname: "/", search: "", hash: "" };
  }

  return {
    pathname: window.location.pathname || "/",
    search: window.location.search,
    hash: window.location.hash,
  };
}

function normalizePath(pathname: string) {
  if (pathname === "/") return "/";
  return pathname.replace(/\/+$/, "") || "/";
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [location, setLocation] = useState<RouterState>(() => readLocation());

  useEffect(() => {
    const onPopState = () => setLocation(readLocation());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = (to: string, options?: NavigateOptions) => {
    const url = new URL(to, window.location.href);
    const nextLocation: RouterState = {
      pathname: normalizePath(url.pathname),
      search: url.search,
      hash: url.hash,
    };

    if (options?.replace) {
      window.history.replaceState({}, "", url);
    } else {
      window.history.pushState({}, "", url);
    }

    setLocation(nextLocation);
    if (!nextLocation.hash) {
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    }
    window.dispatchEvent(new PopStateEvent("popstate"));
  };

  return (
    <RouterContext.Provider value={{ ...location, navigate }}>
      {children}
    </RouterContext.Provider>
  );
}

export function useRouter() {
  const value = useContext(RouterContext);
  if (!value) {
    throw new Error("useRouter must be used within a RouterProvider");
  }
  return value;
}

export function usePathname() {
  return useRouter().pathname;
}

export function normalizeRoutePath(pathname: string) {
  return normalizePath(pathname);
}
