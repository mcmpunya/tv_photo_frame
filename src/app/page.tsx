"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BootScreen, ErrorScreen } from "@/components/photo-frame/boot-error";
import {
  HomeScreen,
  type PlayRequest,
} from "@/components/photo-frame/home-screen";
import { QrDialog } from "@/components/photo-frame/qr-dialog";
import { SettingsDialog } from "@/components/photo-frame/settings-dialog";
import { Slideshow } from "@/components/photo-frame/slideshow";
import { TopBar } from "@/components/photo-frame/top-bar";
import { useFrameSettings } from "@/hooks/use-frame-settings";
import { isBackKey, useWindowKey } from "@/hooks/use-window-key";
import { shuffle, type PhotosResponse } from "@/lib/photo";
import {
  fetchMyPhotos,
  type MyPhotoMeta,
} from "@/lib/my-photos";

type Phase = "boot" | "error" | "home" | "show";

interface ShowState {
  photos: PlayRequest["photos"];
  startIndex: number;
  title: string;
  subtitle?: string;
  bw: boolean;
}

export default function Home() {
  const [data, setData] = useState<PhotosResponse | null>(null);
  const [myPhotos, setMyPhotos] = useState<MyPhotoMeta[]>([]);
  const [phase, setPhase] = useState<Phase>("boot");
  const [show, setShow] = useState<ShowState | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const { settings, update } = useFrameSettings();
  const phaseRef = useRef<Phase>("boot");
  phaseRef.current = phase;

  const refreshMyPhotos = useCallback(async () => {
    try {
      const res = await fetchMyPhotos();
      setMyPhotos(res.photos);
    } catch {
      // keep whatever we have — My Photos is a bonus, never a blocker
    }
  }, []);

  const load = useCallback(async () => {
    setPhase("boot");
    // Own photos load independently — they must not block boot
    void refreshMyPhotos();
    try {
      const res = await fetch("/api/photos");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as PhotosResponse;
      if (!json.albums?.length || !json.curated?.length) {
        throw new Error("empty gallery payload");
      }
      setData(json);
      setPhase("home");
    } catch {
      // Web catalogue unavailable — but own photos alone still make a frame
      try {
        const mine = await fetchMyPhotos();
        setMyPhotos(mine.photos);
        if (mine.count > 0) {
          setPhase("home");
          return;
        }
      } catch {
        // ignore — fall through to the error screen
      }
      setPhase("error");
    }
  }, [refreshMyPhotos]);

  useEffect(() => {
    load();
  }, [load]);

  // While on the home screen, keep an eye out for photos uploaded from a
  // phone so the TV picks them up without any user input.
  useEffect(() => {
    if (phase !== "home") return;
    const iv = setInterval(refreshMyPhotos, 20000);
    return () => clearInterval(iv);
  }, [phase, refreshMyPhotos]);

  // Global: swallow Back/Backspace so the TV browser never navigates away
  useWindowKey(
    useCallback((e: KeyboardEvent) => {
      if (isBackKey(e)) e.preventDefault();
    }, [])
  );

  const startShow = useCallback(
    (req: PlayRequest) => {
      if (!req.photos.length) return;
      // Explicit startIndex (My Photos tile) implies in-order playback
      const doShuffle = settings.shuffle && req.startIndex == null && req.photos.length > 1;
      const order = doShuffle ? shuffle(req.photos) : [...req.photos];
      setShow({
        photos: order,
        startIndex: req.startIndex ?? 0,
        title: req.title,
        subtitle: req.subtitle,
        bw: req.bw ?? settings.bw,
      });
      setPhase("show");
    },
    [settings]
  );

  // Returning from a slideshow: pick up photos added while playing
  useEffect(() => {
    if (phase === "home" && show === null) {
      void refreshMyPhotos();
    }
  }, [phase, show, refreshMyPhotos]);

  return (
    <div
      className="fixed inset-0 flex flex-col overflow-hidden"
      style={{ background: "#0b0b0e" }}
    >
      {phase === "boot" && <BootScreen />}
      {phase === "error" && <ErrorScreen onRetry={load} />}

      {phase === "home" && (data || myPhotos.length > 0) && (
        <>
          <TopBar />
          <HomeScreen
            data={data}
            myPhotos={myPhotos}
            onPlay={startShow}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenAdd={() => setAddOpen(true)}
          />
          {settingsOpen && (
            <SettingsDialog
              settings={settings}
              onChange={update}
              onClose={() => setSettingsOpen(false)}
            />
          )}
          {addOpen && <QrDialog onClose={() => setAddOpen(false)} />}
        </>
      )}

      {phase === "show" && show && (
        <Slideshow
          photos={show.photos}
          startIndex={show.startIndex}
          title={show.title}
          subtitle={show.subtitle}
          bw={show.bw}
          settings={settings}
          onExit={() => {
            setPhase("home");
            setShow(null);
          }}
        />
      )}
    </div>
  );
}
