/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';

const DEMO_OTP = '123456';
const RESEND_SECONDS = 30;
const AUTO_SRC = '/assets/farebolo-auto.png';

export function formatIndianPhone(digits: string): string {
  const clean = digits.replace(/\D/g, '').slice(0, 10);
  if (clean.length <= 5) return clean;
  return `${clean.slice(0, 5)} ${clean.slice(5)}`;
}

interface PhoneEntryScreenProps {
  initialPhone: string;
  onBack: () => void;
  onSubmit: (digits: string) => void;
}

export function PhoneEntryScreen({
  initialPhone,
  onBack,
  onSubmit,
}: PhoneEntryScreenProps) {
  const [digits, setDigits] = useState(initialPhone);
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const isValidLength = digits.length === 10;
  const isValidStart = digits.length === 0 || /^[6-9]/.test(digits);
  const canContinue = isValidLength && /^[6-9]/.test(digits);

  useEffect(() => {
    const id = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 180);
    return () => window.clearTimeout(id);
  }, []);

  const handleChange = (raw: string) => {
    const next = raw.replace(/\D/g, '').slice(0, 10);
    setDigits(next);
    if (error) setError(null);
    if (next.length > 0 && !/^[6-9]/.test(next)) {
      setError('Enter a valid Indian mobile number starting with 6–9.');
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canContinue) {
      setError('Please enter a valid 10-digit mobile number.');
      inputRef.current?.focus();
      return;
    }
    setError(null);
    onSubmit(digits);
  };

  return (
    <form
      onSubmit={handleFormSubmit}
      className="font-auth anim-screen-in relative flex h-full w-full flex-col bg-gradient-to-b from-[#fcfaf4] via-white to-white px-5 pb-6 pt-4 text-[#0f1c2d]"
      style={{
        paddingTop: 'max(1.125rem, env(safe-area-inset-top))',
        paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))',
      }}
      noValidate
    >
      {/* Sleek top bar with minimal back button, subtle brand mark, and step indicator */}
      <div className="flex items-center justify-between pb-5 pt-1">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to splash screen"
          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#e7e1d4] bg-white/90 text-[#0f1c2d] shadow-[0_1px_2px_rgba(15,28,45,0.04)] backdrop-blur-sm transition-[transform,background-color,border-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-[#d6ccb8] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f1c2d] active:scale-[0.94]"
        >
          <ChevronLeft className="h-[17px] w-[17px] stroke-[2.2]" aria-hidden="true" />
        </button>

        {/* Minimal wordmark */}
        <span className="text-[15.5px] tracking-[-0.025em] text-[#0f1c2d] select-none">
          <span className="font-medium">Fare</span>
          <span className="font-bold">Bolo</span>
        </span>

        {/* Step 1 of 3 sleek progress pill */}
        <div
          className="flex items-center gap-1"
          aria-label="Step 1 of 3"
          title="Step 1 of 3"
        >
          <span className="h-[3px] w-5 rounded-full bg-[#e2a83d]" />
          <span className="h-[3px] w-2 rounded-full bg-[#e7e1d4]" />
          <span className="h-[3px] w-2 rounded-full bg-[#e7e1d4]" />
        </div>
      </div>

      {/* Compact, refined headline block */}
      <div className="mt-2">
        <h2 className="text-[23px] font-medium leading-[1.18] tracking-[-0.025em] text-[#0f1c2d] text-balance">
          What&apos;s your number?
        </h2>
        <p className="mt-1.5 text-[13px] font-medium leading-[1.45] text-[#66707d]">
          Enter your mobile number to get a 6-digit code.
        </p>
      </div>

      {/* Elevated, sleek phone input card */}
      <div className="mt-6">
        <div className="mb-2 flex items-center justify-between">
          <label
            htmlFor="farebolo-phone"
            className="text-[11.5px] font-semibold tracking-[0.02em] text-[#5c6572]"
          >
            Mobile number
          </label>
          <span className="text-[11px] font-medium text-[#8a919c] tabular-nums">
            {digits.length}/10
          </span>
        </div>

        <div
          className={`flex h-[50px] w-full items-center gap-2.5 rounded-[14px] border px-3.5 transition-[border-color,box-shadow,background-color] duration-150 ${
            error || !isValidStart
              ? 'border-[#c0392b] bg-[#fffaf9] shadow-[0_0_0_3px_rgba(192,57,43,0.1)]'
              : focused
                ? 'border-[#e2a83d] bg-white shadow-[0_0_0_3px_rgba(226,168,61,0.16),0_6px_16px_-10px_rgba(15,28,45,0.12)]'
                : 'border-[#e6e0d4] bg-[#faf8f3] hover:border-[#d8d0bf]'
          }`}
        >
          <span className="flex shrink-0 items-center gap-1.5 text-[13.5px] font-semibold text-[#0f1c2d] select-none">
            <span className="text-[14px] leading-none" aria-hidden="true">
              🇮🇳
            </span>
            <span className="tabular-nums">+91</span>
          </span>

          <span className="h-4 w-px shrink-0 bg-[#ded7c8]" aria-hidden="true" />

          <input
            ref={inputRef}
            id="farebolo-phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            placeholder="98765 43210"
            value={formatIndianPhone(digits)}
            onChange={(e) => handleChange(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            aria-invalid={Boolean(error || !isValidStart)}
            aria-describedby={error ? 'phone-error' : undefined}
            className="w-full min-w-0 bg-transparent text-[15.5px] font-semibold tracking-[0.03em] text-[#0f1c2d] placeholder:font-normal placeholder:tracking-[0.02em] placeholder:text-[#a7adb7] focus:outline-none tabular-nums"
          />

          {canContinue ? (
            <span
              aria-hidden="true"
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#e2a83d]/20 text-[#9e680a]"
            >
              <Check className="h-3 w-3 stroke-[3]" />
            </span>
          ) : digits.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setDigits('');
                setError(null);
                inputRef.current?.focus();
              }}
              aria-label="Clear phone number"
              className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#8a919c] transition-colors hover:bg-[#0f1c2d]/[0.06] hover:text-[#0f1c2d]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {error && (
          <p
            id="phone-error"
            role="alert"
            className="mt-2 text-[11.5px] font-medium text-[#b83227]"
          >
            {error}
          </p>
        )}

        <p className="mt-3 flex items-center gap-1.5 px-0.5 text-[11.5px] font-medium text-[#7b8390]">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#9e680a]" aria-hidden="true" />
          <span>No spam. Used only to verify your rides.</span>
        </p>
      </div>

      <div className="flex-1" aria-hidden="true" />

      {/* Bottom balanced stack: subtle legal line + sleek dark navy CTA */}
      <div className="pt-4">
        <p className="mb-3 text-center text-[11px] leading-[1.45] text-[#7b8390]">
          By continuing you agree to FareBolo&apos;s{' '}
          <button
            type="button"
            onClick={() =>
              setNotice('Prototype preview — Terms & Privacy documents will link here.')
            }
            className="cursor-pointer font-semibold text-[#0f1c2d] underline decoration-[#ded7c8] underline-offset-2 hover:decoration-[#e2a83d]"
          >
            Terms
          </button>{' '}
          &amp;{' '}
          <button
            type="button"
            onClick={() =>
              setNotice('Prototype preview — Terms & Privacy documents will link here.')
            }
            className="cursor-pointer font-semibold text-[#0f1c2d] underline decoration-[#ded7c8] underline-offset-2 hover:decoration-[#e2a83d]"
          >
            Privacy
          </button>
        </p>

        {notice && (
          <p className="mb-2.5 text-center text-[11px] font-medium text-[#9e680a]">
            {notice}
          </p>
        )}

        <button
          type="submit"
          disabled={!canContinue}
          className="inline-flex h-[48px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[14px] bg-[#0f1c2d] px-5 text-[14.5px] font-semibold tracking-[-0.01em] text-[#fcfaf4] shadow-[0_10px_24px_-10px_rgba(15,28,45,0.48)] transition-[transform,background-color,box-shadow,color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-[#192b43] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e2a83d] active:scale-[0.985] disabled:cursor-not-allowed disabled:bg-[#f0ede6] disabled:text-[#989ea8] disabled:shadow-none whitespace-nowrap shrink-0"
        >
          <span>Get OTP</span>
          <ChevronRight
            className={`h-[16px] w-[16px] stroke-[2.4] transition-colors ${
              canContinue ? 'text-[#e2a83d]' : 'text-[#989ea8]'
            }`}
            aria-hidden="true"
          />
        </button>
      </div>
    </form>
  );
}

