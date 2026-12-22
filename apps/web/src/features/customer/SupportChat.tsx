import * as React from 'react';
import { Link } from 'react-router-dom';
import { Bot, Send, Siren, Sparkles, User } from 'lucide-react';
import { looksLikeEmergency } from '@/lib/catalog';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { useSession } from '@/lib/selectors';
import { Button } from '@/components/ui/primitives';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/overlays';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  escalate?: boolean;
}

const QUICK_REPLIES = [
  'My car is not charging at home',
  'How do I track my complaint?',
  'Warranty claim is delayed',
  'The range has dropped suddenly',
];

function draftReply(input: string, ctx: { name: string; openCount: number; lastComplaint?: { complaint_number: string; statusLabel: string } }): ChatMessage {
  const text = input.toLowerCase();
  if (looksLikeEmergency(text)) {
    return {
      role: 'assistant',
      escalate: true,
      content:
        'This sounds like a safety emergency. Please stop the vehicle in a safe place, keep everyone away, and open Emergency Assistance to call 112 or the manufacturer helpline now. You can also raise an urgent complaint without filling a long form.',
    };
  }
  if (text.includes('charg')) {
    return {
      role: 'assistant',
      content:
        'Charging issues are usually caused by the charger, the cable or the charging port. Try a different socket or public charger. If it still fails, raise a complaint under "Charging failure" and attach a photo of the dashboard warning — the service centre can usually diagnose it within a day.',
    };
  }
  if (text.includes('track') || text.includes('status')) {
    return {
      role: 'assistant',
      content: ctx.lastComplaint
        ? `Your latest complaint ${ctx.lastComplaint.complaint_number} is currently "${ctx.lastComplaint.statusLabel}". Open Track to see the live timeline, SLA timer and chat with the service centre.`
        : 'Once you raise a complaint you get a unique ID like EVC-2026-000001. Open the Track tab to follow every status change in real time.',
    };
  }
  if (text.includes('warrant')) {
    return {
      role: 'assistant',
      content:
        'Warranty claims are reviewed by the manufacturer, and a reason is always recorded. You can follow the decision on the complaint timeline. If a claim is rejected, the dealership will share a repair estimate for your approval.',
    };
  }
  if (text.includes('range') || text.includes('battery')) {
    return {
      role: 'assistant',
      content:
        'Range can vary with speed, AC usage, tyre pressure and temperature. If you see a sudden drop of more than 15–20%, raise a "Reduced driving range" or "Battery degradation" complaint and include your recent odometer reading and a photo of the range display.',
    };
  }
  return {
    role: 'assistant',
    content: `Hi ${ctx.name.split(' ')[0]}, I can help with charging, range, warranty, complaint status or service appointments. You currently have ${ctx.openCount} open complaint${ctx.openCount === 1 ? '' : 's'}. What would you like help with?`,
  };
}

export function SupportChatButton({ className, variant = 'default' }: { className?: string; variant?: 'default' | 'outline' | 'gradient' }) {
  const [open, setOpen] = React.useState(false);
  const { db, ctx } = useSession();
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [input, setInput] = React.useState('');
  const [typing, setTyping] = React.useState(false);
  const endRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (open && messages.length === 0 && ctx) {
      setMessages([
        {
          role: 'assistant',
          content: `Hi ${ctx.profile.full_name.split(' ')[0]}! I'm the EV Care assistant. I can help you understand your complaint status, charging, range or warranty. For anything unsafe, I'll route you straight to emergency help.`,
        },
      ]);
    }
  }, [open, messages.length, ctx]);

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, typing]);

  if (!ctx) return null;

  const send = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const mine = db.complaints.find((c) => c.customer_id === ctx.userId && !['closed', 'cancelled', 'draft'].includes(c.status));
    const reply = draftReply(trimmed, {
      name: ctx.profile.full_name,
      openCount: db.complaints.filter((c) => c.customer_id === ctx.userId && !['closed', 'cancelled', 'draft'].includes(c.status)).length,
      lastComplaint: mine ? { complaint_number: mine.complaint_number, statusLabel: mine.status.replace(/_/g, ' ') } : undefined,
    });
    setMessages((m) => [...m, { role: 'user', content: trimmed }]);
    setInput('');
    setTyping(true);
    window.setTimeout(() => {
      setTyping(false);
      setMessages((m) => [...m, reply]);
    }, 650);
  };

  return (
    <>
      <Button variant={variant} className={className} onClick={() => setOpen(true)}>
        <Sparkles /> Customer support
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="flex size-8 items-center justify-center rounded-xl bg-primary text-white"><Bot className="size-4" /></span>
              EV Care Assistant
            </DialogTitle>
            <DialogDescription>AI-assisted guidance · human review required for any safety or warranty decision</DialogDescription>
          </DialogHeader>
          <DialogBody className="max-h-[380px] space-y-3 bg-muted/20">
            {messages.map((m, i) => (
              <div key={i} className={cn('flex gap-2.5', m.role === 'user' && 'flex-row-reverse')}>
                <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-lg', m.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-card text-primary shadow-sm')}>
                  {m.role === 'user' ? <User className="size-3.5" /> : <Bot className="size-3.5" />}
                </span>
                <div className={cn('max-w-[80%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed', m.role === 'user' ? 'rounded-tr-sm bg-primary text-primary-foreground' : 'rounded-tl-sm border border-border/70 bg-card text-foreground')}>
                  {m.content}
                  {m.escalate && (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <Button asChild size="sm" variant="destructive">
                        <Link to="/app/emergency" onClick={() => setOpen(false)}><Siren /> Emergency assistance</Link>
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {typing && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="flex gap-1 rounded-full bg-card px-3 py-2 shadow-sm">
                  <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60 [animation-delay:-0.2s]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60 [animation-delay:-0.1s]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60" />
                </span>
                typing…
              </div>
            )}
            <div ref={endRef} />
          </DialogBody>
          <div className="border-t border-border/70 p-3">
            {messages.length <= 2 && (
              <div className="mb-2.5 flex flex-wrap gap-1.5">
                {QUICK_REPLIES.map((q) => (
                  <button key={q} onClick={() => send(q)} className="rounded-full border border-border bg-muted/50 px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground">
                    {q}
                  </button>
                ))}
              </div>
            )}
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                send(input);
              }}
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about your complaint, charging or warranty…"
                className="h-10 flex-1 rounded-xl border border-input bg-card px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
              <Button type="submit" size="icon" aria-label="Send message" disabled={!input.trim()}>
                <Send />
              </Button>
            </form>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
