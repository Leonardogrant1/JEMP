'use client'

import { useRef, useState, type PointerEvent } from 'react'
import {
  frameCropDrawParams, initialSquare, moveSquare, resizeSquare, type Corner, type SquareCrop,
} from '@/lib/crop-frame'

// Griffe sitzen innen in den Ecken: liegt der Rahmen am Bildrand, würde ein
// außen sitzender Griff abgeschnitten.
const CORNERS: Array<{ corner: Corner; className: string }> = [
  { corner: 'nw', className: 'left-0 top-0 cursor-nwse-resize' },
  { corner: 'ne', className: 'right-0 top-0 cursor-nesw-resize' },
  { corner: 'sw', className: 'left-0 bottom-0 cursor-nesw-resize' },
  { corner: 'se', className: 'right-0 bottom-0 cursor-nwse-resize' },
]

// Frame aus dem Übungsvideo als Thumbnail: scrubben → Frame einfrieren →
// quadratischen Ausschnitt wählen → 1024er JPEG in die bestehende
// selectThumbnail-Pipeline. Zwei Schritte, weil die Auswahl auf einem
// eingefrorenen Standbild arbeitet. Das Bild bleibt ganz sichtbar; der Rahmen
// wird darauf verschoben und an den Ecken skaliert (lib/crop-frame).
export function VideoFramePicker({
  videoUrl,
  onSelect,
  onClose,
}: {
  videoUrl: string
  onSelect: (file: File) => void
  onClose: () => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [duration, setDuration] = useState(0)
  const [time, setTime] = useState(0)
  const [frameSrc, setFrameSrc] = useState<string | null>(null)
  const [frameSize, setFrameSize] = useState<{ w: number; h: number } | null>(null)
  const [square, setSquare] = useState<SquareCrop | null>(null)
  const [error, setError] = useState('')
  const stageRef = useRef<HTMLDivElement>(null)
  // Laufender Zug: Startpunkt und Startauswahl — jede Bewegung rechnet von
  // dort, nicht vom letzten Zwischenstand (kein Aufsummieren von Rundungen).
  const dragRef = useRef<{ mode: 'move' | Corner; startX: number; startY: number; start: SquareCrop } | null>(null)

  const seek = (t: number) => {
    setTime(t)
    if (videoRef.current) videoRef.current.currentTime = t
  }

  const captureFrame = () => {
    const video = videoRef.current
    if (!video || video.videoWidth === 0) return
    try {
      const canvas = document.createElement('canvas')
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
      canvas.getContext('2d')!.drawImage(video, 0, 0)
      setFrameSize({ w: video.videoWidth, h: video.videoHeight })
      setSquare(initialSquare(video.videoWidth, video.videoHeight))
      setFrameSrc(canvas.toDataURL('image/jpeg', 0.95))
      setError('')
    } catch {
      // Canvas tainted → Storage-CORS greift nicht (sollte mit crossOrigin nie passieren)
      setError('Frame konnte nicht gelesen werden (CORS) — Video neu laden und erneut versuchen.')
    }
  }

  const startDrag = (e: PointerEvent<HTMLDivElement>, mode: 'move' | Corner) => {
    if (!square) return
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = { mode, startX: e.clientX, startY: e.clientY, start: square }
  }

  const onDrag = (e: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    const stage = stageRef.current
    if (!drag || !stage || !frameSize) return
    // Bildschirm- → Frame-Pixel: das Standbild ist verkleinert dargestellt.
    const scale = frameSize.w / stage.getBoundingClientRect().width
    const dx = (e.clientX - drag.startX) * scale
    const dy = (e.clientY - drag.startY) * scale
    setSquare(drag.mode === 'move'
      ? moveSquare(drag.start, dx, dy, frameSize.w, frameSize.h)
      : resizeSquare(drag.start, drag.mode, dx, dy, frameSize.w, frameSize.h))
  }

  const endDrag = () => { dragRef.current = null }

  const confirm = () => {
    if (!frameSrc || !frameSize || !square) return
    const img = new Image()
    img.onload = () => {
      const { sx, sy, sWidth, sHeight, dSize } = frameCropDrawParams(
        { x: square.x, y: square.y, width: square.size, height: square.size }, frameSize.w, frameSize.h)
      const canvas = document.createElement('canvas')
      canvas.width = dSize
      canvas.height = dSize
      canvas.getContext('2d')!.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, dSize, dSize)
      canvas.toBlob(
        blob => {
          if (!blob) { setError('Export fehlgeschlagen.'); return }
          onSelect(new File([blob], 'video-frame.jpg', { type: 'image/jpeg' }))
          onClose()
        },
        'image/jpeg',
        0.9,
      )
    }
    img.src = frameSrc
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={onClose}>
      <div
        className="w-full max-w-2xl bg-gray-900 border border-gray-700 rounded-lg p-5 space-y-4"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
            {frameSrc ? 'Ausschnitt wählen (1:1)' : 'Frame wählen'}
          </h3>
          <button onClick={onClose} className="text-gray-400 hover:text-white text-sm">✕</button>
        </div>

        {!frameSrc ? (
          <div className="space-y-3">
            <video
              ref={videoRef}
              src={videoUrl}
              crossOrigin="anonymous"
              muted
              playsInline
              preload="auto"
              onLoadedMetadata={e => setDuration(e.currentTarget.duration)}
              className="w-full aspect-video rounded border border-gray-700 bg-black"
            />
            <div className="flex items-center gap-2">
              <button onClick={() => seek(Math.max(0, time - 1 / 30))} className="px-2 py-1 bg-gray-800 border border-gray-700 rounded text-sm text-gray-300 hover:bg-gray-700">‹</button>
              <input
                type="range"
                min={0}
                max={duration || 0}
                step={1 / 30}
                value={time}
                onChange={e => seek(Number(e.target.value))}
                className="flex-1"
              />
              <button onClick={() => seek(Math.min(duration, time + 1 / 30))} className="px-2 py-1 bg-gray-800 border border-gray-700 rounded text-sm text-gray-300 hover:bg-gray-700">›</button>
              <span className="text-xs text-gray-500 w-12 text-right">{time.toFixed(2)}s</span>
            </div>
            <button
              onClick={captureFrame}
              className="px-4 py-2 bg-white text-black rounded text-sm font-medium hover:bg-gray-200"
            >
              Diesen Frame verwenden
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex justify-center rounded border border-gray-700 bg-black">
              <div ref={stageRef} className="relative overflow-hidden select-none touch-none">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={frameSrc} alt="" draggable={false} className="block max-h-[60vh] w-auto max-w-full" />
                {square && frameSize && (
                  <div
                    onPointerDown={e => startDrag(e, 'move')}
                    onPointerMove={onDrag}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    className="absolute cursor-move border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.6)]"
                    style={{
                      left: `${(square.x / frameSize.w) * 100}%`,
                      top: `${(square.y / frameSize.h) * 100}%`,
                      width: `${(square.size / frameSize.w) * 100}%`,
                      height: `${(square.size / frameSize.h) * 100}%`,
                    }}
                  >
                    {CORNERS.map(({ corner, className }) => (
                      <div
                        key={corner}
                        onPointerDown={e => startDrag(e, corner)}
                        onPointerMove={onDrag}
                        onPointerUp={endDrag}
                        onPointerCancel={endDrag}
                        className={`absolute h-4 w-4 rounded-full border border-gray-900 bg-white ${className}`}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
            <p className="text-xs text-gray-500">
              Rahmen ziehen zum Verschieben, an den Ecken ziehen zum Verkleinern oder Vergrößern.
            </p>
            <div className="flex gap-2">
              <button
                onClick={confirm}
                className="px-4 py-2 bg-white text-black rounded text-sm font-medium hover:bg-gray-200"
              >
                Als Thumbnail übernehmen
              </button>
              <button
                onClick={() => setFrameSrc(null)}
                className="px-4 py-2 text-gray-400 hover:text-white text-sm"
              >
                ← Anderen Frame wählen
              </button>
            </div>
          </div>
        )}

        {error && <p className="text-xs text-red-400">{error}</p>}
      </div>
    </div>
  )
}
