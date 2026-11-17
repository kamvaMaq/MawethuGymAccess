import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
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
  isActive: boolean;
}

interface ApiMessage {
  message?: string;
  memberId?: number;
  memberNumber?: string;
  fullName?: string;
  timestamp?: string;
  alreadyCheckedIn?: boolean;
}

interface DetectionIndicators {
  faceCount: number;
  position: boolean;
  lighting: boolean;
  quality: boolean;
}

type ScannerMode = "checkin" | "enroll";

const noDetection: DetectionIndicators = { faceCount: 0, position: false, lighting: false, quality: false };
let faceModelsLoading: Promise<void> | null = null;

type FaceApiTensorFlowRuntime = typeof faceapi.tf & {
  setBackend: (backendName: "webgl" | "cpu") => Promise<boolean>;
  ready: () => Promise<void>;
};

function supportsTensorFlowInitialization(
  tensorflow: typeof faceapi.tf
): tensorflow is FaceApiTensorFlowRuntime {
  return "setBackend" in tensorflow &&
    typeof tensorflow.setBackend === "function" &&
    "ready" in tensorflow &&
    typeof tensorflow.ready === "function";
}

async function initializeFaceModels(): Promise<void> {
  const tensorflow = faceapi.tf;
  if (!supportsTensorFlowInitialization(tensorflow)) {
    throw new Error("The face recognition engine could not initialize TensorFlow.");
  }

  let backendReady = false;
  try {
    backendReady = await tensorflow.setBackend("webgl");
  } catch (webglError) {
    console.warn("TensorFlow WebGL backend initialization failed; trying CPU.", webglError);
  }

  if (!backendReady) backendReady = await tensorflow.setBackend("cpu");
  if (!backendReady) throw new Error("TensorFlow could not initialize a WebGL or CPU backend.");

  await tensorflow.ready();
  await Promise.all([
    faceapi.nets.tinyFaceDetector.loadFromUri("/models/face"),
    faceapi.nets.faceLandmark68TinyNet.loadFromUri("/models/face"),
    faceapi.nets.faceRecognitionNet.loadFromUri("/models/face")
  ]);
}

const rootElement = document.getElementById("face-scanner-root");
if (rootElement) {
  createRoot(rootElement).render(<FaceScanner />);
}

