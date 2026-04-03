import { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Zap, Download, Share2, Network } from "lucide-react";
import { cn } from "@/lib/utils";

export function Layout({ children }: { children: ReactNode }) {
  const [location] = useLocation();

  const navItems = [
    { href: "/", label: "Send", icon: Zap },
    { href: "/receive", label: "Receive", icon: Download },
    { href: "/p2p", label: "AirDrop", icon: Network },
  ];

  return (
    <div className="min-h-[100dvh] flex flex-col relative overflow-hidden bg-background text-foreground selection:bg-primary/30">
      {/* Background elements for deep space electric feel */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/10 via-background to-background pointer-events-none" />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-lg h-[400px] bg-primary/20 blur-[120px] pointer-events-none rounded-full" />

      <header className="sticky top-0 z-50 w-full border-b border-white/5 bg-background/60 backdrop-blur-xl supports-[backdrop-filter]:bg-background/40">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 group">
            <div className="w-8 h-8 rounded-lg bg-primary/20 text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-primary-foreground transition-colors duration-300">
              <Zap className="w-5 h-5" />
            </div>
            <span className="font-sans font-bold text-xl tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-white to-white/70 dark:from-white dark:to-white/70">
              SwiftDrop
            </span>
          </Link>

          <nav className="flex items-center gap-1 sm:gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
              
              return (
                <Link key={item.href} href={item.href}>
                  <div className={cn(
                    "flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer",
                    isActive 
                      ? "bg-primary/10 text-primary" 
                      : "text-muted-foreground hover:bg-white/5 hover:text-foreground"
                  )}>
                    <Icon className="w-4 h-4" />
                    <span className="hidden sm:inline">{item.label}</span>
                  </div>
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="flex-1 relative z-10 flex flex-col">
        {children}
      </main>
      
      <footer className="py-6 text-center text-sm text-muted-foreground/60 z-10">
        <p>SwiftDrop &copy; {new Date().getFullYear()} — Fast, secure, frictionless.</p>
      </footer>
    </div>
  );
}
