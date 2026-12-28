/// <reference lib="webworker" />
import { estimatePitchTrack } from "../domain/pitch";
import { computeSpectrogramFromSamples, type SpectrogramData, type SpectrogramOptions } from "../domain/spectrogram";

export type AnalysisRequest =
  | {
      id: number;
      kind: "spectrogram";
      samples: Float32Array;
      sampleRate: number;
      options: SpectrogramOptions;
    }
  | {
      id: number;
      kind: "pitch";
      samples: Float32Array;
      sampleRate: number;
      frames?: number;
    };

export type AnalysisResponse =
  | { id: number; ok: true; kind: "spectrogram"; data: SpectrogramData }
  | {
      id: number;
      ok: true;
      kind: "pitch";
      times: Float32Array;
      hz: Float32Array;
      medianHz: number;
      meanHz: number;
      voicedRatio: number;
    }
  | { id: number; ok: false; error: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.onmessage = (event: MessageEvent<AnalysisRequest>) => {
  const request = event.data;
  try {
    if (request.kind === "spectrogram") {
      const data = computeSpectrogramFromSamples(request.samples, request.sampleRate, request.options);
      const response: AnalysisResponse = { id: request.id, ok: true, kind: "spectrogram", data };
      scope.postMessage(response, [data.values.buffer]);
    } else {
      const track = estimatePitchTrack(request.samples, request.sampleRate, { frames: request.frames });
      const response: AnalysisResponse = {
        id: request.id,
        ok: true,
        kind: "pitch",
        times: track.times,
        hz: track.hz,
        medianHz: track.medianHz,
        meanHz: track.meanHz,
        voicedRatio: track.voicedRatio,
      };
      scope.postMessage(response, [track.times.buffer, track.hz.buffer]);
    }
  } catch (error) {
    const response: AnalysisResponse = {
      id: request.id,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
    scope.postMessage(response);
  }
};
