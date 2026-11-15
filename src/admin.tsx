import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity, ArrowRight, BadgeDollarSign, BarChart3, Check,
  ChevronDown, ChevronLeft, ChevronRight, CircleHelp, CreditCard, Dumbbell, LayoutDashboard,
  LogOut, Menu, MoreHorizontal, Plus, Search, ShieldCheck, UserPlus, Users, Wallet, X
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis
} from "recharts";
import "./admin.css";

interface StaffRow {
  id: number;
  username: string;
  fullName: string;
  role: string;
  createdAt: string | null;
  canDelete: boolean;
  isCurrentAccount: boolean;
  hasAuditRecords: boolean;
}

interface MemberRow {
  id: number;
  memberNumber: string;
  fullName: string;
  email: string;
  phone: string;
  planType: string;
  expiryDate: string;
  registeredByStaffId: number | null;
  registeredByName: string | null;
  lastPaymentByName: string | null;
  isActive: boolean;
}

interface PaymentRow {
  id: number;
  memberNumber: string;
  memberName: string;
  staffName: string;
  amount: number;
  method: string;
  paymentDate: string;
}

interface AdminConfig {
  adminName: string;
  adminRole: string;
  currentStaffId: number | null;
  totalMembers: number;
  activeMembers: number;
  totalStaff: number;
  paymentsCollected: number;
  monthlyRevenue: { month: string; revenue: number }[];
  planDistribution: { plan: string; members: number }[];
  staff: StaffRow[];
  members: MemberRow[];
  payments: PaymentRow[];
  flash: { success?: string; error?: string };
  urls: { addStaff: string; addMember: string; deleteStaff: string; staffDashboard: string; logout: string; login: string };
}

const configElement = document.getElementById("admin-dashboard-config");
const rootElement = document.getElementById("admin-dashboard-root");

if (configElement && rootElement) {
  const config = JSON.parse(configElement.textContent ?? "{}") as AdminConfig;
  createRoot(rootElement).render(<AdminDashboard config={config} />);
}

const chartColors = ["#D6F34A", "#FFC107", "#22C55E", "#71C7B5"];
const money = new Intl.NumberFormat("en-ZA", { style: "currency", currency: "ZAR", maximumFractionDigits: 0 });
const dateFormat = new Intl.DateTimeFormat("en-ZA", { day: "numeric", month: "short", year: "numeric" });

function getAntiForgeryToken() {
  return document.querySelector<HTMLInputElement>('input[name="__RequestVerificationToken"]')?.value ?? "";
}

