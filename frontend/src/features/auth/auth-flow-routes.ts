export type AuthFlowPageKey = 'check-your-email' | 'forgot-password' | 'verify-otp' | 'reset-password' | 'verify-result'

const authFlowTitles: Record<AuthFlowPageKey, string> = {
  'check-your-email': 'Check your email',
  'forgot-password': 'Forgot password',
  'verify-otp': 'Verify your email',
  'reset-password': 'Reset password',
  'verify-result': 'Email verification',
}

export function getAuthFlowPage(pathname: string): AuthFlowPageKey | null {
  const page = pathname.replace(/^\/+|\/+$/g, '') as AuthFlowPageKey
  return Object.prototype.hasOwnProperty.call(authFlowTitles, page) ? page : null
}

export function getAuthFlowTitle(pathname: string) {
  const page = getAuthFlowPage(pathname)
  return page ? authFlowTitles[page] : null
}

export function isAuthFlowPage(pathname: string) {
  return getAuthFlowPage(pathname) !== null
}
