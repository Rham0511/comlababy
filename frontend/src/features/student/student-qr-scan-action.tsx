import { useRef, useState } from 'react'
import { ArrowLeft, HandHelping, Monitor, QrCode, Wrench, X } from 'lucide-react'
import { requestStudentJson, studentField, studentText, type StudentRecord } from './student-api'

type ScanFlow = 'borrow' | 'report' | 'pc-station'
type ScannerConfig = {
  fps: number
  qrbox: { width: number; height: number }
  aspectRatio: number
  videoConstraints: MediaTrackConstraints
}
type ScannerInstance = {
  isScanning: boolean
  start(camera: MediaTrackConstraints, config: ScannerConfig, onSuccess: (value: string) => void, onError: (message: string) => void): Promise<void>
  stop(): Promise<void>
  clear(): void
}
type ScannerConstructor = new (elementId: string) => ScannerInstance

declare global {
  interface Window { Html5Qrcode?: ScannerConstructor }
}

let scannerLibraryPromise: Promise<ScannerConstructor> | null = null

function loadScannerLibrary(): Promise<ScannerConstructor> {
  if (window.Html5Qrcode) return Promise.resolve(window.Html5Qrcode)
  if (scannerLibraryPromise) return scannerLibraryPromise
  const pending = new Promise<ScannerConstructor>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js'
    script.async = true
    script.onload = () => window.Html5Qrcode
      ? resolve(window.Html5Qrcode)
      : reject(new Error('The QR scanner could not start. Please try again.'))
    script.onerror = () => {
      script.remove()
      reject(new Error('Unable to load the QR scanner. Check your internet connection and try again.'))
    }
    document.head.append(script)
  })
  scannerLibraryPromise = pending.then((Scanner) => Scanner, (error: unknown) => {
    scannerLibraryPromise = null
    throw error
  })
  return scannerLibraryPromise
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function resolveEquipmentId(decodedText: string) {
  const value = decodedText.trim()
  if (/^[A-Za-z0-9][A-Za-z0-9._-]{1,79}$/.test(value)) return value
  let url: URL
  try {
    url = new URL(value, window.location.origin)
  } catch {
    throw new Error('That QR code is not a valid ComLab equipment code.')
  }
  const tokenMatch = url.pathname.match(/^\/equipment\/(?:uid|s)\/([A-Za-z0-9_-]+)\/?$/i)
  if (tokenMatch) {
    const payload = await requestStudentJson<unknown>(`/api/equipment/qr/${encodeURIComponent(tokenMatch[1])}/resolve`)
    if (!isRecord(payload) || typeof payload.equipmentId !== 'string' || !payload.equipmentId.trim()) {
      throw new Error('The equipment QR service returned an invalid equipment ID.')
    }
    return payload.equipmentId.trim()
  }
  const legacyMatch = url.pathname.match(/^\/equipment\/view\/([A-Za-z0-9._-]{2,80})\/?$/i)
  if (legacyMatch) return decodeURIComponent(legacyMatch[1])
  throw new Error('That QR code is not a supported ComLab equipment QR code.')
}

function resolveStationToken(decodedText: string) {
  const value = decodedText.trim()
  if (!value) throw new Error('No PC station code was found in the QR code.')
  if (value.startsWith('{')) {
    let payload: unknown
    try {
      payload = JSON.parse(value)
    } catch {
      throw new Error('The PC station QR code is not valid.')
    }
    if (!isRecord(payload)) throw new Error('The PC station QR code is not valid.')
    const nested = [payload.station, payload.data, payload.pcStation].find(isRecord) || {}
    const stationUrl = studentText(payload.url || payload.qrUrl || payload.path || payload.value || nested.url)
    if (stationUrl) return resolveStationToken(stationUrl)
    const token = studentText(
      payload.stationToken || payload.qrToken || payload.token || payload.setId ||
      payload.pcSetId || payload.stationId || payload.code || nested.token || nested.setId || nested.code,
    )
    if (token && token.length <= 255) return token
    throw new Error('The PC station QR code does not contain a station ID.')
  }
  if (/^(?:https?:\/\/|\/|pc-station\/)/i.test(value)) {
    let url: URL
    try {
      url = new URL(value, window.location.origin)
    } catch {
      throw new Error('This is not a valid PC station QR code.')
    }
    const match = url.pathname.match(/^\/pc-station\/(?:(?:uid|s)\/)?([^/]+)(?:\/status)?\/?$/i)
    if (match) return decodeURIComponent(match[1])
    throw new Error('This is not a supported PC station QR code.')
  }
  if (value.length <= 255) return value
  throw new Error('The PC station code is too long.')
}

