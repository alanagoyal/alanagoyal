"use client";

import { useSystemSettingsSafe } from "@/lib/system-settings-context";
import { wifiFetch } from "@/lib/wifi";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Droplets,
  Eye,
  Search,
  Sun,
  SunMedium,
  Sunrise,
  Sunset,
  Trash2,
  Wind,
  X,
} from "lucide-react";
import { WindowNavShell, WindowNavSpacer } from "@/components/window-nav-shell";
import { WindowControls } from "@/components/window-controls";
import { ScrollArea } from "@/components/ui/scroll-area";
import { WeatherSceneEffects } from "@/components/apps/weather/weather-scene-effects";
import {
  buildOpenMeteoForecastUrl,
  formatWeatherTemperature,
  formatWeatherVisibility,
  getUvIndexLabel,
  getWeatherDescription,
  getWeatherIconName,
  getWeatherCitySelectionAfterRemoval,
  getNextWeatherSearchResultIndex,
  type WeatherMood,
  getWeatherScene,
  type WeatherScene,
  type WeatherTemperatureUnit,
} from "@/lib/weather";
import {
  loadWeatherCustomCities,
  loadWeatherDataCache,
  loadWeatherSelectedCity,
  saveWeatherCustomCities,
  saveWeatherDataCache,
  saveWeatherSelectedCity,
  type WeatherCachedHourForecast as HourForecast,
  type WeatherCachedDailyForecast as DailyForecast,
  type WeatherDataCache,
  type WeatherCustomCity,
} from "@/lib/sidebar-persistence";
import { useWindowFocus } from "@/lib/window-focus-context";
import { cn } from "@/lib/utils";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";

interface WeatherAppProps {
  inShell?: boolean;
  temperatureUnit: WeatherTemperatureUnit;
}

interface OpenMeteoResponse {
  current: {
    time?: string;
    temperature_2m: number;
    weather_code: number;
    apparent_temperature: number;
    relative_humidity_2m: number;
    wind_speed_10m: number;
    uv_index?: number;
    visibility?: number;
  };
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_probability_max: number[];
    sunrise?: string[];
    sunset?: string[];
  };
  hourly: {
    time: string[];
    temperature_2m: number[];
    weather_code: number[];
    precipitation_probability: number[];
  };
}

interface OpenMeteoGeocodingResponse {
  results?: Array<{
    name: string;
    id?: number;
    country?: string;
    country_code?: string;
    admin1?: string;
    latitude: number;
    longitude: number;
  }>;
}

interface CityWeather {
  cityId: string;
  cityName: string;
  currentTime: string;
  currentTemp: number;
  weatherCode: number;
  high: number;
  low: number;
  feelsLike: number;
  humidity: number;
  windMph: number;
  uvIndex: number | null;
  visibilityMeters: number | null;
  sunrise: string;
  sunset: string;
  hourly: HourForecast[];
  daily: DailyForecast[];
  updatedAt: Date;
}

type CityConfig = WeatherCustomCity;

function restoreWeatherDataFromCache(cache: WeatherDataCache): Record<string, CityWeather> {
  const restored: Record<string, CityWeather> = {};

  for (const [cityId, weather] of Object.entries(cache)) {
    const updatedAt = new Date(weather.updatedAt);
    if (Number.isNaN(updatedAt.getTime())) continue;

    restored[cityId] = {
      cityId: weather.cityId,
      cityName: weather.cityName,
      currentTime: weather.currentTime,
      currentTemp: weather.currentTemp,
      weatherCode: weather.weatherCode,
      high: weather.high,
      low: weather.low,
      feelsLike: weather.feelsLike,
      humidity: weather.humidity,
      windMph: weather.windMph,
      uvIndex: weather.uvIndex ?? null,
      visibilityMeters: weather.visibilityMeters ?? null,
      sunrise: weather.sunrise ?? "",
      sunset: weather.sunset ?? "",
      hourly: weather.hourly,
      daily: weather.daily,
      updatedAt,
    };
  }

  return restored;
}

function serializeWeatherDataForCache(weatherByCity: Record<string, CityWeather>): WeatherDataCache {
  const cache: WeatherDataCache = {};

  for (const [cityId, weather] of Object.entries(weatherByCity)) {
    cache[cityId] = {
      cityId: weather.cityId,
      cityName: weather.cityName,
      currentTime: weather.currentTime,
      currentTemp: weather.currentTemp,
      weatherCode: weather.weatherCode,
      high: weather.high,
      low: weather.low,
      feelsLike: weather.feelsLike,
      humidity: weather.humidity,
      windMph: weather.windMph,
      uvIndex: weather.uvIndex,
      visibilityMeters: weather.visibilityMeters,
      sunrise: weather.sunrise,
      sunset: weather.sunset,
      hourly: weather.hourly,
      daily: weather.daily,
      updatedAt: weather.updatedAt.toISOString(),
    };
  }

  return cache;
}

const DEFAULT_CITIES: CityConfig[] = [
  { id: "san-francisco", name: "San Francisco", latitude: 37.78, longitude: -122.42 },
  { id: "seattle", name: "Seattle", latitude: 47.61, longitude: -122.33 },
  { id: "los-angeles", name: "Los Angeles", latitude: 34.05, longitude: -118.24 },
  { id: "new-york", name: "New York", latitude: 40.71, longitude: -74.01 },
  { id: "london", name: "London", latitude: 51.51, longitude: -0.13 },
  { id: "paris", name: "Paris", latitude: 48.86, longitude: 2.35 },
];

const OPEN_METEO_GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const WEATHER_FETCH_MAX_RETRIES = 2;
const WEATHER_FETCH_BASE_RETRY_MS = 450;
const WEATHER_FETCH_MAX_RETRY_MS = 5000;
const WEATHER_FETCH_BATCH_SIZE = 3;

type WeatherScenePreviewMode = "auto" | WeatherMood;

const WEATHER_SCENE_PREVIEW_OPTIONS: WeatherScenePreviewMode[] = [
  "auto",
  "clear",
  "cloudy",
  "fog",
  "rain",
  "snow",
  "thunder",
];
const WEATHER_SCENE_PREVIEW_ENABLED = process.env.NODE_ENV !== "production";

