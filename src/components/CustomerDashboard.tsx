/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Clock,
  Compass,
  Home as HomeIcon,
  LogOut,
  MapPin,
  Menu as MenuIcon,
  Navigation,
  ReceiptText,
  ShieldCheck,
  X,
} from 'lucide-react';
import { formatIndianPhone } from './AuthScreens';
import { CustomerProfile } from './ProfileSetupScreen';

export interface PlaceOption {
  id: string;
  name: string;
  area: string;
  lat: number;
  lng: number;
  recent?: boolean;
}

const DEFAULT_CURRENT_LOCATION: PlaceOption = {
  id: 'gps-current',
  name: 'Current Location',
  area: 'GPS · Melvisharam',
  lat: 12.9279,
  lng: 79.2367,
};

// Real approximate coordinates in and around Melvisharam, Tamil Nadu
const MELVISHARAM_PLACES: PlaceOption[] = [
  {
    id: 'bus-stand',
    name: 'Melvisharam Bus Stand',
    area: 'Main Road, Melvisharam',
    lat: 12.9261,
    lng: 79.2351,
    recent: true,
  },
  {
    id: 'hakeem-college',
    name: 'C. Abdul Hakeem College Gate',
    area: 'Hakeem Nagar, Melvisharam',
    lat: 12.9317,
    lng: 79.2298,
    recent: true,
  },
  {
    id: 'market-road',
    name: 'Market Road Auto Stand',
    area: 'Market Road, Melvisharam',
    lat: 12.9248,
    lng: 79.2392,
    recent: true,
  },
  {
    id: 'arcot-junction',
    name: 'Arcot Road Junction',
    area: 'NH-48 Bypass, Melvisharam',
    lat: 12.9344,
    lng: 79.2456,
  },
  {
    id: 'railway-station',
    name: 'Walajah Road Railway Station',
    area: 'Station Road, near Melvisharam',
    lat: 12.9332,
    lng: 79.2912,
  },
  {
    id: 'mmes-college',
    name: "MMES Women's College",
    area: 'Hakeem Nagar, Melvisharam',
    lat: 12.9335,
    lng: 79.2279,
  },
  {
    id: 'gh-hospital',
    name: 'Government Hospital',
    area: 'Anna Salai, Melvisharam',
    lat: 12.9234,
    lng: 79.2378,
  },
  {
    id: 'masjid-e-azam',
    name: 'Big Mosque (Masjid-e-Azam)',
    area: 'Town Centre, Melvisharam',
    lat: 12.9269,
    lng: 79.2381,
  },
];

type NavTab = 'home' | 'trips' | 'menu';
type ActiveField = 'from' | 'to' | null;

interface CustomerDashboardProps {
  phoneDigits: string;
  profile: CustomerProfile | null;
  onReplayOnboarding: () => void;
}

function haversineKm(a: PlaceOption, b: PlaceOption): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function estimateTrip(from: PlaceOption, to: PlaceOption): { distanceKm: string; etaMin: number } {
  const roadKm = Math.max(0.4, Math.round(haversineKm(from, to) * 1.25 * 10) / 10);
  const eta = Math.max(3, Math.round(roadKm * 3.1 + 1));
  return { distanceKm: roadKm.toFixed(1), etaMin: eta };
}

function createPickupIcon(): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<div class="farebolo-gps-marker"><span class="farebolo-gps-pulse"></span><span class="farebolo-gps-dot"></span></div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