export default function StudentQrScanAction() {
  const [isOpen, setIsOpen] = useState(false)
  const [flow, setFlow] = useState<ScanFlow | null>(null)
  const [starting, setStarting] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [scanAgain, setScanAgain] = useState(false)
  const scannerRef = useRef<ScannerInstance | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const handlingScan = useRef(false)
  const scanId = useRef(0)

  async function stopCamera() {
    const scanner = scannerRef.current
    if (!scanner) return
    try {
      if (scanner.isScanning) await scanner.stop()
      scanner.clear()
      scannerRef.current = null
    } catch (stopError) {
      console.error('[Student QR scanner] Unable to stop the camera cleanly.', stopError)
    }
  }

  async function handleStationScan(decodedText: string, attempt: number) {
    const token = resolveStationToken(decodedText)
    setStatus('Checking this PC station…')
    await stopCamera()
    const availability = await requestStudentJson<StudentRecord>(`/api/pc-stations/qr/${encodeURIComponent(token)}/status`)
    if (attempt !== scanId.current) return
    const state = studentText(availability.state).toLocaleLowerCase()
    if (state === 'occupied' || state === 'unavailable') {
      setError(studentText(availability.error, state === 'occupied'
        ? 'This station is already in use. Please choose another one.'
        : 'This PC station is not available.'))
      const station = isRecord(availability.station) ? availability.station : {}
      setStatus(studentText(studentField(station, 'setName'), 'PC station'))
      setScanAgain(true)
      handlingScan.current = false
      return
    }
    if (!['available', 'mine'].includes(state)) {
      throw new Error(studentText(availability.error, 'Unable to determine PC station availability.'))
    }
    const action = state === 'mine' ? 'logout' : 'login'
    setStatus(action === 'login' ? 'Starting your PC station session…' : 'Ending your PC station session…')
    const result = await requestStudentJson<StudentRecord>(`/api/pc-stations/qr/${encodeURIComponent(token)}/action`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    })
    if (attempt !== scanId.current) return
    if (result.success !== true) throw new Error(studentText(result.error, 'Unable to update your PC station session.'))
    const message = studentText(result.message, action === 'login' ? 'PC station session started.' : 'PC station session ended.')
    await stopCamera()
    setIsOpen(false)
    window.dispatchEvent(new CustomEvent('comlab:student-pc-session-updated', { detail: { message, action } }))
    window.location.assign(`/my-pc-station?pcStationScan=${encodeURIComponent(action)}`)
  }

  async function handleDecodedQr(decodedText: string, selectedFlow: ScanFlow, attempt: number) {
    if (handlingScan.current) return
    handlingScan.current = true
    setError('')
    setScanAgain(false)
    try {
      if (selectedFlow === 'pc-station') {
        await handleStationScan(decodedText, attempt)
        return
      }
      setStatus('QR code found. Checking equipment…')
      await stopCamera()
      const equipmentId = await resolveEquipmentId(decodedText)
      if (attempt !== scanId.current) return
      const url = new URL(selectedFlow === 'borrow' ? '/student/borrow-equipment' : '/student-report-equipment', window.location.origin)
      url.searchParams.set('equipmentId', equipmentId)
      if (selectedFlow === 'report') url.searchParams.set('source', 'qr_scan')
      window.location.assign(`${url.pathname}${url.search}`)
    } catch (scanError) {
      if (attempt !== scanId.current) return
      setError(scanError instanceof Error ? scanError.message : 'Unable to scan this QR code.')
      setStatus('')
      setScanAgain(true)
      handlingScan.current = false
    }
  }

  async function startScan(selectedFlow: ScanFlow) {
    const attempt = ++scanId.current
    setFlow(selectedFlow)
    setError('')
    setStatus('Requesting camera access…')
    setScanAgain(false)
    setStarting(true)
    handlingScan.current = false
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
      if (attempt !== scanId.current) return
      const Scanner = await loadScannerLibrary()
      if (attempt !== scanId.current) return
      const scanner = scannerRef.current || new Scanner('student-qr-reader')
      scannerRef.current = scanner
      await scanner.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 240, height: 240 },
          aspectRatio: 1,
          videoConstraints: { facingMode: { ideal: 'environment' } },
        },
        (value) => { void handleDecodedQr(value, selectedFlow, attempt) },
        () => {},
      )
      if (attempt === scanId.current) {
        setStatus(selectedFlow === 'borrow'
          ? 'Point your camera at an equipment QR code to add it to your request.'
          : selectedFlow === 'report'
            ? 'Point your camera at an equipment QR code to report an issue.'
            : 'Point your camera at a PC station QR code to start or end your session.')
      }
    } catch (scanError) {
      if (attempt === scanId.current) {
        await stopCamera()
        setError(scanError instanceof Error ? scanError.message : 'Unable to start the QR scanner.')
        setStatus('')
        setScanAgain(true)
      }
    } finally {
      permissionStream?.getTracks().forEach((track) => track.stop())
      if (attempt === scanId.current) setStarting(false)
    }
  }

  async function closeScanner() {
    scanId.current += 1
    handlingScan.current = true
    await stopCamera()
    setIsOpen(false)
    setFlow(null)
    setError('')
    setStatus('')
    setScanAgain(false)
    setStarting(false)
    triggerRef.current?.focus()
  }

  return (
    <>
      <button
        aria-haspopup="dialog"
        aria-label="Scan a ComLab QR code"
        className="student-qr-trigger"
        onClick={() => { setIsOpen(true); setFlow(null); setError(''); setStatus(''); setScanAgain(false) }}
        ref={triggerRef}
        title="Scan a ComLab QR code"
        type="button"
      >
        <QrCode size={20} />
      </button>
      {isOpen && (
        <div className="student-qr-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) void closeScanner() }} role="presentation">
          <section aria-labelledby="student-qr-title" aria-modal="true" className="student-qr-dialog" role="dialog">
            <header className="student-qr-header">
              <div className="student-qr-heading-icon"><QrCode size={19} /></div>
              <div><h2 id="student-qr-title">Scan a ComLab QR code</h2><p>{flow ? 'Keep the code inside the camera frame.' : 'Choose what you want to scan.'}</p></div>
              <button aria-label="Close QR scanner" className="student-icon-button" onClick={() => void closeScanner()} type="button"><X size={17} /></button>
            </header>
            {!flow ? (
              <div className="student-qr-options">
                <button onClick={() => void startScan('borrow')} type="button"><HandHelping size={20} /><span><strong>Borrow equipment</strong><small>Scan an item to add it to a request.</small></span></button>
                <button onClick={() => void startScan('report')} type="button"><Wrench size={20} /><span><strong>Report an issue</strong><small>Scan equipment to start a report.</small></span></button>
                <button onClick={() => void startScan('pc-station')} type="button"><Monitor size={20} /><span><strong>PC station</strong><small>Scan to start or end a station session.</small></span></button>
              </div>
            ) : (
              <div className="student-qr-body">
                <div className="student-qr-reader-frame"><div id="student-qr-reader" /></div>
                <p className={error ? 'student-qr-status is-error' : 'student-qr-status'} role={error ? 'alert' : 'status'}>{error || status}</p>
                {scanAgain && <button className="student-button is-secondary student-qr-again" disabled={starting} onClick={() => void startScan(flow)} type="button"><QrCode size={15} /> Scan again</button>}
                <button className="student-qr-back-link" disabled={starting} onClick={async () => { await stopCamera(); setFlow(null); setError(''); setStatus(''); setScanAgain(false) }} type="button"><ArrowLeft size={14} /> Choose another action</button>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  )
}
