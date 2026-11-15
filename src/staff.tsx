import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { motion } from "framer-motion";
import {
  Activity, ArrowRight, BadgeCheck, CalendarDays, Camera, Check, CircleAlert,
  Clock3, CreditCard, Dumbbell, Plus, Search, UserRoundPlus, Users
} from "lucide-react";
import "./staff.css";

interface MemberOption {
  id: number;
  memberNumber: string;
  fullName: string;
  email: string;
  planType: string;
  expiryDate: string;
  isActive: boolean;
}

interface CheckInRow {
  memberNumber: string;
  memberName: string;
  timestamp: string;
  method: string;
  isOverride: boolean;
}

interface StaffConfig {
  staffName: string;
  staffRole: string;
  activeMembers: number;
  members: MemberOption[];
  todayCheckIns: CheckInRow[];
  flash: { success?: string; error?: string };
  urls: {
    registerMember: string;
    recordPayment: string;
    checkIn: string;
    members: string;
    faceScanner: string;
    gymRegister: string;
  };
}

const configElement = document.getElementById("staff-dashboard-config");
const rootElement = document.getElementById("staff-dashboard-root");

if (configElement && rootElement) {
  const config = JSON.parse(configElement.textContent ?? "{}") as StaffConfig;
  createRoot(rootElement).render(<StaffDashboard config={config} />);
}

const dateFormat = new Intl.DateTimeFormat("en-ZA", { day: "numeric", month: "short", year: "numeric" });
const timeFormat = new Intl.DateTimeFormat("en-ZA", { hour: "2-digit", minute: "2-digit" });

function getAntiForgeryToken() {
  return document.querySelector<HTMLInputElement>('input[name="__RequestVerificationToken"]')?.value ?? "";
}

