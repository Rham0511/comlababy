import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { ArrowRight, Eye, EyeOff } from 'lucide-react'
import { useAuthContext } from '@/features/auth/hooks/use-auth-context'

type LoginPanelProps = {
  active: boolean
  onShowRegister: () => void
  onReturnHome: () => void
}

function LoginPanel({
  active,
  onShowRegister,
  onReturnHome,
}: LoginPanelProps) {
  const { context, error: contextError } = useAuthContext(active)
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [capsLockOn, setCapsLockOn] = useState(false)
  const emailInputRef = useRef<HTMLInputElement>(null)
  const notice = new URLSearchParams(window.location.search).get('notice')
  const pcStationNotice = notice === 'pc-station-occupied'
    ? 'PC station currently in use. Please choose another PC station.'
    : notice === 'pc-station-unavailable'
      ? "We couldn't verify this PC station. You can sign in without one or scan a valid station QR code."
      : ''

  useEffect(() => {
    if (active) emailInputRef.current?.focus({ preventScroll: true })
  }, [active])

  const onPasswordKeyEvent = (event: KeyboardEvent<HTMLInputElement>) => {
    setCapsLockOn(event.getModifierState('CapsLock'))
  }

  return (
    <section
      aria-labelledby="publicLoginTitle"
      className="auth-panel auth-panel-login mx-auto w-full max-w-md rounded-3xl border border-emerald-200/20 bg-[#04140f]/90 p-6 text-slate-100 shadow-[0_24px_80px_rgba(0,0,0,0.55)] backdrop-blur-xl sm:p-8"
    >
            <header>
              <p className="m-0 text-xs font-bold uppercase tracking-[0.18em] text-emerald-300">
                Welcome back
              </p>
              <h2
                className="mb-0 mt-2 font-[Outfit] text-3xl font-bold text-white"
                id="publicLoginTitle"
              >
                Sign in to ComLab
              </h2>
              <p className="mb-0 mt-2 text-sm leading-6 text-slate-300/80">
                Access your laboratory dashboard and services.
              </p>
            </header>

            {context?.isEquipmentLogin && (
              <p
                className="mt-5 rounded-xl border border-emerald-300/25 bg-emerald-900/35 p-3 text-sm text-emerald-100"
                role="status"
              >
                You scanned an equipment QR. Sign in to continue to that item&apos;s
                borrow request.
              </p>
            )}
            {pcStationNotice && (
              <p
                className="mt-5 rounded-xl border border-amber-300/25 bg-amber-950/40 p-3 text-sm text-amber-100"
                role="alert"
              >
                {pcStationNotice}
              </p>
            )}
            {context?.errorMessages.map((message, index) => (
              <p
                className="mt-5 rounded-xl border border-red-300/25 bg-red-950/40 p-3 text-sm text-red-100"
                key={`${message}-${index}`}
                role="alert"
              >
                {message}
              </p>
            ))}
            {context?.successMessages.map((message, index) => (
              <p
                className="mt-5 rounded-xl border border-emerald-300/25 bg-emerald-900/35 p-3 text-sm text-emerald-100"
                key={`${message}-${index}`}
                role="status"
              >
                {message}
              </p>
            ))}
            {contextError && (
              <p
                className="mt-5 rounded-xl border border-red-300/25 bg-red-950/40 p-3 text-sm text-red-100"
                role="alert"
              >
                {contextError}
              </p>
            )}

            <form
              action="/login"
              autoComplete="on"
              className="mt-6 grid gap-4"
              method="post"
            >
              <input
                name="pending_station"
                type="hidden"
                value={context?.pendingPcStationToken ?? ''}
              />
              <label className="grid gap-2 text-sm font-medium text-slate-200">
                Email address
                <input
                  autoComplete="email"
                  className="h-12 rounded-xl border border-emerald-200/20 bg-black/25 px-4 text-sm text-white outline-none placeholder:text-slate-400 focus:border-emerald-300/70 focus:ring-2 focus:ring-emerald-300/20"
                  name="email"
                  placeholder="you@example.com"
                  ref={emailInputRef}
                  required
                  type="email"
                />
              </label>
              <label className="grid gap-2 text-sm font-medium text-slate-200">
                Password
                <span className="relative block">
                  <input
                    autoComplete="current-password"
                    className="h-12 w-full rounded-xl border border-emerald-200/20 bg-black/25 px-4 pr-12 text-sm text-white outline-none placeholder:text-slate-400 focus:border-emerald-300/70 focus:ring-2 focus:ring-emerald-300/20"
                    name="password"
                    onKeyDown={onPasswordKeyEvent}
                    onKeyUp={onPasswordKeyEvent}
                    placeholder="Enter your password"
                    required
                    type={passwordVisible ? 'text' : 'password'}
                  />
                  <button
                    aria-label={passwordVisible ? 'Hide password' : 'Show password'}
                    aria-pressed={passwordVisible}
                    className="absolute inset-y-0 right-1 grid w-10 place-items-center rounded-lg text-slate-300 hover:bg-white/5 hover:text-white"
                    onClick={() => setPasswordVisible((visible) => !visible)}
                    type="button"
                  >
                    {passwordVisible ? (
                      <EyeOff aria-hidden="true" className="size-4" />
                    ) : (
                      <Eye aria-hidden="true" className="size-4" />
                    )}
                  </button>
                </span>
                {capsLockOn && (
                  <span
                    className="text-xs font-normal text-amber-200"
                    role="status"
                  >
                    Caps Lock is on.
                  </span>
                )}
              </label>
              <div className="flex items-center justify-between gap-3 text-sm">
                <label className="inline-flex items-center gap-2 text-slate-300">
                  <input
                    className="size-4 accent-emerald-400"
                    name="rememberMe"
                    type="checkbox"
                    value="on"
                  />
                  Remember me
                </label>
                <a
                  className="font-medium text-emerald-300 hover:text-emerald-200"
                  href="/forgot-password"
                >
                  Forgot password?
                </a>
              </div>
              <button
                className="mt-1 flex h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-700 font-semibold text-white transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-200"
                type="submit"
              >
                Sign in <ArrowRight aria-hidden="true" className="size-4" />
              </button>
            </form>

            <div
              aria-hidden="true"
              className="my-5 flex items-center gap-3 text-xs text-slate-400 before:h-px before:flex-1 before:bg-white/10 after:h-px after:flex-1 after:bg-white/10"
            >
              <span>or</span>
            </div>
            <div className="grid gap-2">
              {context?.googleAuthAvailable ? (
                <a
                  className="flex h-11 items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] text-sm font-medium text-white transition hover:bg-white/[0.08]"
                  href="/auth/google?intent=login"
                >
                  Continue with Google
                </a>
              ) : (
                <button
                  className="h-11 rounded-xl border border-white/10 bg-white/[0.025] text-sm text-slate-400 disabled:cursor-not-allowed"
                  disabled
                  type="button"
                >
                  Google sign-in unavailable
                </button>
              )}
              {context?.facebookAuthAvailable && (
                <a
                  className="flex h-11 items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] text-sm font-medium text-white transition hover:bg-white/[0.08]"
                  href="/auth/facebook"
                >
                  Continue with Facebook
                </a>
              )}
            </div>

            <footer className="mt-6 grid gap-3 text-center text-sm text-slate-300">
              <p className="m-0">
                Don&apos;t have an account?{' '}
                <a
                  className="font-semibold text-emerald-300 hover:text-emerald-200"
                  href="/register"
                  onClick={(event) => {
                    if (
                      event.button !== 0 ||
                      event.metaKey ||
                      event.ctrlKey ||
                      event.shiftKey ||
                      event.altKey
                    ) {
                      return
                    }
                    event.preventDefault()
                    onShowRegister()
                  }}
                >
                  Sign up
                </a>
              </p>
              <a
                className="font-medium text-slate-300 transition hover:text-white"
                href="/"
                onClick={(event) => {
                  if (
                    event.button !== 0 ||
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey
                  ) {
                    return
                  }
                  event.preventDefault()
                  onReturnHome()
                }}
              >
                ← Back to Home
              </a>
            </footer>
    </section>
  )
}

export default LoginPanel
