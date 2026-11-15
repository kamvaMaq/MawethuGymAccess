import { useState, type FormEvent, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { motion } from "framer-motion";
import {
  Activity, ArrowRight, BadgeCheck, CalendarDays, Check, CircleAlert,
  Clock3, Dumbbell, Footprints, Goal, Mail, ShieldCheck, UserRound
} from "lucide-react";
import "./member.css";

interface MemberInfo {
  id: number;
  fullName: string;
  memberNumber: string;
  email: string;
  planType: string;
  expiryDate: string;
  currentWeightKg: number;
  weightGoalKg: number;
}

interface MemberVisit {
  timestamp: string;
  method: string;
  isOverride: boolean;
}

interface MemberPortalConfig {
  member: MemberInfo;
  totalVisits: number;
  daysRemaining: number;
  hasActiveAccess: boolean;
  recentCheckIns: MemberVisit[];
  flash: { success?: string; error?: string };
  urls: { updateWeightGoal: string };
}

const configElement = document.getElementById("member-portal-config");
const rootElement = document.getElementById("member-portal-root");

if (configElement && rootElement) {
  const config = JSON.parse(configElement.textContent ?? "{}") as MemberPortalConfig;
  createRoot(rootElement).render(<MemberPortal config={config} />);
}

const dateFormat = new Intl.DateTimeFormat("en-ZA", { day: "numeric", month: "short", year: "numeric" });
const dateTimeFormat = new Intl.DateTimeFormat("en-ZA", {
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"
});

function getAntiForgeryToken() {
  return document.querySelector<HTMLInputElement>('input[name="__RequestVerificationToken"]')?.value ?? "";
}

function MemberPortal({ config }: { config: MemberPortalConfig }) {
  const [saving, setSaving] = useState(false);
  const { member } = config;
  const planDays: Record<string, number> = { "1 Month": 31, "3 Months": 92, "6 Months": 184, "1 Year": 366 };
  const progress = config.hasActiveAccess
    ? Math.max(5, Math.min(100, Math.round(config.daysRemaining / (planDays[member.planType] ?? 31) * 100)))
    : 0;
  const expiryLabel = dateFormat.format(new Date(member.expiryDate));

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (!event.currentTarget.checkValidity()) {
      event.preventDefault();
      event.currentTarget.reportValidity();
      return;
    }
    setSaving(true);
  };

  return (
    <div className="member-page">
      {config.flash.success && (
        <div className="portal-feedback feedback-success" role="status"><Check size={18} /><span>{config.flash.success}</span></div>
      )}
      {config.flash.error && (
        <div className="portal-feedback feedback-error" role="alert"><CircleAlert size={18} /><span>{config.flash.error}</span></div>
      )}

      <motion.section className="member-welcome" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <div className="member-welcome-copy">
          <p className="member-eyebrow">YOUR MAWETHU MEMBERSHIP</p>
          <h1>Good to see you, {member.fullName.split(" ")[0]}.</h1>
          <p>Your progress is built one visit at a time. Here’s your membership at a glance.</p>
        </div>
        <div className={`member-access-status ${config.hasActiveAccess ? "access-active" : "access-expired"}`}>
          <span className="access-status-icon">{config.hasActiveAccess ? <ShieldCheck size={20} /> : <CircleAlert size={20} />}</span>
          <span><strong>{config.hasActiveAccess ? "Access active" : "Membership expired"}</strong><small>{config.hasActiveAccess ? "You’re ready to train" : "Visit the front desk to renew"}</small></span>
        </div>
      </motion.section>

      <section className="member-overview" aria-label="Membership overview">
        <motion.article className="member-plan-card" whileHover={{ y: -3 }}>
          <div className="member-plan-heading">
            <span className="member-icon-box"><Dumbbell size={19} /></span>
            <span className={`member-plan-pill ${config.hasActiveAccess ? "pill-active" : "pill-expired"}`}>
              <i />{config.hasActiveAccess ? "ACTIVE PLAN" : "EXPIRED PLAN"}
            </span>
          </div>
          <p className="member-card-label">CURRENT MEMBERSHIP</p>
          <h2>{member.planType}</h2>
          <div className="member-plan-expiry"><CalendarDays size={15} /><span>Expires {expiryLabel}</span></div>
          <div className="member-progress-wrap">
            <div className="member-progress-caption"><span>Membership time remaining</span><strong>{config.hasActiveAccess ? `${config.daysRemaining} days` : "Renew to return"}</strong></div>
            <div className="member-progress-track" role="progressbar" aria-label="Membership time remaining" aria-valuenow={config.daysRemaining} aria-valuemin={0} aria-valuemax={planDays[member.planType] ?? 31}>
              <span style={{ width: `${progress}%` }} />
            </div>
          </div>
        </motion.article>

        <motion.article className="member-visit-card" whileHover={{ y: -3 }}>
          <span className="member-icon-box visit-icon"><Footprints size={19} /></span>
          <p className="member-card-label">YOUR CONSISTENCY</p>
          <strong className="member-visits-number">{config.totalVisits.toLocaleString()}</strong>
          <span className="member-visits-label">total gym visits</span>
          <div className="member-visit-note"><Activity size={15} /><span>Every visit is progress.</span></div>
        </motion.article>

        <motion.article className="member-id-card" whileHover={{ y: -3 }}>
          <div className="member-id-top"><span className="member-icon-box"><BadgeCheck size={18} /></span><span className="member-card-label">MEMBER ID</span></div>
          <strong>{member.memberNumber}</strong>
          <span className="member-id-name">{member.fullName}</span>
          <div className="member-id-footer"><span>MEMBER SINCE</span><span>MAWETHU GYM</span></div>
        </motion.article>
      </section>

      <section className="member-main-grid">
        <motion.article className="member-panel" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .08 }}>
          <MemberPanelHeading icon={<UserRound />} eyebrow="YOUR PROFILE" title="Membership details" description="Your account information and current plan." />
          <dl className="member-details-list">
            <div><dt>Full name</dt><dd>{member.fullName}</dd></div>
            <div><dt>Member number</dt><dd className="member-highlight">{member.memberNumber}</dd></div>
            <div><dt>Email address</dt><dd className="member-email"><Mail size={14} />{member.email}</dd></div>
            <div><dt>Membership plan</dt><dd>{member.planType}</dd></div>
            <div><dt>Expiry date</dt><dd>{expiryLabel}</dd></div>
          </dl>
          <div className="member-help-callout">
            <span><CircleAlert size={16} /></span>
            <p>Need to update your contact details or renew? Our front desk team is happy to help.</p>
          </div>
        </motion.article>

        <motion.article className="member-panel member-goal-panel" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .14 }}>
          <MemberPanelHeading icon={<Goal />} eyebrow="YOUR PERSONAL TARGET" title="Weight goals" description="Track the numbers that matter to your journey." />
          <div className="weight-goal-preview">
            <div><span>Current</span><strong>{member.currentWeightKg}<small>kg</small></strong></div>
            <ArrowRight size={18} aria-hidden="true" />
            <div><span>Goal</span><strong>{member.weightGoalKg}<small>kg</small></strong></div>
          </div>
          <form action={config.urls.updateWeightGoal} method="post" className="member-weight-form" onSubmit={onSubmit}>
            <CsrfToken />
            <label className="member-field"><span>Current weight <b>*</b></span><div><input name="currentWeight" type="number" step="0.1" min="1" defaultValue={member.currentWeightKg} required /><small>kg</small></div></label>
            <label className="member-field"><span>Target weight <b>*</b></span><div><input name="weightGoal" type="number" step="0.1" min="1" defaultValue={member.weightGoalKg} required /><small>kg</small></div></label>
            <button type="submit" className="member-save-button" disabled={saving}>
              {saving ? <span className="member-spinner" /> : <Check size={16} />}
              {saving ? "Saving goals…" : "Update weight goals"}
            </button>
          </form>
        </motion.article>
      </section>

      <section className="member-panel member-history-panel">
        <div className="member-history-heading">
          <MemberPanelHeading icon={<Clock3 />} eyebrow="YOUR GYM JOURNEY" title="Recent visits" description="Your latest check-ins at Mawethu Gym." />
          <span className="member-history-count">{config.totalVisits} visits total</span>
        </div>
        {config.recentCheckIns.length > 0 ? (
          <div className="member-history-list">
            {config.recentCheckIns.map((visit, index) => (
              <div className="member-visit-row" key={`${visit.timestamp}-${index}`}>
                <span className="visit-calendar-icon"><CalendarDays size={17} /></span>
                <span className="visit-details"><strong>{dateTimeFormat.format(new Date(visit.timestamp))}</strong><small>{visit.method} check-in</small></span>
                <span className={`member-visit-access ${visit.isOverride ? "visit-override" : ""}`}>
                  <i />{visit.isOverride ? "Staff override" : "Access granted"}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="member-empty-visits">
            <span><Dumbbell size={21} /></span>
            <strong>Your first visit is waiting.</strong>
            <p>Check in at the front desk on your next trip to the gym.</p>
          </div>
        )}
      </section>

      <footer className="member-footer"><span>Keep showing up. You’re doing great.</span><span>MAWETHU GYM · MEMBER SPACE</span></footer>
    </div>
  );
}

function MemberPanelHeading({ icon, eyebrow, title, description }: { icon: ReactNode; eyebrow: string; title: string; description: string }) {
  return (
    <div className="member-panel-heading">
      <span className="member-panel-icon">{icon}</span>
      <div><p className="member-eyebrow">{eyebrow}</p><h2>{title}</h2><p>{description}</p></div>
    </div>
  );
}

function CsrfToken() {
  return <input type="hidden" name="__RequestVerificationToken" value={getAntiForgeryToken()} />;
}
