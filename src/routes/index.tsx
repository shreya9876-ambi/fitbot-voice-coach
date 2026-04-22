import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, Mic, Sparkles, TrendingUp, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import robotHero from "@/assets/fitbot-robot.jpg";

export const Route = createFileRoute("/")({
  component: Landing,
});

function Landing() {
  const { user } = useAuth();
  const primaryHref = user ? "/progress" : "/auth";
  const primaryLabel = user ? "Open dashboard" : "Get started free";

  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-4 py-6">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-primary shadow-glow">
            <Activity className="h-5 w-5 text-primary-foreground" />
          </div>
          <span className="text-lg font-semibold tracking-tight">FitBot</span>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link to={user ? "/progress" : "/auth"}>{user ? "Dashboard" : "Sign in"}</Link>
        </Button>
      </header>

      <section className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 py-16 md:grid-cols-2 md:py-24">
        <div className="text-center md:text-left">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-card/50 px-3 py-1 text-xs font-medium text-muted-foreground">
            <Sparkles className="h-3 w-3 text-primary" />
            AI-powered fitness coaching
          </div>
          <h1 className="text-balance bg-gradient-primary bg-clip-text text-5xl font-bold tracking-tight text-transparent md:text-6xl lg:text-7xl">
            Meet FitBot — your personal AI coach
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-pretty text-lg text-muted-foreground md:mx-0">
            FitBot listens, learns, and builds custom weekly workout & wellness plans tailored to your goals,
            equipment, and lifestyle. Track progress hands-free with voice.
          </p>
          <div className="mt-10 flex flex-col items-center gap-3 sm:flex-row md:justify-start">
            <Button asChild size="lg" className="bg-gradient-primary text-primary-foreground shadow-glow">
              <Link to={primaryHref}>
                {primaryLabel} <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            {!user && (
              <Button asChild size="lg" variant="outline">
                <Link to="/auth">Sign in</Link>
              </Button>
            )}
          </div>
        </div>
        <div className="relative mx-auto w-full max-w-md md:max-w-none">
          <div className="absolute inset-0 -z-10 bg-gradient-primary opacity-20 blur-3xl" />
          <img
            src={robotHero}
            alt="FitBot — friendly futuristic fitness robot mascot flexing its arm"
            width={1024}
            height={1024}
            className="mx-auto w-full rounded-3xl border border-border/60 bg-card/30 shadow-glow"
          />
        </div>
      </section>

      <section className="mx-auto grid max-w-5xl grid-cols-1 gap-6 px-4 pb-24 md:grid-cols-3">
        {[
          { icon: Mic, title: "Voice-first onboarding", desc: "Just speak. FitBot asks the right questions and learns your goals." },
          { icon: Sparkles, title: "AI-generated plans", desc: "Custom weekly workouts, hydration, and diet — refined every week." },
          { icon: TrendingUp, title: "Track everything", desc: "Daily check-ins, streaks, and progress charts that keep you on course." },
        ].map((f) => (
          <div key={f.title} className="rounded-xl border border-border bg-gradient-card p-6">
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
              <f.icon className="h-5 w-5 text-primary" />
            </div>
            <h3 className="text-base font-semibold">{f.title}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{f.desc}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
