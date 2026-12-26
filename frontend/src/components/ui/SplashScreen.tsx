import React from "react";
import "./SplashScreen.css";

export function SplashScreen({ exiting }: { exiting: boolean }) {
  return (
    <div
      className="rise-splash pt-safe pb-safe"
      data-state={exiting ? "exit" : "enter"}
      role="status"
      aria-label="Loading Rise OS"
    >
      <div className="rise-splash__halo" aria-hidden="true" />
      <div className="rise-splash__logo-wrap">
        <img
          src="/brand/rise-os-logo.png"
          alt="Rise OS"
          className="rise-splash__logo"
          width={512}
          height={512}
          decoding="sync"
          fetchPriority="high"
        />
      </div>
      <p className="rise-splash__tagline">Progress Over Excuses.</p>
      <div className="rise-splash__track" aria-hidden="true">
        <div className="rise-splash__bar" />
      </div>
    </div>
  );
}
