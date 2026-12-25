import { useState } from "react";
import { Megaphone, Trash2 } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useDialogParam } from "../../lib/useDialogParam";
import { Badge, Button, Card, Disclosure, Empty, Field, Load, Modal, PageHeader, Paged, useToast } from "../../components/ui";
import { date } from "../../lib/format";

const AUDIENCE = { all: "Everyone", students: "Students", public: "Website" };

export default function Announcements() {
  const state = useApi("/admin/announcements");
  const notify = useToast();
  const [form, setForm] = useState({ title: "", body: "", audience: "all" });
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useDialogParam();

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/admin/announcements", form);
      setForm({ title: "", body: "", audience: "all" });
      notify("Announcement published.");
      setOpen(false);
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
      <PageHeader title="Announcements" actions={<Button icon={Megaphone} onClick={() => setOpen(true)}>New announcement</Button>} />
      <Load state={state}>
        {(rows) =>
          rows.length ? (
            <Card padded={false}>
              <Paged rows={rows}>
                {(visible) => (
                  <div className="disclosures disclosures-lg">
                    {visible.map((a) => (
                      <Disclosure key={a.id} title={<><strong>{a.title}</strong><span className="muted small">{date(a.created_at)}</span></>} meta={<Badge>{AUDIENCE[a.audience]}</Badge>}>
                        <p>{a.body}</p>
                        <div><Button size="sm" variant="ghost" icon={Trash2} onClick={() => remove(a.id)}>Delete</Button></div>
                      </Disclosure>
                    ))}
                  </div>
                )}
              </Paged>
            </Card>
          ) : (
            <Empty icon={Megaphone} title="No announcements yet">Publish news for the website and for students.</Empty>
          )
        }
      </Load>
      <Modal open={open} title="New announcement" onClose={() => setOpen(false)}>
        <form className="stack" onSubmit={submit}>
          <Field label="Title"><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></Field>
          <Field label="Message"><textarea rows={4} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} required /></Field>
          <Field label="Who sees it?">
            <select value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}>
              <option value="all">Everyone (website and portal)</option>
              <option value="students">Students only</option>
              <option value="public">Website only</option>
            </select>
          </Field>
          <div className="modal-actions">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" icon={Megaphone} loading={busy}>Publish</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