interface OtpVerifyScreenProps {
  phoneDigits: string;
  onBack: () => void;
  onVerified: () => void;
}

export function OtpVerifyScreen({
  phoneDigits,
  onBack,
  onVerified,
}: OtpVerifyScreenProps) {
  const [otp, setOtp] = useState<string[]>(['', '', '', '', '', '']);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(RESEND_SECONDS);
  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState<number>(0);
  const [resentNotice, setResentNotice] = useState<boolean>(false);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const verifyTimersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      verifyTimersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const code = otp.join('');
  const isComplete = code.length === 6 && otp.every((d) => d !== '');

  useEffect(() => {
    const id = window.setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 180);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (shakeKey === 0) return;
    setActiveIndex(0);
    inputRefs.current[0]?.focus();
  }, [shakeKey]);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [secondsLeft]);

  const focusBox = (index: number) => {
    const clamped = Math.max(0, Math.min(5, index));
    setActiveIndex(clamped);
    inputRefs.current[clamped]?.focus();
  };

  const handleDigitChange = (index: number, raw: string) => {
    const digitsOnly = raw.replace(/\D/g, '');
    if (error) setError(null);
    if (resentNotice) setResentNotice(false);

    if (!digitsOnly) {
      setOtp((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }

    // Handle multi-digit paste or SMS autofill into a single cell
    if (digitsOnly.length > 1) {
      const next = [...otp];
      for (let i = 0; i < digitsOnly.length && index + i < 6; i++) {
        next[index + i] = digitsOnly[i];
      }
      setOtp(next);
      const nextEmpty = next.findIndex((d) => d === '');
      focusBox(nextEmpty === -1 ? 5 : nextEmpty);
      return;
    }

    setOtp((prev) => {
      const next = [...prev];
      next[index] = digitsOnly;
      return next;
    });
    if (index < 5) {
      focusBox(index + 1);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (otp[index] === '' && index > 0) {
        e.preventDefault();
        setOtp((prev) => {
          const next = [...prev];
          next[index - 1] = '';
          return next;
        });
        focusBox(index - 1);
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      focusBox(index - 1);
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      focusBox(index + 1);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    if (error) setError(null);
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) next[i] = pasted[i];
    setOtp(next);
    focusBox(Math.min(5, pasted.length));
  };

  const handleResend = () => {
    if (secondsLeft > 0) return;
    setOtp(['', '', '', '', '', '']);
    setError(null);
    setSecondsLeft(RESEND_SECONDS);
    setResentNotice(true);
    focusBox(0);
  };

  const handleFillDemo = () => {
    setOtp(DEMO_OTP.split(''));
    setError(null);
    setResentNotice(false);
    focusBox(5);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isComplete || isVerifying || isSuccess) return;

    setIsVerifying(true);
    const t1 = window.setTimeout(() => {
      if (code === DEMO_OTP) {
        setIsVerifying(false);
        setIsSuccess(true);
        const t2 = window.setTimeout(() => {
          onVerified();
        }, 1250);
        verifyTimersRef.current.push(t2);
      } else {
        setIsVerifying(false);
        setError(`Incorrect code. Try demo OTP ${DEMO_OTP}.`);
        setOtp(['', '', '', '', '', '']);
        setShakeKey((k) => k + 1);
      }
    }, 280);
    verifyTimersRef.current.push(t1);
  };

  const formattedTime = `0:${secondsLeft.toString().padStart(2, '0')}`;

  return (
    <form
      onSubmit={handleSubmit}
      className="font-auth anim-screen-in relative flex h-full w-full flex-col bg-gradient-to-b from-[#fcfaf4] via-white to-white px-5 pb-6 pt-4 text-[#0f1c2d]"
      style={{
        paddingTop: 'max(1.125rem, env(safe-area-inset-top))',
        paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))',
      }}
      noValidate
    >
      {/* Unified sleek header matching Phone & Details screens */}
      <div className="flex items-center justify-between pb-5 pt-1">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to phone number"
          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#e7e1d4] bg-white/90 text-[#0f1c2d] shadow-[0_1px_2px_rgba(15,28,45,0.04)] backdrop-blur-sm transition-[transform,background-color,border-color] duration-150 hover:border-[#d6ccb8] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f1c2d] active:scale-[0.94]"
        >
          <ChevronLeft className="h-[17px] w-[17px] stroke-[2.2]" aria-hidden="true" />
        </button>

        <span className="text-[15.5px] tracking-[-0.025em] text-[#0f1c2d] select-none">
          <span className="font-medium">Fare</span>
          <span className="font-bold">Bolo</span>
        </span>

        {/* Step 2 of 3 sleek progress pill */}
        <div
          className="flex items-center gap-1"
          aria-label="Step 2 of 3"
          title="Step 2 of 3"
        >
          <span className="h-[3px] w-2 rounded-full bg-[#e2a83d]/45" />
          <span className="h-[3px] w-5 rounded-full bg-[#e2a83d]" />
          <span className="h-[3px] w-2 rounded-full bg-[#e7e1d4]" />
        </div>
      </div>

      {/* Headline & edit phone subcopy */}
      <h2 className="mt-2 text-[23px] font-medium leading-[1.18] tracking-[-0.025em] text-[#0f1c2d]">
        Verify OTP
      </h2>
      <p className="mt-2 text-[13px] leading-[1.48] text-[#5d6673]">
        <span className="whitespace-nowrap">
          Enter the code sent to{' '}
          <strong className="font-semibold text-[#0f1c2d] tabular-nums whitespace-nowrap">
            +91 {formatIndianPhone(phoneDigits)}
          </strong>
          .
        </span>
        <br />
        Wrong number?{' '}
        <button
          type="button"
          onClick={onBack}
          className="cursor-pointer font-semibold text-[#9e680a] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f1c2d]"
        >
          Edit
        </button>
      </p>

      {/* 6 individual OTP digit boxes in Vego wireframe geometry + FareBolo amber focus */}
      <div
        key={shakeKey}
        className={`mt-6 grid grid-cols-6 gap-2 ${error ? 'anim-otp-shake' : ''}`}
        role="group"
        aria-label="6-digit verification code"
      >
        {otp.map((digit, index) => {
          const isActive = activeIndex === index;
          return (
            <input
              key={index}
              ref={(el) => {
                inputRefs.current[index] = el;
              }}
              type="text"
              inputMode="numeric"
              autoComplete={index === 0 ? 'one-time-code' : 'off'}
              maxLength={6}
              value={digit}
              aria-label={`Digit ${index + 1} of 6`}
              aria-invalid={Boolean(error)}
              onFocus={() => setActiveIndex(index)}
              onChange={(e) => handleDigitChange(index, e.target.value)}
              onKeyDown={(e) => handleKeyDown(index, e)}
              onPaste={handlePaste}
              readOnly={isSuccess}
              style={isSuccess ? { animationDelay: `${index * 45}ms` } : undefined}
              className={`h-[48px] w-full min-w-0 rounded-[12px] text-center text-[18px] font-bold caret-[#e2a83d] transition-[border-color,box-shadow,background-color,color] duration-150 focus:outline-none tabular-nums ${
                isSuccess
                  ? 'anim-otp-box-pop border-[1.8px] border-[#1f9d55] bg-[#f1fbf5] text-[#15733e] shadow-[0_0_0_3px_rgba(31,157,85,0.12)]'
                  : error
                    ? 'border-[1.6px] border-[#c0392b] bg-[#fff8f7] text-[#0f1c2d] shadow-[0_0_0_3px_rgba(192,57,43,0.1)]'
                    : isActive
                      ? 'border-[1.8px] border-[#e2a83d] bg-white text-[#0f1c2d] shadow-[0_0_0_3px_#fdf3dc]'
                      : digit
                        ? 'border-[1.5px] border-[#0f1c2d]/25 bg-[#fffdf7] text-[#0f1c2d]'
                        : 'border-[1.5px] border-[#e6e0d4] bg-white text-[#0f1c2d]'
              }`}
            />
          );
        })}
      </div>

      {/* Inline error or resend feedback */}
      {error && (
        <p role="alert" className="mt-2.5 text-[12px] font-medium text-[#b83227]">
          {error}
        </p>
      )}
      {resentNotice && !error && (
        <p className="mt-2.5 text-[12px] font-medium text-[#9e680a]">
          A new 6-digit code was sent.
        </p>
      )}

      {/* Resend timer row */}
      <div className="mt-4 flex items-center justify-between gap-2 text-[12.5px]">
        <div className="flex items-center gap-1.5 text-[#5d6673]">
          <Clock className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />
          {secondsLeft > 0 ? (
            <span>
              Resend code in{' '}
              <strong className="font-mono text-[12px] font-semibold text-[#0f1c2d] tabular-nums">
                {formattedTime}
              </strong>
            </span>
          ) : (
            <button
              type="button"
              onClick={handleResend}
              className="cursor-pointer font-semibold text-[#9e680a] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f1c2d]"
            >
              Resend code
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleFillDemo}
          className="cursor-pointer text-[12px] font-semibold text-[#5d6673] underline decoration-[#e6e0d4] underline-offset-2 hover:text-[#0f1c2d] hover:decoration-[#e2a83d] whitespace-nowrap shrink-0"
        >
          Fill demo
        </button>
      </div>

      <p className="mt-2 text-[11.5px] text-[#5d6673]/80">
        Prototype demo OTP:{' '}
        <span className="font-mono font-semibold text-[#0f1c2d] tabular-nums">
          {DEMO_OTP}
        </span>
      </p>

      <div className="flex-1" aria-hidden="true" />

      {/* Bottom thumb-zone CTA */}
      <button
        type="submit"
        disabled={!isComplete || isVerifying || isSuccess}
        className={`mt-5 inline-flex h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] px-5 text-[14.5px] font-semibold tracking-[-0.01em] transition-[transform,background-color,box-shadow,color] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e2a83d] active:scale-[0.985] disabled:cursor-not-allowed whitespace-nowrap shrink-0 ${
          isSuccess
            ? 'bg-[#1f9d55] text-white shadow-[0_10px_24px_-10px_rgba(31,157,85,0.55)]'
            : 'bg-[#0f1c2d] text-[#fcfaf4] shadow-[0_10px_24px_-10px_rgba(15,28,45,0.48)] hover:bg-[#192b43] disabled:bg-[#f0ede6] disabled:text-[#989ea8] disabled:shadow-none'
        }`}
      >
        {isSuccess ? 'Verified!' : isVerifying ? 'Verifying…' : 'Verify & continue'}
      </button>

      {/* Smooth OTP Verified animation overlay before advancing to Basic Details */}
      {isSuccess && (
        <div
          role="status"
          aria-live="polite"
          className="anim-reduced-fade absolute inset-0 z-30 flex flex-col items-center justify-center bg-white/92 px-6 text-center backdrop-blur-[6px]"
        >
          <div className="relative flex items-center justify-center">
            <span
              aria-hidden="true"
              className="anim-check-ring absolute h-[76px] w-[76px] rounded-full bg-[#1f9d55]/25"
            />
            <div className="anim-check-circle relative flex h-[72px] w-[72px] items-center justify-center rounded-full bg-[#1f9d55] shadow-[0_16px_34px_-12px_rgba(31,157,85,0.55)]">
              <svg
                viewBox="0 0 28 28"
                className="h-9 w-9 text-white"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M6.5 14.5L11.5 19.5L21.5 8.5"
                  stroke="currentColor"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="anim-check-stroke"
                />
              </svg>
            </div>
          </div>

          <h3 className="mt-5 text-[21px] font-semibold tracking-[-0.025em] text-[#0f1c2d]">
            OTP Verified
          </h3>
          <p className="mt-1 text-[13px] font-normal text-[#5d6673]">
            Taking you to your details…
          </p>
        </div>
      )}
    </form>
  );
}

