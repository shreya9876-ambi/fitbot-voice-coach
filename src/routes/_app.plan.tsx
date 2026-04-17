import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Sparkles, Droplet, Apple, Dumbbell, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_app/plan")({
  component: PlanPage,
});

type WorkoutDay = { day: string; title: string; focus?: string; exercises?: Array<{ name: string; sets?: number; reps?: string; duration?: string }> };
type Plan = {
  days?: WorkoutDay[];
  hydration_ml?: number;
  diet_tips?: string[];
  summary?: string;
};

function PlanPage() {
  const { user } = useAuth();
  const [plan, setPlan] = useState<Plan | null>(null);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase
      .from("weekly_plans")
      .select("plan")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    setPlan((data?.plan as Plan) ?? null);
    setLoading(false);
  };

  useEffect(() => { load(); }, [user]);

  const regenerate = async () => {
    if (!user) return;
    setRegenerating(true);
    const { data: intake } = await supabase
      .from("fitness_intake")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!intake) {
      toast.error("Complete the chatbot first");
      setRegenerating(false);
      return;
    }
    const { data, error } = await supabase.functions.invoke("generate-plan", { body: { intake } });
    if (error || !data?.plan) {
      toast.error(error?.message ?? "Failed to regenerate");
    } else {
      await supabase.from("weekly_plans").insert({ user_id: user.id, plan: data.plan });
      setPlan(data.plan);
      toast.success("New plan ready!");
    }
    setRegenerating(false);
  };

  if (loading) return <div className="text-muted-foreground">Loading your plan…</div>;

  if (!plan) {
    return (
      <Card className="bg-gradient-card">
        <CardContent className="flex flex-col items-center gap-4 p-12 text-center">
          <Sparkles className="h-10 w-10 text-primary" />
          <div>
            <h2 className="text-xl font-semibold">No plan yet</h2>
            <p className="mt-1 text-sm text-muted-foreground">Chat with FitBot to generate your personalized weekly plan.</p>
          </div>
          <Button asChild className="bg-gradient-primary text-primary-foreground">
            <Link to="/chat">Start chat</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Your weekly plan</h1>
          {plan.summary && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{plan.summary}</p>}
        </div>
        <Button onClick={regenerate} disabled={regenerating} variant="outline">
          <RefreshCw className={regenerating ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
          Regenerate
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="bg-gradient-card">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm text-muted-foreground"><Droplet className="h-4 w-4 text-primary" /> Hydration</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{plan.hydration_ml ?? 2500} <span className="text-base font-normal text-muted-foreground">ml/day</span></div>
          </CardContent>
        </Card>
        <Card className="bg-gradient-card">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm text-muted-foreground"><Apple className="h-4 w-4 text-primary" /> Diet tips</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1 text-sm">
              {(plan.diet_tips ?? []).slice(0, 3).map((t, i) => (
                <li key={i} className="flex gap-2"><span className="text-primary">•</span> {t}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {(plan.days ?? []).map((d, i) => (
          <Card key={i} className="bg-gradient-card">
            <CardHeader className="pb-2">
              <div className="text-xs font-medium uppercase tracking-wider text-primary">{d.day}</div>
              <CardTitle className="text-lg">{d.title}</CardTitle>
              {d.focus && <p className="text-xs text-muted-foreground">{d.focus}</p>}
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {(d.exercises ?? []).map((ex, j) => (
                  <li key={j} className="flex items-start gap-2 text-sm">
                    <Dumbbell className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                    <div>
                      <div className="font-medium">{ex.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {ex.sets ? `${ex.sets} sets` : ""} {ex.reps ? `× ${ex.reps}` : ""} {ex.duration ?? ""}
                      </div>
                    </div>
                  </li>
                ))}
                {(!d.exercises || d.exercises.length === 0) && (
                  <li className="text-sm text-muted-foreground">Rest & recovery</li>
                )}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
