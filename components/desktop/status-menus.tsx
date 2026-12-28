"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import {
  Wifi,
  WifiOff,
  Lock,
  ChevronRight,
  Bluetooth,
  Sun,
  Volume2,
  Battery,
  Smartphone,
  Moon,
  BedDouble,
  Atom,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Check,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useSystemSettings, FocusMode } from "@/lib/system-settings-context";
import { useClickOutside } from "@/lib/hooks/use-click-outside";
import { useAudio } from "@/lib/music/audio-context";
import { DEFAULT_TRACK } from "@/components/apps/music/data";

// AirDrop icon (concentric arcs)
function AirDropIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 18a6 6 0 0 0 0-12" />
      <path d="M12 14a2 2 0 0 0 0-4" />
      <path d="M12 22a10 10 0 0 0 0-20" />
    </svg>
  );
}

// Shared menu container style - matching Apple menu exactly
const menuContainerClass = "absolute top-7 rounded-lg bg-white/95 dark:bg-zinc-800/95 backdrop-blur-xl shadow-2xl border border-black/10 dark:border-white/10 py-1 z-[70] overflow-hidden";

// Small toggle switch component
function Toggle({ enabled, onChange }: { enabled: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!enabled)}
      className={cn(
        "w-8 h-5 rounded-full transition-colors relative shrink-0",
        enabled ? "bg-blue-500" : "bg-gray-300 dark:bg-gray-600"
      )}
    >
      <div
        className={cn(
          "absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform",
          enabled ? "translate-x-3.5" : "translate-x-0.5"
        )}
      />
    </button>
  );
}

function MenuDivider() {
  return <div className="my-1 border-t border-black/10 dark:border-white/10" />;
}

// Battery Menu
interface BatteryMenuProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSettings?: () => void;
  lowPowerMode: boolean;
  onLowPowerModeChange: (enabled: boolean) => void;
}

export function BatteryMenu({
  isOpen,
  onClose,
  onOpenSettings,
  lowPowerMode,
  onLowPowerModeChange,
}: BatteryMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  useClickOutside(menuRef, onClose, isOpen);

  if (!isOpen) return null;

  return (
    <div ref={menuRef} className={cn(menuContainerClass, "w-[248px]")} style={{ right: "130px" }}>
      {/* Battery header */}
      <div className="flex items-center justify-between px-3.5 pb-0.5 pt-1.5">
        <span className="text-[13px] font-semibold leading-5">Battery</span>
        <span className="text-[13px] leading-5">97%</span>
      </div>

      <div className="px-3.5 pb-1 pt-0.5">
        <span className="text-[11px] leading-4 text-muted-foreground">Power Source: Battery</span>
      </div>

      <MenuDivider />

      {/* Energy Mode */}
      <div className="px-3.5 pb-0.5 pt-1">
        <span className="text-[11px] font-medium leading-4 text-muted-foreground">Energy Mode</span>
      </div>

      <button
        onClick={() => onLowPowerModeChange(!lowPowerMode)}
        aria-pressed={lowPowerMode}
        className="group mx-1.5 flex w-[calc(100%_-_0.75rem)] items-center justify-between rounded-[5px] px-2 py-1 transition-colors can-hover:hover:bg-[#0A7CFF] can-hover:hover:text-white"
      >
        <div className="flex items-center gap-2.5">
          <Battery
            className={cn(
              "h-4 w-4 text-muted-foreground can-hover:group-hover:text-white",
              lowPowerMode && "fill-yellow-400/35 text-yellow-500"
            )}
            strokeWidth={1.75}
          />
          <span className="text-[13px] leading-5">Low Power</span>
        </div>
        {lowPowerMode && <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />}
      </button>

      <MenuDivider />

      <div className="px-3.5 py-1">
        <span className="text-[11px] leading-4 text-muted-foreground">No Apps Using Significant Energy</span>
      </div>

      <MenuDivider />

      <button
        onClick={() => {
          onClose();
          onOpenSettings?.();
        }}
        className="mx-1.5 w-[calc(100%_-_0.75rem)] rounded-[5px] px-2 py-1 text-left text-[13px] leading-5 transition-colors can-hover:hover:bg-[#0A7CFF] can-hover:hover:text-white"
      >
        Battery Settings&hellip;
      </button>
    </div>
  );
}

// Other networks from desktop settings
const otherNetworks = [
  { name: "DIRECT-7A-HP OfficeJet Pro 9730e" },
  { name: "Xfinity Wifi" },
  { name: "Xfinity Mobile" },
];

// Wi-Fi Menu
interface WifiMenuProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenWifiSettings?: () => void;
}

