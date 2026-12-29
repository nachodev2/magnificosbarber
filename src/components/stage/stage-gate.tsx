"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore, type ReactNode } from "react";
import { STAGE_CLASS } from "@/lib/stage";

// Aparte: el celular no baja ni un byte de la escena.
const DeviceStage = dynamic(() => import("./device-stage").then((m) => m.DeviceStage), { ssr: false });

const never = () => () => {};
const isStage = () => document.documentElement.classList.contains(STAGE_CLASS);

/**
 * En la compu cambia la página por la escena. El servidor siempre manda la página completa (buscadores,
 * sin JavaScript); con .mb-stage-on se esconde antes de pintar, hasta que monta la escena.
 */
export function StageGate({ children }: { children: ReactNode }) {
  const stage = useSyncExternalStore(never, isStage, () => false);
  return stage ? <DeviceStage /> : <div className="mb-stage-page contents">{children}</div>;
}
