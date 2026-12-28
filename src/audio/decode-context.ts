let decodeContext: AudioContext | null = null;

/**
 * Lazily created AudioContext used only for decodeAudioData. It does not touch
 * the microphone and is not user-gesture restricted for decoding.
 */
export function getDecodeContext(): BaseAudioContext {
  if (!decodeContext) {
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) {
      throw new Error("이 브라우저에서는 오디오를 읽을 수 없어요. 최신 Chrome·Edge·Safari·Firefox에서 열어 주세요.");
    }
    decodeContext = new Ctor();
  }
  return decodeContext;
}
