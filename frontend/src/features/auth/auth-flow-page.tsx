import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, CircleCheck, CircleX, Eye, EyeOff, KeyRound, MailCheck, ShieldCheck } from 'lucide-react'
import { getAuthFlowPage } from './auth-flow-routes'

type VerificationResult = {
  success: boolean
  message: string
}

type AuthFlowContext = {
  maskedEmail: string | null
  otpPurpose: 'registration' | 'password_reset' | null
  resetSessionValid: boolean
  verificationResult: VerificationResult | null
  errorMessages: string[]
  successMessages: string[]
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function isAuthFlowContext(value: unknown): value is AuthFlowContext {
  if (typeof value !== 'object' || value === null) return false
  const context = value as Record<string, unknown>
  const validPurpose = context.otpPurpose === null
    || context.otpPurpose === 'registration'
    || context.otpPurpose === 'password_reset'
  const validResult = context.verificationResult === null
    || (typeof context.verificationResult === 'object'
      && context.verificationResult !== null
      && typeof (context.verificationResult as Record<string, unknown>).success === 'boolean'
      && typeof (context.verificationResult as Record<string, unknown>).message === 'string')
  return typeof context.maskedEmail === 'string' || context.maskedEmail === null
    ? validPurpose
      && typeof context.resetSessionValid === 'boolean'
      && validResult
      && isStringArray(context.errorMessages)
      && isStringArray(context.successMessages)
    : false
}

function AuthFlowShell({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <main className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-[#070f0a] px-4 py-8 text-slate-100">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-[500px] w-[700px] -translate-x-1/2 rounded-full bg-emerald-900/20 blur-[120px]" />
        <div className="absolute bottom-0 right-0 h-72 w-72 rounded-full bg-cyan-900/10 blur-[90px]" />
      </div>
      <section className="relative w-full max-w-md rounded-[28px] border border-emerald-400/20 bg-[rgba(10,24,18,0.92)] p-5 shadow-[0_24px_70px_rgba(0,0,0,0.5)] backdrop-blur-[18px] sm:p-8">
        <div className="mb-6 flex justify-center">
          <div className="flex size-16 items-center justify-center rounded-2xl border border-emerald-500/25 bg-emerald-500/15 text-emerald-300 shadow-[0_0_30px_rgba(34,197,94,0.15)]">
            {icon}
          </div>
        </div>
        {children}
      </section>
    </main>
  )
}

function AuthFlowMessages({ context }: { context: AuthFlowContext }) {
  return (
    <>
      {context.errorMessages.map((message, index) => (
        <p
          className="mt-4 rounded-xl border border-red-400/25 bg-red-500/10 px-4 py-3 text-sm text-red-200"
          key={`error-${index}-${message}`}
          role="alert"
        >
          {message}
        </p>
      ))}
      {context.successMessages.map((message, index) => (
        <p
          className="mt-4 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100"
          key={`success-${index}-${message}`}
          role="status"
        >
          {message}
        </p>
      ))}
    </>
  )
}

function AuthFlowLoading({ error }: { error: string }) {
  return (
    <div className="py-3 text-center" role={error ? 'alert' : 'status'}>
      <p className="text-sm text-slate-300">{error || 'Loading secure verification details…'}</p>
      <a className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-emerald-300 hover:text-emerald-200" href="/login">
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back to login
      </a>
    </div>
  )
}

function CheckEmailPage({ context }: { context: AuthFlowContext }) {
  return (
    <>
      <header className="text-center">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">Almost there</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-white">Check your email</h1>
        <p className="mt-3 text-sm leading-6 text-slate-300">
          We&apos;ve sent a verification link to the email address you provided. Click the link to verify your account. If you don&apos;t see the email, check your spam folder.
        </p>
      </header>
      <AuthFlowMessages context={context} />
      <div className="mt-6 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm leading-6 text-slate-300">
        If you didn&apos;t receive the email, you can request a new verification link from your account settings.
      </div>
      <a className="mt-6 flex h-12 items-center justify-center rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-sm font-semibold text-slate-950 transition hover:brightness-110" href="/login">
        Back to Login
      </a>
    </>
  )
}

function ForgotPasswordPage({ context }: { context: AuthFlowContext }) {
  return (
    <>
      <header className="mb-6 text-center">
        <h1 className="text-2xl font-bold tracking-tight text-white">Forgot your password?</h1>
        <p className="mt-2 text-sm leading-6 text-slate-400">
          Enter the email address linked to your account and we&apos;ll send you a 6-digit reset code.
        </p>
      </header>
      <AuthFlowMessages context={context} />
      <form action="/forgot-password" autoComplete="off" className="mt-5 grid gap-5" method="post">
        <label className="grid gap-2 text-sm font-semibold text-slate-100" htmlFor="email">
          Email address
          <input
            autoComplete="email"
            className="h-12 w-full rounded-[16px] border border-white/10 bg-white/[0.06] px-5 text-white outline-none transition placeholder:text-slate-500 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20"
            id="email"
            name="email"
            placeholder="Enter your registered email"
            required
            type="email"
          />
        </label>
        <button className="flex h-12 w-full items-center justify-center rounded-[16px] bg-gradient-to-r from-emerald-500 to-cyan-500 px-6 text-sm font-semibold text-slate-950 shadow-[0_12px_28px_rgba(34,197,94,0.25)] transition hover:-translate-y-0.5 hover:brightness-110" type="submit">
          Send Reset Code
        </button>
      </form>
      <a className="mt-6 flex items-center justify-center gap-2 text-sm font-semibold text-emerald-300 hover:text-emerald-200" href="/login">
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back to Login
      </a>
    </>
  )
}

function VerifyOtpPage({ context }: { context: AuthFlowContext }) {
  const [digits, setDigits] = useState(['', '', '', '', '', ''])
  const [seconds, setSeconds] = useState(600)
  const [submitting, setSubmitting] = useState(false)
  const inputRefs = useRef<Array<HTMLInputElement | null>>([])
  const formRef = useRef<HTMLFormElement>(null)
  const isPasswordReset = context.otpPurpose === 'password_reset'

  useEffect(() => {
    if (seconds <= 0) return
    const timer = window.setTimeout(() => setSeconds((value) => Math.max(0, value - 1)), 1000)
    return () => window.clearTimeout(timer)
  }, [seconds])

  useEffect(() => {
    if (digits.every(Boolean) && seconds > 0 && !submitting) {
      formRef.current?.requestSubmit()
    }
  }, [digits, seconds, submitting])

  const updateDigits = (rawValue: string, startIndex: number) => {
    const entered = rawValue.replace(/\D/g, '').slice(0, 6 - startIndex)
    if (!entered) {
      setDigits((current) => current.map((digit, index) => index === startIndex ? '' : digit))
      return
    }
    setDigits((current) => {
      const next = [...current]
      entered.split('').forEach((digit, offset) => { next[startIndex + offset] = digit })
      return next
    })
    const nextIndex = Math.min(startIndex + entered.length, 5)
    inputRefs.current[nextIndex]?.focus()
  }

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>, index: number) => {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (!pasted) return
    event.preventDefault()
    updateDigits(pasted, index === 0 ? 0 : 0)
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (seconds <= 0 || !digits.every(Boolean)) {
      event.preventDefault()
      return
    }
    setSubmitting(true)
  }

  const countdown = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

  if (!context.maskedEmail || !context.otpPurpose) {
    return (
      <>
        <header className="text-center">
          <h1 className="text-2xl font-bold text-white">Verification session unavailable</h1>
          <p className="mt-3 text-sm leading-6 text-slate-300">Start registration or password recovery again to request a new code.</p>
        </header>
        <AuthFlowMessages context={context} />
        <a className="mt-6 flex h-12 items-center justify-center rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-sm font-semibold text-slate-950" href="/register">
          Back to Register
        </a>
      </>
    )
  }

  return (
    <>
      <header className="text-center">
        <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.24em] text-emerald-400">
          {isPasswordReset ? 'Password reset' : 'Email verification'}
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          {isPasswordReset ? 'Enter your reset code' : 'Verify your email'}
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          {isPasswordReset ? 'We sent a reset code to ' : 'We sent a 6-digit code to '}
          <span className="font-semibold text-emerald-300">{context.maskedEmail}</span>
        </p>
      </header>
      <AuthFlowMessages context={context} />
      <form action="/verify-otp" autoComplete="off" className="mt-7" method="post" onSubmit={handleSubmit} ref={formRef}>
        <div aria-label="Enter the 6-digit verification code" className="flex justify-center gap-2 sm:gap-3" role="group">
          {digits.map((digit, index) => (
            <input
              aria-label={index === 0 ? '6-digit verification code' : `Digit ${index + 1}`}
              autoComplete={index === 0 ? 'one-time-code' : 'off'}
              className="h-12 w-10 rounded-xl border border-white/10 bg-white/[0.06] text-center text-xl font-bold text-white outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/30 sm:h-14 sm:w-11"
              inputMode="numeric"
              key={index}
              maxLength={index === 0 ? 6 : 1}
              name={`d${index + 1}`}
              onChange={(event) => updateDigits(event.target.value, index)}
              onKeyDown={(event) => {
                if (event.key === 'Backspace' && !digit && index > 0) inputRefs.current[index - 1]?.focus()
              }}
              onPaste={(event) => handlePaste(event, index)}
              pattern="[0-9]"
              ref={(element) => { inputRefs.current[index] = element }}
              required
              type="text"
              value={digit}
            />
          ))}
        </div>
        <p className={`mt-5 text-center text-xs ${seconds > 0 ? 'text-slate-400' : 'text-red-300'}`} role="timer">
          {seconds > 0 ? <>Code expires in <span className="font-semibold text-slate-200">{countdown}</span></> : 'Code expired. Please request a new one.'}
        </p>
        <button
          className="mt-6 flex h-12 w-full items-center justify-center rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-6 text-sm font-semibold text-slate-950 shadow-[0_12px_28px_rgba(34,197,94,0.2)] transition hover:-translate-y-0.5 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={submitting || seconds <= 0}
          id="submitBtn"
          type="submit"
        >
          {submitting ? 'Verifying code…' : 'Verify & Complete'}
        </button>
      </form>
      <p className="mt-5 text-center text-sm text-slate-400">
        Didn&apos;t receive the code?{' '}
        <a className="font-semibold text-emerald-300 hover:text-emerald-200" href="/resend-otp">Resend</a>
      </p>
    </>
  )
}

