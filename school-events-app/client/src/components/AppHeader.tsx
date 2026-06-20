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
  const links = [
    { label: "Home", route: "/" },
    { label: "Dashboard", route: auth.user?.role === "Student" ? "/dashboard/browse" : "/dashboard/manage" },
  ];

  return (
    <header className="border-b border-zinc-800 bg-black">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
        <button className="flex items-center gap-3 text-left" onClick={() => onNavigate("/")} type="button">
          <span className="flex size-9 items-center justify-center border border-zinc-800 text-zinc-100">
            <SquareTerminal className="size-4" />
          </span>
          <div>
            <p className="text-sm font-medium tracking-tight text-zinc-100">School Events Center</p>
            <p className="font-mono text-[11px] tracking-[0.16em] text-zinc-500 uppercase">Zero-slop event ops</p>
          </div>
        </button>

        <nav className="hidden items-center gap-6 md:flex">
          {links.map((link) => (
            <button
              className={`font-mono text-[11px] tracking-[0.18em] uppercase ${currentRoute.startsWith(link.route) ? "text-zinc-100" : "text-zinc-500 hover:text-zinc-300"}`}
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
              <Button className="rounded-none border-zinc-800 bg-black text-zinc-300 hover:bg-zinc-950" onClick={onLogout} type="button" variant="outline">
                Log out
              </Button>
            </>
          ) : (
            <>
              <Button className="rounded-none border-zinc-800 bg-black text-zinc-300 hover:bg-zinc-950" onClick={() => onNavigate("/login")} type="button" variant="outline">
                Sign in
              </Button>
              <Button className="rounded-none border border-zinc-100 bg-zinc-100 text-black hover:bg-zinc-200" onClick={() => onNavigate("/signup")} type="button">
                Create account
              </Button>
            </>
          )}
        </div>

        <Sheet>
          <SheetTrigger asChild>
            <Button className="rounded-none border-zinc-800 bg-black text-zinc-300 hover:bg-zinc-950 md:hidden" size="icon" type="button" variant="outline">
              <Menu className="size-4" />
            </Button>
          </SheetTrigger>
          <SheetContent className="border-l border-zinc-800 bg-black text-zinc-100" side="right">
            <SheetHeader>
              <SheetTitle className="text-zinc-100">Navigation</SheetTitle>
              <SheetDescription className="text-zinc-500">Move between landing, auth, and dashboard surfaces.</SheetDescription>
            </SheetHeader>
            <div className="space-y-2 px-4 py-4">
              {links.map((link) => (
                <Button
                  className="w-full justify-start rounded-none border-zinc-800 bg-black text-zinc-300 hover:bg-zinc-950"
                  key={link.route}
                  onClick={() => onNavigate(link.route)}
                  type="button"
                  variant="outline"
                >
                  {link.label}
                </Button>
              ))}
              {auth.token ? (
                <Button className="w-full justify-start rounded-none border-zinc-800 bg-black text-zinc-300 hover:bg-zinc-950" onClick={onLogout} type="button" variant="outline">
                  Log out
                </Button>
              ) : (
                <>
                  <Button className="w-full justify-start rounded-none border-zinc-800 bg-black text-zinc-300 hover:bg-zinc-950" onClick={() => onNavigate("/login")} type="button" variant="outline">
                    Sign in
                  </Button>
                  <Button className="w-full justify-start rounded-none border border-zinc-100 bg-zinc-100 text-black hover:bg-zinc-200" onClick={() => onNavigate("/signup")} type="button">
                    Create account
                  </Button>
                </>
              )}
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  );
}