function getSceneCodeOverride(mood: WeatherScenePreviewMode): number | null {
  if (mood === "clear") return 0;
  if (mood === "cloudy") return 3;
  if (mood === "fog") return 45;
  if (mood === "rain") return 63;
  if (mood === "snow") return 71;
  if (mood === "thunder") return 95;
  return null;
}

function toCityId(name: string, latitude: number, longitude: number): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${slug}-${Math.round(latitude * 100)}-${Math.round(longitude * 100)}`;
}

function parseCustomCityName(result: NonNullable<OpenMeteoGeocodingResponse["results"]>[number]): string {
  const parts = [result.name, result.admin1, result.country].filter(Boolean);
  const uniqueParts: string[] = [];
  for (const part of parts) {
    if (!part) continue;
    if (!uniqueParts.includes(part)) {
      uniqueParts.push(part);
    }
  }
  return uniqueParts.join(", ");
}

function getCityCoordinateKey(city: Pick<CityConfig, "latitude" | "longitude">): string {
  return `${city.latitude.toFixed(2)}:${city.longitude.toFixed(2)}`;
}

function findMatchingCity(cities: CityConfig[], target: CityConfig): CityConfig | null {
  const targetKey = getCityCoordinateKey(target);
  return cities.find((city) => getCityCoordinateKey(city) === targetKey) ?? null;
}

const DEFAULT_WEATHER_BACKGROUND = "linear-gradient(180deg, #2e5786 0%, #3f6998 44%, #537cad 100%)";

async function geocodeCities(query: string): Promise<CityConfig[]> {
  const params = new URLSearchParams({
    name: query,
    count: "8",
    language: "en",
    format: "json",
  });
  const res = await wifiFetch(`${OPEN_METEO_GEOCODING_URL}?${params.toString()}`);
  if (!res.ok) return [];
  const data = (await res.json()) as OpenMeteoGeocodingResponse;
  const seenCoordinates = new Set<string>();
  const results: CityConfig[] = [];

  for (const result of data.results ?? []) {
    const name = parseCustomCityName(result);
    const latitude = result.latitude;
    const longitude = result.longitude;
    const key = getCityCoordinateKey({ latitude, longitude });
    if (seenCoordinates.has(key)) continue;
    seenCoordinates.add(key);

    results.push({
      id: toCityId(name, latitude, longitude),
      name,
      latitude,
      longitude,
    });
  }

  return results;
}

function WeatherIcon({ code, className }: { code: number; className?: string }) {
  switch (getWeatherIconName(code)) {
    case "sun":
      return <Sun className={className} />;
    case "cloud":
      return <Cloud className={className} />;
    case "fog":
      return <CloudFog className={className} />;
    case "drizzle":
      return <CloudDrizzle className={className} />;
    case "rain":
      return <CloudRain className={className} />;
    case "snow":
      return <CloudSnow className={className} />;
    case "thunder":
      return <CloudLightning className={className} />;
    default:
      return <Cloud className={className} />;
  }
}

function parseDateOnly(dateString: string): Date {
  const [year, month, day] = dateString.split("-").map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

function formatHourLabel(iso: string): string {
  const rawHour = Number(iso.split("T")[1]?.slice(0, 2));
  if (!Number.isFinite(rawHour)) return "--";
  if (rawHour === 0) return "12AM";
  if (rawHour === 12) return "12PM";
  return rawHour > 12 ? `${rawHour - 12}PM` : `${rawHour}AM`;
}

function formatCityClock(iso: string): string {
  if (!iso) return "--:--";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "--:--";
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function formatLocalSolarTime(iso: string): string {
  const time = iso.split("T")[1];
  if (!time) return "--";
  const [hoursString, minutesString] = time.split(":");
  const hours = Number(hoursString);
  const minutes = Number(minutesString);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return "--";
  const displayHour = hours % 12 || 12;
  const period = hours >= 12 ? "PM" : "AM";
  return `${displayHour}:${String(minutes).padStart(2, "0")} ${period}`;
}

function formatUpdatedTime(value: Date): string {
  return value.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function formatWeekday(dateString: string, index: number): string {
  if (index === 0) return "Today";
  return parseDateOnly(dateString).toLocaleDateString("en-US", { weekday: "short" });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function parseRetryAfterMs(value: string | null): number | null {
  if (!value) return null;

  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, WEATHER_FETCH_MAX_RETRY_MS);
  }

  const retryDate = Date.parse(value);
  if (Number.isFinite(retryDate)) {
    const delay = retryDate - Date.now();
    if (delay > 0) {
      return Math.min(delay, WEATHER_FETCH_MAX_RETRY_MS);
    }
  }

  return null;
}

function getRetryDelayMs(attempt: number): number {
  const exponentialDelay = WEATHER_FETCH_BASE_RETRY_MS * (2 ** attempt);
  const jitter = Math.floor(Math.random() * 180);
  return Math.min(exponentialDelay + jitter, WEATHER_FETCH_MAX_RETRY_MS);
}

function isRetryableWeatherStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

async function fetchCityWeather(city: CityConfig): Promise<CityWeather> {
  const requestUrl = buildOpenMeteoForecastUrl({
    latitude: city.latitude,
    longitude: city.longitude,
    currentFields: [
      "temperature_2m",
      "weather_code",
      "apparent_temperature",
      "relative_humidity_2m",
      "wind_speed_10m",
      "uv_index",
      "visibility",
    ],
    dailyFields: [
      "weather_code",
      "temperature_2m_max",
      "temperature_2m_min",
      "precipitation_probability_max",
      "sunrise",
      "sunset",
    ],
    hourlyFields: ["temperature_2m", "weather_code", "precipitation_probability"],
    forecastDays: 10,
  });

  let res: Response | null = null;
  for (let attempt = 0; attempt <= WEATHER_FETCH_MAX_RETRIES; attempt += 1) {
    try {
      res = await wifiFetch(requestUrl);
    } catch {
      if (attempt >= WEATHER_FETCH_MAX_RETRIES) {
        throw new Error(`Weather request failed for ${city.name}: network error`);
      }
      await sleep(getRetryDelayMs(attempt));
      continue;
    }

    if (res.ok) {
      break;
    }

    const shouldRetry = attempt < WEATHER_FETCH_MAX_RETRIES && isRetryableWeatherStatus(res.status);
    if (shouldRetry) {
      const retryAfterDelay = parseRetryAfterMs(res.headers.get("retry-after"));
      await sleep(retryAfterDelay ?? getRetryDelayMs(attempt));
      continue;
    }

    throw new Error(`Weather request failed for ${city.name}: ${res.status}`);
  }

  if (!res || !res.ok) {
    throw new Error(`Weather request failed for ${city.name}: unavailable`);
  }

  const data = (await res.json()) as OpenMeteoResponse;
  const now = Date.now();
  const firstUpcomingHourIndex = data.hourly.time.findIndex(
    (time) => new Date(time).getTime() >= now
  );
  const startHourIndex = firstUpcomingHourIndex === -1 ? 0 : firstUpcomingHourIndex;

  const hourly = data.hourly.time.slice(startHourIndex, startHourIndex + 10).map((time, index) => {
    const sourceIndex = startHourIndex + index;
    return {
      time,
      temperature: data.hourly.temperature_2m[sourceIndex] ?? 0,
      weatherCode: data.hourly.weather_code[sourceIndex] ?? 0,
      precipitationChance: data.hourly.precipitation_probability[sourceIndex] ?? 0,
    };
  });

  const daily = data.daily.time.slice(0, 10).map((date, index) => ({
    date,
    high: data.daily.temperature_2m_max[index] ?? 0,
    low: data.daily.temperature_2m_min[index] ?? 0,
    weatherCode: data.daily.weather_code[index] ?? 0,
    precipitationChance: data.daily.precipitation_probability_max[index] ?? 0,
  }));

  return {
    cityId: city.id,
    cityName: city.name,
    currentTime: data.current.time ?? data.hourly.time[startHourIndex] ?? "",
    currentTemp: data.current.temperature_2m,
    weatherCode: data.current.weather_code,
    high: daily[0]?.high ?? data.current.temperature_2m,
    low: daily[0]?.low ?? data.current.temperature_2m,
    feelsLike: data.current.apparent_temperature,
    humidity: data.current.relative_humidity_2m,
    windMph: data.current.wind_speed_10m,
    uvIndex: data.current.uv_index ?? null,
    visibilityMeters: data.current.visibility ?? null,
    sunrise: data.daily.sunrise?.[0] ?? "",
    sunset: data.daily.sunset?.[0] ?? "",
    hourly,
    daily,
    updatedAt: new Date(),
  };
}

function SidebarCityItem({
  cityName,
  weather,
  scene,
  isSelected,
  temperatureUnit,
  onSelect,
  onDelete,
}: {
  cityName: string;
  weather: CityWeather | null;
  scene: WeatherScene | null;
  isSelected: boolean;
  temperatureUnit: WeatherTemperatureUnit;
  onSelect: () => void;
  onDelete?: () => void;
}) {
  const timeLabel = weather ? formatCityClock(weather.currentTime) : "--:--";
  const descriptionLabel = weather ? getWeatherDescription(weather.weatherCode) : "Loading...";
  const temperatureLabel = weather
    ? formatWeatherTemperature(weather.currentTemp, temperatureUnit)
    : "--";
  const highLowLabel = weather
    ? `H:${formatWeatherTemperature(weather.high, temperatureUnit)} L:${formatWeatherTemperature(weather.low, temperatureUnit)}`
    : "H:-- L:--";

  const cityButton = (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "relative w-full max-w-full overflow-hidden rounded-lg px-2.5 py-1.5 h-[70px] text-left transition-colors text-white/95 backdrop-blur-sm [text-shadow:0_1px_2px_rgba(6,14,30,0.5)]",
        "bg-white/[0.07]",
        isSelected &&
          "bg-white/[0.15] shadow-[inset_0_0_0_2px_rgba(138,186,236,0.42),0_0_0_1px_rgba(76,141,209,0.72),0_8px_18px_rgba(7,31,63,0.22)]"
      )}
      style={{ background: scene?.background ?? DEFAULT_WEATHER_BACKGROUND }}
    >
      {scene && <WeatherSceneEffects scene={scene} surface="preview" />}
      <div className="relative z-[1] grid min-w-0 grid-cols-[minmax(0,1fr)_96px] items-start gap-2">
        <div className="min-w-0">
          <p className="truncate whitespace-nowrap text-base font-medium">{cityName}</p>
          <p
            className={cn(
              "text-xs",
              isSelected ? "text-white/90" : "text-white/76"
            )}
          >
            {timeLabel}
          </p>
          <p
            className={cn(
              "text-xs truncate",
              isSelected ? "text-white/95" : "text-white/84"
            )}
          >
            {descriptionLabel}
          </p>
        </div>
        <div className="text-right">
          <p className="truncate text-4xl font-light leading-none">{temperatureLabel}</p>
          <p
            className={cn(
              "truncate text-[10px]",
              isSelected ? "text-white/90" : "text-white/78"
            )}
          >
            {highLowLabel}
          </p>
        </div>
      </div>
    </button>
  );

  if (!onDelete) return cityButton;

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{cityButton}</ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem
          className="text-red-600 focus:rounded-md focus:bg-[#0A7CFF] focus:text-white"
          onClick={onDelete}
        >
          <Trash2 className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden />
          <span>Delete</span>
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

function WeatherScenePreviewControls({
  value,
  onChange,
  backgroundOnly,
  onToggleBackgroundOnly,
}: {
  value: WeatherScenePreviewMode;
  onChange: (value: WeatherScenePreviewMode) => void;
  backgroundOnly: boolean;
  onToggleBackgroundOnly: () => void;
}) {
  return (
    <section className="rounded-2xl bg-white/[0.1] p-3 backdrop-blur-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/72">
            Scene Preview
          </p>
          <p className="mt-1 text-xs text-white/72">
            Force a weather mood to preview backgrounds and motion.
          </p>
        </div>
        <p className="shrink-0 text-xs font-medium capitalize text-white/84">
          {value}
        </p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {WEATHER_SCENE_PREVIEW_OPTIONS.map((option) => {
          const isActive = option === value;
          return (
            <button
              key={option}
              type="button"
              onClick={() => onChange(option)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium capitalize transition-colors",
                isActive
                  ? "border-white/55 bg-white/22 text-white"
                  : "border-white/12 bg-white/[0.06] text-white/72 can-hover:hover:bg-white/[0.1]"
              )}
            >
              {option}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-white/[0.06] px-3 py-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/72">
            Background Only
          </p>
          <p className="mt-0.5 text-xs text-white/68">
            Hide main cards to inspect the main background + animation.
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleBackgroundOnly}
          className={cn(
            "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
            backgroundOnly
              ? "border-white/55 bg-white/22 text-white"
              : "border-white/12 bg-white/[0.06] text-white/72 can-hover:hover:bg-white/[0.1]"
          )}
        >
          {backgroundOnly ? "On" : "Off"}
        </button>
      </div>
    </section>
  );
}

export function WeatherApp({
  inShell = false,
  temperatureUnit,
}: WeatherAppProps) {
  const windowFocus = useWindowFocus();
  const inDesktopShell = !!(inShell && windowFocus);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchResultsRef = useRef<HTMLDivElement>(null);

  const { wifiEnabled } = useSystemSettingsSafe();
  const [customCities, setCustomCities] = useState<CityConfig[]>(() =>
    loadWeatherCustomCities()
  );
  const [weatherByCity, setWeatherByCity] = useState<Record<string, CityWeather>>(
    () => restoreWeatherDataFromCache(loadWeatherDataCache())
  );
  const [selectedCityId, setSelectedCityId] = useState(
    () => loadWeatherSelectedCity() ?? DEFAULT_CITIES[0]?.id ?? "san-francisco"
  );
  const [failed, setFailed] = useState(false);
  const [containerWidth, setContainerWidth] = useState(1200);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchActive, setSearchActive] = useState(false);
  const [searchResults, setSearchResults] = useState<CityConfig[]>([]);
  const [highlightedSearchIndex, setHighlightedSearchIndex] = useState(0);
  const [searchLoading, setSearchLoading] = useState(false);
  const [refreshNotice, setRefreshNotice] = useState<string | null>(null);
  const [scenePreviewMode, setScenePreviewMode] =
    useState<WeatherScenePreviewMode>("auto");
  const [backgroundOnlyPreview, setBackgroundOnlyPreview] = useState(false);
  const hasFetchedAnyDataRef = useRef(false);
  const latestWeatherRequestIdRef = useRef(0);
  const trimmedSearchQuery = searchQuery.trim();

  const allCities = useMemo(() => {
    const merged: CityConfig[] = [];
    const seenCoordinates = new Set<string>();
    for (const city of [...DEFAULT_CITIES, ...customCities]) {
      const key = getCityCoordinateKey(city);
      if (seenCoordinates.has(key)) continue;
      seenCoordinates.add(key);
      merged.push(city);
    }
    return merged;
  }, [customCities]);

  useEffect(() => {
    saveWeatherCustomCities(customCities);
  }, [customCities]);

  useEffect(() => {
    if (!selectedCityId) return;
    saveWeatherSelectedCity(selectedCityId);
  }, [selectedCityId]);

  useEffect(() => {
    saveWeatherDataCache(serializeWeatherDataForCache(weatherByCity));
  }, [weatherByCity]);

  useEffect(() => {
    if (Object.keys(weatherByCity).length > 0) {
      hasFetchedAnyDataRef.current = true;
    }
  }, [weatherByCity]);

  useEffect(() => {
    setSelectedCityId((currentSelectedCityId) => {
      if (allCities.some((city) => city.id === currentSelectedCityId)) {
        return currentSelectedCityId;
      }
      return allCities[0]?.id ?? currentSelectedCityId;
    });
  }, [allCities]);

  const loadWeather = useCallback(async () => {
    if (allCities.length === 0) return;
    const requestId = ++latestWeatherRequestIdRef.current;

    try {
      const responses: PromiseSettledResult<CityWeather>[] = [];
      for (let index = 0; index < allCities.length; index += WEATHER_FETCH_BATCH_SIZE) {
        const cityBatch = allCities.slice(index, index + WEATHER_FETCH_BATCH_SIZE);
        const batchResponses = await Promise.allSettled(
          cityBatch.map((city) => fetchCityWeather(city))
        );
        if (requestId !== latestWeatherRequestIdRef.current) {
          return;
        }
        responses.push(...batchResponses);
      }
      if (requestId !== latestWeatherRequestIdRef.current) {
        return;
      }

      const nextWeatherByCity: Record<string, CityWeather> = {};
      let failedResponseCount = 0;

      for (const result of responses) {
        if (result.status === "fulfilled") {
          nextWeatherByCity[result.value.cityId] = result.value;
        } else {
          failedResponseCount += 1;
        }
      }

      if (Object.keys(nextWeatherByCity).length === 0) {
        throw new Error("No weather responses returned");
      }

      hasFetchedAnyDataRef.current = true;
      setWeatherByCity((previousWeatherByCity) => {
        const cityIds = new Set(allCities.map((city) => city.id));
        const mergedWeatherByCity = {
          ...previousWeatherByCity,
          ...nextWeatherByCity,
        };

        for (const cityId of Object.keys(mergedWeatherByCity)) {
          if (!cityIds.has(cityId)) {
            delete mergedWeatherByCity[cityId];
          }
        }

        return mergedWeatherByCity;
      });
      setFailed(false);
      setRefreshNotice(
        failedResponseCount > 0
          ? "Some locations could not refresh right now. Showing the latest available weather."
          : null
      );
    } catch {
      if (requestId !== latestWeatherRequestIdRef.current) {
        return;
      }
      if (!hasFetchedAnyDataRef.current) {
        setFailed(true);
      } else {
        setRefreshNotice("Weather service is busy right now. Showing cached weather.");
      }
    }
  }, [allCities]);

  useEffect(() => {
    if (!wifiEnabled || !trimmedSearchQuery) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }

    let cancelled = false;
    setSearchLoading(true);
    const timeout = window.setTimeout(() => {
      void (async () => {
        try {
          const results = await geocodeCities(trimmedSearchQuery);
          if (!cancelled) {
            setSearchResults(results);
          }
        } catch {
          if (!cancelled) {
            setSearchResults([]);
          }
        } finally {
          if (!cancelled) {
            setSearchLoading(false);
          }
        }
      })();
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [trimmedSearchQuery, wifiEnabled]);

  useEffect(() => {
    if (!wifiEnabled) {
      latestWeatherRequestIdRef.current++;
      setFailed(true);
      setRefreshNotice("No Internet Connection");
      return;
    }
    setFailed(false);
    setRefreshNotice(null);
    void loadWeather();
    const interval = window.setInterval(() => {
      void loadWeather();
    }, 10 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [loadWeather, wifiEnabled]);

  useEffect(() => {
    if (!containerRef.current) return;
    const root = containerRef.current;
    setContainerWidth(root.clientWidth);

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      setContainerWidth(entry.contentRect.width);
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  const firstAvailableWeather = useMemo(
    () =>
      allCities.map((city) => weatherByCity[city.id]).find(
        (weather): weather is CityWeather => !!weather
      ) ?? null,
    [allCities, weatherByCity]
  );

  const selectedCity = useMemo(
    () => allCities.find((city) => city.id === selectedCityId) ?? null,
    [allCities, selectedCityId]
  );
  const selectedWeather = weatherByCity[selectedCityId] ?? null;
  const cityCards = useMemo(
    () =>
      allCities.map((city) => ({
        id: city.id,
        name: city.name,
        weather: weatherByCity[city.id] ?? null,
        scene: weatherByCity[city.id]
          ? getWeatherScene(
              weatherByCity[city.id].currentTime,
              getSceneCodeOverride(scenePreviewMode) ??
                weatherByCity[city.id].weatherCode
            )
          : null,
      })),
    [allCities, weatherByCity, scenePreviewMode]
  );
  const searchResultItems = useMemo(
    () =>
      searchResults.map((result) => ({
        city: result,
        existingCityId: findMatchingCity(allCities, result)?.id ?? null,
      })),
    [allCities, searchResults]
  );

  useEffect(() => {
    setHighlightedSearchIndex((index) =>
      Math.min(index, Math.max(0, searchResultItems.length - 1)),
    );
  }, [searchResultItems.length]);

  useEffect(() => {
    if (!trimmedSearchQuery || searchResultItems.length === 0) return;
    searchResultsRef.current
      ?.querySelector(`[data-weather-search-result-index="${highlightedSearchIndex}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [highlightedSearchIndex, searchResultItems.length, trimmedSearchQuery]);

  const handleSelectSearchResult = useCallback(
    (result: CityConfig, existingCityId: string | null) => {
      const targetCityId = existingCityId ?? result.id;

      if (!existingCityId) {
        setCustomCities((previousCities) => {
          const existing = findMatchingCity([...DEFAULT_CITIES, ...previousCities], result);
          if (existing) return previousCities;
          return [...previousCities, result];
        });
      }

      setSelectedCityId(targetCityId);
      setSearchQuery("");
      setHighlightedSearchIndex(0);
      setSearchActive(false);
      searchInputRef.current?.blur();
    },
    []
  );

  const handleDeleteCity = useCallback(
    (cityId: string) => {
      if (!customCities.some((city) => city.id === cityId)) return;

      const nextSelectedCityId = getWeatherCitySelectionAfterRemoval(
        allCities,
        cityId,
        selectedCityId
      );

      setCustomCities((previousCities) =>
        previousCities.filter((city) => city.id !== cityId)
      );
      setWeatherByCity((previousWeatherByCity) => {
        const nextWeatherByCity = { ...previousWeatherByCity };
        delete nextWeatherByCity[cityId];
        return nextWeatherByCity;
      });

      if (nextSelectedCityId) {
        setSelectedCityId(nextSelectedCityId);
      }
    },
    [allCities, customCities, selectedCityId]
  );

  const dailyRange = useMemo(() => {
    const daily = selectedWeather?.daily ?? [];
    const min = Math.min(...daily.map((d) => d.low), 0);
    const max = Math.max(...daily.map((d) => d.high), 0);
    return { min, span: Math.max(1, max - min) };
  }, [selectedWeather]);

  const mainContentWidth = Math.max(0, containerWidth - 320);
  const compactMainContent = mainContentWidth < 700;
  const denseMainContent = mainContentWidth < 560;
  const hourlyGridColsClass =
    mainContentWidth < 420
      ? "grid-cols-3"
      : mainContentWidth < 560
        ? "grid-cols-4"
        : mainContentWidth < 720
          ? "grid-cols-5"
          : mainContentWidth < 900
            ? "grid-cols-6"
            : "grid-cols-10";
  const activeScene = useMemo(
    () =>
      getWeatherScene(
        (selectedWeather ?? firstAvailableWeather)?.currentTime ?? "",
        getSceneCodeOverride(scenePreviewMode) ??
          (selectedWeather ?? firstAvailableWeather)?.weatherCode ??
          1
      ),
    [selectedWeather, firstAvailableWeather, scenePreviewMode]
  );

  const sidebarShellClass = "backdrop-blur-md";
  const mainCardClass = "bg-white/[0.12] backdrop-blur-sm";
  const innerCardClass = "bg-white/[0.08]";
  const bodyTextClass = "text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.5)]";
  const mutedTextClass = "text-white/80 [text-shadow:0_1px_2px_rgba(0,0,0,0.45)]";
  const sidebarBackgroundImage = activeScene.sidebarShellBackground;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (windowFocus && !windowFocus.isFocused) return;
      const target = event.target as HTMLElement | null;
      const isTypingTarget =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;
      const isSearchFocused = document.activeElement === searchInputRef.current;

      if (event.key === "Escape" && (isSearchFocused || searchActive || !!searchQuery)) {
        event.preventDefault();
        if (isSearchFocused) {
          searchInputRef.current?.blur();
        } else if (searchQuery) {
          setSearchQuery("");
          setSearchResults([]);
          setHighlightedSearchIndex(0);
          setSearchActive(false);
        } else {
          setSearchActive(false);
        }
        return;
      }

      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isTypingTarget
      ) {
        event.preventDefault();
        setSearchActive(true);
        window.setTimeout(() => searchInputRef.current?.focus(), 0);
        return;
      }

      if (!trimmedSearchQuery || searchResultItems.length === 0) return;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const direction: 1 | -1 = event.key === "ArrowDown" ? 1 : -1;
        setHighlightedSearchIndex((index) =>
          getNextWeatherSearchResultIndex(index, searchResultItems.length, direction),
        );
        return;
      }

      if (event.key === "Enter") {
        const item = searchResultItems[highlightedSearchIndex];
        if (!item) return;
        event.preventDefault();
        handleSelectSearchResult(item.city, item.existingCityId);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    handleSelectSearchResult,
    highlightedSearchIndex,
    searchActive,
    searchQuery,
    searchResultItems,
    trimmedSearchQuery,
    windowFocus,
  ]);

  const windowNav = (
    <WindowNavShell
      isMobile={false}
      className="bg-transparent px-4 py-2"
      onMouseDown={inDesktopShell ? windowFocus?.onDragStart : undefined}
      left={
        <WindowControls
          inShell={inDesktopShell}
          showWhenNotInShell={true}
          className="p-2"
          onClose={
            inDesktopShell ? windowFocus?.closeWindow : () => window.close()
          }
          onMinimize={inDesktopShell ? windowFocus?.minimizeWindow : undefined}
          onToggleMaximize={inDesktopShell ? windowFocus?.toggleMaximize : undefined}
          isMaximized={windowFocus?.isMaximized ?? false}
          closeLabel={inDesktopShell ? "Close window" : "Close tab"}
        />
      }
      right={<WindowNavSpacer isMobile={false} />}
    />
  );

  return (
    <div ref={containerRef} className="h-full flex bg-background" data-app="weather">
      <div className="flex-1 min-h-0 relative overflow-hidden" style={{ background: activeScene.background }}>
        <WeatherSceneEffects scene={activeScene} surface="main" />

        {failed && !hasFetchedAnyDataRef.current && (
          <div className="relative z-[1] h-full flex items-center justify-center px-4 text-sm text-white/90">
            <div className="absolute inset-x-0 top-0">{windowNav}</div>
            {wifiEnabled ? "Unable to load weather right now." : (
              <div className="text-center">
                <p className="text-lg font-semibold">No Internet Connection</p>
                <p className="mt-1">To view weather, check your connection, then try again.</p>
              </div>
            )}
          </div>
        )}

        {(!failed || hasFetchedAnyDataRef.current) && (
          <div className={cn("relative z-[1] h-full flex", bodyTextClass)}>
            <aside
              className={cn(
                "relative overflow-hidden w-[320px] min-w-[320px] max-w-[320px] shrink-0 flex flex-col",
                sidebarShellClass
              )}
              style={{ backgroundImage: sidebarBackgroundImage }}
            >
              <div
                className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-32"
                style={{
                  background:
                    "linear-gradient(180deg, rgba(8,16,34,0.32) 0%, rgba(8,16,34,0.2) 56%, rgba(8,16,34,0) 100%)",
                }}
              />
              <div className="sticky top-0 z-[2]">
                {windowNav}
                <div
                  className="px-3 pb-2 select-none"
                  onMouseDown={inDesktopShell ? windowFocus?.onDragStart : undefined}
                >
                  <div className="relative">
                    <Search
                      className={cn(
                        "pointer-events-none absolute left-2 top-1/2 -translate-y-1/2",
                        "text-white/70"
                      )}
                      size={14}
                    />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(event) => {
                        setSearchQuery(event.target.value);
                        setHighlightedSearchIndex(0);
                      }}
                      onFocus={() => setSearchActive(true)}
                      onBlur={() => setSearchActive(false)}
                      onMouseDown={(event) => event.stopPropagation()}
                      aria-label="Search cities"
                      placeholder="Search"
                      className={cn(
                        "w-full pl-8 pr-8 py-0.5 rounded-lg focus:outline-none text-sm",
                        "bg-white/[0.12] text-white placeholder:text-white/65"
                      )}
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onMouseDown={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                        }}
                        onClick={() => {
                          setSearchQuery("");
                          setSearchResults([]);
                          setHighlightedSearchIndex(0);
                          searchInputRef.current?.focus();
                        }}
                        className={cn(
                          "absolute right-2 top-1/2 -translate-y-1/2",
                          "text-white/70 can-hover:hover:text-white"
                        )}
                        aria-label="Clear search"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <ScrollArea className="flex-1" viewportClassName="px-1">
                {trimmedSearchQuery ? (
                  <div className="px-2 pt-1 pb-3">
                    {searchLoading && (
                      <p className="px-1 py-2 text-sm text-white/76">Searching...</p>
                    )}
                    {!searchLoading && searchResultItems.length === 0 && (
                      <p className="px-1 py-2 text-sm text-white/76">
                        {wifiEnabled ? "No matching locations" : "To search, check your connection, then try again."}
                      </p>
                    )}
                    <div ref={searchResultsRef} className="space-y-1">
                      {searchResultItems.map(({ city, existingCityId }, index) => {
                        const [primaryName, ...secondaryParts] = city.name.split(", ");
                        const secondaryName = secondaryParts.join(", ");
                        const isHighlighted = index === highlightedSearchIndex;

                        return (
                          <button
                            key={city.id}
                            type="button"
                            data-weather-search-result-index={index}
                            aria-current={isHighlighted ? "true" : undefined}
                            onClick={() => handleSelectSearchResult(city, existingCityId)}
                            className={cn(
                              "w-full rounded-md px-1.5 py-1.5 text-left text-white/90 transition-colors",
                              isHighlighted
                                ? "bg-white/20"
                                : "can-hover:hover:bg-white/10",
                            )}
                          >
                            <p className="truncate text-sm [text-shadow:0_1px_2px_rgba(5,14,31,0.45)]">
                              <span className="font-medium text-white/95">{primaryName}</span>
                              {secondaryName && (
                                <span className="font-medium text-white/76">{` ${secondaryName}`}</span>
                              )}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="px-2 pt-1 pb-2 space-y-2">
                    {WEATHER_SCENE_PREVIEW_ENABLED && (
                      <WeatherScenePreviewControls
                        value={scenePreviewMode}
                        onChange={setScenePreviewMode}
                        backgroundOnly={backgroundOnlyPreview}
                        onToggleBackgroundOnly={() =>
                          setBackgroundOnlyPreview((current) => !current)
                        }
                      />
                    )}
                    {cityCards.map((city) => (
                      <SidebarCityItem
                        key={city.id}
                        cityName={city.name}
                        weather={city.weather}
                        scene={city.scene}
                        isSelected={city.id === selectedCityId}
                        temperatureUnit={temperatureUnit}
                        onSelect={() => setSelectedCityId(city.id)}
                        onDelete={
                          customCities.some((customCity) => customCity.id === city.id)
                            ? () => handleDeleteCity(city.id)
                            : undefined
                        }
                      />
                    ))}
                  </div>
                )}
              </ScrollArea>
            </aside>

          <main className="flex-1 min-w-0 min-h-0 bg-transparent relative">
            {inDesktopShell && (
              <div
                className="absolute top-0 left-0 right-0 h-12 z-10 select-none"
                onMouseDown={windowFocus?.onDragStart}
              />
            )}
            <ScrollArea className="h-full">
              <div className="p-4 space-y-4">
                {!backgroundOnlyPreview && (
                  <>
                <section className={cn("rounded-2xl overflow-hidden text-white", mainCardClass)}>
                  <div className="px-5 py-6" style={{ background: activeScene.heroGradient }}>
                    <div className="text-center">
                      {selectedWeather ? (
                        <>
                          <p className={cn("font-medium tracking-tight", compactMainContent ? "text-lg" : "text-xl")}>
                            {selectedWeather.cityName}
                          </p>
                          <p
                            className={cn(
                              "leading-none font-light mt-1",
                              denseMainContent
                                ? "text-[56px]"
                                : compactMainContent
                                  ? "text-[68px]"
                                  : "text-[84px]"
                            )}
                          >
                            {formatWeatherTemperature(selectedWeather.currentTemp, temperatureUnit)}
                          </p>
                          <p className={cn("font-medium -mt-1", compactMainContent ? "text-xl" : "text-2xl")}>
                            {getWeatherDescription(selectedWeather.weatherCode)}
                          </p>
                          <p className={cn("font-semibold", compactMainContent ? "text-lg" : "text-xl")}>
                            H:{formatWeatherTemperature(selectedWeather.high, temperatureUnit)} L:{formatWeatherTemperature(selectedWeather.low, temperatureUnit)}
                          </p>
                        </>
                      ) : (
                        <>
                          <p className={cn("font-medium tracking-tight", compactMainContent ? "text-lg" : "text-xl")}>
                            {selectedCity?.name ?? "Weather"}
                          </p>
                          <div className="h-20 w-36 mt-3 mx-auto rounded bg-white/20 animate-pulse" />
                          <div className="h-6 w-28 mt-2 mx-auto rounded bg-white/20 animate-pulse" />
                          <div className="h-5 w-32 mt-2 mx-auto rounded bg-white/20 animate-pulse" />
                        </>
                      )}
                    </div>
                  </div>
                </section>

                <section className={cn("rounded-2xl p-3", mainCardClass)}>
                  {selectedWeather ? (
                    <p className={cn("text-sm font-medium", mutedTextClass)}>
                      {`${getWeatherDescription(selectedWeather.weatherCode)} expected around ${formatHourLabel(
                        selectedWeather.hourly[3]?.time ?? selectedWeather.hourly[0]?.time ?? ""
                      )}. Wind gusts up to ${Math.round(selectedWeather.windMph)} mph.`}
                    </p>
                  ) : (
                    <div className="h-5 w-[75%] rounded bg-white/20 animate-pulse" />
                  )}
                    <div
                      className={cn(
                        "mt-3 pt-3 grid gap-2",
                        hourlyGridColsClass
                      )}
                    >
                    {(selectedWeather?.hourly ?? Array.from({ length: 10 })).map((hour, index) => (
                      <div
                        key={selectedWeather ? `${hour.time}-${index}` : `loading-hour-${index}`}
                        className={cn("min-w-0 rounded-lg px-2 py-2 text-center", innerCardClass)}
                      >
                        <p className="text-xs font-semibold">
                          {selectedWeather
                            ? index === 0
                              ? "Now"
                              : formatHourLabel((hour as HourForecast).time)
                            : "--"}
                        </p>
                        {selectedWeather ? (
                          <>
                            <WeatherIcon
                              code={(hour as HourForecast).weatherCode}
                              className={cn("w-4 h-4 mx-auto mt-1", mutedTextClass)}
                            />
                            <p className="text-xl font-medium leading-none mt-1">
                              {formatWeatherTemperature(
                                (hour as HourForecast).temperature,
                                temperatureUnit
                              )}
                            </p>
                            <p className={cn("text-[10px]", mutedTextClass)}>
                              {Math.round((hour as HourForecast).precipitationChance)}%
                            </p>
                          </>
                        ) : (
                          <>
                            <div className="h-4 w-4 mx-auto mt-1 rounded bg-white/20 animate-pulse" />
                            <div className="h-6 w-9 mt-2 mx-auto rounded bg-white/20 animate-pulse" />
                            <div className="h-3 w-6 mt-1 mx-auto rounded bg-white/20 animate-pulse" />
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </section>

                <div
                  className={cn(
                    "grid gap-4",
                    compactMainContent ? "grid-cols-1" : "grid-cols-1 xl:grid-cols-2"
                  )}
                >
                  <section className={cn("rounded-2xl p-3", mainCardClass)}>
                    <p className={cn("text-xs font-semibold uppercase tracking-wide", mutedTextClass)}>
                      10-Day Forecast
                    </p>
                    <div className="mt-2">
                      {(selectedWeather?.daily ?? Array.from({ length: 10 })).map((day, index) => {
                        if (!selectedWeather) {
                          return (
                            <div key={`loading-day-${index}`} className="py-2.5 grid grid-cols-[72px_20px_34px_1fr_34px] items-center gap-2">
                              <div className="h-4 w-14 rounded bg-white/20 animate-pulse" />
                              <div className="h-4 w-4 rounded bg-white/20 animate-pulse" />
                              <div className="h-4 w-8 rounded bg-white/20 animate-pulse" />
                              <div className="h-1.5 rounded-full bg-white/20 animate-pulse" />
                              <div className="h-4 w-8 justify-self-end rounded bg-white/20 animate-pulse" />
                            </div>
                          );
                        }

                        const barLeft = ((day.low - dailyRange.min) / dailyRange.span) * 100;
                        const barWidth = ((day.high - day.low) / dailyRange.span) * 100;

                        return (
                          <div
                            key={day.date}
                            className={cn(
                              "py-2.5 grid items-center gap-2",
                              denseMainContent
                                ? "grid-cols-[58px_18px_30px_1fr_30px]"
                                : "grid-cols-[72px_20px_34px_1fr_34px]"
                            )}
                          >
                            <p className={cn("font-medium", denseMainContent ? "text-xs" : "text-sm")}>
                              {formatWeekday(day.date, index)}
                            </p>
                            <WeatherIcon
                              code={day.weatherCode}
                              className={cn("w-4 h-4", mutedTextClass)}
                            />
                            <p className={cn(mutedTextClass, denseMainContent ? "text-xs" : "text-sm")}>
                              {formatWeatherTemperature(day.low, temperatureUnit)}
                            </p>
                            <div className={cn("h-1.5 rounded-full relative overflow-hidden", innerCardClass)}>
                              <div
                                className="absolute top-0 h-full rounded-full bg-gradient-to-r from-[#72b9ff] to-[#ffd46b]"
                                style={{
                                  left: `${barLeft}%`,
                                  width: `${Math.max(barWidth, 8)}%`,
                                }}
                              />
                            </div>
                            <p className={cn("text-right font-semibold", denseMainContent ? "text-xs" : "text-sm")}>
                              {formatWeatherTemperature(day.high, temperatureUnit)}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  <section className={cn("rounded-2xl p-3", mainCardClass)}>
                    <p className={cn("text-xs font-semibold uppercase tracking-wide", mutedTextClass)}>
                      Conditions
                    </p>
                    <div className={cn("mt-2 grid gap-2", denseMainContent ? "grid-cols-1" : "grid-cols-2")}>
                      <div className={cn("rounded-xl p-3", innerCardClass)}>
                        <div className={cn("flex items-center gap-1.5", mutedTextClass)}>
                          <Droplets size={14} />
                          <span className="text-xs">Humidity</span>
                        </div>
                        <p className="mt-1 text-2xl font-semibold">
                          {selectedWeather ? `${Math.round(selectedWeather.humidity)}%` : "--"}
                        </p>
                      </div>
                      <div className={cn("rounded-xl p-3", innerCardClass)}>
                        <div className={cn("flex items-center gap-1.5", mutedTextClass)}>
                          <Wind size={14} />
                          <span className="text-xs">Wind</span>
                        </div>
                        <p className="mt-1 text-2xl font-semibold">
                          {selectedWeather ? `${Math.round(selectedWeather.windMph)} mph` : "--"}
                        </p>
                      </div>
                      <div className={cn("rounded-xl p-3", innerCardClass)}>
                        <div className={cn("flex items-center gap-1.5", mutedTextClass)}>
                          <Sun size={14} />
                          <span className="text-xs">Feels Like</span>
                        </div>
                        <p className="mt-1 text-2xl font-semibold">
                          {selectedWeather
                            ? formatWeatherTemperature(selectedWeather.feelsLike, temperatureUnit)
                            : "--"}
                        </p>
                      </div>
                      <div className={cn("rounded-xl p-3", innerCardClass)}>
                        <div className={cn("flex items-center gap-1.5", mutedTextClass)}>
                          <SunMedium size={14} />
                          <span className="text-xs">UV Index</span>
                        </div>
                        <p className="mt-1 text-2xl font-semibold">
                          {selectedWeather && selectedWeather.uvIndex !== null ? (
                            <>
                              {Math.round(selectedWeather.uvIndex)}{" "}
                              <span className={cn("text-sm font-medium", mutedTextClass)}>
                                {getUvIndexLabel(selectedWeather.uvIndex)}
                              </span>
                            </>
                          ) : (
                            "--"
                          )}
                        </p>
                      </div>
                      <div className={cn("rounded-xl p-3", innerCardClass)}>
                        <div className={cn("flex items-center gap-1.5", mutedTextClass)}>
                          <CloudRain size={14} />
                          <span className="text-xs">Max Rain</span>
                        </div>
                        <p className="mt-1 text-2xl font-semibold">
                          {selectedWeather
                            ? `${Math.round(selectedWeather.daily[0]?.precipitationChance ?? 0)}%`
                            : "--"}
                        </p>
                      </div>
                      <div className={cn("rounded-xl p-3", innerCardClass)}>
                        <div className={cn("flex items-center gap-1.5", mutedTextClass)}>
                          <Eye size={14} />
                          <span className="text-xs">Visibility</span>
                        </div>
                        <p className="mt-1 text-2xl font-semibold">
                          {selectedWeather && selectedWeather.visibilityMeters !== null
                            ? formatWeatherVisibility(selectedWeather.visibilityMeters)
                            : "--"}
                        </p>
                      </div>
                      <div className={cn("rounded-xl p-3", innerCardClass)}>
                        <div className={cn("flex items-center gap-1.5", mutedTextClass)}>
                          <Sunrise size={14} />
                          <span className="text-xs">Sunrise</span>
                        </div>
                        <p className="mt-1 text-2xl font-semibold">
                          {selectedWeather ? formatLocalSolarTime(selectedWeather.sunrise) : "--"}
                        </p>
                      </div>
                      <div className={cn("rounded-xl p-3", innerCardClass)}>
                        <div className={cn("flex items-center gap-1.5", mutedTextClass)}>
                          <Sunset size={14} />
                          <span className="text-xs">Sunset</span>
                        </div>
                        <p className="mt-1 text-2xl font-semibold">
                          {selectedWeather ? formatLocalSolarTime(selectedWeather.sunset) : "--"}
                        </p>
                      </div>
                    </div>
                  </section>
                </div>

                {selectedWeather && (
                  <div className="pt-1 pb-2 text-center">
                    <p className={cn("text-[11px]", "text-white/65")}>
                      Updated {formatUpdatedTime(selectedWeather.updatedAt)}
                    </p>
                    {refreshNotice && (
                      <p className={cn("mt-1 text-[11px]", "text-white/72")}>
                        {refreshNotice}
                      </p>
                    )}
                  </div>
                )}
                  </>
                )}
              </div>
            </ScrollArea>
          </main>
          </div>
        )}
      </div>
    </div>
  );
}
