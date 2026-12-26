import type { AnchorHTMLAttributes, MouseEvent } from "react";
import { cn } from "@/lib/utils";
import { normalizeRoutePath, useRouter } from "@/lib/router";

type ActiveOptions = {
  exact?: boolean;
};

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  to: string;
  activeOptions?: ActiveOptions;
  activeProps?: AnchorHTMLAttributes<HTMLAnchorElement>;
};

function shouldHandleClientNavigation(event: MouseEvent<HTMLAnchorElement>) {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.shiftKey
  );
}

export function Link({
  to,
  activeOptions,
  activeProps,
  className,
  onClick,
  children,
  ...rest
}: LinkProps) {
  const { pathname, navigate } = useRouter();
  const currentPath = normalizeRoutePath(pathname);
  const targetPath = normalizeRoutePath(to);
  const isActive = activeOptions?.exact
    ? currentPath === targetPath
    : currentPath === targetPath || (targetPath !== "/" && currentPath.startsWith(targetPath));

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || !shouldHandleClientNavigation(event)) return;

    event.preventDefault();
    navigate(to);
  };

  return (
    <a
      href={to}
      aria-current={isActive ? "page" : undefined}
      className={cn(className, isActive ? activeProps?.className : undefined)}
      onClick={handleClick}
      {...rest}
    >
      {children}
    </a>
  );
}
