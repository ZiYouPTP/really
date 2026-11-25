"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

export type CameraStatus =
  | "starting"
  | "ready"
  | "denied"
  | "unavailable"
  | "insecure"
  | "error";

const CONSTRAINTS: MediaStreamConstraints = {
  audio: false,
  video: {
    facingMode: { ideal: "environment" },
    width: { ideal: 1920 },
    height: { ideal: 1080 },
  },
};

async function openStream(): Promise<{ stream?: MediaStream; status: CameraStatus }> {
  if (!window.isSecureContext) return { status: "insecure" };
  if (!navigator.mediaDevices?.getUserMedia) return { status: "unavailable" };
  try {
    const stream = await navigator.mediaDevices.getUserMedia(CONSTRAINTS);
    return { stream, status: "ready" };
  } catch (err) {
    const name = err instanceof DOMException ? err.name : "";
    if (name === "NotAllowedError" || name === "SecurityError") return { status: "denied" };
    if (name === "NotFoundError" || name === "OverconstrainedError") return { status: "unavailable" };
    return { status: "error" };
  }
}

export function useCamera(videoRef: RefObject<HTMLVideoElement | null>) {
  const streamRef = useRef<MediaStream | null>(null);
  const [status, setStatus] = useState<CameraStatus>("starting");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;

    openStream().then(({ stream, status: next }) => {
      if (cancelled) {
        stream?.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream ?? null;
      const video = videoRef.current;
      if (stream && video) {
        video.srcObject = stream;
        video.play().catch(() => undefined);
      }
      setStatus(next);
    });

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, [videoRef, attempt]);

  const retry = useCallback(() => {
    setStatus("starting");
    setAttempt((n) => n + 1);
  }, []);

  // Chụp khung hình hiện tại thành JPEG.
  const capture = useCallback(async (): Promise<Blob | null> => {
    const video = videoRef.current;
    if (!video || status !== "ready" || video.videoWidth === 0) return null;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.9));
  }, [videoRef, status]);

  return { status, retry, capture };
}
