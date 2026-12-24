'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

const MAX_RECORDING_SECONDS = 60;

const PREFERRED_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/ogg',
];

export type RecorderState = 'idle' | 'recording' | 'error';

export function isMediaRecorderSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined'
  );
}

function pickMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  for (const candidate of PREFERRED_MIME_TYPES) {
    if (MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return '';
}

type BrowserSpeechResultItem = { transcript: string };
type BrowserSpeechResult = { 0?: BrowserSpeechResultItem; isFinal?: boolean };
type BrowserSpeechEvent = { results?: ArrayLike<BrowserSpeechResult> };
type BrowserSpeechRecognitionInstance = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: BrowserSpeechEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type BrowserSpeechRecognitionCtor = new () => BrowserSpeechRecognitionInstance;

function getSpeechRecognitionCtor(): BrowserSpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: BrowserSpeechRecognitionCtor;
    webkitSpeechRecognition?: BrowserSpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isBrowserSpeechSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export function startBrowserSpeechFallback(options: {
  onResult: (transcript: string) => void;
  onError: (message: string) => void;
  onEnd?: () => void;
}): (() => void) | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) return null;

  try {
    const recognition = new Ctor();
    recognition.lang = 'es-BO';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const results = event.results;
      if (!results || results.length === 0) return;
      const chunks: string[] = [];
      for (let i = 0; i < results.length; i += 1) {
        const text = results[i]?.[0]?.transcript?.trim();
        if (text) chunks.push(text);
      }
      if (chunks.length > 0) {
        options.onResult(chunks.join(' '));
      }
    };
    recognition.onerror = () => {
      options.onError('No se pudo usar el dictado del navegador.');
    };
    recognition.onend = () => {
      options.onEnd?.();
    };
    recognition.start();
    return () => {
      try {
        recognition.stop();
      } catch {
        // Ignore stop errors if already stopped.
      }
    };
  } catch {
    options.onError('No se pudo iniciar el dictado del navegador.');
    return null;
  }
}

export function useVoiceRecorder(options?: { maxSeconds?: number; onAutoStop?: (blob: Blob) => void }) {
  const maxSeconds = options?.maxSeconds ?? MAX_RECORDING_SECONDS;
  const onAutoStopRef = useRef(options?.onAutoStop);

  useEffect(() => {
    onAutoStopRef.current = options?.onAutoStop;
  }, [options?.onAutoStop]);

  const [state, setState] = useState<RecorderState>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const resolveStopRef = useRef<((blob: Blob | null) => void) | null>(null);
  const cancelledRef = useRef(false);

  const cleanupTracksAndTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    recorderRef.current = null;
  }, []);

  const stopRecording = useCallback((): Promise<Blob | null> => {
    const rec = recorderRef.current;
    if (!rec || rec.state === 'inactive') {
      cleanupTracksAndTimer();
      setState('idle');
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      resolveStopRef.current = resolve;
      try {
        rec.stop();
      } catch {
        cleanupTracksAndTimer();
        setState('idle');
        resolveStopRef.current = null;
        resolve(null);
      }
    });
  }, [cleanupTracksAndTimer]);

  const cancelRecording = useCallback(() => {
    cancelledRef.current = true;
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // Ignore stop errors.
      }
    }
    cleanupTracksAndTimer();
    chunksRef.current = [];
    setElapsedSec(0);
    setState('idle');
    setError(null);
    if (resolveStopRef.current) {
      resolveStopRef.current(null);
      resolveStopRef.current = null;
    }
  }, [cleanupTracksAndTimer]);

  const startRecording = useCallback(async (): Promise<boolean> => {
    setError(null);
    cancelledRef.current = false;

    if (!isMediaRecorderSupported()) {
      setError('Tu navegador no soporta grabación de audio.');
      setState('error');
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = pickMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob =
          cancelledRef.current || chunksRef.current.length === 0
            ? null
            : new Blob(chunksRef.current, { type: finalMime });
        chunksRef.current = [];
        cleanupTracksAndTimer();
        setElapsedSec(0);
        setState('idle');

        if (resolveStopRef.current) {
          const resolve = resolveStopRef.current;
          resolveStopRef.current = null;
          resolve(blob);
        } else if (blob && onAutoStopRef.current) {
          onAutoStopRef.current(blob);
        }
      };

      recorderRef.current = recorder;
      recorder.start();
      setElapsedSec(0);
      setState('recording');

      let ticks = 0;
      timerRef.current = window.setInterval(() => {
        ticks += 1;
        setElapsedSec(ticks);
        if (ticks >= maxSeconds) {
          if (timerRef.current !== null) {
            window.clearInterval(timerRef.current);
            timerRef.current = null;
          }
          if (recorderRef.current && recorderRef.current.state !== 'inactive') {
            recorderRef.current.stop();
          }
        }
      }, 1000);

      return true;
    } catch {
      cleanupTracksAndTimer();
      setError('No se pudo acceder al micrófono. Revisa los permisos del navegador.');
      setState('error');
      return false;
    }
  }, [cleanupTracksAndTimer, maxSeconds]);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      const rec = recorderRef.current;
      if (rec && rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          // Ignore unmount stop errors.
        }
      }
      cleanupTracksAndTimer();
    };
  }, [cleanupTracksAndTimer]);

  return {
    state,
    elapsedSec,
    maxSeconds,
    error,
    startRecording,
    stopRecording,
    cancelRecording,
  };
}
