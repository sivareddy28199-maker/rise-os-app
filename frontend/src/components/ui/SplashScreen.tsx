import React from "react";
import { RiseLogoMark } from "@/components/ui/BrandArt";
import "./SplashScreen.css";

export function SplashScreen({ exiting }: { exiting: boolean }) {
  return (
    <div
      className="rise-splash"
      data-state={exiting ? "exit" : "enter"}
      role="status"
      aria-label="Loading Rise OS"
    >
      {/* Ambient Atmospheric Backdrop Orbs */}
      <div aria-hidden="true" className="rise-ambient-bg">
        <div className="rise-splash__orb rise-splash__orb--1" />
        <div className="rise-splash__orb rise-splash__orb--2" />
        <div className="rise-splash__orb rise-splash__orb--3" />
      </div>

      {/* Top balance spacer */}
      <div aria-hidden="true" className="h-12 relative z-10" />

      {/* Centered Hero Brand Lockup (open brand mark, no card/box) */}
      <main className="relative z-10 flex flex-col items-center text-center gap-4 my-auto">
        <div className="rise-splash__logo-wrap">
          <div aria-hidden="true" className="rise-splash__halo" />
          <RiseLogoMark size={116} variant="bare" className="relative drop-shadow-sm" />
        </div>

        <div className="flex flex-col items-center gap-1">
          <h1 className="rise-splash__wordmark">
            Rise <span>OS</span>
          </h1>
          <p className="rise-splash__tagline">Become better, every day.</p>
        </div>
      </main>

      {/* Bottom Frosted Loading Indicator */}
      <footer className="relative z-10 flex flex-col items-center gap-3 pb-4">
        <div className="rise-splash__track" aria-hidden="true">
          <div className="rise-splash__bar" />
        </div>
        <span className="rise-splash__status">Preparing your workspace</span>
      </footer>
    </div>
  );
}