function FaceScanner() {
  const query = new URLSearchParams(window.location.search);
  const initialMode: ScannerMode = query.get("mode") === "enroll" ? "enroll" : "checkin";
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [selectedMemberId, setSelectedMemberId] = useState(query.get("memberId") ?? "");
  const [mode, setMode] = useState<ScannerMode>(initialMode);
  const [consentGiven, setConsentGiven] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [capturedDescriptor, setCapturedDescriptor] = useState<number[] | null>(null);
  const [capturedPhoto, setCapturedPhoto] = useState("");
  const [matchedMember, setMatchedMember] = useState<ApiMessage | null>(null);
  const [detection, setDetection] = useState<DetectionIndicators>(noDetection);
  const [status, setStatus] = useState(initialMode === "enroll"
    ? "Select a member and record their optional consent before starting the camera."
    : "Start a face scan to match an enrolled member.");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectionLoopRef = useRef(false);
  const qualityCanvasRef = useRef<HTMLCanvasElement | null>(null);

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
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
  }, []);

  useEffect(() => () => {
    detectionLoopRef.current = false;
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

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

  const detectFace = useCallback(async () => {
    detectionLoopRef.current = true;
    try {
      while (detectionLoopRef.current) {
        const video = videoRef.current;
        if (video && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0) {
          const detections = await faceapi.detectAllFaces(
            video,
            new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.5 })
          );
          if (detections.length !== 1) {
            setDetection({ ...noDetection, faceCount: detections.length });
            setStatus(detections.length > 1
              ? "More than one face is visible. Ask others to step out of the frame."
              : "Looking for one face. Move into the scanning frame.");
          } else {
            const indicators = assessFaceFrame(video, detections[0].box, detections[0].score, qualityCanvasRef);
            setDetection(indicators);
            if (!indicators.position) {
              setStatus("Centre your face in the frame and move close enough for a clear scan.");
            } else if (!indicators.lighting) {
              setStatus("Lighting is too dim or bright. Adjust the room lighting and try again.");
            } else if (!indicators.quality) {
              setStatus("Hold still and face the camera until the image is sharp.");
            } else if (mode === "checkin") {
              const describedFaces = await faceapi.detectAllFaces(
                video,
                new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.5 })
              ).withFaceLandmarks(true).withFaceDescriptors();
              if (describedFaces.length === 1) {
                setCapturedDescriptor(Array.from(describedFaces[0].descriptor));
                setCapturedPhoto(captureFrame(video));
                setStatus("Face scan captured. Review the member match before recording attendance.");
                stopCamera();
                break;
              }
            } else {
              setStatus("Face is centred and clear. Staff can capture when the member is ready.");
            }
          }
        }
        await new Promise((resolve) => window.setTimeout(resolve, 350));
      }
    } catch (detectionError) {
      stopCamera();
      setError(detectionError instanceof Error
        ? detectionError.message
        : "Face detection failed. Use manual check-in if needed.");
    }
  }, [mode, stopCamera]);

  const startCamera = async () => {
    setError("");
    setCapturedDescriptor(null);
    setCapturedPhoto("");
    setMatchedMember(null);
    setDetection(noDetection);
    setBusy(true);
    try {
      if (mode === "enroll") {
        if (!selectedMemberId || !consentGiven) {
          throw new Error("Select a member and record their informed consent before starting enrollment.");
        }
        await postForm("/Staff/RecordBiometricConsent", {
          memberId: selectedMemberId,
          consentGiven: "true"
        });
        setMembers((current) => current.map((member) => member.id.toString() === selectedMemberId
          ? { ...member, biometricConsentGiven: true }
          : member));
      }

      if (!faceModelsLoading) {
        faceModelsLoading = initializeFaceModels().catch((loadError: unknown) => {
          faceModelsLoading = null;
          throw loadError;
        });
      }
      setStatus("Loading the on-device face recognition models…");
      await faceModelsLoading;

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
      setError(cameraError instanceof Error
        ? cameraError.message
        : "Camera setup failed. Use manual check-in if needed.");
    } finally {
      setBusy(false);
    }
  };

  const captureEnrollmentFace = async () => {
    const video = videoRef.current;
    if (mode !== "enroll" || !video || !cameraActive || busy) return;
    setBusy(true);
    setError("");
    try {
      const faces = await faceapi.detectAllFaces(
        video,
        new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.5 })
      ).withFaceLandmarks(true).withFaceDescriptors();
      if (faces.length !== 1) {
        setDetection({ ...noDetection, faceCount: faces.length });
        setStatus(faces.length > 1
          ? "More than one face is visible. Ask others to step out and capture again."
          : "No clear face was found. Adjust the lighting and position, then retry.");
        return;
      }

      const indicators = assessFaceFrame(video, faces[0].detection.box, faces[0].detection.score, qualityCanvasRef);
      setDetection(indicators);
      if (!indicators.position || !indicators.lighting || !indicators.quality) {
        setStatus("The face scan does not meet the position, lighting, or clarity checks. Adjust and retry.");
        return;
      }

      setCapturedDescriptor(Array.from(faces[0].descriptor));
      setCapturedPhoto(captureFrame(video));
      detectionLoopRef.current = false;
      setStatus("Face captured. Review the scan, then save the encrypted template.");
    } catch (scanError) {
      setError(scanError instanceof Error ? scanError.message : "Face capture failed. Adjust the camera and retry.");
    } finally {
      setBusy(false);
    }
  };

  const retakeFace = () => {
    setCapturedDescriptor(null);
    setCapturedPhoto("");
    setMatchedMember(null);
    setDetection(noDetection);
    setError("");
    setStatus("Position one face in the frame for a new scan.");
    if (cameraActive) {
      void detectFace();
    } else {
      void startCamera();
    }
  };

  const submitCheckIn = async () => {
    if (!capturedDescriptor) return;
    setBusy(true);
    setError("");
    try {
      const result = await postForm("/Staff/CheckInWithBiometric", {
        descriptorJson: JSON.stringify(capturedDescriptor)
      });
      setMatchedMember(result);
      setStatus(result.alreadyCheckedIn
        ? `${result.fullName} (${result.memberNumber}) is already on today's register.`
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
        descriptorJson: JSON.stringify(capturedDescriptor)
      });
      setStatus(result.message ?? "Face check-in enrollment completed.");
      setCapturedDescriptor(null);
      setCapturedPhoto("");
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
      setStatus(result.message ?? "Consent was withdrawn and saved face data was deleted.");
      setConsentGiven(false);
      setCapturedDescriptor(null);
      setCapturedPhoto("");
      await loadMembers();
    } catch (withdrawError) {
      setError(withdrawError instanceof Error ? withdrawError.message : "Face data could not be deleted.");
    } finally {
      setBusy(false);
    }
  };

  const updateConsent = async (checked: boolean) => {
    setConsentGiven(checked);
    if (!checked && selectedMember?.biometricConsentGiven) {
      await withdrawConsent();
    }
  };

  const selectMode = (nextMode: ScannerMode) => {
    stopCamera();
    setCapturedDescriptor(null);
    setCapturedPhoto("");
    setMatchedMember(null);
    setDetection(noDetection);
    setConsentGiven(false);
    setError("");
    setMode(nextMode);
    setStatus(nextMode === "checkin"
      ? "Start a face scan to match an enrolled member."
      : "Select a member and record their optional consent before starting the camera.");
  };

  const selectedMember = members.find((member) => member.id.toString() === selectedMemberId);
  const faceReady = detection.faceCount === 1 && detection.position && detection.lighting && detection.quality;

  return (
    <div className="scanner-layout">
      <section className="scanner-card scanner-controls" aria-labelledby="scanner-title">
        <div className="scanner-tabs" role="tablist" aria-label="Staff face workflow">
          <button type="button" role="tab" aria-selected={mode === "checkin"} className={mode === "checkin" ? "is-selected" : ""} onClick={() => selectMode("checkin")}>
            Face check-in
          </button>
          <button type="button" role="tab" aria-selected={mode === "enroll"} className={mode === "enroll" ? "is-selected" : ""} onClick={() => selectMode("enroll")}>
            Enroll a member
          </button>
        </div>

        {mode === "checkin" ? (
          <div className="scanner-instructions">
            <p className="scanner-kicker">STAFF-CONTROLLED MEMBER ACCESS</p>
            <h2 id="scanner-title">Face check-in</h2>
            <p>Ask the member to stand in front of the staff camera. The on-device face model matches only active, consented templates.</p>
            <button type="button" className="scanner-button scanner-button-primary" onClick={() => void startCamera()} disabled={busy || cameraActive}>
              {busy ? "Preparing face scan…" : cameraActive ? "Face scan running" : "Start Face Scan"}
            </button>
            <a className="scanner-button scanner-button-secondary" href="/dashboard#manual-checkin">
              Manual Check-in
            </a>
          </div>
        ) : (
          <div className="scanner-instructions">
            <p className="scanner-kicker">OPTIONAL STAFF ENROLLMENT</p>
            <h2 id="scanner-title">Enroll a member</h2>
            <label className="scanner-field">
              <span>Member</span>
              <select value={selectedMemberId} onChange={(event) => {
                stopCamera();
                setSelectedMemberId(event.target.value);
                setConsentGiven(false);
                setCapturedDescriptor(null);
                setCapturedPhoto("");
                setDetection(noDetection);
              }} disabled={busy || cameraActive}>
                <option value="">Choose a member</option>
                {members.map((member) => (
                  <option value={member.id} key={member.id} disabled={!member.isActive}>
                    {member.memberNumber} — {member.fullName}{member.isActive ? "" : " (membership expired)"}
                  </option>
                ))}
              </select>
            </label>
            <div className="privacy-note">
              <strong>Explain before continuing</strong>
              <p>Enrollment is optional. Explain what is collected, that the live image is processed on this device and not saved, that only an encrypted face template is stored, and that manual check-in remains available. The member may withdraw consent through staff at any time.</p>
              <a href="/Home/Privacy#biometric-privacy-notice" target="_blank" rel="noreferrer">Read the biometric privacy notice</a>
            </div>
            <label className="consent-option">
              <input type="checkbox" checked={consentGiven} onChange={(event) => void updateConsent(event.target.checked)} disabled={busy || cameraActive || !selectedMember} />
              <span>The member has been informed and has explicitly agreed to this optional face enrollment.</span>
            </label>
            <button type="button" className="scanner-button scanner-button-primary" onClick={() => void startCamera()} disabled={busy || cameraActive || !selectedMember?.isActive || !consentGiven}>
              {busy ? "Preparing enrollment…" : "Start Face Enrollment"}
            </button>
            {selectedMember && (selectedMember.biometricConsentGiven || selectedMember.hasFaceTemplate) && (
              <button type="button" className="scanner-button scanner-button-danger" onClick={() => void withdrawConsent()} disabled={busy || cameraActive}>
                Withdraw Consent &amp; Delete Face Data
              </button>
            )}
            <button type="button" className="scanner-button scanner-button-secondary" onClick={() => window.location.assign("/dashboard")} disabled={busy}>
              Cancel Enrollment
            </button>
            <a className="scanner-text-link" href="/dashboard#manual-checkin">Manual Check-in remains available</a>
          </div>
        )}
      </section>

      <section className="scanner-card scanner-preview" aria-label="Camera preview and scan status">
        <div className={`camera-frame${cameraActive ? " camera-active" : ""}`}>
          <video ref={videoRef} autoPlay muted playsInline aria-label="Live face scan on the staff workstation" />
          {!cameraActive && !capturedPhoto && (
            <div className="camera-placeholder">
              <span aria-hidden="true">◎</span>
              <strong>Camera is off</strong>
              <small>It starts only when authorised staff selects a scan action.</small>
            </div>
          )}
          {cameraActive && <div className={`camera-guide${faceReady ? " is-ready" : ""}`} aria-hidden="true"><i /><i /><i /><i /></div>}
          {cameraActive && <div className="camera-scanline" aria-hidden="true" />}
          {capturedPhoto && <img className="captured-face-photo" src={capturedPhoto} alt="Temporary photograph from this face scan; not uploaded or saved" />}
        </div>

        <div className="detection-indicators" aria-label="Face scan quality checks">
          <DetectionIndicator label="One face" passed={detection.faceCount === 1} />
          <DetectionIndicator label="Position" passed={detection.position} />
          <DetectionIndicator label="Lighting" passed={detection.lighting} />
          <DetectionIndicator label="Image quality" passed={detection.quality} />
        </div>

        <div className={`scan-status${error ? " scan-status-error" : matchedMember ? " scan-status-success" : ""}`} role={error ? "alert" : "status"} aria-live="polite">
          <span className="status-indicator" />
          <p>{error || status}</p>
        </div>

        {matchedMember && (
          <div className="matched-member">
            {capturedPhoto && <img src={capturedPhoto} alt={`Temporary face scan of ${matchedMember.fullName ?? "the matched member"}`} />}
            <div>
              <span>MEMBER IDENTIFIED</span>
              <strong>{matchedMember.fullName}</strong>
              <small>{matchedMember.memberNumber}</small>
              <small>{matchedMember.alreadyCheckedIn ? "Already checked in today" : "Checked in"}{matchedMember.timestamp ? ` · ${new Date(matchedMember.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : ""}</small>
            </div>
          </div>
        )}

        {capturedDescriptor && mode === "enroll" && (
          <div className="capture-actions">
            <p>Face template preview is ready. No facial photograph is sent to or stored by the server.</p>
            <button type="button" className="scanner-button scanner-button-primary" onClick={() => void enrollMember()} disabled={busy || !consentGiven}>
              {busy ? "Saving encrypted template…" : "Save Face Template"}
            </button>
          </div>
        )}
        {capturedDescriptor && mode === "checkin" && (
          <div className="capture-actions">
            <p>Face captured. Confirm the match to record attendance.</p>
            <button type="button" className="scanner-button scanner-button-primary" onClick={() => void submitCheckIn()} disabled={busy}>
              {busy ? "Matching member…" : "Match and Check In"}
            </button>
          </div>
        )}
        {capturedDescriptor && (
          <button type="button" className="scanner-button scanner-button-secondary" onClick={retakeFace} disabled={busy}>
            Retake Face
          </button>
        )}
        {mode === "enroll" && cameraActive && !capturedDescriptor && (
          <button type="button" className="scanner-button scanner-button-primary" onClick={() => void captureEnrollmentFace()} disabled={busy || !faceReady}>
            {busy ? "Checking capture…" : "Capture Face"}
          </button>
        )}
        {cameraActive && (
          <button type="button" className="scanner-stop-button" onClick={() => {
            stopCamera();
            if (!capturedDescriptor) setStatus("Camera stopped. You can restart the scan or cancel enrollment.");
          }}>
            Stop Camera
          </button>
        )}
        <p className="scanner-footnote">
          Face matching is an optional convenience, not proof of identity. Captured preview images stay temporarily in this page only. Manual check-in is always available.
        </p>
      </section>
    </div>
  );
}

function DetectionIndicator({ label, passed }: { label: string; passed: boolean }) {
  return (
    <span className={`detection-check${passed ? " is-passed" : ""}`}>
      <i aria-hidden="true" />
      {label}
    </span>
  );
}

function assessFaceFrame(
  video: HTMLVideoElement,
  box: { x: number; y: number; width: number; height: number },
  score: number,
  canvasRef: MutableRefObject<HTMLCanvasElement | null>
): DetectionIndicators {
  const frameWidth = video.videoWidth;
  const frameHeight = video.videoHeight;
  const centerX = (box.x + box.width / 2) / frameWidth;
  const centerY = (box.y + box.height / 2) / frameHeight;
  const position =
    box.width / frameWidth >= 0.18 &&
    box.width / frameWidth <= 0.7 &&
    centerX >= 0.32 &&
    centerX <= 0.68 &&
    centerY >= 0.22 &&
    centerY <= 0.78;

  let lighting = false;
  let contrast = 0;
  const canvas = canvasRef.current ?? document.createElement("canvas");
  canvasRef.current = canvas;
  canvas.width = 24;
  canvas.height = 24;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (context && box.width > 0 && box.height > 0) {
    context.drawImage(video, box.x, box.y, box.width, box.height, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let totalBrightness = 0;
    let totalSquaredBrightness = 0;
    const pixelCount = pixels.length / 4;
    for (let index = 0; index < pixels.length; index += 4) {
      const brightness = (pixels[index] * 0.299) + (pixels[index + 1] * 0.587) + (pixels[index + 2] * 0.114);
      totalBrightness += brightness;
      totalSquaredBrightness += brightness * brightness;
    }
    const average = totalBrightness / pixelCount;
    contrast = Math.sqrt(Math.max(0, totalSquaredBrightness / pixelCount - average * average));
    lighting = average >= 45 && average <= 215;
  }

  return {
    faceCount: 1,
    position,
    lighting,
    quality: score >= 0.65 && box.height / frameHeight >= 0.22 && contrast >= 12
  };
}

function captureFrame(video: HTMLVideoElement): string {
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const context = canvas.getContext("2d");
  if (!context) return "";
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.72);
}
