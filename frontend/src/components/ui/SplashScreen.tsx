import React from "react";
import { RiseLogoMark } from "@/components/ui/BrandArt";
import "./SplashScreen.css";

export function SplashScreen({ exiting }: { exiting: boolean }) {
  return (
    <div
      className="rise-splash pt-safe pb-safe"
      data-state={exiting ? "exit" : "enter"}
      role="status"
      aria-label="Loading Rise OS"
    >
      <div className="rise-splash__logo-wrap">
        <RiseLogoMark size={92} />
      </div>
      <h1 className="rise-splash__wordmark">Rise OS</h1>
      <p className="rise-splash__tagline">Become Better, Every Day.</p>
      <div className="rise-splash__track" aria-hidden="true">
        <div className="rise-splash__bar" />
      </div>
    </div>
  );
}