function AdminDashboard({ config }: { config: AdminConfig }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("overview");
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(
    config.flash.success ? { type: "success", message: config.flash.success }
      : config.flash.error ? { type: "error", message: config.flash.error } : null
  );
  const [staffSaving, setStaffSaving] = useState(false);
  const [memberSaving, setMemberSaving] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toast.type === "error" ? 8000 : 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const filteredMembers = config.members.filter((member) => {
    const term = memberSearch.trim().toLowerCase();
    return !term || [member.fullName, member.memberNumber, member.email, member.planType,
      member.registeredByName ?? "", member.lastPaymentByName ?? ""]
      .some((value) => value.toLowerCase().includes(term));
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>, setSaving: (saving: boolean) => void) => {
    if (!event.currentTarget.checkValidity()) {
      event.preventDefault();
      event.currentTarget.reportValidity();
      return;
    }
    setSaving(true);
  };

  const closeMobileMenu = () => setMobileMenuOpen(false);

  return (
    <div className={`admin-shell${collapsed ? " sidebar-collapsed" : ""}${mobileMenuOpen ? " mobile-nav-open" : ""}`}>
      <AnimatePresence>
        {toast && (
          <motion.div
            className={`admin-toast toast-${toast.type}`}
            role={toast.type === "error" ? "alert" : "status"}
            initial={{ opacity: 0, y: -14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
          >
            {toast.type === "success" ? <Check size={18} /> : <CircleHelp size={18} />}
            <span>{toast.message}</span>
            <button type="button" aria-label="Dismiss notification" onClick={() => setToast(null)}><X size={17} /></button>
          </motion.div>
        )}
      </AnimatePresence>

      <button className="mobile-nav-scrim" type="button" aria-label="Close navigation" onClick={closeMobileMenu} />
      <aside className="admin-sidebar" aria-label="Administrator navigation">
        <div className="sidebar-brand">
          <img src="/images/logo.jpg" alt="" />
          <span className="brand-copy"><strong>MAWETHU <em>GYM</em></strong><small>MANAGEMENT PLATFORM</small></span>
          <button className="sidebar-collapse" type="button" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={() => setCollapsed(!collapsed)}>
            {collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
          </button>
        </div>

        <p className="nav-section-label">WORKSPACE</p>
        <nav className="admin-nav">
          <SidebarLink href="#overview" label="Dashboard" active={activeSection === "overview"} icon={<LayoutDashboard size={19} />} onNavigate={() => { closeMobileMenu(); setActiveSection("overview"); }} />
          <SidebarLink href="#member-audit" label="Members" active={activeSection === "member-audit"} icon={<Users size={19} />} onNavigate={() => { closeMobileMenu(); setActiveSection("member-audit"); }} />
          <SidebarLink href="#staff-directory" label="Staff management" active={activeSection === "staff-directory"} icon={<ShieldCheck size={19} />} onNavigate={() => { closeMobileMenu(); setActiveSection("staff-directory"); }} />
          <SidebarLink href="#membership-plans" label="Membership plans" active={activeSection === "membership-plans"} icon={<Dumbbell size={19} />} onNavigate={() => { closeMobileMenu(); setActiveSection("membership-plans"); }} />
          <SidebarLink href="#payment-log" label="Payments" active={activeSection === "payment-log"} icon={<CreditCard size={19} />} onNavigate={() => { closeMobileMenu(); setActiveSection("payment-log"); }} />
          <SidebarLink href="#analytics" label="Reports & analytics" active={activeSection === "analytics"} icon={<BarChart3 size={19} />} onNavigate={() => { closeMobileMenu(); setActiveSection("analytics"); }} />
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-profile">
            <span className="profile-avatar">{getInitials(config.adminName)}</span>
            <span className="profile-copy"><strong>{config.adminName}</strong><small>{config.adminRole}</small></span>
            <form action={config.urls.logout} method="post" className="logout-form">
              <input type="hidden" name="__RequestVerificationToken" value={getAntiForgeryToken()} />
              <button type="submit" className="icon-button logout-button" aria-label="Log out" title="Log out"><LogOut size={18} /></button>
            </form>
          </div>
          <p className="sidebar-footnote">Mawethu Gym Access <span>•</span> Admin workspace</p>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <button type="button" className="icon-button mobile-menu-button" aria-label="Open navigation" onClick={() => setMobileMenuOpen(true)}>
            <Menu size={21} />
          </button>
          <div className="breadcrumbs"><span>Workspace</span><ChevronRight size={14} /><strong>Dashboard</strong></div>
          <div className="topbar-actions">
            <span className="topbar-date">{dateFormat.format(new Date())}</span>
            <div className="profile-menu-wrap">
              <button className="profile-menu-button" type="button" aria-expanded={profileOpen} onClick={() => setProfileOpen(!profileOpen)}>
                <span className="profile-avatar">{getInitials(config.adminName)}</span>
                <span className="topbar-profile-copy"><strong>{config.adminName}</strong><small>Administrator</small></span>
                <ChevronDown size={16} />
              </button>
              {profileOpen && (
                <div className="profile-dropdown">
                  <strong>{config.adminName}</strong>
                  <span>{config.adminRole} access</span>
                  <form action={config.urls.logout} method="post">
                    <input type="hidden" name="__RequestVerificationToken" value={getAntiForgeryToken()} />
                    <button type="submit"><LogOut size={16} /> Sign out</button>
                  </form>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="admin-content">
          <motion.section id="overview" className="welcome-section" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
            <div>
              <p className="content-eyebrow"><span /> ADMINISTRATION</p>
              <h1>Good to see you, {firstName(config.adminName)}.</h1>
              <p>Here’s what’s happening across your gym today.</p>
            </div>
            <a className="secondary-button" href={config.urls.staffDashboard}><Activity size={17} /> Staff workspace</a>
          </motion.section>

          <section className="stats-grid" aria-label="Gym overview statistics">
            <StatCard label="Total members" value={config.totalMembers.toLocaleString()} detail="Member accounts" icon={<Users size={19} />} tone="lime" index={0} />
            <StatCard label="Active members" value={config.activeMembers.toLocaleString()} detail={`${config.totalMembers === 0 ? 0 : Math.round(config.activeMembers / config.totalMembers * 100)}% of all members`} icon={<Activity size={19} />} tone="green" index={1} />
            <StatCard label="Staff accounts" value={config.totalStaff.toLocaleString()} detail="Provisioned accounts" icon={<ShieldCheck size={19} />} tone="amber" index={2} />
            <StatCard label="Payments collected" value={money.format(config.paymentsCollected)} detail="All recorded payments" icon={<Wallet size={19} />} tone="blue" index={3} />
          </section>

          <section className="analytics-section" id="analytics">
            <SectionHeading eyebrow="PERFORMANCE" title="Your gym at a glance" description="A clear view of recorded revenue and current memberships." />
            <div className="analytics-grid">
              <motion.article className="panel chart-panel" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .12 }}>
                <div className="panel-heading">
                  <div><h2>Monthly revenue</h2><p>Payment records · last 6 months</p></div>
                  <span className="panel-icon"><BadgeDollarSign size={19} /></span>
                </div>
                {config.payments.length === 0 ? <EmptyState text="Revenue data will appear here after payments are recorded." /> : (
                  <div className="revenue-chart">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={config.monthlyRevenue} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                        <defs><linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#D6F34A" stopOpacity={.2} /><stop offset="95%" stopColor="#D6F34A" stopOpacity={0} /></linearGradient></defs>
                        <CartesianGrid stroke="#303833" strokeDasharray="3 5" vertical={false} />
                        <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#A7B0AA", fontSize: 12 }} dy={10} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fill: "#A7B0AA", fontSize: 11 }} tickFormatter={(value: number) => value >= 1000 ? `R${Math.round(value / 1000)}k` : `R${value}`} width={52} />
                        <Tooltip content={<RevenueTooltip />} cursor={{ stroke: "#73834A", strokeDasharray: "4 4" }} />
                        <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#D6F34A" strokeWidth={2.5} fill="url(#revenueFill)" activeDot={{ r: 5, fill: "#D6F34A", stroke: "#141816", strokeWidth: 2 }} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </motion.article>

              <motion.article className="panel plan-chart-panel" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .2 }}>
                <div className="panel-heading">
                  <div><h2>Membership plans</h2><p>Current member distribution</p></div>
                  <span className="panel-icon"><Dumbbell size={19} /></span>
                </div>
                {config.planDistribution.length === 0 ? <EmptyState text="Plan distribution will appear after members are registered." /> : (
                  <div className="plan-chart-layout">
                    <div className="plan-donut">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={config.planDistribution} dataKey="members" nameKey="plan" innerRadius="64%" outerRadius="88%" paddingAngle={4} stroke="none">
                            {config.planDistribution.map((entry, index) => <Cell key={entry.plan} fill={chartColors[index % chartColors.length]} />)}
                          </Pie>
                          <Tooltip content={<PlanTooltip />} />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="donut-label"><strong>{config.totalMembers}</strong><span>members</span></div>
                    </div>
                    <div className="plan-legend">
                      {config.planDistribution.map((entry, index) => (
                        <div className="legend-row" key={entry.plan}>
                          <span className="legend-dot" style={{ backgroundColor: chartColors[index % chartColors.length] }} />
                          <span>{entry.plan}</span>
                          <strong>{entry.members}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </motion.article>
            </div>
            <p className="data-note">Membership growth trends are not shown because member registration dates are not stored yet.</p>
          </section>

          <section className="quick-actions-section" aria-label="Quick actions">
            <SectionHeading eyebrow="GET THINGS DONE" title="Quick actions" description="Common tasks, right where you need them." />
            <div className="quick-actions-grid">
              <QuickAction href="#member-registration" icon={<UserPlus size={19} />} title="Register a member" description="Add a member and choose a plan" />
              <QuickAction href="#staff-create" icon={<ShieldCheck size={19} />} title="Create staff account" description="Provision an administrator or staff login" />
              <QuickAction href="#membership-plans" icon={<Dumbbell size={19} />} title="Membership plans" description="Select a plan while registering a member" />
              <QuickAction href="#payment-log" icon={<CreditCard size={19} />} title="View payments" description="Review recent recorded payments" />
            </div>
          </section>

          <section className="forms-section" aria-label="Account management">
            <article className="panel form-panel" id="staff-create">
              <div className="panel-heading form-panel-heading">
                <div><p className="content-eyebrow">TEAM ACCESS</p><h2>Create a staff account</h2><p>Set up secure credentials for a new team member.</p></div>
                <span className="panel-icon"><UserPlus size={19} /></span>
              </div>
              <form action={config.urls.addStaff} method="post" className="admin-form" onSubmit={(event) => handleSubmit(event, setStaffSaving)}>
                <input type="hidden" name="__RequestVerificationToken" value={getAntiForgeryToken()} />
                <div className="form-grid">
                  <FormInput id="staff-full-name" name="fullName" label="Full name" placeholder="e.g. Nomvula Mokoena" required maxLength={100} />
                  <FormInput id="staff-username" name="username" label="Username" placeholder="e.g. nomvula.m" required maxLength={50} autoComplete="off" />
                  <div className="field-group">
                    <label htmlFor="staff-role">Role <RequiredMark /></label>
                    <select id="staff-role" name="role" defaultValue="FrontDesk" required>
                      <option value="FrontDesk">Front desk</option><option value="Staff">Staff</option><option value="Admin">Administrator</option>
                    </select>
                  </div>
                  <FormInput id="staff-password" name="password" label="Temporary password" type="password" placeholder="At least 8 characters" required minLength={8} autoComplete="new-password" />
                </div>
                <p className="form-hint">Passwords are securely hashed before they are stored.</p>
                <button className="primary-button form-submit" type="submit" disabled={staffSaving}>
                  {staffSaving ? <span className="button-spinner" /> : <Plus size={18} />}
                  {staffSaving ? "Creating account…" : "Create account"}
                </button>
              </form>
            </article>

            <article className="panel form-panel" id="member-registration">
              <div className="panel-heading form-panel-heading">
                <div><p className="content-eyebrow">MEMBER ACCESS</p><h2>Register a member</h2><p>Add a member and activate a membership plan.</p></div>
                <span className="panel-icon"><Users size={19} /></span>
              </div>
              <form action={config.urls.addMember} method="post" className="admin-form" onSubmit={(event) => handleSubmit(event, setMemberSaving)}>
                <input type="hidden" name="__RequestVerificationToken" value={getAntiForgeryToken()} />
                <div className="form-grid">
                  <FormInput id="member-name" name="fullName" label="Full name" placeholder="e.g. Thabo Mokoena" required maxLength={100} />
                  <FormInput id="member-number" name="memberNumber" label="Member number" placeholder="e.g. M001" required maxLength={20} />
                  <FormInput id="member-email" name="email" label="Email address" type="email" placeholder="name@example.com" required maxLength={254} autoComplete="email" />
                  <FormInput id="member-phone" name="phone" label="Phone number" type="tel" placeholder="Optional" maxLength={30} autoComplete="tel" />
                  <div className="field-group" id="membership-plans">
                    <label htmlFor="member-plan">Membership plan <RequiredMark /></label>
                    <select id="member-plan" name="planType" defaultValue="1 Month" required>
                      <option value="1 Month">1 month</option><option value="3 Months">3 months</option>
                      <option value="6 Months">6 months</option><option value="1 Year">1 year</option>
                    </select>
                  </div>
                </div>
                <p className="form-hint">Member numbers and email addresses must be unique.</p>
                <button className="primary-button form-submit" type="submit" disabled={memberSaving}>
                  {memberSaving ? <span className="button-spinner" /> : <Plus size={18} />}
                  {memberSaving ? "Registering member…" : "Register member"}
                </button>
              </form>
            </article>
          </section>

          <section className="panel table-panel" id="staff-directory">
            <SectionHeading eyebrow="TEAM DIRECTORY" title="Staff management" description="Account access and registration audit status." />
            <div className="table-scroll">
              <table className="admin-table">
                <thead><tr><th>Staff member</th><th>Username</th><th>Role</th><th>Account status</th><th>Created</th><th>Actions</th></tr></thead>
                <tbody>
                  {config.staff.map((staff) => (
                    <tr key={staff.id}>
                      <td><div className="table-person"><span className="table-avatar">{getInitials(staff.fullName)}</span><strong>{staff.fullName}</strong></div></td>
                      <td className="secondary-cell">@{staff.username}</td>
                      <td><span className={`role-badge role-${staff.role.toLowerCase()}`}>{staff.role === "FrontDesk" ? "Front desk" : staff.role}</span></td>
                      <td><span className="account-status"><span />Ready to sign in</span></td>
                      <td className="secondary-cell">{staff.createdAt ? dateFormat.format(new Date(staff.createdAt)) : "Existing account"}</td>
                      <td>
                        {staff.canDelete ? (
                          <form action={config.urls.deleteStaff} method="post" onSubmit={(event) => {
                            if (!window.confirm(`Remove ${staff.fullName}'s staff account? This cannot be undone.`)) event.preventDefault();
                          }}>
                            <input type="hidden" name="__RequestVerificationToken" value={getAntiForgeryToken()} />
                            <input type="hidden" name="id" value={staff.id} />
                            <button type="submit" className="text-button delete-button">Remove</button>
                          </form>
                        ) : (
                          <span className="protected-label" title={staff.hasAuditRecords ? "This account has member or payment audit records." : "You cannot remove your active administrator account."}>
                            {staff.isCurrentAccount ? "Your account" : "Audit protected"}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {config.staff.length === 0 && <tr><td colSpan={6}><EmptyState text="No staff accounts have been created yet." /></td></tr>}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel table-panel" id="member-audit">
            <div className="table-heading-row">
              <SectionHeading eyebrow="MEMBER DIRECTORY" title="Member registration audit" description="Active membership status, registration attribution, and the staff member who last received payment." />
              <label className="table-search">
                <Search size={17} />
                <input type="search" value={memberSearch} onChange={(event) => setMemberSearch(event.target.value)} placeholder="Search members" aria-label="Search members" />
              </label>
            </div>
            <div className="table-scroll">
              <table className="admin-table">
                <thead><tr><th>Member</th><th>Email</th><th>Plan</th><th>Status</th><th>Expires</th><th>Registered by</th><th>Last payment by</th></tr></thead>
                <tbody>
                  {filteredMembers.slice(0, 12).map((member) => (
                    <tr key={member.id}>
                      <td><div className="table-person"><span className="table-avatar member-avatar">{getInitials(member.fullName)}</span><span><strong>{member.fullName}</strong><small>{member.memberNumber}</small></span></div></td>
                      <td className="secondary-cell">{member.email}</td>
                      <td>{member.planType}</td>
                      <td><span className={`status-badge ${member.isActive ? "status-active" : "status-expired"}`}>{member.isActive ? "Active" : "Expired"}</span></td>
                      <td className="secondary-cell">{dateFormat.format(new Date(member.expiryDate))}</td>
                      <td className="secondary-cell">{member.registeredByName ?? "System"}</td>
                      <td className="secondary-cell">{member.lastPaymentByName ?? "—"}</td>
                    </tr>
                  ))}
                  {filteredMembers.length === 0 && <tr><td colSpan={7}><EmptyState text={memberSearch ? "No members match that search." : "No members have been registered yet."} /></td></tr>}
                </tbody>
              </table>
            </div>
            {filteredMembers.length > 12 && <p className="table-footnote">Showing 12 of {filteredMembers.length} matching members.</p>}
          </section>

          <section className="panel table-panel" id="payment-log">
            <div className="table-heading-row">
              <SectionHeading eyebrow="TRANSACTION HISTORY" title="Recent payments" description="Latest payments recorded by your staff team." />
              <div className="table-total"><span>Total collected</span><strong>{money.format(config.paymentsCollected)}</strong></div>
            </div>
            <div className="table-scroll">
              <table className="admin-table">
                <thead><tr><th>Member</th><th>Amount</th><th>Method</th><th>Processed by</th><th>Payment date</th></tr></thead>
                <tbody>
                  {config.payments.map((payment) => (
                    <tr key={payment.id}>
                      <td><div className="table-person"><span className="payment-row-icon"><CreditCard size={17} /></span><span><strong>{payment.memberName}</strong><small>{payment.memberNumber}</small></span></div></td>
                      <td className="amount-cell">{money.format(payment.amount)}</td>
                      <td><span className="method-badge">{payment.method}</span></td>
                      <td className="secondary-cell">{payment.staffName}</td>
                      <td className="secondary-cell">{dateFormat.format(new Date(payment.paymentDate))}</td>
                    </tr>
                  ))}
                  {config.payments.length === 0 && <tr><td colSpan={5}><EmptyState text="Payment records will appear here when the team records a payment." /></td></tr>}
                </tbody>
              </table>
            </div>
          </section>

          <footer className="admin-footer"><span>Mawethu Gym Access</span><span>Real-time operations · secure workspace</span></footer>
        </div>
      </main>
    </div>
  );
}

function SidebarLink({ href, label, icon, active = false, onNavigate }: { href: string; label: string; icon: ReactNode; active?: boolean; onNavigate: () => void }) {
  return <a className={`sidebar-link${active ? " is-active" : ""}`} href={href} onClick={onNavigate} title={label}>{icon}<span>{label}</span>{active && <span className="active-indicator" />}</a>;
}

function StatCard({ label, value, detail, icon, tone, index }: { label: string; value: string; detail: string; icon: ReactNode; tone: string; index: number }) {
  return (
    <motion.article className="stat-card" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * .06 }}>
      <div className="stat-top"><span className={`stat-icon icon-${tone}`}>{icon}</span><MoreHorizontal size={19} className="stat-more" aria-hidden="true" /></div>
      <p>{label}</p><strong className="stat-value">{value}</strong><span className="stat-detail">{detail}</span>
    </motion.article>
  );
}

function SectionHeading({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <div className="section-heading"><p className="content-eyebrow">{eyebrow}</p><h2>{title}</h2><p>{description}</p></div>;
}

function QuickAction({ href, icon, title, description }: { href: string; icon: ReactNode; title: string; description: string }) {
  return (
    <a className="quick-action" href={href}>
      <span className="quick-action-icon">{icon}</span>
      <span className="quick-action-copy"><strong>{title}</strong><small>{description}</small></span>
      <ArrowRight size={17} className="quick-action-arrow" />
    </a>
  );
}

function FormInput({ id, name, label, placeholder, type = "text", required = false, minLength, maxLength, autoComplete }: {
  id: string; name: string; label: string; placeholder: string; type?: string; required?: boolean; minLength?: number; maxLength?: number; autoComplete?: string;
}) {
  return (
    <div className="field-group">
      <label htmlFor={id}>{label} {required && <RequiredMark />}</label>
      <input id={id} name={name} type={type} placeholder={placeholder} required={required} minLength={minLength} maxLength={maxLength} autoComplete={autoComplete} />
    </div>
  );
}

function RequiredMark() { return <span className="required-mark" aria-label="required">*</span>; }

function RevenueTooltip({ active, payload, label }: { active?: boolean; payload?: { value: number }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return <div className="chart-tooltip"><strong>{label}</strong><span>{money.format(payload[0].value)}</span></div>;
}

function PlanTooltip({ active, payload }: { active?: boolean; payload?: { name: string; value: number }[] }) {
  if (!active || !payload?.length) return null;
  return <div className="chart-tooltip"><strong>{payload[0].name}</strong><span>{payload[0].value} members</span></div>;
}

function EmptyState({ text }: { text: string }) {
  return <div className="empty-state"><span><BarChart3 size={20} /></span><p>{text}</p></div>;
}

function getInitials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join("") || "M";
}

function firstName(name: string) { return name.trim().split(/\s+/)[0] || "Administrator"; }
