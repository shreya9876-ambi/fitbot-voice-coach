import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { format, startOfWeek, addDays } from "date-fns";
import { Droplet, Check, Flame, Plus, Minus, Trophy, Target, TrendingUp, Calendar } from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis, Tooltip as RTooltip, Cell } from "recharts";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/progress")({
  component: ProgressPage,
});

type Log = { log_date: string; workout_completed: boolean; water_ml: number };

function ProgressPage() {
  const { user } = useAuth();
  const [logs, setLogs] = useState<Log[]>([]);
  const [waterGoal, setWaterGoal] = useState(2500);
  const today = format(new Date(), "yyyy-MM-dd");
  const todayLog = logs.find((l) => l.log_date === today);

  const load = async () => {
    if (!user) return;
    const since = format(addDays(new Date(), -29), "yyyy-MM-dd");
    const [{ data: logsData }, { data: planData }] = await Promise.all([
      supabase.from("daily_logs").select("log_date, workout_completed, water_ml")
        .eq("user_id", user.id).gte("log_date", since).order("log_date"),
      supabase.from("weekly_plans").select("plan").eq("user_id", user.id)
        .order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (logsData) setLogs(logsData);
    const ml = (planData?.plan as { hydration_ml?: number } | null)?.hydration_ml;
    if (typeof ml === "number") setWaterGoal(ml);
  };

  useEffect(() => { load(); }, [user]);

  const upsert = async (patch: Partial<Log>) => {
    if (!user) return;
    const existing = todayLog ?? { log_date: today, workout_completed: false, water_ml: 0 };
    const next = { ...existing, ...patch, user_id: user.id, log_date: today };
    const { error } = await supabase.from("daily_logs").upsert(next, { onConflict: "user_id,log_date" });
    if (error) toast.error(error.message);
    else load();
  };

  const toggleWorkout = (v: boolean) => upsert({ workout_completed: v });
  const addWater = (delta: number) => upsert({ water_ml: Math.max(0, (todayLog?.water_ml ?? 0) + delta) });

  // Weekly chart
  const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
  const map = new Map(logs.map((l) => [l.log_date, l]));
  const weekData = Array.from({ length: 7 }).map((_, i) => {
    const d = addDays(weekStart, i);
    const k = format(d, "yyyy-MM-dd");
    const l = map.get(k);
    return {
      day: format(d, "EEE"),
      water: l?.water_ml ?? 0,
      done: l?.workout_completed ? 1 : 0,
    };
  });

  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const d = format(addDays(new Date(), -i), "yyyy-MM-dd");
    if (map.get(d)?.workout_completed) streak++;
    else break;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Progress</h1>
        <p className="text-sm text-muted-foreground">Daily check-ins and weekly trends</p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="bg-gradient-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Today's workout</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={`flex h-10 w-10 items-center justify-center rounded-full ${todayLog?.workout_completed ? "bg-success/20" : "bg-secondary"}`}>
                <Check className={`h-5 w-5 ${todayLog?.workout_completed ? "text-success" : "text-muted-foreground"}`} />
              </div>
              <div>
                <div className="font-semibold">{todayLog?.workout_completed ? "Completed" : "Mark complete"}</div>
                <div className="text-xs text-muted-foreground">Streak: {streak} days</div>
              </div>
            </div>
            <Switch checked={todayLog?.workout_completed ?? false} onCheckedChange={toggleWorkout} />
          </CardContent>
        </Card>

        <Card className="bg-gradient-card">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm text-muted-foreground">
              <Droplet className="h-4 w-4 text-primary" /> Water today
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="text-3xl font-bold">{todayLog?.water_ml ?? 0}<span className="ml-1 text-base font-normal text-muted-foreground">/ {waterGoal} ml</span></div>
              <div className="flex gap-2">
                <Button size="icon" variant="outline" onClick={() => addWater(-250)}><Minus className="h-4 w-4" /></Button>
                <Button size="icon" onClick={() => addWater(250)} className="bg-gradient-primary text-primary-foreground"><Plus className="h-4 w-4" /></Button>
              </div>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">+/- 250 ml per tap</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Flame className="h-5 w-5 text-primary" /> Weekly water intake</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekData}>
                <XAxis dataKey="day" stroke="var(--color-muted-foreground)" fontSize={12} />
                <YAxis stroke="var(--color-muted-foreground)" fontSize={12} />
                <RTooltip contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 8 }} />
                <Bar dataKey="water" radius={[6, 6, 0, 0]}>
                  {weekData.map((_, i) => <Cell key={i} fill="var(--color-primary)" />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Workout consistency</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekData}>
                <XAxis dataKey="day" stroke="var(--color-muted-foreground)" fontSize={12} />
                <YAxis stroke="var(--color-muted-foreground)" fontSize={12} domain={[0, 1]} ticks={[0, 1]} />
                <Bar dataKey="done" radius={[6, 6, 0, 0]}>
                  {weekData.map((d, i) => <Cell key={i} fill={d.done ? "var(--color-success)" : "var(--color-muted)"} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
