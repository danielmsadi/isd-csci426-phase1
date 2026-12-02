import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Bot, Plus, RotateCcw, Send, Sparkles } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { Alert, Badge, Button, Card, Load, Markdown, useToast } from "../../components/ui";
import { slot } from "../../lib/format";

const SUGGESTIONS = [
  "Which courses should I register next semester?",
  "How many credits do I have left to graduate?",
  "Shu l GPA taba3e w kif fiye 7assno?",
  "Do I have anything to pay soon?",
];

export default function Advisor() {
  const state = useApi("/student/advisor");
  return <Load state={state} label="Opening your advisor…">{(d) => <Chat data={d} reload={state.reload} setData={state.setData} />}</Load>;
}

function Chat({ data, reload, setData }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(null);
  const [adding, setAdding] = useState(null);
  const notify = useToast();
  const endRef = useRef(null);
  const messages = pending ? [...data.messages, { id: "pending", role: "user", content: pending }] : data.messages;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, busy]);

  const send = async (message) => {
    if (!message.trim() || busy) return;
    setText("");
    setPending(message);
    setBusy(true);
    try {
      const res = await api.post("/student/advisor", { message });
      setData({ ...data, messages: res.messages });
    } catch (err) {
      notify(err.message, "danger");
    } finally {
      setPending(null);
      setBusy(false);
    }
  };

  const clear = async () => {
    await api.delete("/student/advisor");
    reload();
  };

  const register = async (course) => {
    setAdding(course.code);
    try {
      await api.post("/student/enrollments", { sectionId: course.section.id });
      notify(`Registered in ${course.code} section ${course.section.section_no}.`);
      reload();
    } catch (err) {
      notify(err.message, "danger");
    } finally {
      setAdding(null);
    }
  };

  const { recommendation: rec, summary } = data;

  return (
    <div className="advisor">
      <section className="chat card">
        <header className="chat-head">
          <div className="chat-title">
            <span className="chat-avatar"><Sparkles size={18} /></span>
            <div>
              <h1>AI Academic Advisor</h1>
              <p className="muted small">{data.aiEnabled ? "Powered by Claude · reads your live record" : "Rules mode · add an API key to enable Claude"}</p>
            </div>
          </div>
          {data.messages.length > 0 && <Button variant="ghost" size="sm" icon={RotateCcw} onClick={clear}>New chat</Button>}
        </header>

        <div className="chat-body">
          {messages.length === 0 && (
            <div className="chat-empty">
              <Bot size={34} />
              <h3>Marhaba! How can I help you plan?</h3>
              <p className="muted">I know your transcript, study plan, prerequisites, this semester's sections and your balance. You can write in English, Arabic or Arabizi.</p>
              <div className="suggestions">
                {SUGGESTIONS.map((s) => <button key={s} onClick={() => send(s)}>{s}</button>)}
              </div>
            </div>
          )}
          {messages.map((m) => (
            <div key={m.id} className={`msg msg-${m.role}`}>
              {m.role === "assistant" && <span className="chat-avatar sm"><Sparkles size={14} /></span>}
              <div className="msg-bubble">
                {m.role === "assistant" ? <Markdown text={m.content} /> : m.content}
              </div>
            </div>
          ))}
          {busy && (
            <div className="msg msg-assistant">
              <span className="chat-avatar sm"><Sparkles size={14} /></span>
              <div className="msg-bubble typing"><i /><i /><i /></div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        <form className="chat-input" onSubmit={(e) => (e.preventDefault(), send(text))}>
          <textarea
            rows={1}
            value={text}
            placeholder="Ask about courses, prerequisites, GPA, graduation…"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(text);
              }
            }}
            aria-label="Message"
          />
          <Button type="submit" icon={Send} loading={busy} disabled={!text.trim()} aria-label="Send" />
        </form>
      </section>

      <aside className="stack-lg">
        <Card title="Recommended for you" subtitle={`${rec.credits} credits · clash-free · within the ${rec.maxCredits}-credit limit`}>
          {data.hold && <Alert tone="danger">A financial hold blocks registration. Settle your balance first.</Alert>}
          {rec.courses.length ? (
            <ul className="rec-list">
              {rec.courses.map((c) => (
                <li key={c.code}>
                  <div className="grow">
                    <div className="row-gap">
                      <span className="code">{c.code}</span>
                      {c.retake && <Badge tone="danger">Retake</Badge>}
                      {/elective/i.test(c.category) && <Badge tone="info">Elective</Badge>}
                    </div>
                    <strong>{c.name}</strong>
                    <p className="muted small">Sec {c.section.section_no} · {slot(c.section)} · {c.credits} cr</p>
                  </div>
                  <Button size="sm" variant="soft" icon={Plus} loading={adding === c.code} disabled={data.hold} onClick={() => register(c)}>
                    Add
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No more eligible courses fit your schedule this semester.</p>
          )}
          <Link to="/student/registration" className="link-arrow">Open full registration</Link>
        </Card>
        <Card title="Your snapshot">
          <ul className="timeline">
            <li><span>GPA</span><strong>{summary.gpa?.toFixed(2) ?? "—"}</strong></li>
            <li><span>Standing</span><strong>{summary.standing}</strong></li>
            <li><span>Earned credits</span><strong>{summary.earnedCredits} / {summary.requiredCredits}</strong></li>
            <li><span>Registered now</span><strong>{summary.currentCredits} cr</strong></li>
          </ul>
        </Card>
      </aside>
    </div>
  );
}
