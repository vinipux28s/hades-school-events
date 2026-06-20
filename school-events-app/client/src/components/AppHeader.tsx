import { Menu, SquareTerminal } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { AuthState } from "@/types/auth";

export function AppHeader({
  auth,
  currentRoute,
  onLogout,
  onNavigate,
}: {
  auth: AuthState;
  currentRoute: string;
  onLogout: () => void;
  onNavigate: (route: string) => void;
}) {
  const currentLabel =
    currentRoute === "/" ? "Overview" : currentRoute.startsWith("/login") ? "Sign in" : currentRoute.startsWith("/signup") ? "Sign up" : "Workspace";
  const links = [
    { label: "Home", route: "/" },
    { label: "Dashboard", route: auth.user?.role === "Student" ? "/dashboard/browse" : "/dashboard/manage" },
  ];

  return (
    <header className="relative z-30">
      <div className="mx-auto max-w-7xl px-4 pt-4 sm:px-6 lg:px-8 lg:pt-5">
        <div className="app-frame flex items-center justify-between px-4 py-4 sm:px-5">
          <button className="flex items-center gap-3 text-left" onClick={() => onNavigate("/")} type="button">
            <span className="flex size-10 items-center justify-center rounded-2xl border border-zinc-800/80 bg-zinc-950/70 text-zinc-100">
              <SquareTerminal className="size-4" />
            </span>
            <div>
              <p className="text-sm font-medium tracking-tight text-zinc-100">School Events Center</p>
              <p className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Premium event ops</p>
            </div>
          </button>

          <div className="hidden rounded-full border border-zinc-800/80 bg-zinc-950/65 px-3 py-2 lg:block">
            <p className="font-mono text-[10px] tracking-[0.22em] text-zinc-500 uppercase">Current surface</p>
            <p className="mt-1 text-sm font-medium tracking-tight text-zinc-200">{currentLabel}</p>
          </div>

          <nav className="hidden items-center gap-2 md:flex">
            {links.map((link) => (
              <button
                className={`rounded-xl px-3 py-2 font-mono text-[11px] tracking-[0.18em] uppercase transition-all duration-200 ${
                  (link.route === "/" ? currentRoute === "/" : currentRoute.startsWith(link.route))
                    ? "border border-zinc-700/80 bg-zinc-900/80 text-zinc-100"
                    : "text-zinc-500 hover:bg-zinc-900/60 hover:text-zinc-300"
                }`}
                key={link.route}
                onClick={() => onNavigate(link.route)}
                type="button"
              >
                {link.label}
              </button>
            ))}
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            {auth.token ? (
              <>
                <span className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">{auth.user?.role}</span>
                <Button onClick={onLogout} type="button" variant="outline">
                  Log out
                </Button>
              </>
            ) : (
              <>
                <Button onClick={() => onNavigate("/login")} type="button" variant="outline">
                  Sign in
                </Button>
                <Button onClick={() => onNavigate("/signup")} type="button">
                  Create account
                </Button>
              </>
            )}
          </div>

          <Sheet>
            <SheetTrigger asChild>
              <Button className="md:hidden" size="icon" type="button" variant="outline">
                <Menu className="size-4" />
              </Button>
            </SheetTrigger>
            <SheetContent className="border-l border-zinc-800/70 bg-zinc-950/95 text-zinc-100 backdrop-blur-xl" side="right">
              <SheetHeader>
                <SheetTitle className="text-zinc-100">Navigation</SheetTitle>
                <SheetDescription className="text-zinc-500">Move between landing, auth, and dashboard surfaces.</SheetDescription>
              </SheetHeader>
              <div className="space-y-2 px-4 py-4">
                {links.map((link) => (
                  <Button
                    className="w-full justify-start"
                    key={link.route}
                    onClick={() => onNavigate(link.route)}
                    type="button"
                    variant="outline"
                  >
                    {link.label}
                  </Button>
                ))}
                {auth.token ? (
                  <Button className="w-full justify-start" onClick={onLogout} type="button" variant="outline">
                    Log out
                  </Button>
                ) : (
                  <>
                    <Button className="w-full justify-start" onClick={() => onNavigate("/login")} type="button" variant="outline">
                      Sign in
                    </Button>
                    <Button className="w-full justify-start" onClick={() => onNavigate("/signup")} type="button">
                      Create account
                    </Button>
                  </>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
