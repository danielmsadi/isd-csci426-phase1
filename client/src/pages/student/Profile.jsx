import { useState } from "react";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { useApi } from "../../lib/useApi";
import { Avatar, Button, Card, Field, Load, PageHeader, useToast } from "../../components/ui";
import { date } from "../../lib/format";

export default function Profile() {
  const state = useApi("/student/profile");
  return <Load state={state}>{(s) => <View s={s} setData={state.setData} />}</Load>;
}

function View({ s, setData }) {
  const notify = useToast();
  const { setUser } = useAuth();
  const [contact, setContact] = useState({ phone: s.phone || "", address: s.address || "" });
  const [pw, setPw] = useState({ current: "", next: "" });
  const [busy, setBusy] = useState("");

  const save = async (e) => {
    e.preventDefault();
    setBusy("contact");
    try {
      setData(await api.patch("/student/profile", contact));
      notify("Contact details updated.");
    } catch (err) {
      notify(err.message, "danger");
    } finally {
      setBusy("");
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setBusy("pw");
    try {
      const { user: updated } = await api.post("/auth/password", pw);
      setUser(updated);
      setPw({ current: "", next: "" });
      notify("Password changed.");
    } catch (err) {
      notify(err.message, "danger");
    } finally {
      setBusy("");
    }
  };

  const facts = [
    ["Student ID", s.student_no], ["University email", s.email], ["Program", s.program_name], ["School", s.school_name],
    ["Level", s.level], ["Campus", s.campus], ["Admitted", s.admission_semester], ["Status", s.status],
    ["Date of birth", date(s.date_of_birth)], ["Gender", s.gender], ["Nationality", s.nationality], ["Financial aid", `${s.aid_percent}%`],
  ];

  return (
    <div className="stack-lg">
      <PageHeader title="My profile" />
      <Card>
        <div className="profile-head">
          <Avatar name={`${s.first_name} ${s.last_name}`} size={64} />
          <div>
            <h2>{s.first_name} {s.last_name}</h2>
            <p className="muted">{s.degree || s.program_name}</p>
          </div>
        </div>
        <dl className="facts">
          {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || "—"}</dd></div>)}
        </dl>
        <p className="muted small">Official details are managed by the registrar. Contact them to correct your name, program or date of birth.</p>
      </Card>
      <div className="grid-2">
        <Card title="Contact details">
          <form className="stack" onSubmit={save}>
            <Field label="Phone"><input value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} /></Field>
            <Field label="Address"><input value={contact.address} onChange={(e) => setContact({ ...contact, address: e.target.value })} /></Field>
            <Button type="submit" loading={busy === "contact"}>Save changes</Button>
          </form>
        </Card>
        <Card title="Change password">
          <form className="stack" onSubmit={changePassword}>
            <Field label="Current password"><input type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} required /></Field>
            <Field label="New password" hint="At least 8 characters, including a number."><input type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} required /></Field>
            <Button type="submit" variant="soft" loading={busy === "pw"}>Update password</Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
