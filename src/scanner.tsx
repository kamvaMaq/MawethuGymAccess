import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import * as faceapi from "@vladmandic/face-api";
import "./scanner.css";

interface MemberOption {
  id: number;
  memberNumber: string;
  fullName: string;
  expiryDate: string;
  biometricConsentGiven: boolean;
  hasFaceTemplate: boolean;
}

interface ApiMessage {
  message?: string;
  memberNumber?: string;
  fullName?: string;
  timestamp?: string;
  alreadyCheckedIn?: boolean;
}

type ScannerMode = "checkin" | "enroll";

const rootElement = document.getElementById("face-scanner-root");
if (rootElement) {
  createRoot(rootElement).render(<FaceScanner />);
}

function FaceScanner() {
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [mode, setMode] = useState<ScannerMode>("checkin");
  const [consentGiven, setConsentGiven] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [capturedDescriptor, setCapturedDescriptor] = useState<number[] | null>(null);
  const [status, setStatus] = useState("Choose face check-in or member enrollment to begin.");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectionLoopRef = useRef(false);

  const loadMembers = useCallback(async () => {
    const response = await fetch("/Staff/BiometricMembers", { credentials: "same-origin" });
    if (response.redirected) throw new Error("Your staff session expired. Sign in again to continue.");
    if (!response.ok) throw new Error("Unable to load member records. Refresh the page or sign in again.");
    setMembers(await response.json() as MemberOption[]);
  }, []);

  useEffect(() => {
    void loadMembers().catch((loadError: unknown) => {
      setError(loadError instanceof Error ? loadError.message : "Unable to load member records.");
    });
  }, [loadMembers]);

  const stopCamera = useCallback(() => {
    detectionLoopRef.current = false;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraActive(false);
  }, []);

  useEffect(() => () => {
    detectionLoopRef.current = false;
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const detectFace = useCallback(async () => {
    detectionLoopRef.current = true;
    try {
      while (detectionLoopRef.current) {
        const video = videoRef.current;
        if (video && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          const detections = await faceapi
            .detectAllFaces(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.6 }))
            .withFaceLandmarks(true)
            .withFaceDescriptors();

          if (detections.length === 1) {
            setCapturedDescriptor(Array.from(detections[0].descriptor));
            setStatus("Face captured. Review the instructions and confirm the next step.");
            detectionLoopRef.current = false;
            break;
          }
          if (detections.length > 1) setStatus("More than one face is in frame. Ask others to step out and try again.");
        }
        await new Promise((resolve) => window.setTimeout(resolve, 350));
      }
    } catch (detectionError) {
      stopCamera();
      setError(detectionError instanceof Error ? detectionError.message : "Face detection failed. Use manual check-in if needed.");
    }
  }, [stopCamera]);

  const startCamera = async () => {
    setError("");
    setCapturedDescriptor(null);
    setBusy(true);
    try {
      if (!modelsLoaded) {
        setStatus("Loading the on-device face models…");
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri("/models/face"),
          faceapi.nets.faceLandmark68TinyNet.loadFromUri("/models/face"),
          faceapi.nets.faceRecognitionNet.loadFromUri("/models/face")
        ]);
        setModelsLoaded(true);
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera access requires HTTPS or localhost. Use manual check-in if this device cannot open a camera.");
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
      setCameraActive(true);
      setStatus("Centre one face in the frame and look toward the camera.");
      void detectFace();
    } catch (cameraError) {
      stopCamera();
      setStatus("Camera is not active.");
      setError(cameraError instanceof Error ? cameraError.message : "Camera setup failed. Use manual check-in if needed.");
    } finally {
      setBusy(false);
    }
  };

  const antiForgeryToken = () =>
    document.querySelector<HTMLInputElement>('input[name="__RequestVerificationToken"]')?.value;

  const postForm = async (url: string, values: Record<string, string>): Promise<ApiMessage> => {
    const token = antiForgeryToken();
    if (!token) throw new Error("The page security token is missing. Refresh the page and try again.");
    const body = new URLSearchParams({ __RequestVerificationToken: token, ...values });
    const response = await fetch(url, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body
    });
    if (response.redirected) throw new Error("Your staff session expired. Sign in again to continue.");
    if (!response.headers.get("content-type")?.includes("application/json")) {
      throw new Error(`The server returned an unexpected response (${response.status}). Refresh the page and try again.`);
    }
    const result = await response.json() as ApiMessage;
    if (!response.ok) throw new Error(result.message ?? "The request could not be completed.");
    return result;
  };

  const submitCheckIn = async () => {
    if (!capturedDescriptor) return;
    setBusy(true);
    setError("");
    try {
      const result = await postForm("/Staff/CheckInWithBiometric", {
        descriptorJson: JSON.stringify(capturedDescriptor)
      });
      const time = result.timestamp ? new Date(result.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
      setStatus(result.alreadyCheckedIn
        ? `${result.fullName} (${result.memberNumber}) is already on today's register${time ? ` at ${time}` : ""}.`
        : `${result.fullName} (${result.memberNumber}) checked in successfully.`);
      setCapturedDescriptor(null);
    } catch (checkInError) {
      setError(checkInError instanceof Error ? checkInError.message : "Check-in failed. Use manual check-in if needed.");
    } finally {
      stopCamera();
      setBusy(false);
    }
  };

  const enrollMember = async () => {
    if (!capturedDescriptor || !selectedMemberId || !consentGiven) return;
    setBusy(true);
    setError("");
    try {
      const result = await postForm("/Staff/EnrollBiometric", {
        memberId: selectedMemberId,
        consentGiven: "true",
        descriptorJson: JSON.stringify(capturedDescriptor)
      });
      setStatus(result.message ?? "Face check-in enrollment completed.");
      setCapturedDescriptor(null);
      setConsentGiven(false);
      await loadMembers();
    } catch (enrollError) {
      setError(enrollError instanceof Error ? enrollError.message : "Enrollment failed. Try again.");
    } finally {
      stopCamera();
      setBusy(false);
    }
  };

  const withdrawConsent = async () => {
    if (!selectedMemberId) return;
    setBusy(true);
    setError("");
    try {
      const result = await postForm("/Staff/WithdrawBiometricConsent", { memberId: selectedMemberId });
      setStatus(result.message ?? "The saved face template has been deleted.");
      await loadMembers();
    } catch (withdrawError) {
      setError(withdrawError instanceof Error ? withdrawError.message : "Face data could not be deleted.");
    } finally {
      setBusy(false);
    }
  };

  const selectMode = (nextMode: ScannerMode) => {
    stopCamera();
    setCapturedDescriptor(null);
    setError("");
    setMode(nextMode);
    setStatus(nextMode === "checkin"
      ? "Centre one enrolled member's face in the frame to match and check in."
      : "Select a member, explain the optional face check-in, and capture only with their consent.");
  };

  const selectedMember = members.find((member) => member.id.toString() === selectedMemberId);

  return (
    <div className="scanner-layout">
      <section className="scanner-card scanner-controls" aria-labelledby="scanner-title">
        <div className="scanner-tabs" role="tablist" aria-label="Face scanner mode">
          <button type="button" role="tab" aria-selected={mode === "checkin"} className={mode === "checkin" ? "is-selected" : ""} onClick={() => selectMode("checkin")}>
            Face check-in
          </button>
          <button type="button" role="tab" aria-selected={mode === "enroll"} className={mode === "enroll" ? "is-selected" : ""} onClick={() => selectMode("enroll")}>
            Enroll a member
          </button>
        </div>

        {mode === "checkin" ? (
          <div className="scanner-instructions">
            <p className="scanner-kicker">MEMBER ACCESS</p>
            <h2 id="scanner-title">Check in with a face scan</h2>
            <p>Only members with an active membership and an enrolled, consented face template can check in this way.</p>
            <ol>
              <li>Ask the member to face the camera in good lighting.</li>
              <li>Capture one face, then confirm the match to update the register.</li>
            </ol>
            <button type="button" className="scanner-button scanner-button-primary" onClick={() => void startCamera()} disabled={busy || cameraActive}>
              {busy ? "Preparing camera…" : cameraActive ? "Camera is on" : "Start face scan"}
            </button>
            <button type="button" className="scanner-button scanner-button-secondary" onClick={() => window.location.assign("/Staff/Dashboard")}>
              Use manual check-in
            </button>
          </div>
        ) : (
          <div className="scanner-instructions">
            <p className="scanner-kicker">OPTIONAL ENROLLMENT</p>
            <h2 id="scanner-title">Enable face check-in</h2>
            <label className="scanner-field">
              <span>Member</span>
              <select value={selectedMemberId} onChange={(event) => setSelectedMemberId(event.target.value)} disabled={busy}>
                <option value="">Choose a member</option>
                {members.map((member) => (
                  <option value={member.id} key={member.id}>
                    {member.memberNumber} — {member.fullName}
                  </option>
                ))}
              </select>
            </label>
            <div className="privacy-note">
              <strong>Explain before continuing</strong>
              <p>Face check-in is optional. The camera image is processed on this device and is not saved. An encrypted face template is stored only to match future check-ins. Members may decline and use manual check-in.</p>
            </div>
            <label className="consent-option">
              <input type="checkbox" checked={consentGiven} onChange={(event) => setConsentGiven(event.target.checked)} />
              <span>The member has been informed and has explicitly agreed to face check-in.</span>
            </label>
            <button type="button" className="scanner-button scanner-button-primary" onClick={() => void startCamera()} disabled={busy || cameraActive || !selectedMemberId || !consentGiven}>
              {busy ? "Preparing camera…" : cameraActive ? "Camera is on" : "Capture with consent"}
            </button>
            {selectedMember?.hasFaceTemplate && (
              <button type="button" className="scanner-button scanner-button-danger" onClick={() => void withdrawConsent()} disabled={busy}>
                Delete saved face data
              </button>
            )}
          </div>
        )}
      </section>

      <section className="scanner-card scanner-preview" aria-label="Camera preview and scan status">
        <div className={`camera-frame${cameraActive ? " camera-active" : ""}`}>
          <video ref={videoRef} autoPlay muted playsInline aria-label="Live camera preview" />
          {!cameraActive && <div className="camera-placeholder"><span aria-hidden="true">◎</span><strong>Camera is off</strong><small>It starts only when staff selects a scan action.</small></div>}
          {cameraActive && <div className="camera-guide" aria-hidden="true"><span /></div>}
        </div>
        <div className="scan-status" role="status" aria-live="polite">
          <span className={`status-indicator${error ? " status-error" : ""}`} />
          <p>{error || status}</p>
        </div>
        {capturedDescriptor && (
          <div className="capture-actions">
            <p>Face captured. No camera image has been saved.</p>
            {mode === "checkin" ? (
              <button type="button" className="scanner-button scanner-button-primary" onClick={() => void submitCheckIn()} disabled={busy}>
                {busy ? "Matching…" : "Match and record check-in"}
              </button>
            ) : (
              <button type="button" className="scanner-button scanner-button-primary" onClick={() => void enrollMember()} disabled={busy || !consentGiven}>
                {busy ? "Saving encrypted template…" : "Save face template"}
              </button>
            )}
          </div>
        )}
        {cameraActive && (
          <button type="button" className="scanner-stop-button" onClick={() => { stopCamera(); setCapturedDescriptor(null); setStatus("Camera stopped."); }}>
            Stop camera
          </button>
        )}
        <p className="scanner-footnote">
          Face matching is an optional convenience, not proof of identity. For privacy, all check-ins can also be recorded manually.
        </p>
      </section>
    </div>
  );
}
