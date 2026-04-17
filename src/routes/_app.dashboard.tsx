import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { format, startOfWeek, addDays, isToday, parseISO } from "date-fns";
import { Flame, Droplet, Dumbbell, Sparkles, ArrowRight } from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis, Tooltip as RTooltip } from "recharts";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";

export const Route = createFileRoute("/_app/dashboard")({
  component: Dashboard,
});

const QUOTES = [
  "Small steps, every single day.",
  "Discipline > motivation.",
  "Sweat now, shine later.",
  "Stronger than yesterday.",
  "You don't have to be extreme, just consistent.",
  "Train insane or remain the same.",
  "Your body can stand almost anything. It's your mind you have to convince.",
];

type DailyLog = { log_date: string; workout_completed: boolean; water_ml: number };
type Plan = { plan: { days?: Array<{ day: string; title: string }>; hydration_ml?: number } };

function Dashboard() {
  const { user } = useAuth();
  const [logs, setLogs] = useState<DailyLog[]>([]);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [todayLog, setTodayLog] = useState<DailyLog | null>(null);

  useEffect(() => {
    if (!user) return;
    const since = format(addDays(new Date(), -6), "yyyy-MM-dd");
    supabase
      .from("daily_logs")
      .select("log_date, workout_completed, water_ml")
      .eq("user_id", user.id)
      .gte("log_date", since)
      .order("log_date", { ascending: true })
      .then(({ data }) => {
        if (data) {
          setLogs(data);
          const today = format(new Date(), "yyyy-MM-dd");
          setTodayLog(data.find((d) => d.log_date === today) ?? null);
        }
      });
    supabase
      .from("weekly_plans")
      .select("plan")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => setPlan(data as Plan | null));
  }, [user]);

  const waterGoal = plan?.plan?.hydration_ml ?? 2500;
  const waterMl = todayLog?.water_ml ?? 0;
  const waterPct = Math.min(100, Math.round((waterMl / waterGoal) * 100));

  // Streak: consecutive days ending today with workout_completed
  let streak = 0;
  const map = new Map(logs.map((l) => [l.log_date, l]));
  for (let i = 0; i < 365; i++) {
    const d = format(addDays(new Date(), -i), "yyyy-MM-dd");
    if (map.get(d)?.workout_completed) streak++;
    else break;
  }

  // Weekly chart data
  const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
  const chartData = Array.from({ length: 7 }).map((_, i) => {
    const d = addDays(weekStart, i);
    const k = format(d, "yyyy-MM-dd");
    const l = map.get(k);
    return {
      day: format(d, "EEE"),
      water: l?.water_ml ?? 0,
      workout: l?.workout_completed ? 1 : 0,
    };
  });

  // Today's workout from plan
  const todayDay = format(new Date(), "EEEE");
  const todayWorkout = plan?.plan?.days?.find((d) => d.day?.toLowerCase() === todayDay.toLowerCase());

  const quote = QUOTES[new Date().getDate() % QUOTES.length];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground">{format(new Date(), "EEEE, MMM d")}</p>
        </div>
      </div>

      <Card className="border-primary/30 bg-gradient-card">
        <CardContent className="flex items-center gap-4 p-6">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-primary/15">
            <Sparkles className="h-6 w-6 text-primary" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-medium text-muted-foreground">Today's mantra</p>
            <p className="text-lg font-semibold">{quote}</p>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card className="bg-gradient-card">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Flame className="h-4 w-4 text-primary" /> Streak
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-bold">{streak}<span className="ml-1 text-base font-normal text-muted-foreground">days</span></div>
          </CardContent>
        </Card>
        <Card className="bg-gradient-card">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Droplet className="h-4 w-4 text-primary" /> Water today
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-bold">{waterMl}<span className="ml-1 text-base font-normal text-muted-foreground">/ {waterGoal} ml</span></div>
            <Progress value={waterPct} className="mt-3" />
          </CardContent>
        </Card>
        <Card className="bg-gradient-card">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Dumbbell className="h-4 w-4 text-primary" /> Workout
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold">{todayWorkout?.title ?? "Rest day"}</div>
            <p className="mt-1 text-xs text-muted-foreground">{todayLog?.workout_completed ? "✓ Completed today" : "Not logged yet"}</p>
            <Button asChild size="sm" variant="outline" className="mt-3">
              <Link to="/progress">Log progress <ArrowRight className="h-3 w-3" /></Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>This week</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <XAxis dataKey="day" stroke="var(--color-muted-foreground)" fontSize={12} />
                <YAxis stroke="var(--color-muted-foreground)" fontSize={12} />
                <RTooltip contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 8 }} />
                <Bar dataKey="water" fill="var(--color-primary)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {!plan && (
        <Card className="border-primary/40 bg-primary/5">
          <CardContent className="flex flex-col items-start gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-semibold">Get your personalized plan</h3>
              <p className="text-sm text-muted-foreground">Chat with FitBot to generate a weekly workout & wellness plan.</p>
            </div>
            <Button asChild className="bg-gradient-primary text-primary-foreground">
              <Link to="/chat">Start chat <ArrowRight className="h-4 w-4" /></Link>
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
