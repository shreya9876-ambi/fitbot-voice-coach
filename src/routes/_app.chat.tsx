import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Send, Sparkles, Bot, User as UserIcon, Volume2, VolumeX } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/chat")({
  component: ChatPage,
});

type Msg = { role: "user" | "assistant"; content: string };

const QUESTIONS = [
  { key: "days_per_week", q: "To begin, how many days per week are you able to commit to training? Please answer with a number between one and seven." },
  { key: "goal", q: "Thank you. What is your primary fitness objective? For example: weight loss, muscle gain, general maintenance, or endurance." },
  { key: "equipment", q: "Understood. What equipment do you have available? You may mention items such as dumbbells, resistance bands, a full gym, or none." },
  { key: "water_goal_ml", q: "Noted. What is your target daily water intake, in millilitres? A typical range is between two thousand and three thousand." },
  { key: "protein_intake", q: "Finally, do you actively prioritise protein intake in your diet? Please answer yes or no." },
] as const;

type AnswerKey = typeof QUESTIONS[number]["key"];

function ChatPage() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Msg[]>([
    { role: "assistant", content: "Hey! I'm FitBot 🤖💪 I'll ask a few quick questions to build your personalized weekly plan." },
    { role: "assistant", content: QUESTIONS[0].q },
  ]);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);
  const [generating, setGenerating] = useState(false);
  const recogRef = useRef<any>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const startListening = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      toast.error("Voice input not supported in this browser");
      return;
    }
    const recog = new SR();
    recog.lang = "en-US";
    recog.interimResults = false;
    recog.continuous = false;
    recog.onresult = (e: any) => {
      const text = e.results[0][0].transcript;
      setInput((prev) => (prev ? prev + " " + text : text));
    };
    recog.onerror = () => setListening(false);
    recog.onend = () => setListening(false);
    recogRef.current = recog;
    recog.start();
    setListening(true);
  };

  const stopListening = () => {
    recogRef.current?.stop();
    setListening(false);
  };

  const generatePlan = async (finalAnswers: Record<string, string>) => {
    if (!user) return;
    setGenerating(true);

    // Save intake
    const intakePayload = {
      user_id: user.id,
      days_per_week: parseInt(finalAnswers.days_per_week) || null,
      goal: finalAnswers.goal,
      equipment: finalAnswers.equipment,
      water_goal_ml: parseInt(finalAnswers.water_goal_ml) || 2500,
      protein_intake: /^y/i.test(finalAnswers.protein_intake ?? ""),
    };
    await supabase.from("fitness_intake").insert(intakePayload);

    setMessages((m) => [...m, { role: "assistant", content: "Awesome! Generating your personalized plan… ✨" }]);

    const { data, error } = await supabase.functions.invoke("generate-plan", { body: { intake: intakePayload } });
    setGenerating(false);
    if (error || !data?.plan) {
      toast.error(error?.message ?? "Failed to generate plan");
      setMessages((m) => [...m, { role: "assistant", content: "Hmm, I couldn't generate your plan. Please try again." }]);
      return;
    }
    await supabase.from("weekly_plans").insert({ user_id: user.id, plan: data.plan });
    setMessages((m) => [...m, { role: "assistant", content: "Your weekly plan is ready! Check it out 👉 click Weekly Plan in the menu." }]);
    toast.success("Weekly plan created!");
  };

  const send = async () => {
    const text = input.trim();
    if (!text || generating) return;
    setInput("");
    setMessages((m) => [...m, { role: "user", content: text }]);

    if (user) {
      await supabase.from("chat_messages").insert([
        { user_id: user.id, role: "user", content: text },
      ]);
    }

    if (step < QUESTIONS.length) {
      const key = QUESTIONS[step].key;
      const next = { ...answers, [key]: text };
      setAnswers(next);
      const nextStep = step + 1;
      setStep(nextStep);

      if (nextStep < QUESTIONS.length) {
        const reply = QUESTIONS[nextStep].q;
        setMessages((m) => [...m, { role: "assistant", content: reply }]);
        if (user) await supabase.from("chat_messages").insert({ user_id: user.id, role: "assistant", content: reply });
      } else {
        const reply = "Got it! Let me put your plan together…";
        setMessages((m) => [...m, { role: "assistant", content: reply }]);
        if (user) await supabase.from("chat_messages").insert({ user_id: user.id, role: "assistant", content: reply });
        await generatePlan(next);
      }
    }
  };

  return (
    <div className="mx-auto flex h-[calc(100vh-10rem)] max-w-3xl flex-col gap-4">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">FitBot Chat</h1>
        <p className="text-sm text-muted-foreground">Voice-enabled onboarding · powered by AI</p>
      </div>

      <Card className="flex flex-1 flex-col bg-gradient-card">
        <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-4">
          {messages.map((m, i) => (
            <div key={i} className={cn("flex gap-3", m.role === "user" && "flex-row-reverse")}>
              <div className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                m.role === "assistant" ? "bg-gradient-primary" : "bg-secondary"
              )}>
                {m.role === "assistant" ? <Bot className="h-4 w-4 text-primary-foreground" /> : <UserIcon className="h-4 w-4" />}
              </div>
              <div className={cn(
                "max-w-[80%] rounded-2xl px-4 py-2.5 text-sm",
                m.role === "assistant"
                  ? "bg-secondary text-secondary-foreground"
                  : "bg-primary text-primary-foreground"
              )}>
                {m.content}
              </div>
            </div>
          ))}
          {generating && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Sparkles className="h-4 w-4 animate-pulse text-primary" />
              FitBot is thinking…
            </div>
          )}
        </div>
        <div className="flex items-center gap-2 border-t border-border p-3">
          <Button
            type="button"
            size="icon"
            variant={listening ? "destructive" : "outline"}
            onClick={listening ? stopListening : startListening}
            disabled={generating}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </Button>
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
            placeholder={listening ? "Listening…" : "Type your answer or use voice"}
            disabled={generating || step >= QUESTIONS.length}
          />
          <Button onClick={send} disabled={generating || !input.trim()} className="bg-gradient-primary text-primary-foreground">
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </Card>

      {step >= QUESTIONS.length && !generating && (
        <Button asChild className="bg-gradient-primary text-primary-foreground">
          <Link to="/plan">View your weekly plan</Link>
        </Button>
      )}
    </div>
  );
}
