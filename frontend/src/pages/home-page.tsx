import { useState, type MouseEvent } from 'react'
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Building2,
  Clock3,
  Computer,
  MapPin,
  Menu,
  Monitor,
  QrCode,
  RotateCw,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import LoginPanel from '@/features/auth/components/login-panel'
import RegisterPanel from '@/features/auth/components/register-panel'
import PublicReportChat from '@/features/public-report-chat/components/public-report-chat'

export type LandingView = 'home' | 'login' | 'register'

type HomePageProps = {
  view: LandingView
  onViewChange: (view: LandingView, hash?: string) => void
}

const navigation = [
  { href: '/#home', label: 'Home' },
  { href: '/#features', label: 'Features' },
  { href: '/#about', label: 'About' },
  { href: '/#contact', label: 'Contact' },
]

const features = [
  {
    icon: Monitor,
    title: 'PC Logs',
    description: 'Review sign-in and sign-out activity at your PC workstation.',
  },
  {
    icon: Computer,
    title: 'Equipment & maintenance',
    description: 'Keep equipment records, condition reports, and maintenance activity organized.',
  },
  {
    icon: RotateCw,
    title: 'Borrow & return',
    description: 'Submit equipment requests and follow their status through the borrowing process.',
  },
  {
    icon: QrCode,
    title: 'Quick QR workflows',
    description: 'Scan supported equipment and PC station codes to open the related workflow.',
  },
]

const contactItems = [
  {
    icon: MapPin,
    title: 'Campus',
    description: 'Bongabong Campus, Labasan, Bongabong, Oriental Mindoro',
  },
  {
    icon: Clock3,
    title: 'Office hours',
    description: 'Monday–Friday, 7:00 AM–6:00 PM',
  },
  {
    icon: Building2,
    title: 'Computer laboratories',
    description: 'Laboratories 1, 2, and 3',
  },
]

