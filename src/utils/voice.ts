export function stripMarkdownForSpeech(raw: string): string {
  return String(raw || '')
    .replace(/<antArtifact[\s\S]*?<\/antArtifact>/gi, ' [Artifact attached] ')
    .replace(/```[\s\S]*?```/g, ' [Code snippet omitted] ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^\s{0,3}(?:#{1,6}|[-*+>])\s+/gm, '')
    .replace(/[*_~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stopSpeaking() {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {}
}

export function speakText(rawText: string, lang = 'id-ID', onEnd?: () => void): boolean {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return false;
    }
    const clean = stripMarkdownForSpeech(rawText);
    if (!clean) {
      onEnd?.();
      return false;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(clean.slice(0, 6000));
    utter.lang = lang || 'id-ID';
    utter.rate = 1.04;
    utter.onend = () => onEnd?.();
    utter.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    onEnd?.();
    return false;
  }
}
