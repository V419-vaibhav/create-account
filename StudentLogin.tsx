import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Formik, Form, Field, ErrorMessage } from "formik";
import * as Yup from "yup";
import { useDispatch, useSelector } from "react-redux";
import PasswordInput from "../Component/PasswordInput";
import type { AppDispatch } from "../store/store";
import {
  login,
  setTheme,
  selectTheme,
  setNoticeCount,
  type PersistedUser,
} from "../store/authSlice";
import axiosInstance from "../utils/axiosInstance";

const LoginSchema = Yup.object().shape({
  usernameOrEmail: Yup.string().required("Email or Mobile is required"),
  password: Yup.string().required("Password is required"),
});

const ALLOWED_USER_TYPES: PersistedUser["userType"][] = [
  "admin",
  "user",
  "technician",
  "client",
];

const normalizeUserType = (rawType: unknown): PersistedUser["userType"] | null => {
  const value = String(rawType || "").trim().toLowerCase();

  if (value === "provider") {
    return "client";
  }

  return ALLOWED_USER_TYPES.includes(value as PersistedUser["userType"])
    ? (value as PersistedUser["userType"])
    : null;
};

const StudentLogin: React.FC = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const theme = useSelector(selectTheme);

  const [loginError, setLoginError] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [cameraOn, setCameraOn] = useState(false);
  const [isCameraFlipped, setIsCameraFlipped] = useState(true);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraOn(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const startCamera = async () => {
    try {
      setCameraError("");
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      streamRef.current = stream;
      setCameraOn(true);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (error) {
      console.error(error);
      setCameraError("Unable to access camera. Please allow camera permission.");
    }
  };

  const captureImage = async () => {
    if (!videoRef.current || !canvasRef.current) {
      return;
    }

    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }

    if (isCameraFlipped) {
      ctx.save();
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      ctx.restore();
    } else {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    }

    canvas.toBlob((blob) => {
      if (!blob) {
        setCameraError("Failed to capture image. Please try again.");
        return;
      }

      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }

      const file = new File([blob], `student-login-${Date.now()}.jpg`, {
        type: "image/jpeg",
      });

      setCapturedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
      stopCamera();
    }, "image/jpeg", 0.9);
  };

  const retakeImage = async () => {
    setCapturedFile(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl("");
    }
    await startCamera();
  };

  const handleStudentLogin = async (values: {
    usernameOrEmail: string;
    password: string;
  }) => {
    try {
      setLoginError("");

      if (!capturedFile) {
        setLoginError("Please capture a live photo before login.");
        return;
      }

      const formData = new FormData();
      formData.append("usernameOrEmail", values.usernameOrEmail);
      formData.append("password", values.password);
      formData.append("live_photo", capturedFile);

      const response = await axiosInstance.post("/users/user-login", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      const data = response.data?.data;

      if (!data?.token || !data?.user_id || !data?.user_type) {
        setLoginError("Invalid login response from server.");
        return;
      }

      const userType = normalizeUserType(data.user_type);
      if (userType !== "user") {
        setLoginError("This login page is only for students.");
        return;
      }

      dispatch(
        login({
          token: data.token,
          user: {
            userId: Number(data.user_id),
            userType,
            username: data.username || data.full_name || data.name || "",
            fullName: data.full_name || data.name || data.username || "",
          },
        })
      );

      // Fetch notice count for students to highlight notification bell
      try {
        const noticeRes = await axiosInstance.get(
          `/notice/check-notices?target_user_type=USER`
        );
        const count = noticeRes.data?.data?.count || 0;
        dispatch(setNoticeCount(count));
      } catch {
        // silently ignore – notification highlight is non-critical
      }

     navigate("/dashboard");
    } catch (error: any) {
      const message =
        error?.response?.data?.message || "Student login failed. Please try again";
      setLoginError(message);
    }
  };

  return (
    <div className="login-page">
      <button
        className="theme-toggle-float"
        id="theme-toggle"
        title="Toggle Light/Dark Mode"
        onClick={() =>
          dispatch(setTheme(theme === "light" ? "dark" : "light"))
        }
      >
        {theme === "light" ? (
          <svg className="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2" />
            <path d="M12 20v2" />
            <path d="M4.93 4.93l1.41 1.41" />
            <path d="M17.66 17.66l1.41 1.41" />
            <path d="M2 12h2" />
            <path d="M20 12h2" />
            <path d="M6.34 17.66l-1.41 1.41" />
            <path d="M19.07 4.93l-1.41 1.41" />
          </svg>
        ) : (
          <svg className="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </svg>
        )}
      </button>

      <div className="login-container">
        <div className="login-card">
          <div className="login-header">
            <div className="login-logo">HBI</div>
            <h1 className="login-title">Student Login</h1>
            <p className="login-subtitle">Sign in with credentials and live camera photo</p>
          </div>

          <div className="form-group">
            <label className="form-label">Live Camera Photo</label>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-6 mt-4">
              {!capturedFile ? (
                <div className="w-full">
                  <div className="rounded-xl overflow-hidden mb-4" style={{ background: "var(--glass-bg)", border: "1px solid var(--glass-border)" }}>
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full"
                      style={{
                        minHeight: "220px",
                        objectFit: "cover",
                        transform: isCameraFlipped ? "scaleX(-1)" : "scaleX(1)",
                      }}
                    />
                  </div>
                  <div className="flex gap-3 !mt-4 justify-center">
                    {!cameraOn ? (
                      <button type="button" className="btn btn-secondary" onClick={startCamera}>
                        Start Camera
                      </button>
                    ) : (
                      <>
                        <button type="button" className="btn btn-primary" onClick={captureImage}>
                          Capture Photo
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => setIsCameraFlipped((prev) => !prev)}
                        >
                          Flip Camera
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <div className="w-full flex flex-col items-center">
                  <div className="relative group mb-4">
                    <div className="w-40 h-40 rounded-lg overflow-hidden border-2 border-blue-500 shadow-lg">
                      <img
                        src={previewUrl}
                        alt="Captured"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="absolute inset-0 bg-black bg-opacity-40 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={retakeImage}
                        className="bg-blue-500 hover:bg-blue-600 text-white rounded-full p-2 transition"
                        title="Retake Photo"
                      >
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                          <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z" />
                          <path d="M20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setCapturedFile(null);
                          if (previewUrl) {
                            URL.revokeObjectURL(previewUrl);
                            setPreviewUrl("");
                          }
                          await startCamera();
                        }}
                        className="bg-red-500 hover:bg-red-600 text-white rounded-full p-2 transition"
                        title="Remove Photo"
                      >
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                          <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
                        </svg>
                      </button>
                    </div>
                  </div>
                  <p className="text-sm text-center" style={{ color: "var(--text-muted)" }}>
                    Photo captured successfully. Hover to edit or retake.
                  </p>
                </div>
              )}

              {cameraError && (
                <div className="bg-red-100 text-red-700 px-4 py-2 rounded text-center w-full">
                  {cameraError}
                </div>
              )}
            </div>
            <canvas ref={canvasRef} className="hidden" />
          </div>

          <Formik
            initialValues={{ usernameOrEmail: "", password: "" }}
            validationSchema={LoginSchema}
            onSubmit={handleStudentLogin}
          >
            {({ isSubmitting }) => (
              <Form>
                <div className="form-group">
                  <label className="form-label" htmlFor="usernameOrEmail">
                    Email Address / Mobile
                  </label>
                  <Field
                    type="text"
                    name="usernameOrEmail"
                    id="usernameOrEmail"
                    className="form-input"
                    placeholder="Enter your email or mobile"
                  />
                  <ErrorMessage name="usernameOrEmail" component="div" className="error-text" />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="password">
                    Password
                  </label>
                  <PasswordInput
                    name="password"
                    id="password"
                    className="form-input"
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    required
                  />
                  <ErrorMessage name="password" component="div" className="error-text" />
                </div>

                {loginError && (
                  <div className="bg-red-100 text-red-700 px-4 py-2 rounded text-center" style={{ marginTop: "12px", marginBottom: "20px" }}>
                    {loginError}
                  </div>
                )}

                <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
                  {isSubmitting ? "Signing In..." : "Login / Sign In"}
                </button>
              </Form>
            )}
          </Formik>

          <p className="login-footer" style={{ marginTop: "10px" }}>
              Don't have an account?{" "}
              <Link to="/exam/register-candidate/1">
                Create Account
              </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default StudentLogin;