function HomePage({ view, onViewChange }: HomePageProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const sessionExpired =
    new URLSearchParams(window.location.search).get('sessionExpired') === 'pc-station'

  const closeMenu = () => setMenuOpen(false)

  const navigateInternal = (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return
    }

    const url = new URL(event.currentTarget.href)
    if (url.origin !== window.location.origin || url.search) return

    let nextView: LandingView
    if (url.pathname === '/login') nextView = 'login'
    else if (url.pathname === '/register') nextView = 'register'
    else if (url.pathname === '/') nextView = 'home'
    else return

    event.preventDefault()
    closeMenu()
    onViewChange(nextView, nextView === 'home' ? url.hash : '')
  }

  return (
    <div className="min-h-screen overflow-hidden bg-[#020806] text-slate-100">
      <section className="relative isolate min-h-screen bg-[#020806]" id="home">
        <img
          alt=""
          aria-hidden="true"
          className="absolute inset-0 -z-20 size-full object-cover object-center"
          src="/images/MinSU_Bongabong_enhanced.jpg"
        />
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(115deg,rgba(1,16,12,0.82),rgba(1,20,13,0.42)_58%,rgba(1,20,13,0.28))]" />
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_82%_18%,rgba(52,211,153,0.2),transparent_34%),radial-gradient(ellipse_at_14%_82%,rgba(20,184,166,0.16),transparent_38%)]" />

        <header className="sticky top-0 z-30 border-b border-emerald-300/15 bg-[#030c09]/80 shadow-xl shadow-black/20 backdrop-blur-xl">
          <div className="mx-auto flex min-h-20 max-w-7xl items-center justify-between gap-5 px-5 sm:px-8 lg:px-12">
            <a
              aria-label="Mindoro State University home"
              className="flex min-w-0 items-center gap-3"
              href="/"
              onClick={navigateInternal}
            >
              <img
                alt="Mindoro State University Logo"
                className="size-11 shrink-0 rounded-full border-2 border-emerald-300/35 object-cover shadow-lg shadow-emerald-950/40"
                src="/images/minsu-logo.png.jpg"
              />
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="truncate font-bold tracking-tight text-white">
                  Mindoro State University
                </span>
                <span className="mt-1 truncate text-[0.68rem] font-bold uppercase tracking-[0.18em] text-emerald-300">
                  College of Computer Studies
                </span>
              </span>
            </a>

            <nav aria-label="Main navigation" className="hidden items-center gap-1 lg:flex">
              {navigation.map((item) => (
                <a
                  className="rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-blue-500/10 hover:text-blue-100"
                  href={item.href}
                  key={item.href}
                  onClick={navigateInternal}
                >
                  {item.label}
                </a>
              ))}
            </nav>

            <div className="hidden items-center gap-3 sm:flex">
              <Button asChild size="sm" variant="outline">
                <a href="/login" onClick={navigateInternal}>Login</a>
              </Button>
              <Button asChild size="sm">
                <a href="/register" onClick={navigateInternal}>Sign Up</a>
              </Button>
            </div>

            <button
              aria-controls="mobileMenu"
              aria-expanded={menuOpen}
              aria-label="Open menu"
              className="grid size-11 shrink-0 place-items-center rounded-xl border border-slate-400/30 bg-slate-900/55 text-white transition hover:border-emerald-300/60 hover:bg-emerald-500/15 sm:hidden"
              onClick={() => setMenuOpen((open) => !open)}
              type="button"
            >
              {menuOpen ? <X aria-hidden="true" className="size-5" /> : <Menu aria-hidden="true" className="size-5" />}
            </button>
          </div>

          {menuOpen && (
            <nav
              aria-label="Main navigation"
              className="border-t border-emerald-300/15 bg-[#030c09]/95 px-5 py-4 sm:hidden"
              id="mobileMenu"
            >
              <div className="mx-auto flex max-w-7xl flex-col gap-1">
                {navigation.map((item) => (
                  <a
                    className="rounded-xl px-3 py-3 text-sm font-semibold text-slate-200 hover:bg-white/5"
                    href={item.href}
                    key={item.href}
                    onClick={navigateInternal}
                  >
                    {item.label}
                  </a>
                ))}
                <div className="mt-2 grid grid-cols-2 gap-3 border-t border-white/10 pt-4">
                  <Button asChild variant="outline">
                    <a href="/login" onClick={navigateInternal}>Login</a>
                  </Button>
                  <Button asChild>
                    <a href="/register" onClick={navigateInternal}>Sign Up</a>
                  </Button>
                </div>
              </div>
            </nav>
          )}
        </header>

        <main
          className={`auth-main mx-auto flex min-h-[calc(100vh-5rem)] max-w-7xl items-center px-5 py-16 sm:px-8 lg:px-12 ${
            view === 'home' ? '' : 'auth-main--compact'
          }`}
        >
          <div className="grid w-full items-center gap-12 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="max-w-3xl">
              {sessionExpired && (
                <p
                  className="mb-7 max-w-xl rounded-xl border border-amber-300/30 bg-amber-950/45 px-4 py-3 text-sm leading-6 text-amber-100"
                  role="alert"
                >
                  Your 3-hour PC station session has expired. Please scan an
                  available PC station to log in again.
                </p>
              )}
              <h1 className="text-balance font-[Outfit] text-5xl font-extrabold leading-[1.08] tracking-[-0.035em] text-white drop-shadow-lg sm:text-6xl lg:text-7xl">
                Computer Laboratory
                <span className="mt-2 block bg-gradient-to-r from-green-400 via-emerald-500 to-emerald-600 bg-clip-text text-transparent">
                  Facilities Management System
                </span>
              </h1>
              <p className="mt-7 max-w-2xl text-base leading-7 text-slate-100/85 sm:text-lg sm:leading-8">
                Manage laboratory logs, equipment reports, inventory, and borrow
                requests in one centralized platform.
              </p>
              <div
                aria-hidden={view !== 'home'}
                className={`mt-9 transition-opacity duration-[210ms] motion-reduce:transition-none ${
                  view === 'home'
                    ? 'opacity-100'
                    : 'pointer-events-none opacity-0'
                }`}
                inert={view !== 'home'}
              >
                <Button asChild size="lg">
                  <a href="/login" onClick={navigateInternal}>
                    Get Started <ArrowRight aria-hidden="true" className="size-4" />
                  </a>
                </Button>
              </div>
            </div>

            <div className="relative mx-auto flex min-h-[min(74vh,760px)] w-full max-w-xl items-center justify-center lg:min-h-[min(78vh,760px)]">
              <div
                aria-hidden={view !== 'home'}
                className={`absolute inset-0 grid place-items-center transition-opacity duration-[210ms] motion-reduce:transition-none ${
                  view === 'home'
                    ? 'opacity-100'
                    : 'pointer-events-none opacity-0'
                }`}
              >
                <img
                  alt="CCS Logo"
                  className="max-h-80 w-auto max-w-full drop-shadow-[0_24px_70px_rgba(16,185,129,0.25)]"
                  src="/images/ccs-logo.png"
                />
              </div>
              <div
                aria-hidden={view !== 'login'}
                className={`auth-panel-layer ${
                  view === 'login' ? 'relative' : 'absolute inset-0'
                } flex w-full justify-center transition-opacity duration-[210ms] motion-reduce:transition-none ${
                  view === 'login'
                    ? 'opacity-100'
                    : 'pointer-events-none opacity-0'
                }`}
                inert={view !== 'login'}
              >
                <LoginPanel
                  active={view === 'login'}
                  onReturnHome={() => onViewChange('home')}
                  onShowRegister={() => onViewChange('register')}
                />
              </div>
              <div
                aria-hidden={view !== 'register'}
                className={`auth-panel-layer ${
                  view === 'register' ? 'relative' : 'absolute inset-0'
                } flex w-full justify-center transition-opacity duration-[210ms] motion-reduce:transition-none ${
                  view === 'register'
                    ? 'opacity-100'
                    : 'pointer-events-none opacity-0'
                }`}
                inert={view !== 'register'}
              >
                <RegisterPanel
                  active={view === 'register'}
                  onReturnHome={() => onViewChange('home')}
                  onShowLogin={() => onViewChange('login')}
                />
              </div>
            </div>
          </div>
        </main>
      </section>

      <main aria-label="About ComLab" className="bg-[#04110c]">
        <section
          aria-labelledby="featuresTitle"
          className="border-b border-white/10 px-5 py-20 sm:px-8 sm:py-24 lg:px-12"
          id="features"
        >
          <div className="mx-auto max-w-7xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-300">
              What you can do
            </p>
            <h2
              className="mt-4 max-w-3xl font-[Outfit] text-3xl font-bold tracking-tight text-white sm:text-4xl"
              id="featuresTitle"
            >
              One place for everyday laboratory operations.
            </h2>
            <p className="mt-4 max-w-3xl text-base leading-7 text-slate-300/75">
              ComLab brings common laboratory workflows together so students,
              faculty, and staff can find the tools and information they need.
            </p>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {features.map(({ icon: Icon, title, description }) => (
                <article
                  className="rounded-2xl border border-white/10 bg-white/[0.035] p-5 transition hover:border-emerald-300/25 hover:bg-emerald-300/[0.045]"
                  key={title}
                >
                  <span className="inline-flex size-11 items-center justify-center rounded-xl bg-emerald-300/10 text-emerald-300">
                    <Icon aria-hidden="true" className="size-5" />
                  </span>
                  <h3 className="mt-5 font-semibold text-white">{title}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-300/70">
                    {description}
                  </p>
                </article>
              ))}
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild variant="outline">
                <a href="/login" onClick={navigateInternal}>Sign in to ComLab <ArrowRight aria-hidden="true" className="size-4" /></a>
              </Button>
              <Button asChild variant="ghost">
                <a href="/register" onClick={navigateInternal}>Create a student account</a>
              </Button>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="aboutTitle"
          className="border-b border-white/10 px-5 py-20 sm:px-8 sm:py-24 lg:px-12"
          id="about"
        >
          <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[1.05fr_0.95fr]">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-300">
                About the system
              </p>
              <h2
                className="mt-4 max-w-3xl font-[Outfit] text-3xl font-bold tracking-tight text-white sm:text-4xl"
                id="aboutTitle"
              >
                Supporting the MinSU College of Computer Studies.
              </h2>
              <p className="mt-4 max-w-3xl text-base leading-7 text-slate-300/75">
                The Computer Laboratory Facilities Management System helps
                organize laboratory resources and the day-to-day processes
                around them. Access is provided according to your account and
                assigned role.
              </p>
            </div>
            <aside className="self-center rounded-2xl border border-emerald-300/15 bg-emerald-300/[0.06] p-6 sm:p-8">
              <strong className="text-lg font-semibold text-white">
                Designed around lab work
              </strong>
              <p className="mt-3 text-sm leading-7 text-slate-300/75">
                From schedules and equipment records to borrowing and service
                reports, ComLab provides a shared starting point for the
                College of Computer Studies community.
              </p>
            </aside>
          </div>
        </section>

        <section
          aria-labelledby="contactTitle"
          className="px-5 py-20 sm:px-8 sm:py-24 lg:px-12"
          id="contact"
        >
          <div className="mx-auto max-w-7xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-300">
              Visit the laboratory office
            </p>
            <h2
              className="mt-4 font-[Outfit] text-3xl font-bold tracking-tight text-white sm:text-4xl"
              id="contactTitle"
            >
              Need help with laboratory access?
            </h2>
            <p className="mt-4 max-w-3xl text-base leading-7 text-slate-300/75">
              For account or laboratory assistance, contact the laboratory
              office during its operating hours.
            </p>

            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {contactItems.map(({ icon: Icon, title, description }) => (
                <article
                  className="flex gap-4 rounded-2xl border border-white/10 bg-white/[0.035] p-5"
                  key={title}
                >
                  <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-emerald-300" />
                  <div>
                    <h3 className="font-semibold text-white">{title}</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-300/70">
                      {description}
                    </p>
                  </div>
                </article>
              ))}
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild variant="outline">
                <a
                  href="https://www.google.com/maps/search/?api=1&query=Bongabong%20Campus%2C%20Labasan%2C%20Bongabong%2C%20Oriental%20Mindoro"
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  Open campus in Maps <ArrowUpRight aria-hidden="true" className="size-4" />
                </a>
              </Button>
              <Button asChild variant="ghost">
                <a href="/#home" onClick={navigateInternal}>
                  Back to top <ArrowUp aria-hidden="true" className="size-4" />
                </a>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <PublicReportChat />
    </div>
  )
}

export default HomePage
