import { useRef, useState } from 'react'
import { ArrowLeft, HandHelping, QrCode, Wrench, X } from 'lucide-react'

type ScanFlow = 'borrow' | 'report'
type Html5QrcodeConfig = {
  fps: number
  qrbox: { width: number; height: number }
  aspectRatio: number
  videoConstraints: MediaTrackConstraints
}
type Html5QrcodeInstance = {
  isScanning: boolean
  start(
    camera: MediaTrackConstraints,
    config: Html5QrcodeConfig,
    onSuccess: (decodedText: string) => void,
    onError: (message: string) => void,
  ): Promise<void>
  stop(): Promise<void>
  clear(): void
}
type Html5QrcodeConstructor = new (elementId: string) => Html5QrcodeInstance

declare global {
  interface Window {
    Html5Qrcode?: Html5QrcodeConstructor
  }
}

let scannerLibraryPromise: Promise<Html5QrcodeConstructor> | null = null

function loadScannerLibrary(): Promise<Html5QrcodeConstructor> {
  if (window.Html5Qrcode) return Promise.resolve(window.Html5Qrcode)
  if (scannerLibraryPromise) return scannerLibraryPromise

  const loading = new Promise<Html5QrcodeConstructor>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js'
    script.async = true
    script.onload = () => {
      if (window.Html5Qrcode) resolve(window.Html5Qrcode)
      else reject(new Error('The QR scanner could not start. Please try again.'))
    }
    script.onerror = () => {
      script.remove()
      reject(new Error('Unable to load the QR scanner. Check your internet connection and try again.'))
    }
    document.head.append(script)
  })

  const pending = loading.then(
    (Scanner) => Scanner,
    (error: unknown) => {
      scannerLibraryPromise = null
      return Promise.reject(error)
    },
  )
  scannerLibraryPromise = pending
  return pending
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function resolveEquipmentId(decodedText: string) {
  const value = decodedText.trim()
  if (/^[A-Za-z0-9][A-Za-z0-9._-]{1,79}$/.test(value)) return value

  let scannedUrl: URL
  try {
    scannedUrl = new URL(value, window.location.origin)
  } catch {
    throw new Error('That QR code is not a valid ComLab equipment code.')
  }

  const tokenMatch = scannedUrl.pathname.match(/^\/equipment\/(?:uid|s)\/([A-Za-z0-9_-]+)\/?$/i)
  if (tokenMatch) {
    const response = await fetch(`/api/equipment/qr/${encodeURIComponent(tokenMatch[1])}/resolve`, {
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    })
    const contentType = response.headers.get('content-type') || ''
    if (!contentType.includes('application/json')) {
      throw new Error(`The equipment QR service returned an unexpected response (HTTP ${response.status}).`)
    }
    const payload: unknown = await response.json()
    if (!response.ok) {
      throw new Error(isRecord(payload) && typeof payload.error === 'string' ? payload.error : 'Unable to resolve this equipment QR code.')
    }
    if (!isRecord(payload) || typeof payload.equipmentId !== 'string' || !payload.equipmentId.trim()) {
      throw new Error('The equipment QR service returned an invalid equipment ID.')
    }
    return payload.equipmentId.trim()
  }

  const legacyMatch = scannedUrl.pathname.match(/^\/equipment\/view\/([A-Za-z0-9._-]{2,80})\/?$/i)
  if (legacyMatch) return decodeURIComponent(legacyMatch[1])
  throw new Error('That QR code is not a supported ComLab equipment code.')
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Unable to scan this equipment QR code.'
}