export function WifiMenu({ isOpen, onClose, onOpenWifiSettings }: WifiMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const { wifiEnabled, setWifiEnabled } = useSystemSettings();
  const [showOtherNetworks, setShowOtherNetworks] = useState(false);

  useClickOutside(menuRef, onClose, isOpen);

  if (!isOpen) return null;

  return (
    <div ref={menuRef} className={cn(menuContainerClass, "w-56")} style={{ right: "100px" }}>
      {/* Wi-Fi header with toggle */}
      <div className="flex items-center justify-between px-3 py-1.5">
        <span className="text-xs font-semibold">Wi-Fi</span>
        <Toggle enabled={wifiEnabled} onChange={setWifiEnabled} />
      </div>

      {wifiEnabled && (
        <>
          <MenuDivider />

          {/* Personal Hotspot */}
          <div className="px-3 py-1">
            <span className="text-xs font-semibold text-muted-foreground">Personal Hotspot</span>
          </div>

          <div className="flex items-center gap-2 px-3 py-1.5 can-hover:hover:bg-blue-500 can-hover:hover:text-white transition-colors cursor-pointer group">
            <div className="flex items-center justify-center w-6 h-6 rounded-full bg-green-500">
              <Smartphone className="w-3 h-3 text-white" />
            </div>
            <span className="text-xs flex-1">alana&apos;s iphone</span>
            <div className="flex items-center gap-1 text-muted-foreground can-hover:group-hover:text-white/70">
              <div className="flex items-end gap-px h-2.5">
                <div className="w-0.5 h-1 bg-current rounded-full" />
                <div className="w-0.5 h-1.5 bg-current rounded-full" />
                <div className="w-0.5 h-2 bg-current rounded-full" />
                <div className="w-0.5 h-2.5 bg-current rounded-full" />
              </div>
              <span className="text-xs ml-0.5">5G</span>
            </div>
          </div>

          <MenuDivider />

          {/* Known Network */}
          <div className="px-3 py-1">
            <span className="text-xs font-semibold text-muted-foreground">Known Network</span>
          </div>

          <div className="flex items-center gap-2 px-3 py-1.5 can-hover:hover:bg-blue-500 can-hover:hover:text-white transition-colors cursor-pointer group">
            <div className="flex items-center justify-center w-6 h-6 rounded-full bg-blue-500">
              <Wifi className="w-3 h-3 text-white" />
            </div>
            <span className="text-xs flex-1">basecase</span>
            <Lock className="w-3 h-3 text-muted-foreground can-hover:group-hover:text-white/70" />
          </div>

          <MenuDivider />

          {/* Other Networks */}
          <button
            onClick={() => setShowOtherNetworks(!showOtherNetworks)}
            className="w-full flex items-center justify-between px-3 py-1.5 text-xs hover:bg-blue-500 hover:text-white transition-colors group"
          >
            <span>Other Networks</span>
            <ChevronRight className={cn(
              "w-3 h-3 text-muted-foreground can-hover:group-hover:text-white/70 transition-transform",
              showOtherNetworks && "rotate-90"
            )} />
          </button>

          {showOtherNetworks && (
            <div className="pl-2">
              {otherNetworks.map((network) => (
                <div
                  key={network.name}
                  className="flex items-center gap-2 px-3 py-1.5 can-hover:hover:bg-blue-500 can-hover:hover:text-white transition-colors cursor-pointer group"
                >
                  <Wifi className="w-3 h-3 text-muted-foreground can-hover:group-hover:text-white/70" />
                  <span className="text-xs flex-1 truncate">{network.name}</span>
                  <Lock className="w-3 h-3 text-muted-foreground can-hover:group-hover:text-white/70" />
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <MenuDivider />

      <button
        onClick={() => {
          onOpenWifiSettings?.();
          onClose();
        }}
        className="w-full px-3 py-1.5 text-xs text-left hover:bg-blue-500 hover:text-white transition-colors"
      >
        Wi-Fi Settings...
      </button>
    </div>
  );
}

// Control Center Menu
interface ControlCenterMenuProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSettings?: () => void;
}

// Focus mode display names and icons
const focusModeConfig: Record<
  Exclude<FocusMode, "off">,
  { name: string; icon: React.ReactNode; activeClassName: string }
> = {
  doNotDisturb: {
    name: "Do Not Disturb",
    icon: <Moon className="w-4 h-4" />,
    activeClassName: "bg-violet-500",
  },
  sleep: {
    name: "Sleep",
    icon: <BedDouble className="w-4 h-4" />,
    activeClassName: "bg-teal-500",
  },
  reduceInterruptions: {
    name: "Reduce Interruptions",
    icon: <Atom className="w-4 h-4" />,
    activeClassName: "bg-fuchsia-500",
  },
};

function formatFocusTileStatus(focusEndsAt: number | null): string {
  if (focusEndsAt === null) return "On";

  return `Until ${new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(focusEndsAt)}`;
}

export function ControlCenterMenu({ isOpen, onClose }: ControlCenterMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [showFocusMenu, setShowFocusMenu] = useState(false);
  const { brightness, setBrightness, volume, setVolume, wifiEnabled, setWifiEnabled, bluetoothEnabled, setBluetoothEnabled, airdropMode, setAirdropMode, focusMode, setFocusMode, focusEndsAt } = useSystemSettings();
  const { playbackState, pause, resume, play, next, previous } = useAudio();

  // Use current track or default track
  const displayTrack = playbackState.currentTrack || DEFAULT_TRACK;
  const isPlaying = playbackState.isPlaying;
  const hasCurrentTrack = !!playbackState.currentTrack;

  // Disable navigation when there's only one track in the queue
  const canNavigate = playbackState.queue.length > 1;
  const canGoPrevious = canNavigate && playbackState.queueIndex > 0;
  const canGoNext = canNavigate && (playbackState.queueIndex < playbackState.queue.length - 1 || playbackState.repeatMode === "all");

  useClickOutside(menuRef, onClose, isOpen);

  if (!isOpen) return null;

  const toggleAirdrop = () => {
    setAirdropMode(airdropMode === "contacts" ? "everyone" : "contacts");
  };

  const handleFocusSelect = (mode: FocusMode) => {
    // If clicking the active mode, turn it off; otherwise set the new mode
    setFocusMode(focusMode === mode ? "off" : mode);
    setShowFocusMenu(false);
  };

  return (
    <div ref={menuRef} className={cn(menuContainerClass, "w-80 p-2 overflow-visible")} style={{ right: "70px" }}>
      {/* Top section: two columns */}
      <div className="grid grid-cols-2 gap-1.5 mb-1.5">
        {/* Left column: Wi-Fi, Bluetooth, AirDrop */}
        <div className="bg-black/5 dark:bg-white/10 rounded-md p-2 space-y-2">
          {/* Wi-Fi */}
          <button
            onClick={() => setWifiEnabled(!wifiEnabled)}
            className="flex items-center gap-2 w-full"
          >
            <div className={cn(
              "flex items-center justify-center w-6 h-6 rounded-full",
              wifiEnabled ? "bg-blue-500" : "bg-black/10 dark:bg-white/10"
            )}>
              {wifiEnabled ? <Wifi className="h-3.5 w-3.5 text-white" /> : <WifiOff className="h-3.5 w-3.5" />}
            </div>
            <div className="text-left min-w-0">
              <div className="text-xs font-medium truncate">Wi-Fi</div>
              <div className="text-[10px] truncate text-muted-foreground">
                {wifiEnabled ? "basecase" : "Off"}
              </div>
            </div>
          </button>

          {/* Bluetooth */}
          <button
            onClick={() => setBluetoothEnabled(!bluetoothEnabled)}
            className="flex items-center gap-2 w-full"
          >
            <div className={cn(
              "flex items-center justify-center w-6 h-6 rounded-full",
              bluetoothEnabled ? "bg-blue-500" : "bg-black/10 dark:bg-white/10"
            )}>
              <Bluetooth className={cn("w-3.5 h-3.5", bluetoothEnabled ? "text-white" : "")} />
            </div>
            <div className="text-left min-w-0">
              <div className="text-xs font-medium truncate">Bluetooth</div>
              <div className="text-[10px] truncate text-muted-foreground">
                {bluetoothEnabled ? "On" : "Off"}
              </div>
            </div>
          </button>

          {/* AirDrop */}
          <button
            onClick={toggleAirdrop}
            className="flex items-center gap-2 w-full"
          >
            <div className="flex items-center justify-center w-6 h-6 rounded-full bg-blue-500">
              <AirDropIcon className="w-3.5 h-3.5 text-white" />
            </div>
            <div className="text-left min-w-0">
              <div className="text-xs font-medium truncate">AirDrop</div>
              <div className="text-[10px] truncate text-muted-foreground">
                {airdropMode === "contacts" ? "Contacts Only" : "Everyone"}
              </div>
            </div>
          </button>
        </div>

        {/* Right column: Music, Focus */}
        <div className="space-y-1.5">
          {/* Now Playing Widget */}
          <div className="bg-black/5 dark:bg-white/10 rounded-md p-2">
            <div className="flex items-center gap-2">
              {/* Album Art */}
              <div className="relative w-9 h-9 rounded overflow-hidden bg-muted flex-shrink-0">
                <Image
                  src={displayTrack.albumArt}
                  alt={displayTrack.album}
                  fill
                  className="object-cover"
                  unoptimized
                />
              </div>
              {/* Track Info */}
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-medium truncate">{displayTrack.name}</p>
                <p className="text-[10px] text-muted-foreground truncate">
                  {displayTrack.artist}
                </p>
              </div>
            </div>
            {/* Playback Controls */}
            <div className="flex items-center justify-center gap-3 mt-1.5">
              <button
                onClick={previous}
                disabled={!canGoPrevious}
                className={cn(
                  "p-0.5 rounded transition-colors",
                  canGoPrevious
                    ? "text-muted-foreground can-hover:hover:text-foreground"
                    : "text-muted-foreground/30 cursor-not-allowed"
                )}
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => {
                  if (isPlaying) {
                    pause();
                  } else if (hasCurrentTrack) {
                    resume();
                  } else {
                    // No current track - play the default track
                    play(DEFAULT_TRACK, [DEFAULT_TRACK]);
                  }
                }}
                className="p-0.5 rounded text-foreground hover:text-foreground/80 transition-colors"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
              </button>
              <button
                onClick={next}
                disabled={!canGoNext}
                className={cn(
                  "p-0.5 rounded transition-colors",
                  canGoNext
                    ? "text-muted-foreground can-hover:hover:text-foreground"
                    : "text-muted-foreground/30 cursor-not-allowed"
                )}
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Focus tile */}
          <div className="relative">
            <button
              onClick={() => setShowFocusMenu(!showFocusMenu)}
              className="flex items-center gap-2 p-2 rounded-md transition-colors bg-black/5 dark:bg-white/10 w-full"
            >
              <div className={cn(
                "flex items-center justify-center w-6 h-6 rounded-full",
                focusMode !== "off"
                  ? focusModeConfig[focusMode].activeClassName
                  : "bg-black/10 dark:bg-white/10"
              )}>
                {focusMode === "off" ? (
                  <Moon className="w-3.5 h-3.5" />
                ) : (
                  <span className="text-white">
                    {focusModeConfig[focusMode].icon}
                  </span>
                )}
              </div>
              <div className="text-left min-w-0">
                <div className="text-xs font-medium truncate">
                  {focusMode === "off"
                    ? "Focus"
                    : focusModeConfig[focusMode].name}
                </div>
                <div className="text-[10px] truncate text-muted-foreground">
                  {focusMode === "off"
                    ? "Off"
                    : formatFocusTileStatus(focusEndsAt)}
                </div>
              </div>
            </button>

            {/* Focus submenu */}
            {showFocusMenu && (
              <div className="absolute left-0 top-full mt-1 w-40 bg-white/95 dark:bg-zinc-800/95 backdrop-blur-xl rounded-md shadow-lg border border-black/10 dark:border-white/10 py-1 z-10">
                <div className="px-2 py-1 text-xs font-semibold text-muted-foreground">Focus</div>
                {(Object.keys(focusModeConfig) as Exclude<FocusMode, "off">[]).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => handleFocusSelect(mode)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 text-left hover:bg-blue-500 hover:text-white transition-colors"
                  >
                    <div className={cn(
                      "flex items-center justify-center w-5 h-5 rounded-full",
                      focusMode === mode
                        ? `${focusModeConfig[mode].activeClassName} text-white`
                        : "bg-black/10 dark:bg-white/10"
                    )}>
                      {focusModeConfig[mode].icon}
                    </div>
                    <span className="text-xs">{focusModeConfig[mode].name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Display slider - full width */}
      <div className="bg-black/5 dark:bg-white/10 rounded-md p-2 mb-1.5">
        <div className="text-xs font-medium mb-1.5">Display</div>
        <div className="flex items-center gap-2">
          <Sun className="w-3 h-3 text-muted-foreground shrink-0" />
          <input
            type="range"
            min="0"
            max="100"
            value={brightness}
            onChange={(e) => setBrightness(Number(e.target.value))}
            className="flex-1 h-1 bg-black/10 dark:bg-white/20 rounded-full appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-md"
          />
          <Sun className="w-4 h-4 shrink-0" />
        </div>
      </div>

      {/* Sound slider - full width */}
      <div className="bg-black/5 dark:bg-white/10 rounded-md p-2">
        <div className="text-xs font-medium mb-1.5">Sound</div>
        <div className="flex items-center gap-2">
          <Volume2 className="w-3 h-3 text-muted-foreground shrink-0" />
          <input
            type="range"
            min="0"
            max="100"
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="flex-1 h-1 bg-black/10 dark:bg-white/20 rounded-full appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-md"
          />
          <Volume2 className="w-4 h-4 shrink-0" />
        </div>
      </div>
    </div>
  );
}