function createDropIcon(): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<div class="farebolo-drop-pin"><svg width="28" height="36" viewBox="0 0 28 36" fill="none" xmlns="http://www.w3.org/2000/svg"><ellipse cx="14" cy="33" rx="6.5" ry="2.6" fill="#0F1C2D" fill-opacity="0.22"/><path d="M14 32C6.5 22.8 2 17.6 2 12C2 5.37 7.37 0 14 0C20.63 0 26 5.37 26 12C26 17.6 21.5 22.8 14 32Z" fill="#0F1C2D"/><circle cx="14" cy="12" r="4.5" fill="#E2A83D"/></svg></div>`,
    iconSize: [28, 36],
    iconAnchor: [14, 33],
  });
}

interface PhotonFeature {
  properties: {
    osm_id?: number;
    name?: string;
    street?: string;
    city?: string;
    state?: string;
    district?: string;
  };
  geometry: {
    coordinates: [number, number];
  };
}

export function CustomerDashboard({
  phoneDigits,
  profile,
  onReplayOnboarding,
}: CustomerDashboardProps) {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [currentLoc, setCurrentLoc] = useState<PlaceOption>(DEFAULT_CURRENT_LOCATION);
  const [fromPlace, setFromPlace] = useState<PlaceOption>(DEFAULT_CURRENT_LOCATION);
  const [toPlace, setToPlace] = useState<PlaceOption | null>(null);
  const [fromQuery, setFromQuery] = useState(DEFAULT_CURRENT_LOCATION.name);
  const [toQuery, setToQuery] = useState('');
  const [activeField, setActiveField] = useState<ActiveField>(null);

  const [liveResults, setLiveResults] = useState<PlaceOption[]>([]);
  const [isSearchingPlaces, setIsSearchingPlaces] = useState(false);
  const [realRoute, setRealRoute] = useState<{
    coords: Array<[number, number]>;
    distanceKm: string;
    etaMin: number;
  } | null>(null);
  const [isLoadingRoute, setIsLoadingRoute] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'locating' | 'live' | 'fallback'>('idle');

  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const fromInputRef = useRef<HTMLInputElement | null>(null);
  const toInputRef = useRef<HTMLInputElement | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const pickupMarkerRef = useRef<L.Marker | null>(null);
  const dropMarkerRef = useRef<L.Marker | null>(null);
  const routeLineRef = useRef<L.Polyline | null>(null);
  const routeGlowRef = useRef<L.Polyline | null>(null);

  // Initialize Leaflet + OpenStreetMap whenever Home tab is mounted
  useEffect(() => {
    if (activeTab !== 'home' || !mapContainerRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [fromPlace.lat, fromPlace.lng],
      zoom: 15,
      zoomControl: false,
      attributionControl: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
    }).addTo(map);

    // Let users tap directly on the map to set their destination and route immediately
    map.on('click', (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng;
      const label = 'Pinned destination';
      const pinned: PlaceOption = {
        id: `pin-${lat.toFixed(5)}-${lng.toFixed(5)}`,
        name: label,
        area: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        lat,
        lng,
      };
      setActiveField(null);
      setToPlace(pinned);
      setToQuery(label);

      // Reverse-geocode the tapped pin into a real street/place name (free Nominatim)
      fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18`,
      )
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { name?: string; display_name?: string } | null) => {
          if (!data?.display_name) return;
          const parts = data.display_name.split(',').map((p) => p.trim());
          const niceName = data.name?.trim() || parts[0] || label;
          const niceArea = parts.slice(1, 3).join(', ') || 'Melvisharam';
          setToPlace((prev) =>
            prev && prev.id === pinned.id ? { ...prev, name: niceName, area: niceArea } : prev,
          );
          setToQuery(niceName);
        })
        .catch(() => {
          // Keep pinned coordinates label if offline
        });
    });

    mapRef.current = map;

    // Ensure tiles fill the container cleanly after the screen entry animation finishes
    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 320);

    // Quietly try grabbing live GPS location on entering dashboard
    if (navigator.geolocation) {
      setGpsStatus('locating');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const detected: PlaceOption = {
            ...DEFAULT_CURRENT_LOCATION,
            area: 'Live GPS',
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          };
          setCurrentLoc(detected);
          setGpsStatus('live');
          setFromPlace((prev) => (prev.id === DEFAULT_CURRENT_LOCATION.id ? detected : prev));
        },
        () => {
          setGpsStatus('fallback');
        },
        { enableHighAccuracy: true, timeout: 5000, maximumAge: 60000 },
      );
    }

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      pickupMarkerRef.current = null;
      dropMarkerRef.current = null;
      routeLineRef.current = null;
      routeGlowRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  // Fetch real road-following route from free public OSRM API when pickup & destination are set
  useEffect(() => {
    if (!toPlace) {
      setRealRoute(null);
      setIsLoadingRoute(false);
      return;
    }

    const controller = new AbortController();
    setIsLoadingRoute(true);

    const url = `https://router.project-osrm.org/route/v1/driving/${fromPlace.lng},${fromPlace.lat};${toPlace.lng},${toPlace.lat}?overview=full&geometries=geojson`;

    fetch(url, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('OSRM failed'))))
      .then((data) => {
        const route = data?.routes?.[0];
        if (!route?.geometry?.coordinates?.length) {
          setRealRoute(null);
          return;
        }
        const coords: Array<[number, number]> = route.geometry.coordinates.map(
          ([lng, lat]: [number, number]) => [lat, lng],
        );
        const km = Math.max(0.2, Math.round((route.distance / 1000) * 10) / 10);
        const eta = Math.max(2, Math.round(route.duration / 60));
        setRealRoute({ coords, distanceKm: km.toFixed(1), etaMin: eta });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRealRoute(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingRoute(false);
      });

    return () => controller.abort();
  }, [fromPlace, toPlace]);

  // Sync pickup pin, drop pin, and road route polyline cleanly with state
  useEffect(() => {
    const map = mapRef.current;
    if (!map || activeTab !== 'home') return;

    if (pickupMarkerRef.current) {
      pickupMarkerRef.current.setLatLng([fromPlace.lat, fromPlace.lng]);
    } else {
      pickupMarkerRef.current = L.marker([fromPlace.lat, fromPlace.lng], {
        icon: createPickupIcon(),
      }).addTo(map);
    }

    if (toPlace) {
      if (dropMarkerRef.current) {
        dropMarkerRef.current.setLatLng([toPlace.lat, toPlace.lng]);
      } else {
        dropMarkerRef.current = L.marker([toPlace.lat, toPlace.lng], {
          icon: createDropIcon(),
        }).addTo(map);
      }

      const isRealRoad = Boolean(realRoute?.coords?.length);
      const latlngs: L.LatLngExpression[] = isRealRoad
        ? realRoute!.coords
        : [
            [fromPlace.lat, fromPlace.lng],
            [toPlace.lat, toPlace.lng],
          ];

      if (routeGlowRef.current) routeGlowRef.current.setLatLngs(latlngs);
      else {
        routeGlowRef.current = L.polyline(latlngs, {
          color: '#0f1c2d',
          weight: 8,
          opacity: 0.16,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(map);
      }

      if (routeLineRef.current) {
        routeLineRef.current.setLatLngs(latlngs);
        routeLineRef.current.setStyle({ dashArray: isRealRoad ? '' : '7 7' });
      } else {
        routeLineRef.current = L.polyline(latlngs, {
          color: '#0f1c2d',
          weight: 3.5,
          opacity: 0.94,
          dashArray: isRealRoad ? '' : '7 7',
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(map);
      }

      map.fitBounds(L.latLngBounds(latlngs), {
        paddingTopLeft: [40, 148],
        paddingBottomRight: [40, 132],
        maxZoom: 17,
        animate: true,
      });
    } else {
      if (dropMarkerRef.current) {
        dropMarkerRef.current.remove();
        dropMarkerRef.current = null;
      }
      if (routeLineRef.current) {
        routeLineRef.current.remove();
        routeLineRef.current = null;
      }
      if (routeGlowRef.current) {
        routeGlowRef.current.remove();
        routeGlowRef.current = null;
      }
      map.flyTo([fromPlace.lat, fromPlace.lng], 15, { duration: 0.45 });
    }
  }, [fromPlace, toPlace, realRoute, activeTab]);

  // Include user's saved landmarks from Basic Info when available
  const allPlaces = useMemo(() => {
    const custom: PlaceOption[] = [];
    if (profile?.homeLandmark?.trim()) {
      custom.push({
        id: 'saved-home',
        name: profile.homeLandmark.trim(),
        area: 'Saved · Home',
        lat: 12.9272,
        lng: 79.2335,
        recent: true,
      });
    }
    if (profile?.workLandmark?.trim()) {
      custom.push({
        id: 'saved-work',
        name: profile.workLandmark.trim(),
        area: 'Saved · Work / College',
        lat: 12.9312,
        lng: 79.231,
        recent: true,
      });
    }
    return [...custom, ...MELVISHARAM_PLACES];
  }, [profile]);

  const activeQuery = activeField === 'from' ? fromQuery : toQuery;

  // Debounced live autocomplete via Photon (OpenStreetMap) biased around Melvisharam
  useEffect(() => {
    if (!activeField) {
      setLiveResults([]);
      setIsSearchingPlaces(false);
      return;
    }

    const q = activeQuery.trim();
    if (q.length < 2 || (activeField === 'from' && q === currentLoc.name)) {
      setLiveResults([]);
      setIsSearchingPlaces(false);
      return;
    }

    const controller = new AbortController();
    setIsSearchingPlaces(true);

    const timer = window.setTimeout(() => {
      const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(
        q,
      )}&lat=${currentLoc.lat}&lon=${currentLoc.lng}&limit=6&lang=en`;

      fetch(photonUrl, { signal: controller.signal })
        .then((res) => (res.ok ? res.json() : { features: [] }))
        .then((data: { features?: PhotonFeature[] }) => {
          const parsed: PlaceOption[] = (data.features ?? [])
            .map((f, idx) => {
              const [lng, lat] = f.geometry.coordinates;
              const p = f.properties;
              const name = p.name || p.street || q;
              const areaParts = [p.street !== name ? p.street : '', p.city || p.district, p.state]
                .filter(Boolean)
                .slice(0, 2);
              return {
                id: `photon-${p.osm_id ?? idx}-${lat.toFixed(4)}`,
                name,
                area: areaParts.join(', ') || 'Tamil Nadu',
                lat,
                lng,
              };
            })
            .filter((item) => Number.isFinite(item.lat) && Number.isFinite(item.lng));
          setLiveResults(parsed);
        })
        .catch(() => {
          if (!controller.signal.aborted) setLiveResults([]);
        })
        .finally(() => {
          if (!controller.signal.aborted) setIsSearchingPlaces(false);
        });
    }, 280);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [activeField, activeQuery, currentLoc.name, currentLoc.lat, currentLoc.lng]);

  const filteredPlaces = useMemo(() => {
    if (!activeField) return [];
    const q = activeQuery.trim().toLowerCase();
    const excludeId = activeField === 'to' ? fromPlace.id : toPlace?.id;

    if (!q || (activeField === 'from' && q === currentLoc.name.toLowerCase())) {
      const recents = allPlaces.filter((p) => p.recent && p.id !== excludeId);
      return activeField === 'from' ? [currentLoc, ...recents] : recents;
    }

    const matches = allPlaces.filter(
      (p) =>
        p.id !== excludeId &&
        (p.name.toLowerCase().includes(q) || p.area.toLowerCase().includes(q)),
    );

    const existingNames = new Set(matches.map((m) => m.name.toLowerCase()));
    const mergedLive = liveResults.filter(
      (r) => r.id !== excludeId && !existingNames.has(r.name.toLowerCase()),
    );

    const combined = [...matches, ...mergedLive];
    if (activeField === 'from' && 'current location gps'.includes(q)) {
      return [currentLoc, ...combined];
    }
    return combined;
  }, [activeField, activeQuery, allPlaces, currentLoc, fromPlace.id, toPlace?.id, liveResults]);

  // Collapse dropdown when clicking outside
  useEffect(() => {
    if (!activeField) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setActiveField(null);
        setFromQuery(fromPlace.name);
        setToQuery(toPlace?.name ?? '');
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [activeField, fromPlace.name, toPlace?.name]);

  const handleSelectPlace = (place: PlaceOption) => {
    if (activeField === 'from') {
      setFromPlace(place);
      setFromQuery(place.name);
    } else if (activeField === 'to') {
      setToPlace(place);
      setToQuery(place.name);
    }
    setActiveField(null);
    fromInputRef.current?.blur();
    toInputRef.current?.blur();
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && filteredPlaces.length > 0) {
      e.preventDefault();
      handleSelectPlace(filteredPlaces[0]);
    } else if (e.key === 'Escape') {
      setActiveField(null);
      setFromQuery(fromPlace.name);
      setToQuery(toPlace?.name ?? '');
      e.currentTarget.blur();
    }
  };

  const handleClearTo = () => {
    setToPlace(null);
    setToQuery('');
    setActiveField('to');
    window.setTimeout(() => toInputRef.current?.focus(), 0);
  };

  const handleRecenter = () => {
    const map = mapRef.current;
    if (navigator.geolocation) {
      setGpsStatus('locating');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const updated: PlaceOption = {
            ...DEFAULT_CURRENT_LOCATION,
            area: 'Live GPS',
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          };
          setCurrentLoc(updated);
          setFromPlace(updated);
          setFromQuery(updated.name);
          setGpsStatus('live');
          map?.flyTo([updated.lat, updated.lng], 16, { duration: 0.55 });
        },
        () => {
          setGpsStatus('fallback');
          setFromPlace(currentLoc);
          setFromQuery(currentLoc.name);
          map?.flyTo([currentLoc.lat, currentLoc.lng], 15, { duration: 0.5 });
        },
        { enableHighAccuracy: true, timeout: 4500 },
      );
    } else {
      setFromPlace(currentLoc);
      setFromQuery(currentLoc.name);
      map?.flyTo([currentLoc.lat, currentLoc.lng], 15, { duration: 0.5 });
    }
  };

  const tripEstimate = toPlace
    ? realRoute
      ? { distanceKm: realRoute.distanceKm, etaMin: realRoute.etaMin }
      : estimateTrip(fromPlace, toPlace)
    : null;

  return (
    <div className="font-auth anim-screen-in relative flex h-full w-full flex-col overflow-hidden bg-[#f3efe6] text-[#0f1c2d]">
      {/* HOME: Live OpenStreetMap dashboard */}
      {activeTab === 'home' && (
        <div className="relative flex-1 overflow-hidden">
          {/* Interactive Leaflet + OpenStreetMap container */}
          <div
            ref={mapContainerRef}
            aria-label="Interactive OpenStreetMap of Melvisharam"
            className="farebolo-map absolute inset-0 z-0 h-full w-full bg-[#f2eee4]"
          />

          {/* Top Floating Location Inputs */}
          <div
            ref={searchContainerRef}
            className="absolute inset-x-0 top-0 z-[500] px-4"
            style={{ paddingTop: 'max(1.125rem, env(safe-area-inset-top))' }}
          >
            <div className="rounded-[18px] border border-[#e6e0d4] bg-white/95 px-3.5 py-2.5 shadow-[0_12px_32px_-12px_rgba(15,28,45,0.25)] backdrop-blur-md">
              <div className="relative flex items-stretch gap-3">
                {/* Pickup -> Drop connector indicators */}
                <div className="flex flex-col items-center py-3" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#e2a83d] ring-4 ring-[#fdf3dc]" />
                  <span className="my-1 w-[1.5px] flex-1 bg-[#dfd9cb]" />
                  <span className="h-2.5 w-2.5 rounded-[3px] bg-[#0f1c2d]" />
                </div>

                {/* Independent From & To inputs */}
                <div className="flex min-w-0 flex-1 flex-col">
                  {/* From Field */}
                  <div className="flex h-[42px] items-center gap-2 border-b border-[#f0ebe1]">
                    <input
                      ref={fromInputRef}
                      type="text"
                      aria-label="Pickup location"
                      placeholder="Pickup location"
                      value={fromQuery}
                      onFocus={() => {
                        setActiveField('from');
                        setFromQuery('');
                      }}
                      onChange={(e) => {
                        setFromQuery(e.target.value);
                        setActiveField('from');
                      }}
                      onKeyDown={handleInputKeyDown}
                      className="w-full min-w-0 truncate bg-transparent text-[13.5px] font-medium text-[#0f1c2d] placeholder:font-normal placeholder:text-[#98a0ac] focus:outline-none"
                    />
                    {activeField === 'from' && fromQuery && (
                      <button
                        type="button"
                        onClick={() => setFromQuery('')}
                        aria-label="Clear pickup"
                        className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#8a919c] hover:bg-[#0f1c2d]/[0.06] hover:text-[#0f1c2d]"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  {/* To Field */}
                  <div className="flex h-[42px] items-center gap-2">
                    <input
                      ref={toInputRef}
                      type="text"
                      aria-label="Destination"
                      placeholder="Set Destination"
                      value={toQuery}
                      onFocus={() => setActiveField('to')}
                      onChange={(e) => {
                        setToQuery(e.target.value);
                        setActiveField('to');
                        if (!e.target.value.trim()) {
                          setToPlace(null);
                        }
                      }}
                      onKeyDown={handleInputKeyDown}
                      className="w-full min-w-0 truncate bg-transparent text-[14px] font-semibold text-[#0f1c2d] placeholder:font-medium placeholder:text-[#7c8594] focus:outline-none"
                    />
                    {(toPlace || toQuery) && (
                      <button
                        type="button"
                        onClick={handleClearTo}
                        aria-label="Clear destination"
                        className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#8a919c] hover:bg-[#0f1c2d]/[0.06] hover:text-[#0f1c2d]"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Temporary dropdown (only visible while tapping/typing in From or To) */}
            {activeField && (
              <div
                role="listbox"
                aria-label={activeField === 'from' ? 'Pickup suggestions' : 'Destination suggestions'}
                className="anim-screen-in mt-2 max-h-[268px] overflow-y-auto rounded-[16px] border border-[#e6e0d4] bg-white/98 p-1.5 shadow-[0_18px_40px_-14px_rgba(15,28,45,0.28)] backdrop-blur-md [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                <div className="flex items-center justify-between px-3 pb-1.5 pt-1 text-[11px] font-semibold tracking-[0.02em] text-[#8a919c]">
                  <span>{activeQuery.trim() ? 'Matching places' : 'Recent locations'}</span>
                  {isSearchingPlaces && (
                    <span className="font-medium text-[#9e680a]">Searching…</span>
                  )}
                </div>

                {filteredPlaces.length === 0 ? (
                  <p className="px-3 py-4 text-center text-[12.5px] text-[#7c8594]">
                    {isSearchingPlaces ? 'Finding places on map…' : 'No matching places found'}
                  </p>
                ) : (
                  <ul className="space-y-0.5">
                    {filteredPlaces.map((place) => {
                      const isGps = place.id === DEFAULT_CURRENT_LOCATION.id;
                      const isSaved = place.area.startsWith('Saved');
                      return (
                        <li key={place.id}>
                          <button
                            type="button"
                            onClick={() => handleSelectPlace(place)}
                            className="flex w-full cursor-pointer items-center gap-3 rounded-[12px] px-2.5 py-2.5 text-left transition-colors hover:bg-[#faf8f3] active:bg-[#f4efe4]"
                          >
                            <span
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                                isGps
                                  ? 'bg-[#fdf3dc] text-[#9e680a]'
                                  : isSaved
                                    ? 'bg-[#0f1c2d]/8 text-[#0f1c2d]'
                                    : 'bg-[#f4f1ea] text-[#5c6572]'
                              }`}
                            >
                              {isGps ? (
                                <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : place.recent ? (
                                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[13.5px] font-medium text-[#0f1c2d]">
                                {place.name}
                              </span>
                              <span className="block truncate text-[11.5px] text-[#7c8594]">
                                {place.area}
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Subtle tip pill in resting state so users know they can also tap the map */}
          {!toPlace && !activeField && (
            <div className="pointer-events-none absolute inset-x-0 bottom-7 z-[450] flex justify-center px-4">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#e6e0d4] bg-white/92 px-3 py-1 text-[11.5px] font-medium text-[#5c6572] shadow-[0_6px_16px_-8px_rgba(15,28,45,0.2)] backdrop-blur-sm">
                <MapPin className="h-3 w-3 text-[#9e680a]" aria-hidden="true" />
                <span>
                  {gpsStatus === 'locating'
                    ? 'Finding your location…'
                    : 'Tap anywhere on map to set destination'}
                </span>
              </div>
            </div>
          )}

          {/* Minimal recenter button */}
          {!activeField && (
            <button
              type="button"
              onClick={handleRecenter}
              aria-label="Recenter on current location"
              className={`absolute right-4 z-[450] flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#e6e0d4] bg-white/95 text-[#0f1c2d] shadow-[0_8px_20px_-8px_rgba(15,28,45,0.24)] transition-[transform,bottom] duration-200 hover:bg-white active:scale-[0.94] ${
                toPlace ? 'bottom-[118px]' : 'bottom-7'
              }`}
            >
              <Compass
                className={`h-[18px] w-[18px] ${gpsStatus === 'live' ? 'text-[#9e680a]' : ''}`}
                aria-hidden="true"
              />
            </button>
          )}

          {/* Route details card pinned above bottom navigation once destination is set */}
          {toPlace && tripEstimate && !activeField && (
            <div className="anim-screen-in absolute inset-x-3 bottom-3 z-[480] rounded-[18px] border border-[#e6e0d4] bg-white/98 p-4 shadow-[0_14px_34px_-12px_rgba(15,28,45,0.26)] backdrop-blur-md">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-[#e2a83d]" />
                    <p className="truncate text-[15px] font-semibold leading-tight text-[#0f1c2d]">
                      {toPlace.name}
                    </p>
                  </div>
                  <p className="mt-1 truncate pl-4 text-[12px] text-[#66707d]">
                    {fromPlace.name} → {toPlace.area}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleClearTo}
                  aria-label="Clear destination"
                  className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#8a919c] hover:bg-[#0f1c2d]/[0.06] hover:text-[#0f1c2d]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-[#f0ebe1] pt-3">
                {isLoadingRoute ? (
                  <span className="text-[12.5px] font-medium text-[#5c6572]">
                    Calculating route…
                  </span>
                ) : (
                  <div className="flex items-center gap-3 text-[13px]">
                    <span className="font-semibold text-[#0f1c2d] tabular-nums">
                      {tripEstimate.distanceKm} km
                    </span>
                    <span className="h-3.5 w-px bg-[#e2ddd1]" aria-hidden="true" />
                    <span className="font-medium text-[#5c6572] tabular-nums">
                      ~{tripEstimate.etaMin} min
                    </span>
                  </div>
                )}

                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                    realRoute
                      ? 'bg-[#ebf6ef] text-[#1b7a43]'
                      : 'bg-[#faf8f3] text-[#7c8594]'
                  }`}
                >
                  {realRoute ? 'Road route' : 'Estimate'}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TRIPS tab (clean minimal empty state) */}
      {activeTab === 'trips' && (
        <div
          className="anim-screen-in flex flex-1 flex-col bg-gradient-to-b from-[#fcfaf4] via-white to-white px-5"
          style={{ paddingTop: 'max(1.5rem, env(safe-area-inset-top))' }}
        >
          <h2 className="text-[22px] font-medium tracking-[-0.025em] text-[#0f1c2d]">Trips</h2>
          <p className="mt-1 text-[13px] text-[#66707d]">Past rides and receipts</p>

          <div className="flex flex-1 flex-col items-center justify-center pb-12 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#ece6da] bg-[#faf8f3] text-[#9e680a]">
              <ReceiptText className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="mt-4 text-[15px] font-medium text-[#0f1c2d]">No rides yet</p>
            <p className="mt-1 max-w-[230px] text-[12.5px] leading-[1.45] text-[#7c8594]">
              Your completed auto trips in Melvisharam will appear here.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className="mt-5 inline-flex h-[42px] cursor-pointer items-center justify-center rounded-full bg-[#0f1c2d] px-5 text-[13px] font-medium text-[#fcfaf4] transition-transform active:scale-[0.97]"
            >
              Book a ride
            </button>
          </div>
        </div>
      )}

      {/* MENU tab (clean account overview) */}
      {activeTab === 'menu' && (
        <div
          className="anim-screen-in flex flex-1 flex-col bg-gradient-to-b from-[#fcfaf4] via-white to-white px-5"
          style={{ paddingTop: 'max(1.5rem, env(safe-area-inset-top))' }}
        >
          <h2 className="text-[22px] font-medium tracking-[-0.025em] text-[#0f1c2d]">Menu</h2>

          <div className="mt-5 rounded-[16px] border border-[#e6e0d4] bg-[#faf8f3] p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[16px] font-semibold text-[#0f1c2d]">
                  {profile?.name || 'FareBolo Rider'}
                </p>
                <p className="mt-0.5 text-[13px] text-[#5c6572] tabular-nums">
                  +91 {formatIndianPhone(phoneDigits)}
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#ebf6ef] px-2.5 py-1 text-[11px] font-semibold text-[#1b7a43]">
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                Verified
              </span>
            </div>
          </div>

          <div className="mt-5 divide-y divide-[#f0ebe1] rounded-[16px] border border-[#ece6da] bg-white">
            {[
              { label: 'Saved places', detail: profile?.homeLandmark || 'None added' },
              { label: 'Preferred auto / wishlist', detail: 'Coming soon' },
              { label: 'Language', detail: profile?.language === 'ta' ? 'Tamil' : 'English' },
              { label: 'Support', detail: 'Melvisharam help desk' },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between px-4 py-3.5">
                <span className="text-[13.5px] font-medium text-[#0f1c2d]">{item.label}</span>
                <span className="max-w-[140px] truncate text-[12px] text-[#7c8594]">
                  {item.detail}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-auto pb-6 pt-4">
            <button
              type="button"
              onClick={onReplayOnboarding}
              className="inline-flex h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-[13px] border border-[#e6e0d4] bg-white text-[13.5px] font-medium text-[#0f1c2d] transition-colors hover:bg-[#faf8f3]"
            >
              <LogOut className="h-4 w-4 text-[#5c6572]" aria-hidden="true" />
              <span>Replay onboarding</span>
            </button>
          </div>
        </div>
      )}

      {/* 3-Tab Bottom Navigation */}
      <nav
        aria-label="Primary navigation"
        className="relative z-[550] grid shrink-0 grid-cols-3 border-t border-[#e9e3d7] bg-white/98 px-2 pt-2 backdrop-blur-md"
        style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
      >
        {(
          [
            { id: 'home', label: 'Home', Icon: HomeIcon },
            { id: 'trips', label: 'Trips', Icon: ReceiptText },
            { id: 'menu', label: 'Menu', Icon: MenuIcon },
          ] as const
        ).map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex h-[48px] cursor-pointer flex-col items-center justify-center gap-1 rounded-[12px] transition-colors ${
                isActive ? 'text-[#0f1c2d]' : 'text-[#8c94a0] hover:text-[#475467]'
              }`}
            >
              <span
                className={`relative flex h-6 w-10 items-center justify-center rounded-full transition-colors ${
                  isActive ? 'bg-[#fdf3dc]' : 'bg-transparent'
                }`}
              >
                <Icon
                  className={`h-[18px] w-[18px] ${
                    isActive ? 'stroke-[2.2] text-[#0f1c2d]' : 'stroke-[1.9]'
                  }`}
                  aria-hidden="true"
                />
              </span>
              <span
                className={`text-[11px] leading-none ${
                  isActive ? 'font-semibold text-[#0f1c2d]' : 'font-medium'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
