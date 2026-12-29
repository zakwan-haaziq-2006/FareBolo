/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { formatIndianPhone } from './AuthScreens';

export type PreferredLanguage = 'en' | 'ta';

export interface CustomerProfile {
  name: string;
  alternatePhone: string;
  email: string;
  language: PreferredLanguage;
  homeLandmark: string;
  workLandmark: string;
  skippedOptional: boolean;
}

interface ProfileSetupScreenProps {
  phoneDigits: string;
  initialProfile?: CustomerProfile | null;
  onBack: () => void;
  onComplete: (profile: CustomerProfile) => void;
}

export function ProfileSetupScreen({
  phoneDigits,
  initialProfile,
  onBack,
  onComplete,
}: ProfileSetupScreenProps) {
  const [name, setName] = useState(initialProfile?.name ?? '');
  const [alternatePhone, setAlternatePhone] = useState(initialProfile?.alternatePhone ?? '');
  const [email, setEmail] = useState(initialProfile?.email ?? '');
  const [language, setLanguage] = useState<PreferredLanguage>(initialProfile?.language ?? 'en');
  const [homeLandmark, setHomeLandmark] = useState(initialProfile?.homeLandmark ?? '');
  const [workLandmark, setWorkLandmark] = useState(initialProfile?.workLandmark ?? '');
  const [nameError, setNameError] = useState<string | null>(null);

  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError('Please enter your name to continue.');
      nameInputRef.current?.focus();
      return;
    }
    setNameError(null);
    onComplete({
      name: trimmedName,
      alternatePhone,
      email: email.trim(),
      language,
      homeLandmark: homeLandmark.trim(),
      workLandmark: workLandmark.trim(),
      skippedOptional: false,
    });
  };

  const handleSkipOptional = () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError('Please enter your name to continue.');
      nameInputRef.current?.focus();
      return;
    }
    setNameError(null);
    onComplete({
      name: trimmedName,
      alternatePhone: '',
      email: '',
      language,
      homeLandmark: '',
      workLandmark: '',
      skippedOptional: true,
    });
  };

  const inputBase =
    'h-[48px] w-full rounded-[14px] border border-[#e6e0d4] bg-[#faf8f3] px-3.5 text-[14.5px] font-medium text-[#0f1c2d] placeholder:font-normal placeholder:text-[#a2a8b2] transition-[border-color,box-shadow,background-color] duration-150 hover:border-[#d8d0bf] focus:border-[#e2a83d] focus:bg-white focus:outline-none focus:shadow-[0_0_0_3px_rgba(226,168,61,0.16)]';

  const labelBase = 'mb-1.5 block text-[12px] font-medium text-[#5c6572]';

  return (
    <form
      onSubmit={handleContinue}
      className="font-auth anim-screen-in relative flex h-full w-full flex-col bg-gradient-to-b from-[#fcfaf4] via-white to-white text-[#0f1c2d]"
      noValidate
    >
      {/* Unified sleek header matching Phone & OTP screens */}
      <div
        className="flex shrink-0 items-center justify-between px-5 pb-4 pt-4"
        style={{ paddingTop: 'max(1.125rem, env(safe-area-inset-top))' }}
      >
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to OTP verification"
          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#e7e1d4] bg-white/90 text-[#0f1c2d] shadow-[0_1px_2px_rgba(15,28,45,0.04)] backdrop-blur-sm transition-[transform,background-color,border-color] duration-150 hover:border-[#d6ccb8] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f1c2d] active:scale-[0.94]"
        >
          <ChevronLeft className="h-[17px] w-[17px] stroke-[2.2]" aria-hidden="true" />
        </button>

        <span className="text-[15.5px] tracking-[-0.025em] text-[#0f1c2d] select-none">
          <span className="font-medium">Fare</span>
          <span className="font-bold">Bolo</span>
        </span>

        {/* Unified 3-step progress pills */}
        <div className="flex items-center gap-1" aria-label="Step 3 of 3">
          <span className="h-[3px] w-2 rounded-full bg-[#e2a83d]/45" />
          <span className="h-[3px] w-2 rounded-full bg-[#e2a83d]/45" />
          <span className="h-[3px] w-5 rounded-full bg-[#e2a83d]" />
        </div>
      </div>

      {/* Airy, uncongested scrollable form */}
      <div className="flex-1 overflow-y-auto px-5 pb-6 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="mb-6">
          <h2 className="text-[23px] font-medium leading-[1.18] tracking-[-0.025em] text-[#0f1c2d]">
            Your details
          </h2>
          <p className="mt-1.5 text-[13px] font-normal leading-[1.45] text-[#66707d]">
            Just your name is required to get started.
          </p>
        </div>

        <div className="space-y-7">
          {/* Section 1: Essentials */}
          <section className="space-y-4" aria-label="Basic information">
            <div>
              <label htmlFor="profile-name" className={labelBase}>
                Full name <span className="text-[#c07a0e]">*</span>
              </label>
              <input
                ref={nameInputRef}
                id="profile-name"
                type="text"
                autoComplete="name"
                placeholder="Enter your name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError && e.target.value.trim()) setNameError(null);
                }}
                aria-required="true"
                aria-invalid={Boolean(nameError)}
                aria-describedby={nameError ? 'profile-name-error' : undefined}
                className={`${inputBase} ${
                  nameError
                    ? 'border-[#c0392b] bg-[#fffaf9] shadow-[0_0_0_3px_rgba(192,57,43,0.1)]'
                    : ''
                }`}
              />
              {nameError && (
                <p
                  id="profile-name-error"
                  role="alert"
                  className="mt-1.5 text-[11.5px] font-medium text-[#b83227]"
                >
                  {nameError}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="profile-mobile" className={labelBase}>
                Mobile number
              </label>
              <div
                id="profile-mobile"
                aria-readonly="true"
                className="flex h-[48px] w-full items-center justify-between rounded-[14px] border border-[#ece7dc] bg-[#f6f4ef] px-3.5 text-[14.5px] text-[#475467] select-none"
              >
                <span className="flex items-center gap-2 font-medium tabular-nums">
                  <span className="text-[14px] leading-none" aria-hidden="true">
                    🇮🇳
                  </span>
                  <span>+91 {formatIndianPhone(phoneDigits)}</span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#ebf6ef] px-2.5 py-0.5 text-[11px] font-semibold text-[#1b7a43]">
                  <CheckCircle2 className="h-3 w-3 stroke-[2.3]" aria-hidden="true" />
                  Verified
                </span>
              </div>
            </div>

            <div>
              <span className={labelBase}>Preferred language</span>
              <div
                role="radiogroup"
                aria-label="Preferred language"
                className="grid grid-cols-2 gap-1.5 rounded-[14px] border border-[#e6e0d4] bg-[#faf8f3] p-1"
              >
                {(
                  [
                    { id: 'en', label: 'English' },
                    { id: 'ta', label: 'Tamil' },
                  ] as const
                ).map((opt) => {
                  const active = language === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setLanguage(opt.id)}
                      className={`h-[38px] cursor-pointer rounded-[10px] text-[13.5px] font-medium transition-[background-color,color,box-shadow] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f1c2d] ${
                        active
                          ? 'bg-[#0f1c2d] text-[#fcfaf4] shadow-[0_4px_10px_-4px_rgba(15,28,45,0.4)]'
                          : 'text-[#5c6572] hover:text-[#0f1c2d]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Divider */}
          <div className="h-px w-full bg-[#f0ebe1]" aria-hidden="true" />

          {/* Section 2: Optional contact details */}
          <section className="space-y-4" aria-label="Optional contact details">
            <div className="flex items-center justify-between">
              <h3 className="text-[12.5px] font-semibold tracking-[-0.01em] text-[#0f1c2d]">
                Additional contact
              </h3>
              <span className="text-[11px] font-medium text-[#8a919c]">Optional</span>
            </div>

            <div>
              <label htmlFor="profile-alt-phone" className={labelBase}>
                Alternate number
              </label>
              <div className="flex h-[48px] w-full items-center gap-2.5 rounded-[14px] border border-[#e6e0d4] bg-[#faf8f3] px-3.5 transition-[border-color,box-shadow,background-color] duration-150 hover:border-[#d8d0bf] focus-within:border-[#e2a83d] focus-within:bg-white focus-within:shadow-[0_0_0_3px_rgba(226,168,61,0.16)]">
                <span className="shrink-0 text-[13.5px] font-medium text-[#5c6572] tabular-nums select-none">
                  +91
                </span>
                <span className="h-4 w-px shrink-0 bg-[#ded7c8]" aria-hidden="true" />
                <input
                  id="profile-alt-phone"
                  type="tel"
                  inputMode="numeric"
                  placeholder="98765 43210"
                  value={formatIndianPhone(alternatePhone)}
                  onChange={(e) =>
                    setAlternatePhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                  }
                  className="w-full min-w-0 bg-transparent text-[14.5px] font-medium text-[#0f1c2d] placeholder:font-normal placeholder:text-[#a2a8b2] focus:outline-none tabular-nums"
                />
              </div>
            </div>

            <div>
              <label htmlFor="profile-email" className={labelBase}>
                Email address
              </label>
              <input
                id="profile-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputBase}
              />
              <p className="mt-1.5 text-[11.5px] text-[#7b8390]">For receipts only</p>
            </div>
          </section>

          {/* Divider */}
          <div className="h-px w-full bg-[#f0ebe1]" aria-hidden="true" />

          {/* Section 3: Saved Places */}
          <section className="space-y-4" aria-label="Saved places">
            <div className="flex items-center justify-between">
              <h3 className="text-[12.5px] font-semibold tracking-[-0.01em] text-[#0f1c2d]">
                Saved places
              </h3>
              <span className="text-[11px] font-medium text-[#8a919c]">Optional</span>
            </div>

            <div>
              <label htmlFor="profile-home" className={labelBase}>
                Home landmark
              </label>
              <input
                id="profile-home"
                type="text"
                placeholder="e.g., Near Bus Stand, Melvisharam"
                value={homeLandmark}
                onChange={(e) => setHomeLandmark(e.target.value)}
                className={inputBase}
              />
            </div>

            <div>
              <label htmlFor="profile-work" className={labelBase}>
                Work / college landmark
              </label>
              <input
                id="profile-work"
                type="text"
                placeholder="e.g., Hakeem College Gate"
                value={workLandmark}
                onChange={(e) => setWorkLandmark(e.target.value)}
                className={inputBase}
              />
            </div>
          </section>
        </div>
      </div>

      {/* Unified bottom action bar */}
      <div
        className="shrink-0 border-t border-[#f0ebe1] bg-white/95 px-5 pt-3.5 backdrop-blur-sm"
        style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
      >
        <button
          type="submit"
          className="inline-flex h-[48px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[14px] bg-[#0f1c2d] px-5 text-[14.5px] font-semibold tracking-[-0.01em] text-[#fcfaf4] shadow-[0_10px_24px_-10px_rgba(15,28,45,0.48)] transition-[transform,background-color] duration-150 hover:bg-[#192b43] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e2a83d] active:scale-[0.985] whitespace-nowrap shrink-0"
        >
          <span>Continue</span>
          <ChevronRight
            className="h-[16px] w-[16px] stroke-[2.4] text-[#e2a83d]"
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          onClick={handleSkipOptional}
          className="mt-1.5 inline-flex h-[38px] w-full cursor-pointer items-center justify-center rounded-[12px] text-[13px] font-medium text-[#5c6572] transition-colors hover:bg-[#faf8f3] hover:text-[#0f1c2d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f1c2d]"
        >
          Skip for now
        </button>
      </div>
    </form>
  );
}