function StaffDashboard({ config }: { config: StaffConfig }) {
  const [memberSearch, setMemberSearch] = useState("");
  const [busyForm, setBusyForm] = useState<string | null>(null);
  const todayLabel = dateFormat.format(new Date());
  const availableMembers = useMemo(() => config.members.filter((member) => member.isActive), [config.members]);
  const matchingMembers = useMemo(() => {
    const query = memberSearch.trim().toLowerCase();
    return config.members.filter((member) => !query ||
      `${member.fullName} ${member.memberNumber} ${member.email}`.toLowerCase().includes(query));
  }, [config.members, memberSearch]);

  const startSubmit = (name: string) => (event: FormEvent<HTMLFormElement>) => {
    if (!event.currentTarget.checkValidity()) {
      event.preventDefault();
      event.currentTarget.reportValidity();
      return;
    }
    setBusyForm(name);
  };

  return (
    <div className="staff-page">
      {config.flash.success && (
        <div className="portal-feedback feedback-success" role="status"><Check size={18} /><span>{config.flash.success}</span></div>
      )}
      {config.flash.error && (
        <div className="portal-feedback feedback-error" role="alert"><CircleAlert size={18} /><span>{config.flash.error}</span></div>
      )}

      <motion.section className="staff-welcome" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <div>
          <p className="portal-eyebrow">FRONT DESK · DAILY OPERATIONS</p>
          <h1>Welcome back, {config.staffName.split(" ")[0]}.</h1>
          <p>Keep check-ins moving and make every member visit feel seamless.</p>
        </div>
        <div className="staff-welcome-side">
          <span className="staff-role-chip"><BadgeCheck size={15} />{config.staffRole}</span>
          <span className="staff-date"><CalendarDays size={15} />{todayLabel}</span>
        </div>
      </motion.section>

      <section className="staff-stats" aria-label="Today's gym overview">
        <StaffStat icon={<Users />} label="Total members" value={config.members.length.toLocaleString()} detail="Member accounts" tone="lime" />
        <StaffStat icon={<Activity />} label="Active memberships" value={config.activeMembers.toLocaleString()} detail="Ready for access" tone="green" />
        <StaffStat icon={<Clock3 />} label="Today's check-ins" value={config.todayCheckIns.length.toLocaleString()} detail="Recorded visits" tone="amber" />
      </section>

      <section className="staff-action-grid">
        <motion.article className="portal-panel staff-form-panel" whileHover={{ y: -2 }}>
          <PanelHeading icon={<UserRoundPlus />} eyebrow="MEMBER ACCESS" title="Register a member" description="Create an account and optionally record its first payment." />
          <form action={config.urls.registerMember} method="post" className="portal-form-grid" onSubmit={startSubmit("register")}>
            <CsrfToken />
            <Field label="Full name" name="fullName" placeholder="e.g. Thabo Mokoena" required autoComplete="name" />
            <Field label="Member number" name="memberNumber" placeholder="e.g. M001" required />
            <Field label="Email address" name="email" type="email" placeholder="name@example.com" required autoComplete="email" />
            <Field label="Phone number" name="phone" type="tel" placeholder="Optional" autoComplete="tel" />
            <label className="portal-field">
              <span>Membership plan <b>*</b></span>
              <select name="planType" defaultValue="1 Month" required>
                <option>1 Month</option><option>3 Months</option><option>6 Months</option><option>1 Year</option>
              </select>
            </label>
            <div className="staff-initial-payment">
              <div className="initial-payment-heading">
                <span>Collect initial payment <small>Optional</small></span>
                <span className="initial-payment-note">Recorded under your staff account</span>
              </div>
              <div className="portal-form-grid">
                <Field label="Amount (R)" name="initialPaymentAmount" type="number" placeholder="e.g. 260" min="0.01" step="0.01" />
                <label className="portal-field">
                  <span>Payment method</span>
                  <select name="initialPaymentMethod" defaultValue="Cash">
                    <option>Cash</option><option>Card</option><option>EFT</option>
                  </select>
                </label>
              </div>
            </div>
            <button className="portal-primary-button form-submit" type="submit" disabled={busyForm === "register"}>
              {busyForm === "register" ? <span className="portal-spinner" /> : <Plus size={17} />}
              {busyForm === "register" ? "Registering…" : "Register member"}
            </button>
          </form>
        </motion.article>

        <div className="staff-side-stack">
          <motion.article className="portal-panel" whileHover={{ y: -2 }}>
            <PanelHeading icon={<BadgeCheck />} eyebrow="MEMBER ENTRY" title="Record a check-in" description="Only members with active access can check in." />
            <form action={config.urls.checkIn} method="post" onSubmit={startSubmit("checkin")}>
              <CsrfToken />
              <label className="portal-field">
                <span>Active member <b>*</b></span>
                <select name="memberId" defaultValue="" required>
                  <option value="" disabled>Select a member</option>
                  {availableMembers.map((member) => (
                    <option value={member.id} key={member.id}>{member.memberNumber} · {member.fullName}</option>
                  ))}
                </select>
              </label>
              <button className="portal-primary-button form-submit" type="submit" disabled={availableMembers.length === 0 || busyForm === "checkin"}>
                {busyForm === "checkin" ? <span className="portal-spinner" /> : <Check size={17} />}
                Record check-in
              </button>
              {availableMembers.length === 0 && <p className="portal-form-note">No active members are available to check in.</p>}
            </form>
            <a className="portal-subtle-link" href={config.urls.faceScanner}><Camera size={16} /> Use face check-in <ArrowRight size={15} /></a>
          </motion.article>

          <motion.article className="portal-panel staff-payment-panel" whileHover={{ y: -2 }}>
            <PanelHeading icon={<CreditCard />} eyebrow="RENEWALS" title="Record a payment" description="Collect a renewal payment and extend membership access." />
            <form action={config.urls.recordPayment} method="post" className="portal-form-grid" onSubmit={startSubmit("payment")}>
              <CsrfToken />
              <label className="portal-field staff-member-picker">
                <span>Member <b>*</b></span>
                <div className="portal-search-control"><Search size={16} /><input type="search" value={memberSearch} onChange={(event) => setMemberSearch(event.target.value)} placeholder="Filter members" aria-label="Filter members for payment" /></div>
                <select name="memberId" defaultValue="" required>
                  <option value="" disabled>Select a member</option>
                  {matchingMembers.map((member) => (
                    <option value={member.id} key={member.id}>{member.memberNumber} · {member.fullName}{member.isActive ? "" : " · Expired"}</option>
                  ))}
                </select>
              </label>
              <Field label="Amount (R)" name="amount" type="number" placeholder="e.g. 260" min="0.01" step="0.01" required />
              <label className="portal-field">
                <span>Payment method <b>*</b></span>
                <select name="method" defaultValue="Cash" required><option>Cash</option><option>Card</option><option>EFT</option></select>
              </label>
              <button className="portal-primary-button form-submit" type="submit" disabled={busyForm === "payment"}>
                {busyForm === "payment" ? <span className="portal-spinner" /> : <CreditCard size={16} />}
                {busyForm === "payment" ? "Saving payment…" : "Record payment"}
              </button>
            </form>
            <p className="portal-form-note">Payment records are available to administrators only.</p>
          </motion.article>
        </div>
      </section>

      <section className="portal-panel staff-checkins-panel">
        <div className="staff-section-heading">
          <PanelHeading icon={<Clock3 />} eyebrow="LIVE ACTIVITY" title="Today's check-ins" description="Recent member visits recorded at the front desk." />
          <a className="portal-outline-button" href={config.urls.gymRegister}>Full register <ArrowRight size={15} /></a>
        </div>
        {config.todayCheckIns.length > 0 ? (
          <div className="portal-table-scroll">
            <table className="portal-table">
              <thead><tr><th>Member</th><th>Check-in time</th><th>Method</th><th>Access</th></tr></thead>
              <tbody>
                {config.todayCheckIns.map((checkIn, index) => (
                  <tr key={`${checkIn.memberNumber}-${checkIn.timestamp}-${index}`}>
                    <td><div className="staff-member-cell"><span className="portal-table-avatar">{initials(checkIn.memberName)}</span><span><strong>{checkIn.memberName}</strong><small>{checkIn.memberNumber}</small></span></div></td>
                    <td>{timeFormat.format(new Date(checkIn.timestamp))}</td>
                    <td><span className="portal-method-chip">{checkIn.method}</span></td>
                    <td><span className={`portal-status ${checkIn.isOverride ? "status-warning" : "status-active"}`}>{checkIn.isOverride ? "Staff override" : "Standard access"}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="portal-empty-state"><span className="empty-icon"><Dumbbell size={21} /></span><strong>No check-ins yet today</strong><p>Member visits will appear here as they arrive.</p></div>
        )}
      </section>

      <div className="staff-footer-links">
        <a href={config.urls.members}>Browse member directory <ArrowRight size={15} /></a>
        <span>Payments and financial reports are reserved for administrators.</span>
      </div>
    </div>
  );
}

function StaffStat({ icon, label, value, detail, tone }: { icon: ReactNode; label: string; value: string; detail: string; tone: string }) {
  return (
    <motion.article className={`staff-stat-card stat-${tone}`} whileHover={{ y: -3 }}>
      <span className="staff-stat-icon">{icon}</span>
      <div><p>{label}</p><strong>{value}</strong><small>{detail}</small></div>
    </motion.article>
  );
}

function PanelHeading({ icon, eyebrow, title, description }: { icon: ReactNode; eyebrow: string; title: string; description: string }) {
  return (
    <div className="portal-panel-heading">
      <span className="portal-panel-icon">{icon}</span>
      <div><p className="portal-eyebrow">{eyebrow}</p><h2>{title}</h2><p>{description}</p></div>
    </div>
  );
}

function Field({ label, name, type = "text", placeholder, required = false, autoComplete, min, step }: {
  label: string; name: string; type?: string; placeholder?: string; required?: boolean; autoComplete?: string; min?: string; step?: string;
}) {
  return (
    <label className="portal-field">
      <span>{label}{required && <> <b>*</b></>}</span>
      <input name={name} type={type} placeholder={placeholder} required={required} autoComplete={autoComplete} min={min} step={step} />
    </label>
  );
}

function CsrfToken() {
  return <input type="hidden" name="__RequestVerificationToken" value={getAntiForgeryToken()} />;
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
}
