"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

export type CameraStatus =
  | "starting"
  | "ready"
  | "denied"
  | "unavailable"
  | "insecure"
  | "error";

export type CameraFacing = "environment" | "user";

async function openStream(
  facingMode: CameraFacing,
): Promise<{ stream?: MediaStream; status: CameraStatus }> {
  if (!window.isSecureContext) return { status: "insecure" };
  if (!navigator.mediaDevices?.getUserMedia) return { status: "unavailable" };
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 1280 },
        height: { ideal: 960 },
      },
    });
    return { stream, status: "ready" };
  } catch (err) {
    const name = err instanceof DOMException ? err.name : "";
    if (name === "NotAllowedError" || name === "SecurityError") return { status: "denied" };
    if (name === "NotFoundError" || name === "OverconstrainedError") return { status: "unavailable" };
    return { status: "error" };
  }
}

function configureInlineVideo(video: HTMLVideoElement) {
  // Ngăn iOS Safari / Zalo WKWebView tự bung trình phát toàn màn hình khi hiển thị stream.
  video.playsInline = true;
  video.muted = true;
  video.controls = false;
  video.disablePictureInPicture = true;
  video.setAttribute("playsinline", "true");
  video.setAttribute("webkit-playsinline", "true");
  video.setAttribute("x5-playsinline", "true");
  video.setAttribute("muted", "true");
}

export function useCamera(videoRef: RefObject<HTMLVideoElement | null>) {
  const streamRef = useRef<MediaStream | null>(null);
  const [status, setStatus] = useState<CameraStatus>("starting");
  const [facing, setFacing] = useState<CameraFacing>("environment");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const video = videoRef.current;

    const keepPlaying = () => {
      const el = videoRef.current;
      if (!el || !streamRef.current || cancelled) return;
      if (el.paused) {
        el.play().catch(() => undefined);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") keepPlaying();
    };

    if (video) {
      configureInlineVideo(video);
      video.addEventListener("pause", keepPlaying);
    }
    document.addEventListener("visibilitychange", handleVisibility);

    openStream(facing).then(({ stream, status: next }) => {
      if (cancelled) {
        stream?.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream ?? null;
      const target = videoRef.current;
      if (stream && target) {
        configureInlineVideo(target);
        target.srcObject = stream;
        target.play().catch(() => undefined);
      }
      setStatus(next);
    });

    return () => {
      cancelled = true;
      if (video) {
        video.removeEventListener("pause", keepPlaying);
        video.srcObject = null;
      }
      document.removeEventListener("visibilitychange", handleVisibility);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, [videoRef, facing, attempt]);

  const retry = useCallback(() => {
    setStatus("starting");
    setAttempt((n) => n + 1);
  }, []);

  const toggleFacing = useCallback(() => {
    setStatus("starting");
    setFacing((prev) => (prev === "environment" ? "user" : "environment"));
  }, []);

  // Chụp khung hình hiện tại thành JPEG.
  const capture = useCallback(async (): Promise<Blob | null> => {
    const video = videoRef.current;
    if (!video || status !== "ready" || video.videoWidth === 0) return null;
    if (video.paused) {
      await video.play().catch(() => undefined);
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.9));
  }, [videoRef, status]);

  return { status, facing, retry, toggleFacing, capture };
}