export default function FacultyQrScanAction() {
  const [isOpen, setIsOpen] = useState(false)
  const [flow, setFlow] = useState<ScanFlow | null>(null)
  const [isStarting, setIsStarting] = useState(false)
  const [isResolving, setIsResolving] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const scannerRef = useRef<Html5QrcodeInstance | null>(null)
  const readerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const handlingScanRef = useRef(false)
  const scanAttemptRef = useRef(0)

  async function stopCamera() {
    const scanner = scannerRef.current
    if (!scanner) return
    try {
      if (scanner.isScanning) await scanner.stop()
      scanner.clear()
      scannerRef.current = null
    } catch (stopError) {
      console.error('[Faculty QR scanner] Unable to stop the camera cleanly.', stopError)
    }
  }

  async function handleDecodedQr(decodedText: string, selectedFlow: ScanFlow, attempt: number) {
    if (handlingScanRef.current) return
    handlingScanRef.current = true
    setIsResolving(true)
    setError('')
    setStatus('QR code found. Opening the selected workflow…')
    await stopCamera()

    try {
      const equipmentId = await resolveEquipmentId(decodedText)
      if (attempt !== scanAttemptRef.current) return
      const path = selectedFlow === 'borrow' ? '/faculty-borrow-equipment' : '/faculty-report-equipment'
      window.location.assign(`${path}?equipmentId=${encodeURIComponent(equipmentId)}`)
    } catch (scanError) {
      if (attempt !== scanAttemptRef.current) return
      setError(errorMessage(scanError))
      setStatus('')
      setIsResolving(false)
      handlingScanRef.current = false
    }
  }

  async function startScan(selectedFlow: ScanFlow) {
    const attempt = ++scanAttemptRef.current
    setFlow(selectedFlow)
    setError('')
    setStatus('Requesting camera access…')
    setIsStarting(true)
    handlingScanRef.current = false
    let permissionStream: MediaStream | null = null

    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera access requires HTTPS or localhost and a browser with camera support.')
      }

      permissionStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
      permissionStream.getTracks().forEach((track) => track.stop())
      permissionStream = null
      if (attempt !== scanAttemptRef.current) return

      const Scanner = await loadScannerLibrary()
      if (attempt !== scanAttemptRef.current) return
      if (!readerRef.current) throw new Error('The QR scanner is not ready. Please try again.')
      const scanner = scannerRef.current || new Scanner('faculty-qr-reader')
      scannerRef.current = scanner
      await scanner.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 240, height: 240 },
          aspectRatio: 1,
          videoConstraints: { facingMode: { ideal: 'environment' } },
        },
        (decodedText) => { void handleDecodedQr(decodedText, selectedFlow, attempt) },
        () => {},
      )
      if (attempt !== scanAttemptRef.current) {
        await stopCamera()
        return
      }
      setStatus(`Point your camera at the equipment QR code to ${selectedFlow === 'borrow' ? 'borrow' : 'report an issue'}.`)
    } catch (scanError) {
      if (attempt === scanAttemptRef.current) {
        await stopCamera()
        setError(errorMessage(scanError))
        setStatus('')
      }
    } finally {
      permissionStream?.getTracks().forEach((track) => track.stop())
      if (attempt === scanAttemptRef.current) setIsStarting(false)
    }
  }

  async function closeScanner() {
    scanAttemptRef.current += 1
    handlingScanRef.current = true
    await stopCamera()
    setIsOpen(false)
    setFlow(null)
    setError('')
    setStatus('')
    setIsStarting(false)
    setIsResolving(false)
    triggerRef.current?.focus()
  }

  async function chooseAnotherAction() {
    scanAttemptRef.current += 1
    handlingScanRef.current = true
    await stopCamera()
    setFlow(null)
    setError('')
    setStatus('')
    setIsStarting(false)
    setIsResolving(false)
  }

  return (
    <>
      <button
        aria-label="Scan equipment QR for borrowing or reporting"
        className="faculty-qr-scan-trigger"
        onClick={() => { setIsOpen(true); setFlow(null); setError(''); setStatus('') }}
        ref={triggerRef}
        title="Scan equipment QR"
        type="button"
      >
        <QrCode aria-hidden="true" size={19} />
      </button>
      {isOpen && (
        <div
          className="faculty-qr-scan-backdrop"
          onMouseDown={(event) => { if (event.target === event.currentTarget) void closeScanner() }}
          role="presentation"
        >
          <section aria-labelledby="faculty-qr-scan-title" aria-modal="true" className="faculty-qr-scan-dialog" role="dialog">
            <header className="faculty-qr-scan-header">
              <div className="faculty-qr-scan-heading-icon"><QrCode aria-hidden="true" size={19} /></div>
              <div>
                <h2 id="faculty-qr-scan-title">Scan equipment QR</h2>
                <p>{flow ? `Scan to ${flow === 'borrow' ? 'borrow this equipment' : 'report an issue'}.` : 'Choose what you want to do with the scanned equipment.'}</p>
              </div>
              <button aria-label="Close QR scanner" className="faculty-qr-scan-close" onClick={() => void closeScanner()} type="button">
                <X aria-hidden="true" size={17} />
              </button>
            </header>

            {!flow && (
              <div className="faculty-qr-scan-options">
                <button className="faculty-qr-scan-option" onClick={() => void startScan('borrow')} type="button">
                  <span><HandHelping aria-hidden="true" size={18} /></span>
                  <span><strong>Scan to borrow</strong><small>Find equipment and start a borrow request.</small></span>
                </button>
                <button className="faculty-qr-scan-option" onClick={() => void startScan('report')} type="button">
                  <span><Wrench aria-hidden="true" size={18} /></span>
                  <span><strong>Scan to report</strong><small>Open an issue report for the scanned equipment.</small></span>
                </button>
              </div>
            )}

            {flow && (
              <div className="faculty-qr-scan-camera">
                <div className="faculty-qr-reader-wrap">
                  <div className="faculty-qr-reader" id="faculty-qr-reader" ref={readerRef} />
                  {(isStarting || isResolving) && <div className="faculty-qr-scan-state" role="status">{status}</div>}
                </div>
                {!isStarting && !isResolving && status && <p className="faculty-qr-scan-status" role="status">{status}</p>}
                {error && <p className="faculty-qr-scan-error" role="alert">{error}</p>}
                {!isStarting && !isResolving && error && (
                  <button className="faculty-button faculty-button-primary" onClick={() => void startScan(flow)} type="button">Try scanning again</button>
                )}
                <div className="faculty-qr-scan-footer">
                  <button className="faculty-button" disabled={isStarting || isResolving} onClick={() => void chooseAnotherAction()} type="button">
                    <ArrowLeft aria-hidden="true" size={14} /> Choose another action
                  </button>
                  <button className="faculty-button" onClick={() => void closeScanner()} type="button">Cancel</button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  )
}