function ResetPasswordPage({ context }: { context: AuthFlowContext }) {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [confirmVisible, setConfirmVisible] = useState(false)
  const [formError, setFormError] = useState('')

  const score = Math.min(
    (password.length >= 8 ? 25 : 0)
      + (password.length >= 12 ? 10 : 0)
      + (/[A-Z]/.test(password) ? 20 : 0)
      + (/[0-9]/.test(password) ? 20 : 0)
      + (/[^A-Za-z0-9]/.test(password) ? 25 : 0),
    100,
  )
  const strength = score < 25
    ? { label: 'Weak', color: 'bg-red-500' }
    : score < 50
      ? { label: 'Fair', color: 'bg-orange-400' }
      : score < 75
        ? { label: 'Good', color: 'bg-yellow-400' }
        : { label: 'Strong', color: 'bg-emerald-400' }

  if (!context.resetSessionValid) {
    return (
      <>
        <header className="text-center">
          <h1 className="text-2xl font-bold tracking-tight text-white">Reset session unavailable</h1>
          <p className="mt-3 text-sm leading-6 text-slate-300">Request a new password reset code to continue.</p>
        </header>
        <AuthFlowMessages context={context} />
        <a className="mt-6 flex h-12 items-center justify-center rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-sm font-semibold text-slate-950" href="/forgot-password">
          Request another reset code
        </a>
      </>
    )
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (password !== confirmPassword) {
      event.preventDefault()
      setFormError('Passwords do not match.')
      return
    }
    if (password.length < 8) {
      event.preventDefault()
      setFormError('Password must be at least 8 characters.')
      return
    }
    setFormError('')
  }

  return (
    <>
      <header className="mb-6 text-center">
        <h1 className="text-2xl font-bold tracking-tight text-white">Set new password</h1>
        <p className="mt-2 text-sm text-slate-400">Choose a strong password for your account. It must be at least 8 characters.</p>
      </header>
      <AuthFlowMessages context={context} />
      {formError && <p className="mt-4 rounded-xl border border-red-400/25 bg-red-500/10 px-4 py-3 text-sm text-red-200" role="alert">{formError}</p>}
      <form action="/reset-password" autoComplete="off" className="mt-5 grid gap-5" method="post" onSubmit={handleSubmit}>
        <label className="grid gap-2 text-sm font-semibold text-slate-100" htmlFor="password">
          New password
          <span className="relative block">
            <input
              autoComplete="new-password"
              className="h-12 w-full rounded-[16px] border border-white/10 bg-white/[0.06] px-5 pr-12 text-white outline-none transition placeholder:text-slate-500 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20"
              id="password"
              minLength={8}
              name="password"
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter new password"
              required
              type={passwordVisible ? 'text' : 'password'}
              value={password}
            />
            <button aria-label={passwordVisible ? 'Hide password' : 'Show password'} aria-pressed={passwordVisible} className="absolute inset-y-0 right-2 grid w-10 place-items-center text-slate-400 hover:text-white" onClick={() => setPasswordVisible((visible) => !visible)} type="button">
              {passwordVisible ? <EyeOff aria-hidden="true" className="size-5" /> : <Eye aria-hidden="true" className="size-5" />}
            </button>
          </span>
        </label>
        <label className="grid gap-2 text-sm font-semibold text-slate-100" htmlFor="confirmPassword">
          Confirm new password
          <span className="relative block">
            <input
              autoComplete="new-password"
              className="h-12 w-full rounded-[16px] border border-white/10 bg-white/[0.06] px-5 pr-12 text-white outline-none transition placeholder:text-slate-500 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20"
              id="confirmPassword"
              minLength={8}
              name="confirmPassword"
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Repeat new password"
              required
              type={confirmVisible ? 'text' : 'password'}
              value={confirmPassword}
            />
            <button aria-label={confirmVisible ? 'Hide confirmation password' : 'Show confirmation password'} aria-pressed={confirmVisible} className="absolute inset-y-0 right-2 grid w-10 place-items-center text-slate-400 hover:text-white" onClick={() => setConfirmVisible((visible) => !visible)} type="button">
              {confirmVisible ? <EyeOff aria-hidden="true" className="size-5" /> : <Eye aria-hidden="true" className="size-5" />}
            </button>
          </span>
        </label>
        {password && (
          <div aria-live="polite" className="grid gap-1">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-700">
              <div className={`h-full rounded-full transition-all duration-300 ${strength.color}`} style={{ width: `${score}%` }} />
            </div>
            <p className="m-0 text-xs text-slate-400">Password strength: {strength.label}</p>
          </div>
        )}
        <button className="flex h-12 w-full items-center justify-center rounded-[16px] bg-gradient-to-r from-emerald-500 to-cyan-500 px-6 text-sm font-semibold text-slate-950 shadow-[0_12px_28px_rgba(34,197,94,0.25)] transition hover:-translate-y-0.5 hover:brightness-110" type="submit">
          Reset Password
        </button>
      </form>
      <a className="mt-6 flex items-center justify-center gap-2 text-sm font-semibold text-emerald-300 hover:text-emerald-200" href="/login">
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back to Login
      </a>
    </>
  )
}

