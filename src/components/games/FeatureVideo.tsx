"use client";

import { useEffect, useRef, useState } from "react";
import type { Video } from "@/types";

interface FeatureVideoProps {
  video: Video;
  title: string;
  /** Play while true, pause while false (the carousel's play/pause button). */
  playing: boolean;
  /** Sound off while true. Trailers start muted, as browsers require for autoplay. */
  muted: boolean;
  /** Called when the video finishes, so the carousel can move on. */
  onEnded: () => void;
}

/** True when the video can be played by FeatureVideo. */
export function isPlayableVideo(video: Video): boolean {
  return Boolean(video.youtube_id || video.vimeo_id || video.mp4_url || video.webm_url || video.hls_url);
}

/**
 * A muted, autoplaying trailer for the storefront feature, like Steam's: it
 * plays first and hands over to the screenshots when it ends. Steam files
 * (MP4/WebM or HLS) use a <video>; YouTube and Vimeo use their embeds, driven
 * through their postMessage APIs to pause, resume and detect the end.
 */
export function FeatureVideo(props: FeatureVideoProps) {
  const { video } = props;
  if (video.youtube_id || video.vimeo_id) {
    return <EmbedVideo {...props} />;
  }
  return <NativeVideo {...props} />;
}

function NativeVideo({ video, title, playing, muted, onEnded }: FeatureVideoProps) {
  const ref = useRef<HTMLVideoElement>(null);
  const direct = video.mp4_url || video.webm_url;

  // HLS: Safari plays .m3u8 natively; elsewhere hls.js is loaded on demand.
  useEffect(() => {
    const element = ref.current;
    if (!element || direct || !video.hls_url) return;
    if (element.canPlayType("application/vnd.apple.mpegurl")) {
      element.src = video.hls_url;
      return;
    }
    let destroyed = false;
    let hls: { destroy(): void } | null = null;
    import("hls.js").then(({ default: Hls }) => {
      if (destroyed || !Hls.isSupported()) return;
      const instance = new Hls({ capLevelToPlayerSize: true });
      instance.loadSource(video.hls_url as string);
      instance.attachMedia(element);
      hls = instance;
    }, () => {});
    return () => {
      destroyed = true;
      hls?.destroy();
    };
  }, [direct, video.hls_url]);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (playing) element.play().catch(() => {});
    else element.pause();
  }, [playing]);

  useEffect(() => {
    if (ref.current) ref.current.muted = muted;
  }, [muted]);

  // No native controls: the carousel's own play/pause and sound buttons drive it.
  return (
    <video
      ref={ref}
      src={direct ?? undefined}
      poster={video.thumbnail ?? undefined}
      muted
      playsInline
      autoPlay={playing}
      onEnded={onEnded}
      aria-label={title}
      className="h-full w-full bg-black object-contain"
    />
  );
}

function EmbedVideo({ video, title, playing, muted, onEnded }: FeatureVideoProps) {
  const ref = useRef<HTMLIFrameElement>(null);
  const youtube = Boolean(video.youtube_id);
  const origin = youtube ? "https://www.youtube-nocookie.com" : "https://player.vimeo.com";
  // Read once: the embed starts playing on load only if the carousel is playing.
  const [autoplay] = useState(() => (playing ? 1 : 0));
  const endedRef = useRef(onEnded);
  useEffect(() => {
    endedRef.current = onEnded;
  }, [onEnded]);

  const src = youtube
    ? `${origin}/embed/${video.youtube_id}?autoplay=${autoplay}&mute=1&controls=0&playsinline=1&rel=0&enablejsapi=1`
    : `${origin}/video/${video.vimeo_id}?autoplay=${autoplay}&muted=1&controls=0&playsinline=1`;

  const send = (message: object) => ref.current?.contentWindow?.postMessage(JSON.stringify(message), origin);

  // Ask the player to report its state, then watch for "ended".
  useEffect(() => {
    const handle = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== ref.current?.contentWindow) return;
      let data: { event?: string; info?: unknown } | null = null;
      try {
        data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
      } catch {
        return;
      }
      if (!data) return;
      const state = data.info && typeof data.info === "object" ? (data.info as { playerState?: number }).playerState : data.info;
      // YouTube: playerState 0 means ended. Vimeo: an "ended" event.
      if ((youtube && (data.event === "onStateChange" || data.event === "infoDelivery") && state === 0) || (!youtube && data.event === "ended")) {
        endedRef.current();
      }
    };
    window.addEventListener("message", handle);
    return () => window.removeEventListener("message", handle);
  }, [origin, youtube]);

  const subscribe = () => {
    if (youtube) send({ event: "listening", id: video.id, channel: "widget" });
    else send({ method: "addEventListener", value: "ended" });
  };

  useEffect(() => {
    if (youtube) send({ event: "command", func: playing ? "playVideo" : "pauseVideo", args: [] });
    else send({ method: playing ? "play" : "pause" });
    // `send` only reads the ref; re-run on play state changes only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  useEffect(() => {
    if (youtube) send({ event: "command", func: muted ? "mute" : "unMute", args: [] });
    else send({ method: "setVolume", value: muted ? 0 : 1 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [muted]);

  return (
    <iframe
      ref={ref}
      src={src}
      title={title}
      onLoad={subscribe}
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      allowFullScreen
      className="h-full w-full"
    />
  );
}
