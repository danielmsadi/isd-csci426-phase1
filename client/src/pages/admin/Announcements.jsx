import { useState } from "react";
import { Megaphone, Trash2 } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { Badge, Button, Card, Field, Load, PageHeader, useToast } from "../../components/ui";
import { date } from "../../lib/format";

export default function Announcements() {
  const state = useApi("/admin/announcements");
  const notify = useToast();
  const [form, setForm] = useState({ title: "", body: "", audience: "all" });
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/admin/announcements", form);
      setForm({ title: "", body: "", audience: "all" });
      notify("Announcement published.");
      state.reload();
    } catch (err) {
      notify(err.message, "danger");
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id) => {
    await api.delete(`/admin/announcements/${id}`);
    state.reload();
  };

  return (
    <div className="stack-lg">
      <PageHeader title="Announcements" description="News shown on the website and in student dashboards." />
      <div className="grid-side reverse">
        <Card title="New announcement">
          <form className="stack" onSubmit={submit}>
            <Field label="Title"><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></Field>
            <Field label="Message"><textarea rows={4} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} required /></Field>
            <Field label="Audience">
              <select value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}>
                <option value="all">Everyone (website + portal)</option>
                <option value="students">Students only</option>
                <option value="public">Website only</option>
              </select>
            </Field>
            <Button type="submit" icon={Megaphone} loading={busy}>Publish</Button>
          </form>
        </Card>
        <Load state={state}>
          {(rows) => (
            <div className="stack">
              {rows.map((a) => (
                <Card key={a.id}>
                  <div className="request">
                    <div className="grow">
                      <div className="row-gap"><strong>{a.title}</strong><Badge>{a.audience}</Badge></div>
                      <p className="muted small">{a.body}</p>
                      <time className="small muted">{date(a.created_at)}</time>
                    </div>
                    <button className="icon-btn danger" onClick={() => remove(a.id)} aria-label="Delete"><Trash2 size={16} /></button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </Load>
      </div>
    </div>
  );
}
