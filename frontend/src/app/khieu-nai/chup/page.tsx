import type { Metadata } from "next";
import { CaptureScreen } from "@/components/capture/capture-screen";

export const metadata: Metadata = { title: "Chụp xác thực · REALLY!" };

export default function CapturePage() {
  return <CaptureScreen />;
}