interface VerifiedHandoffScreenProps {
  phoneDigits: string;
  onRestart: () => void;
  onBackToPhone: () => void;
}

export function VerifiedHandoffScreen({
  phoneDigits,
  onRestart,
  onBackToPhone,
}: VerifiedHandoffScreenProps) {
  return (
    <div
      className="anim-screen-in flex h-full w-full flex-col items-center justify-between bg-transparent px-6 pb-8 pt-12 text-center text-[#0f1c2d]"
      style={{
        paddingTop: 'max(3rem, env(safe-area-inset-top))',
        paddingBottom: 'max(2rem, env(safe-area-inset-bottom))',
      }}
    >
      <div className="flex-1" aria-hidden="true" />

      <div className="flex flex-col items-center">
        <div className="relative flex flex-col items-center">
          <img
            src={AUTO_SRC}
            alt="FareBolo auto-rickshaw"
            referrerPolicy="no-referrer"
            className="h-auto w-[112px] select-none object-contain"
            draggable={false}
          />
          <div
            aria-hidden="true"
            className="-mt-1.5 h-3 w-[86px] rounded-full bg-[#0f1c2d] opacity-20 blur-[5px]"
          />
        </div>

        <div className="mt-6 flex items-center gap-2 text-[14px] font-bold text-[#0f1c2d]">
          <ShieldCheck className="h-[19px] w-[19px]" aria-hidden="true" />
          <span>Phone verified</span>
        </div>

        <h2 className="font-display mt-2 text-[26px] font-extrabold leading-[1.1] tracking-[-0.03em] text-[#0f1c2d]">
          You&apos;re in!
        </h2>
        <p className="mt-2 text-[14px] font-medium text-[#0f1c2d]/78 tabular-nums">
          +91 {formatIndianPhone(phoneDigits)}
        </p>
        <p className="mt-1 text-[13px] text-[#0f1c2d]/68">
          Next screen: Permissions (Location + Notifications)
        </p>
      </div>

      <div className="flex-1" aria-hidden="true" />

      <div className="flex w-full max-w-[260px] flex-col gap-2.5">
        <button
          type="button"
          onClick={onRestart}
          className="inline-flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-[15px] bg-[#0f1c2d] px-6 text-[15px] font-semibold text-[#f4f8fc] shadow-[0_12px_28px_-10px_rgba(15,28,45,0.45)] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-[#1b2c43] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f1c2d] active:scale-[0.98] whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Replay from Splash
        </button>
        <button
          type="button"
          onClick={onBackToPhone}
          className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-[13px] text-[14px] font-semibold text-[#0f1c2d]/82 transition-colors hover:bg-[#0f1c2d]/[0.08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f1c2d] whitespace-nowrap shrink-0"
        >
          Test another number
        </button>
      </div>
    </div>
  );
}
