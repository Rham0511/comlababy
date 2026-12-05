import { useEffect, useState } from 'react'

export type AuthContext = {
  googleAuthAvailable: boolean
  facebookAuthAvailable: boolean
  facebookSdkAppId: string
  facebookSdkState: string | null
  pendingPcStationToken: string
  isEquipmentLogin: boolean
  isEquipmentRegistration: boolean
  errorMessages: string[]
  successMessages: string[]
}

function isAuthContext(value: unknown): value is AuthContext {
  if (typeof value !== 'object' || value === null) return false
  const context = value as Record<string, unknown>
  return (
    typeof context.googleAuthAvailable === 'boolean' &&
    typeof context.facebookAuthAvailable === 'boolean' &&
    typeof context.facebookSdkAppId === 'string' &&
    (typeof context.facebookSdkState === 'string' ||
      context.facebookSdkState === null) &&
    typeof context.pendingPcStationToken === 'string' &&
    typeof context.isEquipmentLogin === 'boolean' &&
    typeof context.isEquipmentRegistration === 'boolean' &&
    Array.isArray(context.errorMessages) &&
    context.errorMessages.every((message) => typeof message === 'string') &&
    Array.isArray(context.successMessages) &&
    context.successMessages.every((message) => typeof message === 'string')
  )
}

export function useAuthContext(enabled = true) {
  const [context, setContext] = useState<AuthContext | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!enabled) return

    let active = true
    const loadAuthContext = async () => {
      try {
        const response = await fetch('/api/auth/public-context', {
          credentials: 'same-origin',
          cache: 'no-store',
        })
        const result: unknown = await response.json().catch(() => null)
        if (!response.ok) {
          const message =
            typeof result === 'object' &&
            result !== null &&
            'error' in result &&
            typeof result.error === 'string'
              ? result.error
              : 'Unable to load sign-in options.'
          throw new Error(message)
        }
        if (!isAuthContext(result)) {
          throw new Error('Unable to load sign-in options.')
        }
        if (active) setContext(result)
      } catch (requestError) {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to load sign-in options.',
          )
        }
      }
    }

    void loadAuthContext()
    return () => {
      active = false
    }
  }, [enabled])

  return { context, error }
}
