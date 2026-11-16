import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { motion } from "framer-motion";
import {
  Activity, ArrowRight, BadgeCheck, CalendarDays, Camera, Check, CircleAlert,
  Clock3, Dumbbell, Plus, UserRoundPlus, Users
} from "lucide-react";
import * as faceapi from "@vladmandic/face-api";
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
    checkIn: string;
    members: string;
    faceScanner: string;
    gymRegister: string;
  };
}

const configElement = document.getElementById("staff-dashboard-config");
const rootElement = document.getElementById("staff-dashboard-root");
let faceModelsLoading: Promise<void> | null = null;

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
  const [busyForm, setBusyForm] = useState<string | null>(null);
  const [faceDescriptorJson, setFaceDescriptorJson] = useState("");
  const [biometricConsent, setBiometricConsent] = useState(false);
  const [registrationError, setRegistrationError] = useState("");
  const todayLabel = dateFormat.format(new Date());
  const availableMembers = useMemo(() => config.members.filter((member) => member.isActive), [config.members]);

  const startSubmit = (name: string) => (event: FormEvent<HTMLFormElement>) => {
    if (!event.currentTarget.checkValidity()) {
      event.preventDefault();
      event.currentTarget.reportValidity();
      return;
    }
    if (name === "register" && biometricConsent && !faceDescriptorJson) {
      event.preventDefault();
      setRegistrationError("Complete the face scan or uncheck consent to register without face check-in.");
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
          <PanelHeading icon={<UserRoundPlus />} eyebrow="MEMBER ACCESS" title="Register a member" description="Create an account and, with the member's consent, capture their face for check-in." />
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
            <div className="staff-biometric-section">
              <p className="staff-biometric-label"><Camera size={16} /> OPTIONAL FACE SCAN</p>
              <p className="staff-biometric-note">
                The camera image is processed on this device and is not saved. With consent, only an encrypted face template is stored for future face check-ins. Members may decline and register without face check-in.
                {" "}<a href="/Home/Privacy#biometric-privacy-notice" target="_blank" rel="noreferrer">Biometric Privacy Notice</a>
              </p>
              <label className="staff-biometric-consent">
                <input
                  type="checkbox"
                  name="consentGiven"
                  value="true"
                  checked={biometricConsent}
                  onChange={(event) => {
                    setBiometricConsent(event.target.checked);
                    setRegistrationError("");
                    if (!event.target.checked) setFaceDescriptorJson("");
                  }}
                />
                <span>The member has been informed about face check-in and explicitly consents to the collection, processing, and secure storage of their face template.</span>
              </label>
              <RegistrationFaceCapture
                canCapture={biometricConsent}
                onCaptured={(descriptor) => setFaceDescriptorJson(descriptor ? JSON.stringify(descriptor) : "")}
              />
              <input type="hidden" name="descriptorJson" value={faceDescriptorJson} />
              {registrationError && <p className="staff-registration-error" role="alert">{registrationError}</p>}
            </div>
            <button className="portal-primary-button form-submit" type="submit" disabled={busyForm === "register"}>
              {busyForm === "register" ? <span className="portal-spinner" /> : <Plus size={17} />}
              {busyForm === "register" ? "Registering…" : biometricConsent ? "Register with face check-in" : "Register member"}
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

function RegistrationFaceCapture({ canCapture, onCaptured }: {
  canCapture: boolean;
  onCaptured: (descriptor: number[] | null) => void;
}) {
  const [cameraActive, setCameraActive] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [captured, setCaptured] = useState(false);
  const [captureStep, setCaptureStep] = useState(0);
  const [status, setStatus] = useState("Member consent is required before starting the camera.");
  const [error, setError] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const angleDescriptorsRef = useRef<number[][]>([]);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraActive(false);
  }, []);

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  useEffect(() => {
    if (!canCapture) {
      stopCamera();
      setCaptured(false);
      setCaptureStep(0);
      angleDescriptorsRef.current = [];
      setStatus("Member consent is required before starting the camera.");
    }
  }, [canCapture, stopCamera]);

  const startCamera = async () => {
    if (!canCapture) return;
    setError("");
    setCaptured(false);
    setCaptureStep(0);
    angleDescriptorsRef.current = [];
    onCaptured(null);
    setPreparing(true);
    try {
      if (!faceModelsLoading) {
        faceModelsLoading = Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri("/models/face"),
          faceapi.nets.faceLandmark68TinyNet.loadFromUri("/models/face"),
          faceapi.nets.faceRecognitionNet.loadFromUri("/models/face")
        ]).then(() => undefined).catch((loadError: unknown) => {
          faceModelsLoading = null;
          throw loadError;
        });
      }
      setStatus("Preparing the on-device face scanner…");
      await faceModelsLoading;
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera access requires HTTPS or localhost.");
      }
      setStatus("Waiting for camera permission…");
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }
      });
      streamRef.current = stream;
      if (!videoRef.current) throw new Error("Camera preview is unavailable. Try again.");
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      setStatus("Keep your face inside the frame. Face forward, then follow the prompts to slowly turn your head.");
      setCameraActive(true);
    } catch (cameraError) {
      stopCamera();
      setStatus("Camera is not active.");
      setError(cameraError instanceof Error ? cameraError.message : "Camera setup failed. Try again.");
    } finally {
      setPreparing(false);
    }
  };

  const captureAngle = async () => {
    const video = videoRef.current;
    if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || capturing) return;

    setCapturing(true);
    setError("");
    try {
      const faces = await faceapi
        .detectAllFaces(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.6 }))
        .withFaceLandmarks(true)
        .withFaceDescriptors();
      if (faces.length !== 1) {
        setStatus(faces.length > 1
          ? "More than one face is in frame. Ask others to step out, then capture this view again."
          : "No clear face was found. Adjust the lighting and position, then capture this view again.");
        return;
      }

      const descriptors = [...angleDescriptorsRef.current, Array.from(faces[0].descriptor)];
      angleDescriptorsRef.current = descriptors;
      if (descriptors.length < 3) {
        setCaptureStep(descriptors.length);
        setStatus(descriptors.length === 1
          ? "Captured the front view. Slowly turn your head to one side and hold still for the next capture."
          : "Captured one turned view. Slowly turn to the opposite side and hold still for the final capture.");
        return;
      }

      const averagedDescriptor = descriptors[0].map((_, index) =>
        descriptors.reduce((total, descriptor) => total + descriptor[index], 0) / descriptors.length
      );
      onCaptured(averagedDescriptor);
      setCaptured(true);
      setStatus("Face scan complete. The three-view template will be saved securely with the member registration.");
      stopCamera();
    } catch (scanError) {
      angleDescriptorsRef.current = [];
      onCaptured(null);
      setError(scanError instanceof Error ? scanError.message : "Face scan failed. Try again.");
      stopCamera();
    } finally {
      setCapturing(false);
    }
  };

  return (
    <div className="staff-face-capture">
      <div className={`staff-face-camera${cameraActive ? " is-active" : ""}`}>
        <video ref={videoRef} autoPlay muted playsInline aria-label="Live member face scan" />
        {!cameraActive && !captured && (
          <div className="staff-face-placeholder">
            <Users size={34} aria-hidden="true" />
            <strong>Camera ready</strong>
          </div>
        )}
        {cameraActive && (
          <>
            <div className="staff-face-oval" aria-hidden="true" />
            <div className="staff-face-corners" aria-hidden="true"><i /><i /><i /><i /></div>
            <div className="staff-face-scanline" aria-hidden="true" />
          </>
        )}
        {captured && <span className="staff-face-captured"><Check size={18} /> Face captured</span>}
      </div>
      <div className={`staff-face-status${error ? " has-error" : ""}`} role={error ? "alert" : "status"} aria-live="polite">
        <span />
        <p>{error || status}</p>
      </div>
      <strong className="staff-blink-prompt">{captured ? "Three-view face scan complete" : cameraActive ? "Capture each prompted view" : "Face scan optional"}</strong>
      {!cameraActive && (
        <button type="button" className="staff-face-button" onClick={() => void startCamera()} disabled={!canCapture || preparing}>
          <Camera size={16} />
          {preparing ? "Preparing camera…" : captured ? "Capture again" : "Start face scan"}
        </button>
      )}
      {cameraActive && (
        <>
          <button type="button" className="staff-face-button" onClick={() => void captureAngle()} disabled={capturing}>
            <Camera size={16} />
            {capturing ? "Capturing view…" : captureStep === 0 ? "Capture front view" : captureStep === 1 ? "Capture first turned view" : "Capture opposite turned view"}
          </button>
          <button type="button" className="staff-face-cancel" onClick={() => { stopCamera(); angleDescriptorsRef.current = []; setCaptureStep(0); setStatus("Camera stopped. Start a new scan to continue."); }}>
            Stop camera
          </button>
        </>
      )}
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
