import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { ArrowLeft, ArrowRight, Eye, EyeOff } from 'lucide-react'
import { useAuthContext } from '@/features/auth/hooks/use-auth-context'

type RegistrationMethod = 'manual' | 'google' | 'facebook'

type RegisterPanelProps = {
  active: boolean
  onShowLogin: () => void
  onReturnHome: () => void
}

function RegisterPanel({
  active,
  onShowLogin,
  onReturnHome,
}: RegisterPanelProps) {
  const { context, error: contextError } = useAuthContext(active)
  const [step, setStep] = useState(1)
  const [method, setMethod] = useState<RegistrationMethod>('manual')
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [confirmPasswordVisible, setConfirmPasswordVisible] = useState(false)
  const [capsLockOn, setCapsLockOn] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const accountStepRef = useRef<HTMLDivElement>(null)
  const studentStepRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (active) {
      formRef.current
        ?.querySelector<HTMLInputElement>('input[name="name"]')
        ?.focus({ preventScroll: true })
    }
  }, [active])

  const validateStep = (stepElement: HTMLDivElement | null) => {
    if (!stepElement) return true

    const password =
      stepElement.querySelector<HTMLInputElement>('input[name="password"]')
    const confirmPassword = stepElement.querySelector<HTMLInputElement>(
      'input[name="confirmPassword"]',
    )
    if (password && confirmPassword) {
      confirmPassword.setCustomValidity(
        password.value === confirmPassword.value
          ? ''
          : 'Passwords do not match.',
      )
    }

    const invalid = stepElement.querySelector<
      HTMLInputElement | HTMLSelectElement
    >('input:invalid, select:invalid')
    if (!invalid) return true
    invalid.reportValidity()
    return false
  }

  const continueRegistration = () => {
    if (validateStep(accountStepRef.current)) setStep(2)
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (step === 1) {
      continueRegistration()
      return
    }

    const accountFields =
      accountStepRef.current?.querySelectorAll<
        HTMLInputElement | HTMLSelectElement
      >('input, select')
    accountFields?.forEach((field) => {
      const manualField = ['email', 'password', 'confirmPassword'].includes(
        field.name,
      )
      field.disabled = method !== 'manual' && manualField
    })

    if (!validateStep(accountStepRef.current)) {
      setStep(1)
      return
    }
    if (!validateStep(studentStepRef.current)) return

    if (formRef.current) {
      formRef.current.action =
        method === 'google'
          ? '/auth/google/register'
          : method === 'facebook'
            ? '/auth/facebook/register'
            : '/register'
      formRef.current.submit()
    }
  }

  const onPasswordKeyEvent = (event: KeyboardEvent<HTMLInputElement>) => {
    setCapsLockOn(event.getModifierState('CapsLock'))
  }

  const authHint =
    method === 'google'
      ? 'Use a verified Google account. Google will confirm your email.'
      : method === 'facebook'
        ? 'Use a Facebook account with an email address. Facebook will confirm it.'
        : 'We will send a 6-digit verification code to your email.'

  const submitLabel =
    method === 'google'
      ? 'Continue with Google'
      : method === 'facebook'
        ? 'Continue with Facebook'
        : 'Create Account'

  return (
    <section
      aria-labelledby="publicRegisterTitle"
      className="auth-panel auth-panel-register mx-auto w-full max-w-2xl rounded-3xl border border-emerald-200/20 bg-[#04140f]/95 p-5 text-slate-100 shadow-[0_24px_80px_rgba(0,0,0,0.55)] backdrop-blur-xl sm:p-8"
    >
          <header className="mb-6">
            <p className="m-0 text-xs font-bold uppercase tracking-[0.18em] text-emerald-300">
              <a
                aria-label="Mindoro State University home"
                className="inline-flex items-center gap-2"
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
                <img
                  alt="Mindoro State University"
                  className="size-9 rounded-full object-cover"
                  src="/images/minsu-logo.png.jpg"
                />
                <span>College of Computer Studies</span>
              </a>
            </p>
            <h1
              className="mb-0 mt-5 font-[Outfit] text-3xl font-bold text-white"
              id="publicRegisterTitle"
            >
              Create Your Account
            </h1>
            <p className="mb-0 mt-2 text-sm leading-6 text-slate-300/80">
              Create your student account to continue to ComLab.
            </p>
            {context?.isEquipmentRegistration && (
              <p
                className="mb-0 mt-4 rounded-xl border border-emerald-300/25 bg-emerald-900/35 p-3 text-sm leading-6 text-emerald-100"
                role="status"
              >
                You scanned an equipment QR code. Register as a Student, verify
                your email, and continue to the scanned item&apos;s borrow
                request.
              </p>
            )}
          </header>

          {context?.errorMessages.map((message, index) => (
            <p
              className="mb-4 rounded-xl border border-red-300/25 bg-red-950/40 p-3 text-sm text-red-100"
              key={`${message}-${index}`}
              role="alert"
            >
              {message}
            </p>
          ))}
          {context?.successMessages.map((message, index) => (
            <p
              className="mb-4 rounded-xl border border-emerald-300/25 bg-emerald-900/35 p-3 text-sm text-emerald-100"
              key={`${message}-${index}`}
              role="status"
            >
              {message}
            </p>
          ))}
          {contextError && (
            <p
              className="mb-4 rounded-xl border border-red-300/25 bg-red-950/40 p-3 text-sm text-red-100"
              role="alert"
            >
              {contextError}
            </p>
          )}

          <div
            aria-label="Registration progress"
            className="mb-6 grid grid-cols-2 gap-3"
          >
            {[['1', 'Account'], ['2', 'Student']].map(([number, label]) => {
              const stepNumber = Number(number)
              const active = step === stepNumber
              const complete = step > stepNumber
              return (
                <div
                  aria-current={active ? 'step' : undefined}
                  className={`flex items-center gap-2 border-b-2 pb-2 text-sm font-semibold ${
                    active || complete
                      ? 'border-emerald-400 text-emerald-200'
                      : 'border-white/10 text-slate-400'
                  }`}
                  key={number}
                >
                  <span className="grid size-7 place-items-center rounded-full bg-white/10 text-xs">
                    {number}
                  </span>
                  {label}
                </div>
              )
            })}
          </div>

          <form
            action="/register"
            autoComplete="on"
            className="grid gap-5"
            id="publicRegisterForm"
            method="post"
            noValidate
            onSubmit={handleSubmit}
            ref={formRef}
          >
            <div
              aria-label="Account details"
              hidden={step !== 1}
              ref={accountStepRef}
            >
              <label className="grid gap-2 text-sm font-medium text-slate-200">
                Full Name
                <input
                  autoComplete="name"
                  className="h-11 rounded-xl border border-emerald-200/20 bg-black/25 px-3 text-sm text-white outline-none placeholder:text-slate-400 focus:border-emerald-300/70 focus:ring-2 focus:ring-emerald-300/20"
                  disabled={step !== 1}
                  maxLength={120}
                  name="name"
                  placeholder="Full name"
                  required
                />
              </label>

              <fieldset className="mt-5">
                <legend className="mb-2 text-sm font-semibold text-slate-200">
                  Sign-up method
                </legend>
                <div
                  aria-label="Choose a sign-up method"
                  className="grid grid-cols-2 gap-2 sm:grid-cols-3"
                  role="group"
                >
                  <button
                    aria-pressed={method === 'google'}
                    className="h-10 rounded-xl border border-white/15 bg-white/[0.04] text-sm text-white transition aria-pressed:border-emerald-300/70 aria-pressed:bg-emerald-500/10 disabled:cursor-not-allowed disabled:opacity-45"
                    disabled={!context?.googleAuthAvailable}
                    onClick={() => setMethod('google')}
                    title={
                      context?.googleAuthAvailable
                        ? undefined
                        : 'Google OAuth is not configured'
                    }
                    type="button"
                  >
                    Google
                  </button>
                  {context?.facebookAuthAvailable && (
                    <button
                      aria-pressed={method === 'facebook'}
                      className="h-10 rounded-xl border border-white/15 bg-white/[0.04] text-sm text-white transition aria-pressed:border-emerald-300/70 aria-pressed:bg-emerald-500/10"
                      onClick={() => setMethod('facebook')}
                      type="button"
                    >
                      Facebook
                    </button>
                  )}
                  <button
                    aria-pressed={method === 'manual'}
                    className="h-10 rounded-xl border border-white/15 bg-white/[0.04] text-sm text-white transition aria-pressed:border-emerald-300/70 aria-pressed:bg-emerald-500/10"
                    onClick={() => setMethod('manual')}
                    type="button"
                  >
                    Manual Email
                  </button>
                </div>
                <p
                  aria-live="polite"
                  className="mb-0 mt-2 text-xs leading-5 text-emerald-100/70"
                  id="registerAuthHint"
                >
                  {authHint}
                </p>
              </fieldset>

              <div className="mt-5 grid gap-4">
                <label className="grid gap-2 text-sm font-medium text-slate-200">
                  Email address
                  <input
                    autoComplete="email"
                    className="h-11 rounded-xl border border-emerald-200/20 bg-black/25 px-3 text-sm text-white outline-none placeholder:text-slate-400 focus:border-emerald-300/70 focus:ring-2 focus:ring-emerald-300/20"
                    disabled={step !== 1 || method !== 'manual'}
                    name="email"
                    placeholder="name@example.com"
                    required={method === 'manual'}
                    type="email"
                  />
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="grid gap-2 text-sm font-medium text-slate-200">
                    Password
                    <span className="relative block">
                      <input
                        autoComplete="new-password"
                        className="h-11 w-full rounded-xl border border-emerald-200/20 bg-black/25 px-3 pr-11 text-sm text-white outline-none placeholder:text-slate-400 focus:border-emerald-300/70 focus:ring-2 focus:ring-emerald-300/20"
                        disabled={step !== 1 || method !== 'manual'}
                        minLength={8}
                        name="password"
                        onBlur={() => setCapsLockOn(false)}
                        onKeyDown={onPasswordKeyEvent}
                        onKeyUp={onPasswordKeyEvent}
                        placeholder="At least 8 characters"
                        required={method === 'manual'}
                        type={passwordVisible ? 'text' : 'password'}
                      />
                      <button
                        aria-label={passwordVisible ? 'Hide password' : 'Show password'}
                        aria-pressed={passwordVisible}
                        className="absolute inset-y-0 right-1 grid w-9 place-items-center rounded-lg text-slate-300 hover:bg-white/5 hover:text-white"
                        onClick={() =>
                          setPasswordVisible((visible) => !visible)
                        }
                        type="button"
                      >
                        {passwordVisible ? (
                          <EyeOff aria-hidden="true" className="size-4" />
                        ) : (
                          <Eye aria-hidden="true" className="size-4" />
                        )}
                      </button>
                    </span>
                  </label>
                  <label className="grid gap-2 text-sm font-medium text-slate-200">
                    Confirm Password
                    <span className="relative block">
                      <input
                        autoComplete="new-password"
                        className="h-11 w-full rounded-xl border border-emerald-200/20 bg-black/25 px-3 pr-11 text-sm text-white outline-none placeholder:text-slate-400 focus:border-emerald-300/70 focus:ring-2 focus:ring-emerald-300/20"
                        disabled={step !== 1 || method !== 'manual'}
                        minLength={8}
                        name="confirmPassword"
                        onBlur={() => setCapsLockOn(false)}
                        onKeyDown={onPasswordKeyEvent}
                        onKeyUp={onPasswordKeyEvent}
                        placeholder="Re-enter your password"
                        required={method === 'manual'}
                        type={confirmPasswordVisible ? 'text' : 'password'}
                      />
                      <button
                        aria-label={
                          confirmPasswordVisible
                            ? 'Hide password'
                            : 'Show password'
                        }
                        aria-pressed={confirmPasswordVisible}
                        className="absolute inset-y-0 right-1 grid w-9 place-items-center rounded-lg text-slate-300 hover:bg-white/5 hover:text-white"
                        onClick={() =>
                          setConfirmPasswordVisible((visible) => !visible)
                        }
                        type="button"
                      >
                        {confirmPasswordVisible ? (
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
                </div>
              </div>

              <button
                className="mt-6 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 font-semibold text-white transition hover:bg-emerald-500"
                onClick={continueRegistration}
                type="button"
              >
                Continue <ArrowRight aria-hidden="true" className="size-4" />
              </button>
            </div>

            <div
              aria-label="Student information"
              hidden={step !== 2}
              ref={studentStepRef}
            >
              <h2 className="mb-1 mt-0 text-lg font-semibold text-white">
                Student information
              </h2>
              <p className="mb-5 mt-0 text-sm leading-6 text-slate-300/75">
                You can choose or update your campus later from your profile.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-2 text-sm font-medium text-slate-200">
                  Student ID
                  <input
                    autoComplete="off"
                    className="h-11 rounded-xl border border-emerald-200/20 bg-black/25 px-3 text-sm text-white outline-none placeholder:text-slate-400 focus:border-emerald-300/70 focus:ring-2 focus:ring-emerald-300/20"
                    disabled={step !== 2}
                    name="student_number"
                    placeholder="e.g. 2023-0001"
                    required
                  />
                </label>
                <label className="grid gap-2 text-sm font-medium text-slate-200">
                  Program
                  <select
                    className="h-11 rounded-xl border border-emerald-200/20 bg-[#071a13] px-3 text-sm text-white outline-none focus:border-emerald-300/70 focus:ring-2 focus:ring-emerald-300/20"
                    defaultValue=""
                    disabled={step !== 2}
                    name="program"
                    required
                  >
                    <option disabled value="">
                      Choose your program
                    </option>
                    <option value="BSIT">
                      BSIT — Bachelor of Science in Information Technology
                    </option>
                    <option value="BSCPE">
                      BSCPE — Bachelor of Science in Computer Engineering
                    </option>
                  </select>
                </label>
                <label className="grid gap-2 text-sm font-medium text-slate-200">
                  Year
                  <select
                    className="h-11 rounded-xl border border-emerald-200/20 bg-[#071a13] px-3 text-sm text-white outline-none focus:border-emerald-300/70 focus:ring-2 focus:ring-emerald-300/20"
                    defaultValue=""
                    disabled={step !== 2}
                    name="year"
                    required
                  >
                    <option disabled value="">
                      Choose your year level
                    </option>
                    <option>1st Year</option>
                    <option>2nd Year</option>
                    <option>3rd Year</option>
                    <option>4th Year</option>
                  </select>
                </label>
                <label className="grid gap-2 text-sm font-medium text-slate-200">
                  Section
                  <select
                    className="h-11 rounded-xl border border-emerald-200/20 bg-[#071a13] px-3 text-sm text-white outline-none focus:border-emerald-300/70 focus:ring-2 focus:ring-emerald-300/20"
                    defaultValue=""
                    disabled={step !== 2}
                    name="section"
                    required
                  >
                    <option disabled value="">
                      Choose your section
                    </option>
                    <option>F1</option>
                    <option>F2</option>
                    <option>F3</option>
                  </select>
                </label>
              </div>

              {context?.isEquipmentRegistration && (
                <label className="mt-5 flex items-center gap-2 text-sm text-slate-300">
                  <input
                    className="size-4 accent-emerald-400"
                    disabled={step !== 2}
                    name="rememberMe"
                    type="checkbox"
                    value="on"
                  />
                  Remember me on this device for 30 days
                </label>
              )}

              <div className="mt-6 flex gap-3">
                <button
                  className="flex h-11 items-center gap-2 rounded-xl border border-white/15 px-4 text-sm font-semibold text-slate-200 transition hover:bg-white/5"
                  onClick={() => setStep(1)}
                  type="button"
                >
                  <ArrowLeft aria-hidden="true" className="size-4" />
                  Back
                </button>
                <button
                  aria-label={
                    method === 'manual' ? 'Create account' : submitLabel
                  }
                  className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-500"
                  type="submit"
                >
                  {submitLabel}
                </button>
              </div>
            </div>
          </form>

          <footer className="mt-6 grid gap-3 text-center text-sm text-slate-300">
            <p className="m-0">
              Already have an account?{' '}
              <a
                className="font-semibold text-emerald-300 hover:text-emerald-200"
                href="/login"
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
                  onShowLogin()
                }}
              >
                Log in
              </a>
              {context?.isEquipmentRegistration &&
                ' to continue with the scanned equipment.'}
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

export default RegisterPanel
