/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, FastForward, RotateCcw } from 'lucide-react';
import {
  OtpVerifyScreen,
  PhoneEntryScreen,
  VerifiedHandoffScreen,
  formatIndianPhone,
} from './components/AuthScreens';
import {
  CustomerProfile,
  ProfileSetupScreen,
} from './components/ProfileSetupScreen';
import { CustomerDashboard } from './components/CustomerDashboard';
import { WelcomeScreen } from './components/WelcomeScreen';

const AUTO_SRC = '/assets/farebolo-auto.png';
const SPLASH_DURATION_MS = 2400;
const TAGLINE = 'Your trip. Your fare.';
const FALLBACK_DEMO_PHONE = '9876543210';

type AppScreen = 'splash' | 'phone' | 'otp' | 'profile' | 'welcome' | 'dashboard' | 'verified';

function useSystemReducedMotion(): boolean {
  const [prefersReduced, setPrefersReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => setPrefersReduced(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return prefersReduced;
}

interface AutoSilhouetteProps {
  className?: string;
}

function AutoSilhouette({ className = '' }: AutoSilhouetteProps) {
  const [imageFailed, setImageFailed] = useState(false);

  if (imageFailed) {
    return (
      <svg
        viewBox="0 0 120 140"
        className={className}
        fill="none"
        role="img"
        aria-label="FareBolo auto-rickshaw"
      >
        <path
          d="M26 42C26 24 41 14 60 14C79 14 94 24 94 42L99 88C99 102 89 112 75 112H45C31 112 21 102 21 88L26 42Z"
          fill="#0F1C2D"
        />
        <rect x="33" y="34" width="54" height="32" rx="8" fill="#E2A83D" />
        <line x1="60" y1="62" x2="73" y2="47" stroke="#0F1C2D" strokeWidth="3.5" strokeLinecap="round" />
        <circle cx="60" cy="84" r="6" fill="#E2A83D" />
        <rect x="52" y="112" width="16" height="18" rx="8" fill="#0F1C2D" />
      </svg>
    );
  }

  return (
    <img
      src={AUTO_SRC}
      alt="FareBolo auto-rickshaw"
      referrerPolicy="no-referrer"
      onError={() => setImageFailed(true)}
      className={`select-none object-contain ${className}`}
      draggable={false}
    />
  );
}

const TIMELINE_STEPS = [
  { id: 'approach', time: '0.0s', label: 'Auto approaches', startMs: 0, endMs: 740 },
  { id: 'stop', time: '0.7s', label: 'Brake & settle', startMs: 740, endMs: 960 },
  { id: 'brand', time: '0.9s', label: 'FareBolo pops in', startMs: 920, endMs: 1380 },
  { id: 'tagline', time: '1.3s', label: 'Tagline settles', startMs: 1280, endMs: SPLASH_DURATION_MS },
];

const SCREEN_SWITCHER: Array<{
  id: 'splash' | 'phone' | 'otp' | 'profile' | 'dashboard';
  label: string;
}> = [
  { id: 'splash', label: 'Splash' },
  { id: 'phone', label: 'Phone' },
  { id: 'otp', label: 'OTP' },
  { id: 'profile', label: 'Details' },
  { id: 'dashboard', label: 'Home' },
];

const SCREEN_META: Record<AppScreen, { title: string; subtitle: string; ariaLabel: string }> = {
  splash: {
    title: 'Splash Intro',
    subtitle: 'Screen 1 · 2.4s · Melvisharam',
    ariaLabel: 'FareBolo Motion Splash Screen',
  },
  phone: {
    title: 'Phone Number',
    subtitle: 'Screen 2 · +91 entry · Melvisharam',
    ariaLabel: 'FareBolo Phone Number Entry',
  },
  otp: {
    title: 'OTP Verification',
    subtitle: 'Screen 3 · 6-digit code · Melvisharam',
    ariaLabel: 'FareBolo OTP Verification',
  },
  profile: {
    title: 'Basic Info',
    subtitle: 'Screen 4 · Profile setup · Melvisharam',
    ariaLabel: 'FareBolo Customer Basic Info Setup',
  },
  welcome: {
    title: 'Welcome Back',
    subtitle: 'Transition · Melvisharam',
    ariaLabel: 'FareBolo Welcome Back',
  },
  dashboard: {
    title: 'Customer Dashboard',
    subtitle: 'Screen 5 · Map-first home · Melvisharam',
    ariaLabel: 'FareBolo Customer Dashboard',
  },
  verified: {
    title: 'Setup Complete',
    subtitle: 'Next · Permissions · Melvisharam',
    ariaLabel: 'FareBolo Profile Setup Complete',
  },
};

export default function App() {
  const systemReducedMotion = useSystemReducedMotion();
  const [previewReducedMotion, setPreviewReducedMotion] = useState(false);
  const effectiveReducedMotion = systemReducedMotion || previewReducedMotion;

  const [screen, setScreen] = useState<AppScreen>('splash');
  const [phoneDigits, setPhoneDigits] = useState<string>('');
  const [customerProfile, setCustomerProfile] = useState<CustomerProfile | null>(null);
  const [runKey, setRunKey] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);

  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);

  const clearPlaybackHandles = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const goToScreen = useCallback(
    (next: AppScreen) => {
      clearPlaybackHandles();
      if (next === 'splash') {
        setElapsedMs(0);
        setRunKey((prev) => prev + 1);
      }
      setScreen(next);
    },
    [clearPlaybackHandles],
  );

  const handleSkip = useCallback(() => {
    goToScreen('phone');
  }, [goToScreen]);

  const handleReplay = useCallback(() => {
    goToScreen('splash');
  }, [goToScreen]);

  useEffect(() => {
    if (screen !== 'splash') return;

    startTimeRef.current = performance.now();

    const tick = (now: number) => {
      const next = Math.min(SPLASH_DURATION_MS, now - startTimeRef.current);
      setElapsedMs(next);
      if (next < SPLASH_DURATION_MS) {
        rafRef.current = window.requestAnimationFrame(tick);
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);
    timerRef.current = window.setTimeout(() => {
      setElapsedMs(SPLASH_DURATION_MS);
      setScreen('phone');
    }, SPLASH_DURATION_MS);

    return clearPlaybackHandles;
  }, [screen, runKey, clearPlaybackHandles]);

  const displaySeconds = (elapsedMs / 1000).toFixed(1);
  const isAmberCanvas = screen === 'splash' || screen === 'welcome' || screen === 'verified';
  const activeMeta = SCREEN_META[screen];
  const displayPhone = phoneDigits || FALLBACK_DEMO_PHONE;

  return (
    <div className="studio-backdrop flex min-h-dvh w-full flex-col items-center justify-center sm:px-6 sm:py-6 lg:flex-row lg:gap-16">
      {/* Mobile: pure edge-to-edge 100dvh canvas. Desktop (>=640px): centered smartphone preview */}
      <div className="relative h-dvh w-full shrink-0 sm:flex sm:h-[min(844px,calc(100dvh-48px))] sm:w-auto sm:aspect-[390/844] sm:flex-col sm:rounded-[48px] sm:bg-[#0b0e14] sm:p-[10px] sm:shadow-[0_36px_90px_-24px_rgba(0,0,0,0.72),0_0_0_1px_rgba(244,248,252,0.12)]">
        {/* Subtle hardware speaker notch on desktop preview frame only */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[18px] left-1/2 z-20 hidden h-[22px] w-[88px] -translate-x-1/2 rounded-full bg-[#0b0e14] sm:block"
        />

        <main
          className={`relative flex h-full w-full flex-col overflow-hidden sm:rounded-[39px] ${
            isAmberCanvas ? 'splash-canvas' : 'bg-white'
          }`}
          aria-label={activeMeta.ariaLabel}
        >
          {screen === 'splash' && (
            <>
              <div className="flex-[1.05]" aria-hidden="true" />

              {/* Focal stage: background-free auto arriving from distance, then FareBolo + tagline */}
              <div
                key={runKey}
                className="flex w-full flex-col items-center justify-center px-6"
              >
                <div className="relative flex w-full flex-col items-center justify-end">
                  {/* Minimal vanishing-point perspective lines reinforcing distance approach */}
                  {!effectiveReducedMotion && (
                    <svg
                      viewBox="0 0 260 120"
                      aria-hidden="true"
                      className="anim-lane-sweep pointer-events-none absolute bottom-1 w-[260px] max-w-[82%]"
                      fill="none"
                    >
                      <line
                        x1="108"
                        y1="4"
                        x2="18"
                        y2="118"
                        stroke="#0F1C2D"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeOpacity="0.45"
                      />
                      <line
                        x1="152"
                        y1="4"
                        x2="242"
                        y2="118"
                        stroke="#0F1C2D"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeOpacity="0.45"
                      />
                    </svg>
                  )}

                  {/* Auto-rickshaw alone, transparent PNG attached directly to the amber canvas */}
                  <div
                    className={`relative z-10 w-[44%] max-w-[172px] ${
                      effectiveReducedMotion ? 'anim-reduced-fade' : 'anim-auto-drive'
                    }`}
                  >
                    <AutoSilhouette className="h-auto w-full" />
                  </div>

                  {/* Contact ground shadow anchoring the front tire directly on the amber background */}
                  <div
                    aria-hidden="true"
                    className={`-mt-2 h-3.5 w-[34%] max-w-[132px] rounded-full bg-[#0f1c2d] blur-[6px] ${
                      effectiveReducedMotion
                        ? 'anim-reduced-fade opacity-20'
                        : 'anim-road-shadow'
                    }`}
                  />
                </div>

                {/* App name pops in right after the auto stops */}
                <div className="mt-7 flex flex-col items-center text-center">
                  <h2
                    className={`font-display text-[44px] leading-[1.02] tracking-[-0.04em] text-[#0f1c2d] ${
                      effectiveReducedMotion ? 'anim-reduced-fade' : 'anim-brand-pop'
                    }`}
                  >
                    <span className="font-semibold">Fare</span>
                    <span className="font-extrabold">Bolo</span>
                  </h2>

                  <p
                    className={`mt-2 text-[15px] font-medium tracking-[-0.01em] text-[#0f1c2d]/80 ${
                      effectiveReducedMotion ? 'anim-reduced-fade' : 'anim-tagline-up'
                    }`}
                  >
                    {TAGLINE}
                  </p>
                </div>
              </div>

              <div className="flex-[1.15]" aria-hidden="true" />

              {/* Thumb-zone bottom bar: hairline timing sweep + always-visible Skip */}
              <footer
                className="flex flex-col items-center gap-4 px-6 pb-8 pt-2"
                style={{ paddingBottom: 'max(2rem, env(safe-area-inset-bottom))' }}
              >
                <div
                  className="h-[2px] w-20 overflow-hidden rounded-full bg-[#0f1c2d]/20"
                  aria-hidden="true"
                >
                  <div
                    key={runKey}
                    className={`h-full w-full bg-[#0f1c2d] ${
                      effectiveReducedMotion ? '' : 'anim-progress-sweep'
                    }`}
                    style={
                      effectiveReducedMotion
                        ? {
                            transform: `scaleX(${elapsedMs / SPLASH_DURATION_MS})`,
                            transformOrigin: 'left center',
                          }
                        : undefined
                    }
                  />
                </div>

                <button
                  type="button"
                  onClick={handleSkip}
                  className="inline-flex min-h-[48px] min-w-[116px] cursor-pointer items-center justify-center rounded-full bg-[#0f1c2d]/[0.09] px-7 text-[15px] font-semibold tracking-[-0.01em] text-[#0f1c2d] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-[#0f1c2d]/[0.15] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f1c2d] active:scale-[0.97] whitespace-nowrap shrink-0"
                >
                  Skip
                </button>
              </footer>
            </>
          )}

          {screen === 'phone' && (
            <PhoneEntryScreen
              initialPhone={phoneDigits}
              onBack={handleReplay}
              onSubmit={(digits) => {
                setPhoneDigits(digits);
                goToScreen('otp');
              }}
            />
          )}

          {screen === 'otp' && (
            <OtpVerifyScreen
              phoneDigits={displayPhone}
              onBack={() => goToScreen('phone')}
              onVerified={() => goToScreen('profile')}
            />
          )}

          {screen === 'profile' && (
            <ProfileSetupScreen
              phoneDigits={displayPhone}
              initialProfile={customerProfile}
              onBack={() => goToScreen('otp')}
              onComplete={(profile) => {
                setCustomerProfile(profile);
                goToScreen('welcome');
              }}
            />
          )}

          {screen === 'welcome' && (
            <WelcomeScreen
              name={customerProfile?.name}
              onComplete={() => goToScreen('dashboard')}
            />
          )}

          {screen === 'dashboard' && (
            <CustomerDashboard
              phoneDigits={displayPhone}
              profile={customerProfile}
              onReplayOnboarding={handleReplay}
            />
          )}

          {screen === 'verified' && (
            <VerifiedHandoffScreen
              phoneDigits={displayPhone}
              onRestart={handleReplay}
              onBackToPhone={() => goToScreen('phone')}
            />
          )}

          {/* Subtle mobile gesture bar on desktop preview frame only */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2 left-1/2 hidden h-[4px] w-[124px] -translate-x-1/2 rounded-full bg-[#0f1c2d]/22 sm:block"
          />
        </main>
      </div>

      {/* Desktop-only review controls outside the phone screen so the mobile canvas stays pure */}
      <aside
        aria-label="Prototype preview controls"
        className="hidden w-[304px] flex-col gap-6 text-[#f4f8fc] lg:flex"
      >
        <div className="space-y-1.5">
          <h1 className="font-display text-[26px] font-bold tracking-[-0.03em] text-[#f4f8fc] text-balance">
            FareBolo
          </h1>
          <p className="text-[13px] font-medium text-[#f4f8fc]/60">
            {activeMeta.subtitle}
          </p>
        </div>

        {/* Screen switcher for quick desktop review */}
        <div
          role="tablist"
          aria-label="Jump to screen"
          className="grid grid-cols-5 gap-1 rounded-xl border border-[var(--color-studio-line)] bg-[#f4f8fc]/[0.04] p-1"
        >
          {SCREEN_SWITCHER.map((item) => {
            const isSelected =
              screen === item.id ||
              (screen === 'welcome' && item.id === 'profile') ||
              (screen === 'verified' && item.id === 'dashboard');
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => goToScreen(item.id)}
                className={`min-h-[38px] cursor-pointer rounded-lg px-2 text-[13px] font-semibold transition-[background-color,color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e2a83d] whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'bg-[#e2a83d] text-[#0f1c2d]'
                    : 'text-[#f4f8fc]/68 hover:bg-[#f4f8fc]/[0.06] hover:text-[#f4f8fc]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {screen === 'splash' ? (
          <>
            <div className="space-y-3 border-y border-[var(--color-studio-line)] py-5">
              <div className="flex items-center justify-between text-[12px] font-medium text-[#f4f8fc]/55">
                <span>Sequence</span>
                <span className="font-semibold text-[#e2a83d] tabular-nums">
                  {`${displaySeconds}s`} / 2.4s
                </span>
              </div>

              <ol className="space-y-2.5">
                {TIMELINE_STEPS.map((step) => {
                  const isDone = elapsedMs >= step.endMs;
                  const isActive = elapsedMs >= step.startMs && elapsedMs < step.endMs;
                  return (
                    <li
                      key={step.id}
                      className={`flex items-center justify-between text-[13px] transition-colors duration-150 ${
                        isActive
                          ? 'font-semibold text-[#f4f8fc]'
                          : isDone
                            ? 'font-medium text-[#f4f8fc]/75'
                            : 'font-medium text-[#f4f8fc]/38'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="w-8 tabular-nums text-[12px] text-[#f4f8fc]/45">
                          {step.time}
                        </span>
                        <span>{step.label}</span>
                      </span>
                      {isDone && (
                        <Check className="h-3.5 w-3.5 text-[#e2a83d]" aria-hidden="true" />
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleReplay}
                  className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#e2a83d] px-4 text-[14px] font-semibold text-[#0f1c2d] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-[#efc05c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e2a83d] active:scale-[0.98] whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Replay
                </button>
                <button
                  type="button"
                  onClick={handleSkip}
                  className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#f4f8fc]/16 bg-transparent px-4 text-[14px] font-medium text-[#f4f8fc] transition-[transform,background-color,opacity] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-[#f4f8fc]/[0.07] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e2a83d] active:scale-[0.98] whitespace-nowrap shrink-0"
                >
                  <FastForward className="h-4 w-4" aria-hidden="true" />
                  Skip
                </button>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={effectiveReducedMotion}
                onClick={() => setPreviewReducedMotion((prev) => !prev)}
                disabled={systemReducedMotion}
                className="flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-xl px-1 text-[13px] font-medium text-[#f4f8fc]/72 transition-colors hover:text-[#f4f8fc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e2a83d] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span>
                  {systemReducedMotion ? 'Reduced motion (system)' : 'Reduced motion preview'}
                </span>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-150 ${
                    effectiveReducedMotion ? 'bg-[#e2a83d]' : 'bg-[#f4f8fc]/20'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 rounded-full bg-[#0f1c2d] transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                      effectiveReducedMotion ? 'translate-x-[18px]' : 'translate-x-[3px]'
                    }`}
                  />
                </span>
              </button>
            </div>
          </>
        ) : (
          <div className="space-y-5">
            <div className="space-y-2.5 border-y border-[var(--color-studio-line)] py-5 text-[13px] leading-[1.5] text-[#f4f8fc]/72">
              {screen === 'phone' && (
                <>
                  <p className="font-semibold text-[#f4f8fc]">Phone Entry</p>
                  <p>
                    Enter any 10-digit Indian mobile number starting with 6–9 to enable{' '}
                    <span className="font-semibold text-[#e2a83d]">Get OTP</span>.
                  </p>
                </>
              )}
              {screen === 'otp' && (
                <>
                  <p className="font-semibold text-[#f4f8fc]">6-Digit Verification</p>
                  <p>
                    Sent to{' '}
                    <span className="font-semibold text-[#f4f8fc] tabular-nums">
                      +91 {formatIndianPhone(displayPhone)}
                    </span>
                    . Use demo OTP{' '}
                    <span className="font-mono font-semibold text-[#e2a83d] tabular-nums">
                      123456
                    </span>{' '}
                    or paste any 6 digits to test error shake.
                  </p>
                </>
              )}
              {screen === 'profile' && (
                <>
                  <p className="font-semibold text-[#f4f8fc]">Basic Info</p>
                  <p>
                    Profile setup after OTP. Only{' '}
                    <span className="font-semibold text-[#e2a83d]">Name</span> is required —{' '}
                    optional fields can be skipped.
                  </p>
                </>
              )}
              {screen === 'welcome' && (
                <>
                  <p className="font-semibold text-[#f4f8fc]">Welcome back!</p>
                  <p>
                    Brief transition animation before entering the map-first dashboard.
                  </p>
                </>
              )}
              {screen === 'dashboard' && (
                <>
                  <p className="font-semibold text-[#f4f8fc]">Customer Dashboard &amp; Live Bids</p>
                  <p>
                    Search a place or tap on the map, add an optional pickup note, then tap{' '}
                    <span className="font-semibold text-[#e2a83d]">Find Autos</span> to watch live
                    amount-only bid bubbles pop in. Zoom in on the cluster and tap any bubble to
                    preview and confirm a driver.
                  </p>
                </>
              )}
              {screen === 'verified' && (
                <>
                  <p className="font-semibold text-[#f4f8fc]">Profile Saved</p>
                  <p>
                    {customerProfile?.name ? (
                      <>
                        Welcome,{' '}
                        <span className="font-semibold text-[#f4f8fc]">
                          {customerProfile.name}
                        </span>{' '}
                        (
                        <span className="font-semibold text-[#e2a83d]">
                          {customerProfile.language === 'ta' ? 'Tamil' : 'English'}
                        </span>
                        ).{' '}
                      </>
                    ) : null}
                    Confirmed{' '}
                    <span className="font-semibold text-[#f4f8fc] tabular-nums">
                      +91 {formatIndianPhone(displayPhone)}
                    </span>
                    . Next step is Permissions (Location + Notifications).
                  </p>
                </>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleReplay}
                className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#e2a83d] px-4 text-[14px] font-semibold text-[#0f1c2d] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-[#efc05c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e2a83d] active:scale-[0.98] whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Replay Splash
              </button>
              {screen !== 'phone' && (
                <button
                  type="button"
                  onClick={() => goToScreen('phone')}
                  className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center rounded-xl border border-[#f4f8fc]/16 bg-transparent px-4 text-[14px] font-medium text-[#f4f8fc] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-[#f4f8fc]/[0.07] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e2a83d] active:scale-[0.98] whitespace-nowrap shrink-0"
                >
                  Edit Phone
                </button>
              )}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
