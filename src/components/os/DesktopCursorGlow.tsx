import type { RadioAudioTelemetry } from '../../os/hooks/useRadioPlayer';

interface DesktopCursorGlowProps {
  enabled: boolean;
  audioReactive?: boolean;
  getAudioTelemetry?: () => RadioAudioTelemetry;
}

/**
 * Intentionally inert stub: PULSAR 16 runs on a crisp, distraction-free
 * 16-bit raster desktop without modern WebGL/cursor spotlight bloom.
 */
export function DesktopCursorGlow(_props: DesktopCursorGlowProps) {
  return null;
}
