/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect } from 'react';

const WELCOME_DURATION_MS = 1350;

interface WelcomeScreenProps {
  name?: string;
  onComplete: () => void;
}

export function WelcomeScreen({ name, onComplete }: WelcomeScreenProps) {
  useEffect(() => {
    const id = window.setTimeout(() => {
      onComplete();
    }, WELCOME_DURATION_MS);
    return () => window.clearTimeout(id);
  }, [onComplete]);

  const firstName = name?.trim().split(/\s+/)[0];

  return (
    <div
      className="font-auth splash-canvas anim-reduced-fade flex h-full w-full flex-col items-center justify-center px-6 text-center text-[#0f1c2d]"
      role="status"
      aria-live="polite"
    >
      <h2
        className="text-[32px] font-semibold leading-[1.12] tracking-[-0.03em] text-[#0f1c2d]"
        style={{
          animation: 'brandPopIn 460ms cubic-bezier(0.34, 1.56, 0.64, 1) both',
        }}
      >
        Welcome back!
      </h2>

      {firstName && (
        <p
          className="mt-2 text-[15px] font-medium text-[#0f1c2d]/76"
          style={{
            animation: 'taglineFadeUp 380ms cubic-bezier(0.16, 1, 0.3, 1) 180ms both',
          }}
        >
          Ready to ride, {firstName}?
        </p>
      )}
    </div>
  );
}
