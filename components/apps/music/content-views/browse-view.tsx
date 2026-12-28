"use client";

import { useSystemSettingsSafe } from "@/lib/system-settings-context";
import { wifiFetch } from "@/lib/wifi";
import { useEffect, useState } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { ChartItem, PlaylistTrack } from "../types";
import { useAudio } from "@/lib/music/audio-context";
import { WifiOff, ChevronLeft, ChevronRight, Play, Pause, Loader2 } from "lucide-react";

interface BrowseViewProps {
  isMobileView: boolean;
}

interface ChartGridProps {
  title: string;
  items: ChartItem[];
  isMobileView: boolean;
  loadingTrack: string | null;
  isItemPlaying: (item: ChartItem) => boolean;
  isItemActive: (item: ChartItem) => boolean;
  onPlay: (item: ChartItem) => void;
}

function SkeletonGrid({ isMobileView, count = 10 }: { isMobileView: boolean; count?: number }) {
  return (
    <div className="mb-8">
      <div className="h-5 w-24 bg-muted rounded animate-pulse mb-4" />
      <div
        className={cn(
          "grid gap-4",
          isMobileView ? "grid-cols-2" : "grid-cols-3 desktop:grid-cols-5"
        )}
      >
        {Array.from({ length: count }).map((_, i) => (
          <div key={i}>
            <div className="aspect-square rounded-lg bg-muted animate-pulse mb-2" />
            <div className="h-4 w-3/4 bg-muted rounded animate-pulse mb-1" />
            <div className="h-3 w-1/2 bg-muted rounded animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}

function BrowseSkeleton({ isMobileView }: { isMobileView: boolean }) {
  return (
    <div className={cn("p-6", isMobileView && "p-4 pb-20")}>
      {/* Carousel skeleton */}
      <div className="mb-8">
        <div className="relative overflow-hidden rounded-xl aspect-[21/9] bg-muted animate-pulse">
          {/* Gradient overlay placeholder */}
          <div className="absolute bottom-0 left-0 right-0 p-6">
            <div className="h-3 w-20 bg-white/20 rounded mb-2" />
            <div className="h-7 w-48 bg-white/20 rounded mb-2" />
            <div className="h-3 w-32 bg-white/20 rounded" />
          </div>
        </div>
      </div>

      {/* Top Songs skeleton */}
      <SkeletonGrid isMobileView={isMobileView} count={10} />

      {/* Top Albums skeleton */}
      <SkeletonGrid isMobileView={isMobileView} count={10} />
    </div>
  );
}

function ChartGrid({
  title,
  items,
  isMobileView,
  loadingTrack,
  isItemPlaying,
  isItemActive,
  onPlay,
}: ChartGridProps) {
  return (
    <div className="mb-8">
      <h2 className="text-lg font-semibold mb-4">{title}</h2>
      <div
        className={cn(
          "grid gap-4",
          isMobileView ? "grid-cols-2" : "grid-cols-3 desktop:grid-cols-5"
        )}
      >
        {items.map((item) => {
          const isPlaying = isItemPlaying(item);
          const isActive = isItemActive(item);
          return (
            <div
              key={item.id}
              onClick={() => onPlay(item)}
              className="group cursor-pointer"
            >
              <div className="relative aspect-square rounded-lg overflow-hidden mb-2 bg-muted">
                <Image
                  src={item.albumArt}
                  alt={item.name}
                  fill
                  className="object-cover"
                  unoptimized
                />
                <div
                  className={cn(
                    "absolute inset-0 transition-colors flex items-center justify-center",
                    isActive ? "bg-black/40" : "bg-black/0 can-hover:group-hover:bg-black/40"
                  )}
                >
                  {loadingTrack === item.id ? (
                    <Loader2 className="w-10 h-10 text-white animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="w-10 h-10 text-white" />
                  ) : isActive ? (
                    <Play className="w-10 h-10 text-white" />
                  ) : (
                    <Play className="w-10 h-10 text-white opacity-0 can-hover:group-hover:opacity-100 transition-opacity" />
                  )}
                </div>
              </div>
              <p className="text-sm font-medium truncate">{item.name}</p>
              <p className="text-xs text-muted-foreground truncate">
                {item.artist}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function BrowseView({ isMobileView }: BrowseViewProps) {
  const { play, pause, playbackState } = useAudio();
  const { wifiEnabled } = useSystemSettingsSafe();
  const [topAlbums, setTopAlbums] = useState<ChartItem[]>([]);
  const [topSongs, setTopSongs] = useState<ChartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [loadingTrack, setLoadingTrack] = useState<string | null>(null);
  const [playingItemId, setPlayingItemId] = useState<string | null>(null);

  useEffect(() => {
    if (!wifiEnabled) return;
    async function fetchCharts() {
      try {
        const [albumsRes, songsRes] = await Promise.all([
          wifiFetch("/api/music/charts?type=albums&limit=10"),
          wifiFetch("/api/music/charts?type=songs&limit=20"),
        ]);
        const albumsData = await albumsRes.json();
        const songsData = await songsRes.json();
        setTopAlbums(albumsData.items || []);
        setTopSongs(songsData.items || []);
      } catch (error) {
        console.error("Failed to fetch charts:", error);
      } finally {
        setLoading(false);
      }
    }
    fetchCharts();
  }, [wifiEnabled]);


  const handleCarouselPrev = () => {
    setCarouselIndex((prev) =>
      prev === 0 ? topAlbums.length - 1 : prev - 1
    );
  };

  const handleCarouselNext = () => {
    setCarouselIndex((prev) => (prev + 1) % topAlbums.length);
  };

  // Clear playingItemId when track is cleared (e.g., playback ends)
  useEffect(() => {
    if (!playbackState.currentTrack) {
      setPlayingItemId(null);
    }
  }, [playbackState.currentTrack]);

  // Check if an item is currently playing (or paused but selected)
  const isItemPlaying = (item: ChartItem) => {
    return playingItemId === item.id && playbackState.isPlaying;
  };

  const isItemActive = (item: ChartItem) => {
    return playingItemId === item.id && !!playbackState.currentTrack;
  };

  const handlePlayItem = async (item: ChartItem) => {
    // If this item is already playing, pause it
    if (playingItemId === item.id && playbackState.isPlaying) {
      pause();
      return;
    }

    // If this item was paused, resume it
    if (playingItemId === item.id && !playbackState.isPlaying && playbackState.currentTrack) {
      play(playbackState.currentTrack, playbackState.queue);
      return;
    }

    setLoadingTrack(item.id);
    try {
      // Search for track preview URL via server-side API
      const searchQuery = `${item.artist} ${item.name}`;
      const response = await wifiFetch(
        `/api/music/search?term=${encodeURIComponent(searchQuery)}&limit=5`
      );
      const data = await response.json();

      // Find best match from server response
      const results = data.results || [];
      const result = results.find(
        (r: { previewUrl?: string; trackName: string }) =>
          r.previewUrl &&
          r.trackName.toLowerCase().includes(item.name.toLowerCase().split(" ")[0])
      ) || results[0];

      if (result?.previewUrl) {
        const track: PlaylistTrack = {
          id: `itunes-${result.trackId}`,
          name: result.trackName,
          artist: result.artistName,
          album: result.collectionName,
          albumArt: result.artworkUrl100?.replace("100x100", "600x600") || item.albumArt,
          previewUrl: result.previewUrl,
          duration: Math.floor(result.trackTimeMillis / 1000),
        };
        setPlayingItemId(item.id);
        play(track, [track]);
      }
    } catch (error) {
      console.error("Failed to search track:", error);
    } finally {
      setLoadingTrack(null);
    }
  };

  if (!wifiEnabled) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
        <WifiOff className="mb-2 text-muted-foreground" size={44} strokeWidth={1.5} />
        <h2 className="text-lg font-semibold">No Internet Connection</h2>
        <p className="text-sm text-muted-foreground">Go to System Settings to check your connection.</p>
      </div>
    );
  }

  if (loading) {
    return (
      <ScrollArea className="h-full">
        <BrowseSkeleton isMobileView={isMobileView} />
      </ScrollArea>
    );
  }

  return (
    <ScrollArea className="h-full">
      <div className={cn("p-6", isMobileView && "p-4 pb-20")}>
        {/* Featured Carousel */}
        {topAlbums.length > 0 && (
          <div className="mb-8">
            <div className="relative group">
              {/* Carousel Container */}
              <div className="relative overflow-hidden rounded-xl aspect-[21/9] bg-muted">
                {topAlbums.map((album, index) => (
                  <div
                    key={album.id}
                    className={cn(
                      "absolute inset-0 transition-all duration-500 ease-in-out cursor-pointer",
                      index === carouselIndex
                        ? "opacity-100 translate-x-0"
                        : index < carouselIndex
                        ? "opacity-0 -translate-x-full"
                        : "opacity-0 translate-x-full"
                    )}
                    onClick={() => handlePlayItem(album)}
                  >
                    <Image
                      src={album.albumArt}
                      alt={album.name}
                      fill
                      className="object-cover"
                      unoptimized
                      priority={index === 0}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                    <div className="absolute bottom-0 left-0 right-0 p-6">
                      <p className="text-white/70 text-sm font-medium mb-1">
                        {album.artist}
                      </p>
                      <h2 className="text-white text-2xl desktop:text-3xl font-bold mb-1">
                        {album.name}
                      </h2>
                      <p className="text-white/60 text-sm">
                        {album.genre} · {album.releaseDate}
                      </p>
                    </div>
                    {loadingTrack === album.id && (
                      <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                        <Loader2 className="w-10 h-10 animate-spin text-white" />
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Navigation Arrows */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleCarouselPrev();
                }}
                className="absolute left-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/50 text-white flex items-center justify-center opacity-0 can-hover:group-hover:opacity-100 transition-opacity hover:bg-black/70"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleCarouselNext();
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/50 text-white flex items-center justify-center opacity-0 can-hover:group-hover:opacity-100 transition-opacity hover:bg-black/70"
              >
                <ChevronRight className="w-6 h-6" />
              </button>

              {/* Dots */}
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1.5">
                {topAlbums.map((_, index) => (
                  <button
                    key={index}
                    onClick={(e) => {
                      e.stopPropagation();
                      setCarouselIndex(index);
                    }}
                    className={cn(
                      "w-1.5 h-1.5 rounded-full transition-colors",
                      index === carouselIndex
                        ? "bg-white"
                        : "bg-white/40 can-hover:hover:bg-white/60"
                    )}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        <ChartGrid
          title="Top Songs"
          items={topSongs}
          isMobileView={isMobileView}
          loadingTrack={loadingTrack}
          isItemPlaying={isItemPlaying}
          isItemActive={isItemActive}
          onPlay={handlePlayItem}
        />

        <ChartGrid
          title="Top Albums"
          items={topAlbums}
          isMobileView={isMobileView}
          loadingTrack={loadingTrack}
          isItemPlaying={isItemPlaying}
          isItemActive={isItemActive}
          onPlay={handlePlayItem}
        />
      </div>
    </ScrollArea>
  );
}
