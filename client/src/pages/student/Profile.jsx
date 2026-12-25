import { useState } from "react";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { useApi } from "../../lib/useApi";
import { Avatar, Button, Card, Field, Load, Tabs, useToast } from "../../components/ui";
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
  const [tab, setTab] = useState("about");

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

  const studies = [["Student ID", s.student_no], ["Program", s.program_name], ["School", s.school_name], ["Campus", s.campus], ["Admitted", s.admission_semester], ["Financial aid", `${s.aid_percent}%`]];
  const personal = [["University email", s.email], ["Date of birth", date(s.date_of_birth)], ["Gender", s.gender], ["Nationality", s.nationality], ["Level", capital(s.level)], ["Status", capital(s.status)]];

  return (
    <div className="stack-lg">
      <div className="profile-head">
        <Avatar name={`${s.first_name} ${s.last_name}`} size={64} />
        <div>
          <h1>{s.first_name} {s.last_name}</h1>
          <p className="muted">{s.degree || s.program_name}</p>
        </div>
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[{ value: "about", label: "About me" }, { value: "contact", label: "Contact" }, { value: "password", label: "Password" }]} />
      {tab === "about" && (
        <>
          <div className="grid-2">
            <Card title="Studies"><Facts items={studies} /></Card>
            <Card title="Personal"><Facts items={personal} /></Card>
          </div>
          <p className="muted small">Something wrong? The registrar can correct it for you.</p>
        </>
      )}
      {tab === "contact" && (
        <Card className="narrow">
          <form className="stack" onSubmit={save}>
            <Field label="Phone"><input type="tel" value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} /></Field>
            <Field label="Address"><input value={contact.address} onChange={(e) => setContact({ ...contact, address: e.target.value })} /></Field>
            <div><Button type="submit" loading={busy === "contact"}>Save changes</Button></div>
          </form>
        </Card>
      )}
      {tab === "password" && (
        <Card className="narrow">
          <form className="stack" onSubmit={changePassword}>
            <Field label="Current password"><input type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} required /></Field>
            <Field label="New password" hint="At least 8 characters, including a number."><input type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} required /></Field>
            <div><Button type="submit" loading={busy === "pw"}>Change password</Button></div>
          </form>
        </Card>
      )}
    </div>
  );
}

const capital = (text = "") => text.charAt(0).toUpperCase() + text.slice(1);

const Facts = ({ items }) => (
  <dl className="fact-list">
    {items.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || "—"}</dd></div>)}
  </dl>
);
