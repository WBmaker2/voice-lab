import {
  makeDistortionCurve,
  makeEffectPlan,
  makeReverbImpulse,
} from "../domain/effect-plan";
import { applyGain, normalizePeak } from "../domain/peaks";
import type { EffectParams } from "../domain/types";
import { TARGET_SAMPLE_RATE, resampleToMono } from "./buffer-utils";

export const EFFECT_ERROR_MESSAGE = "이 효과를 적용하지 못했어요. 다시 시도해 주세요.";

export class EffectRenderError extends Error {
  readonly code = "effect";
  constructor(message = EFFECT_ERROR_MESSAGE) {
    super(message);
    this.name = "EffectRenderError";
  }
}

function safeFrequency(frequency: number): number {
  return Math.min(20000, Math.max(10, frequency));
}

/**
 * Render one effect chain offline. The graph mirrors domain/effect-plan.ts:
 * voices -> filters -> waveshaper -> robot AM -> echo -> reverb -> compressor.
 * The result is normalised to -1dBFS and then scaled by params.volume.
 */
export async function applyParams(
  buffer: AudioBuffer,
  params: Partial<EffectParams>,
  sampleRate = TARGET_SAMPLE_RATE,
): Promise<AudioBuffer> {
  if (typeof OfflineAudioContext === "undefined") {
    throw new EffectRenderError("이 브라우저에서는 효과 처리를 지원하지 않아요. 오디오 파일을 불러와 보세요.");
  }
  if (!buffer || buffer.length === 0) throw new EffectRenderError();

  const safeSampleRate = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : TARGET_SAMPLE_RATE;
  const plan = makeEffectPlan(params, buffer.duration, safeSampleRate);

  try {
    const sourceBuffer = resampleToMono(buffer, safeSampleRate);
    const ctx = new OfflineAudioContext(1, plan.outputSamples, safeSampleRate);

    // --- Voices (main + optional two detuned chorus voices) -------------
    const inputBus = ctx.createGain();
    inputBus.gain.value = 1;

    const startVoice = (
      rateMultiplier: number,
      gainValue: number,
      chorusDelay?: { baseSec: number; lfoHz: number; depthSec: number },
    ): void => {
      const source = ctx.createBufferSource();
      source.buffer = sourceBuffer;
      source.playbackRate.value = plan.rate * rateMultiplier;

      let tailNode: AudioNode = source;
      if (chorusDelay) {
        const delay = ctx.createDelay(0.08);
        delay.delayTime.value = chorusDelay.baseSec;
        const lfo = ctx.createOscillator();
        lfo.type = "sine";
        lfo.frequency.value = chorusDelay.lfoHz;
        const lfoDepth = ctx.createGain();
        lfoDepth.gain.value = chorusDelay.depthSec;
        lfo.connect(lfoDepth);
        lfoDepth.connect(delay.delayTime);
        lfo.start(0);
        source.connect(delay);
        tailNode = delay;
      }
      const gain = ctx.createGain();
      gain.gain.value = gainValue;
      tailNode.connect(gain);
      gain.connect(inputBus);
      source.start(0);
    };

    startVoice(1, 1);
    if (plan.useChorus) {
      const centsFactor = Math.pow(2, plan.chorusCents / 1200);
      startVoice(centsFactor, plan.extraVoiceGain, { baseSec: 0.012, lfoHz: 0.35, depthSec: 0.003 });
      startVoice(1 / centsFactor, plan.extraVoiceGain, { baseSec: 0.018, lfoHz: 0.47, depthSec: 0.0035 });
    }

    // --- Tone filters, distortion -----------------------------------------
    let node: AudioNode = inputBus;
    for (const stage of plan.filterStages) {
      const filter = ctx.createBiquadFilter();
      filter.type = stage.type;
      filter.frequency.value = safeFrequency(stage.frequency);
      filter.Q.value = stage.q;
      node.connect(filter);
      node = filter;
    }

    if (plan.useDistortion) {
      const shaper = ctx.createWaveShaper();
      shaper.curve = makeDistortionCurve(plan.distortionDrive, plan.distortionPoints);
      shaper.oversample = "2x";
      const post = ctx.createGain();
      post.gain.value = plan.distortionPostGain;
      node.connect(shaper);
      shaper.connect(post);
      node = post;
    }

    // --- Robot amplitude modulation ---------------------------------------
    if (plan.useRobot) {
      const tremolo = ctx.createGain();
      tremolo.gain.value = plan.robotBaseGain;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = plan.robotHz;
      const modGain = ctx.createGain();
      modGain.gain.value = plan.robotModGain;
      osc.connect(modGain);
      modGain.connect(tremolo.gain);
      osc.start(0);
      node.connect(tremolo);
      node = tremolo;
    }

    // --- Echo with feedback loop ------------------------------------------
    if (plan.useEcho) {
      const echoSum = ctx.createGain();
      echoSum.gain.value = 1;
      const delay = ctx.createDelay(0.7);
      delay.delayTime.value = plan.echoDelaySec;
      const feedback = ctx.createGain();
      feedback.gain.value = Math.min(0.7, Math.max(0, plan.echoFeedback));
      const wet = ctx.createGain();
      wet.gain.value = plan.echoWetGain;

      node.connect(echoSum); // dry
      node.connect(delay);
      delay.connect(feedback);
      feedback.connect(delay); // feedback loop contains a DelayNode (20ms+)
      delay.connect(wet);
      wet.connect(echoSum);
      node = echoSum;
    }

    // --- Reverb (deterministic generated impulse) --------------------------
    if (plan.useReverb) {
      const reverbSum = ctx.createGain();
      reverbSum.gain.value = 1;
      const convolver = ctx.createConvolver();
      convolver.normalize = true;
      const impulse = ctx.createBuffer(1, plan.impulseSamples, safeSampleRate);
      impulse.copyToChannel(makeReverbImpulse(plan.reverbSec, safeSampleRate), 0);
      convolver.buffer = impulse;
      const wet = ctx.createGain();
      wet.gain.value = plan.reverbWetGain;

      node.connect(reverbSum); // dry
      node.connect(convolver);
      convolver.connect(wet);
      wet.connect(reverbSum);
      node = reverbSum;
    }

    // --- Master limiter + destination -------------------------------------
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 12;
    compressor.ratio.value = 5;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.18;
    node.connect(compressor);
    compressor.connect(ctx.destination);

    const rendered = await ctx.startRendering();
    // Normalise at full volume, then scale by the user's volume so the
    // slider has a real, monotonic effect without ever exceeding -1dBFS.
    normalizePeak(rendered, -1);
    if (plan.finalVolume < 0.9999) applyGain(rendered, plan.finalVolume);
    return rendered;
  } catch (error) {
    if (error instanceof EffectRenderError) throw error;
    throw new EffectRenderError();
  }
}
