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
      {/* Top balance spacer */}
      <div aria-hidden="true" className="h-12" />

      {/* Centered Hero Brand Lockup */}
      <main className="flex flex-col items-center text-center gap-4 my-auto">
        <div className="rise-splash__logo-wrap">
          <RiseLogoMark size={116} variant="bare" />
        </div>

        <div className="flex flex-col items-center gap-1">
          <h1 className="rise-splash__wordmark">
            Rise <span>OS</span>
          </h1>
          <p className="rise-splash__tagline">Become better, every day.</p>
        </div>
      </main>

      {/* Bottom Loading Indicator */}
      <footer className="flex flex-col items-center gap-3 pb-4">
        <div className="rise-splash__track" aria-hidden="true">
          <div className="rise-splash__bar" />
        </div>
        <span className="rise-splash__status">Preparing your workspace</span>
      </footer>
    </div>
  );
}