function VerifyResultPage({ context }: { context: AuthFlowContext }) {
  const result = context.verificationResult
  const ResultIcon = result?.success ? CircleCheck : CircleX

  return (
    <>
      <header className="text-center">
        <h1 className="text-2xl font-bold tracking-tight text-white">Email verification</h1>
        {result ? (
          <p className={`mt-3 text-sm leading-6 ${result.success ? 'text-emerald-200' : 'text-red-200'}`} role={result.success ? 'status' : 'alert'}>
            {result.message}
          </p>
        ) : (
          <p className="mt-3 text-sm leading-6 text-slate-300" role="status">
            Verification status is unavailable. Please open a valid verification link.
          </p>
        )}
      </header>
      <AuthFlowMessages context={context} />
      <a className="mt-6 flex h-12 items-center justify-center rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-sm font-semibold text-slate-950" href={result?.success ? '/login' : '/register'}>
        {result?.success ? 'Proceed to Login' : 'Back to Register'}
      </a>
      <ResultIcon aria-hidden="true" className="sr-only" />
    </>
  )
}

export default function AuthFlowPage() {
  const page = getAuthFlowPage(window.location.pathname)
  const [context, setContext] = useState<AuthFlowContext | null>(null)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    if (!page) return
    let active = true
    const loadContext = async () => {
      try {
        const response = await fetch(`/api/auth/flow-context?page=${encodeURIComponent(page)}`, {
          cache: 'no-store',
          credentials: 'same-origin',
        })
        const result: unknown = await response.json().catch(() => null)
        if (!response.ok) {
          const message = typeof result === 'object' && result !== null && 'error' in result && typeof result.error === 'string'
            ? result.error
            : 'Unable to load secure verification details.'
          throw new Error(message)
        }
        if (!isAuthFlowContext(result)) throw new Error('Unable to load secure verification details.')
        if (active) setContext(result)
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : 'Unable to load secure verification details.')
      }
    }
    void loadContext()
    return () => { active = false }
  }, [page])

  const icon = page === 'reset-password'
    ? <KeyRound aria-hidden="true" className="size-8" />
    : page === 'forgot-password'
      ? <KeyRound aria-hidden="true" className="size-8" />
    : page === 'verify-otp'
      ? <ShieldCheck aria-hidden="true" className="size-8" />
      : page === 'verify-result' && context?.verificationResult?.success === false
        ? <CircleX aria-hidden="true" className="size-8" />
        : page === 'verify-result'
          ? <CircleCheck aria-hidden="true" className="size-8" />
          : <MailCheck aria-hidden="true" className="size-8" />

  return (
    <AuthFlowShell icon={icon}>
      {!context ? <AuthFlowLoading error={loadError} /> : page === 'check-your-email'
        ? <CheckEmailPage context={context} />
        : page === 'forgot-password'
          ? <ForgotPasswordPage context={context} />
        : page === 'verify-otp'
          ? <VerifyOtpPage context={context} />
          : page === 'reset-password'
            ? <ResetPasswordPage context={context} />
            : page === 'verify-result'
              ? <VerifyResultPage context={context} />
              : <AuthFlowLoading error="This authentication page is unavailable." />}
    </AuthFlowShell>
  )
}
