/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Compass,
  Home as HomeIcon,
  LogOut,
  MapPin,
  Menu as MenuIcon,
  Navigation,
  ReceiptText,
  RotateCcw,
  ShieldCheck,
  Star,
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

/**
 * Privacy rule (backend integration contract):
 * Driver bids are strictly private to the requesting customer. Only the customer
 * receives all competing bid bubbles; drivers must never see competing bids or
 * other auto-rickshaws' details.
 */
export interface DriverBid {
  id: string;
  driverId: string;
  driverName: string;
  avatarUrl?: string;
  vehicleNumber: string; // e.g., "TN 73 AB 4521"
  rating: number; // e.g., 4.8
  farePaise: number; // integer paise per PRD (e.g., 6000 -> ₹60)
  etaMin: number; // estimated pickup time in minutes
  lat: number;
  lng: number;
  createdAt: number;
  status: 'active' | 'withdrawn' | 'expired' | 'selected';
}

type RidePhase = 'idle' | 'bidding' | 'confirmed';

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
  onConfirmDriver?: (bid: DriverBid, pickupNote: string) => void;
}

const MELVISHARAM_BUS_STAND = { lat: 12.9261, lng: 79.2351 };

function formatRupees(farePaise: number): string {
  const rupees = farePaise / 100;
  return Number.isInteger(rupees) ? `₹${rupees}` : `₹${rupees.toFixed(2)}`;
}

function getDriverInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'FB';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

interface MockBidTemplate {
  id: string;
  driverId: string;
  driverName: string;
  vehicleNumber: string;
  rating: number;
  fareDeltaRupees: number;
  etaMin: number;
  // Offset relative to Melvisharam Bus Stand cluster center or nearby streets
  lat: number;
  lng: number;
  delayMs: number;
  withdrawAfterMs?: number;
}

// 6 verified mock auto drivers around Melvisharam.
// Three are placed tightly around Melvisharam Bus Stand so they cluster at default
// zoom (~15) and separate cleanly when zooming in (17–19).
const MOCK_BID_TEMPLATES: MockBidTemplate[] = [
  {
    id: 'bid-1',
    driverId: 'drv-101',
    driverName: 'Karthik Raja',
    vehicleNumber: 'TN 73 AB 4521',
    rating: 4.8,
    fareDeltaRupees: 5,
    etaMin: 3,
    lat: 12.92612,
    lng: 79.23502,
    delayMs: 1100,
  },
  {
    id: 'bid-2',
    driverId: 'drv-102',
    driverName: 'Mohammed Irfan',
    vehicleNumber: 'TN 73 C 1894',
    rating: 4.7,
    fareDeltaRupees: 10,
    etaMin: 4,
    lat: 12.92495,
    lng: 79.23895,
    delayMs: 1850,
  },
  {
    id: 'bid-3',
    driverId: 'drv-103',
    driverName: 'Senthil Kumar',
    vehicleNumber: 'TN 73 D 3042',
    rating: 4.9,
    fareDeltaRupees: -5, // Lowest fare in the simulated batch
    etaMin: 2,
    lat: 12.92572,
    lng: 79.23548,
    delayMs: 2650,
  },
  {
    id: 'bid-4',
    driverId: 'drv-104',
    driverName: 'Murugan S.',
    vehicleNumber: 'TN 73 A 7718',
    rating: 4.6,
    fareDeltaRupees: 15,
    etaMin: 5,
    lat: 12.92935,
    lng: 79.23295,
    delayMs: 3400,
    // Simulated edge case: driver withdraws / goes offline after ~16s
    withdrawAfterMs: 16500,
  },
  {
    id: 'bid-5',
    driverId: 'drv-105',
    driverName: 'Faisal Ahmed',
    vehicleNumber: 'TN 73 B 6209',
    rating: 4.8,
    fareDeltaRupees: 0,
    etaMin: 3,
    lat: 12.92652,
    lng: 79.23556,
    delayMs: 4150,
  },
  {
    id: 'bid-6',
    driverId: 'drv-106',
    driverName: 'Vijay Anand',
    vehicleNumber: 'TN 73 E 9153',
    rating: 4.7,
    fareDeltaRupees: 5,
    etaMin: 4,
    lat: 12.92712,
    lng: 79.23818,
    delayMs: 4850,
  },
];

function buildScheduledBids(
  fromPlace: PlaceOption,
  distanceKm: number,
): Array<{ bid: Omit<DriverBid, 'createdAt' | 'status'>; delayMs: number; withdrawAfterMs?: number }> {
  const baseRupees = Math.max(40, Math.round((28 + distanceKm * 18) / 5) * 5);
  const nearMelvisharam =
    haversineKm(fromPlace, { ...DEFAULT_CURRENT_LOCATION, ...MELVISHARAM_BUS_STAND }) <= 4;
  const latShift = nearMelvisharam ? 0 : fromPlace.lat - MELVISHARAM_BUS_STAND.lat;
  const lngShift = nearMelvisharam ? 0 : fromPlace.lng - MELVISHARAM_BUS_STAND.lng;

  return MOCK_BID_TEMPLATES.map((tpl) => {
    const rupees = Math.max(30, baseRupees + tpl.fareDeltaRupees);
    return {
      bid: {
        id: tpl.id,
        driverId: tpl.driverId,
        driverName: tpl.driverName,
        vehicleNumber: tpl.vehicleNumber,
        rating: tpl.rating,
        farePaise: rupees * 100,
        etaMin: tpl.etaMin,
        lat: tpl.lat + latShift,
        lng: tpl.lng + lngShift,
      },
      delayMs: tpl.delayMs,
      withdrawAfterMs: tpl.withdrawAfterMs,
    };
  });
}

// STRICT rule: bid bubbles display ONLY the quoted fare amount (e.g., ₹60).
// No driver name, photo, vehicle number, or ETA may appear on the map bubble.
function buildBidMarkerHtml(
  bid: DriverBid,
  isLowest: boolean,
  isSelected: boolean,
  animateEnter: boolean,
  isWithdrawing: boolean,
): string {
  const amountText = formatRupees(bid.farePaise);
  const markerClasses = [
    'farebolo-bid-marker',
    animateEnter ? 'farebolo-bid-marker--enter' : '',
    isWithdrawing ? 'farebolo-bid-marker--exit' : '',
    isSelected ? 'farebolo-bid-marker--selected' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const bubbleClasses = [
    'farebolo-bid-bubble',
    isSelected
      ? 'farebolo-bid-bubble--selected'
      : isLowest
        ? 'farebolo-bid-bubble--lowest'
        : '',
  ]
    .filter(Boolean)
    .join(' ');
  const stemClasses = [
    'farebolo-bid-stem',
    isSelected
      ? 'farebolo-bid-stem--selected'
      : isLowest
        ? 'farebolo-bid-stem--lowest'
        : '',
  ]
    .filter(Boolean)
    .join(' ');
  const ariaLabel = isSelected
    ? `Selected bid ${amountText}`
    : isLowest
      ? `Lowest bid ${amountText}`
      : `Bid ${amountText}`;
  const lowestDot =
    isLowest && !isSelected
      ? '<span class="farebolo-bid-lowest-dot" aria-hidden="true"></span>'
      : '';

  return `<div class="${markerClasses}" role="button" tabindex="0" aria-label="${ariaLabel}"><div class="farebolo-bid-marker-inner"><span class="${bubbleClasses}">${amountText}${lowestDot}</span><span class="${stemClasses}" aria-hidden="true"></span><span class="farebolo-bid-anchor-dot" aria-hidden="true"></span></div></div>`;
}

function createConfirmedAutoIcon(): L.DivIcon {
  return L.divIcon({
    className: 'farebolo-bid-icon-root',
    html: `<div class="farebolo-confirmed-auto-marker"><span class="farebolo-confirmed-auto-pulse" aria-hidden="true"></span><span class="farebolo-confirmed-auto-pill" aria-label="Confirmed auto driver"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17h14"/><path d="M7 11l1.5-5h7L17 11"/><rect x="4" y="11" width="16" height="6" rx="2"/><circle cx="7.5" cy="17" r="1.5"/><circle cx="16.5" cy="17" r="1.5"/></svg></span></div>`,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  });
}

function DriverAvatar({
  name,
  avatarUrl,
  size = 'md',
}: {
  name: string;
  avatarUrl?: string;
  size?: 'md' | 'sm';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const dim = size === 'sm' ? 'h-11 w-11 text-[13px]' : 'h-12 w-12 text-[14px]';

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        onError={() => setImgFailed(true)}
        className={`${dim} shrink-0 rounded-full border-2 border-[#e2a83d]/70 object-cover ring-2 ring-[#0f1c2d]/10`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${dim} flex shrink-0 items-center justify-center rounded-full border-2 border-[#e2a83d] bg-[#fdf3dc] font-semibold tracking-[-0.01em] text-[#0f1c2d] ring-2 ring-[#0f1c2d]/8`}
    >
      {getDriverInitials(name)}
    </div>
  );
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
  onConfirmDriver,
}: CustomerDashboardProps) {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [currentLoc, setCurrentLoc] = useState<PlaceOption>(DEFAULT_CURRENT_LOCATION);
  const [fromPlace, setFromPlace] = useState<PlaceOption>(DEFAULT_CURRENT_LOCATION);
  const [toPlace, setToPlace] = useState<PlaceOption | null>(null);
  const [fromQuery, setFromQuery] = useState(DEFAULT_CURRENT_LOCATION.name);
  const [toQuery, setToQuery] = useState('');
  const [activeField, setActiveField] = useState<ActiveField>(null);
  const [pickupNote, setPickupNote] = useState('');

  // Live bidding state (C7 + C8)
  const [ridePhase, setRidePhase] = useState<RidePhase>('idle');
  const [biddingSession, setBiddingSession] = useState(0);
  const [bids, setBids] = useState<DriverBid[]>([]);
  const [selectedBidId, setSelectedBidId] = useState<string | null>(null);
  const [confirmedBid, setConfirmedBid] = useState<DriverBid | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [hasSearchWindowEnded, setHasSearchWindowEnded] = useState(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);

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

  const bidMarkersRef = useRef<Map<string, L.Marker>>(new Map());
  const animatedBidIdsRef = useRef<Set<string>>(new Set());
  const removalTimersRef = useRef<Map<string, number>>(new Map());
  const bidScheduleTimersRef = useRef<number[]>([]);
  const confirmedMarkerRef = useRef<L.Marker | null>(null);
  const confirmLockRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const ridePhaseRef = useRef<RidePhase>('idle');
  const selectedBidIdRef = useRef<string | null>(null);
  const handleSelectBidRef = useRef<(bidId: string) => void>(() => {});

  useEffect(() => {
    ridePhaseRef.current = ridePhase;
  }, [ridePhase]);

  useEffect(() => {
    selectedBidIdRef.current = selectedBidId;
  }, [selectedBidId]);

  const showToast = useCallback((message: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setStatusToast(message);
    toastTimerRef.current = window.setTimeout(() => {
      setStatusToast(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  const clearBidTimers = useCallback(() => {
    bidScheduleTimersRef.current.forEach((id) => window.clearTimeout(id));
    bidScheduleTimersRef.current = [];
    removalTimersRef.current.forEach((id) => window.clearTimeout(id));
    removalTimersRef.current.clear();
  }, []);

  const clearBidMarkers = useCallback(() => {
    bidMarkersRef.current.forEach((marker) => marker.remove());
    bidMarkersRef.current.clear();
    animatedBidIdsRef.current.clear();
  }, []);

  const clearConfirmedMarker = useCallback(() => {
    if (confirmedMarkerRef.current) {
      confirmedMarkerRef.current.remove();
      confirmedMarkerRef.current = null;
    }
  }, []);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      clearBidTimers();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [clearBidTimers]);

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

    // Tap behavior depends on current ride phase
    map.on('click', (e: L.LeafletMouseEvent) => {
      if (ridePhaseRef.current === 'bidding') {
        setSelectedBidId(null);
        return;
      }
      if (ridePhaseRef.current === 'confirmed') {
        return;
      }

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
      clearBidMarkers();
      clearConfirmedMarker();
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
        paddingTopLeft: [40, ridePhaseRef.current === 'idle' ? 148 : 112],
        paddingBottomRight: [40, ridePhaseRef.current === 'idle' ? 210 : 148],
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

  const activeBids = useMemo(
    () => bids.filter((bid) => bid.status === 'active' || bid.status === 'selected'),
    [bids],
  );

  const lowestBidId = useMemo(() => {
    if (activeBids.length === 0) return null;
    let lowest = activeBids[0];
    for (let i = 1; i < activeBids.length; i += 1) {
      if (activeBids[i].farePaise < lowest.farePaise) {
        lowest = activeBids[i];
      }
    }
    return lowest.id;
  }, [activeBids]);

  const selectedBid = useMemo(
    () => activeBids.find((bid) => bid.id === selectedBidId) ?? null,
    [activeBids, selectedBidId],
  );

  handleSelectBidRef.current = (bidId: string) => {
    if (ridePhaseRef.current !== 'bidding') return;
    setSelectedBidId(bidId);
  };

  // Keep map tiles filling container cleanly when bottom nav hides/shows across ride phases
  useEffect(() => {
    const map = mapRef.current;
    if (!map || activeTab !== 'home') return;
    const raf = window.requestAnimationFrame(() => map.invalidateSize());
    const timer = window.setTimeout(() => map.invalidateSize(), 260);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [ridePhase, activeTab]);

  // Simulate staggered live bids arriving around Melvisharam when entering BIDDING mode
  useEffect(() => {
    if (ridePhase !== 'bidding' || !toPlace) return;

    clearBidTimers();
    clearBidMarkers();
    clearConfirmedMarker();
    setBids([]);
    setSelectedBidId(null);
    setHasSearchWindowEnded(false);

    const estKm = realRoute
      ? Number.parseFloat(realRoute.distanceKm)
      : Number.parseFloat(estimateTrip(fromPlace, toPlace).distanceKm);
    const schedule = buildScheduledBids(fromPlace, Number.isFinite(estKm) ? estKm : 1.5);

    schedule.forEach(({ bid: template, delayMs, withdrawAfterMs }) => {
      const arriveTimer = window.setTimeout(() => {
        if (ridePhaseRef.current !== 'bidding') return;
        const created: DriverBid = {
          ...template,
          createdAt: Date.now(),
          status: 'active',
        };
        setBids((prev) => {
          if (prev.some((item) => item.id === created.id)) return prev;
          return [...prev, created];
        });
      }, delayMs);
      bidScheduleTimersRef.current.push(arriveTimer);

      if (withdrawAfterMs) {
        const withdrawTimer = window.setTimeout(() => {
          if (ridePhaseRef.current !== 'bidding') return;
          setBids((prev) => {
            const target = prev.find((item) => item.id === template.id && item.status === 'active');
            if (!target) return prev;
            return prev.map((item) =>
              item.id === template.id ? { ...item, status: 'withdrawn' } : item,
            );
          });
          if (selectedBidIdRef.current === template.id) {
            setSelectedBidId(null);
          }
          showToast('A driver withdrew their bid');
        }, delayMs + withdrawAfterMs);
        bidScheduleTimersRef.current.push(withdrawTimer);
      }
    });

    // Mark initial discovery window complete once all scheduled bids have had time to land
    const searchEndTimer = window.setTimeout(() => {
      setHasSearchWindowEnded(true);
    }, 6200);
    bidScheduleTimersRef.current.push(searchEndTimer);

    // Frame both the route and the nearby Melvisharam bid cluster clearly
    const map = mapRef.current;
    if (map) {
      const pts: L.LatLngExpression[] = [
        [fromPlace.lat, fromPlace.lng],
        [toPlace.lat, toPlace.lng],
        ...schedule.map((s) => [s.bid.lat, s.bid.lng] as [number, number]),
      ];
      map.fitBounds(L.latLngBounds(pts), {
        paddingTopLeft: [46, 112],
        paddingBottomRight: [46, 108],
        maxZoom: 16,
        animate: true,
      });
    }

    return () => {
      clearBidTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ridePhase, biddingSession]);

  // Synchronize custom Leaflet L.divIcon bid bubbles on the map
  useEffect(() => {
    const map = mapRef.current;
    if (!map || activeTab !== 'home') return;

    if (ridePhase !== 'bidding') {
      clearBidMarkers();
      return;
    }

    const activeIds = new Set(bids.map((b) => b.id));

    // Remove stale markers no longer in state
    bidMarkersRef.current.forEach((marker, id) => {
      if (!activeIds.has(id)) {
        marker.remove();
        bidMarkersRef.current.delete(id);
        animatedBidIdsRef.current.delete(id);
      }
    });

    bids.forEach((bid) => {
      const isLowest = bid.id === lowestBidId;
      const isSelected = bid.id === selectedBidId;
      const isWithdrawing = bid.status === 'withdrawn' || bid.status === 'expired';
      const zOffset = isSelected ? 1000 : isLowest ? 260 : 120;

      const existing = bidMarkersRef.current.get(bid.id);
      if (!existing) {
        if (isWithdrawing) return;
        const animateEnter = !animatedBidIdsRef.current.has(bid.id);
        animatedBidIdsRef.current.add(bid.id);

        const icon = L.divIcon({
          className: 'farebolo-bid-icon-root',
          html: buildBidMarkerHtml(bid, isLowest, isSelected, animateEnter, false),
          iconSize: [72, 44],
          iconAnchor: [36, 42],
        });

        const marker = L.marker([bid.lat, bid.lng], {
          icon,
          zIndexOffset: zOffset,
          interactive: true,
          bubblingMouseEvents: false,
        }).addTo(map);

        marker.on('click', (e: L.LeafletMouseEvent) => {
          L.DomEvent.stopPropagation(e);
          handleSelectBidRef.current(bid.id);
        });

        const markerEl = marker.getElement();
        if (markerEl) {
          markerEl.addEventListener('keydown', (e: KeyboardEvent) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              handleSelectBidRef.current(bid.id);
            }
          });
        }

        bidMarkersRef.current.set(bid.id, marker);
      } else {
        existing.setLatLng([bid.lat, bid.lng]);
        existing.setZIndexOffset(zOffset);
        const el = existing.getElement();
        if (el) {
          el.innerHTML = buildBidMarkerHtml(bid, isLowest, isSelected, false, isWithdrawing);
        }

        if (isWithdrawing && !removalTimersRef.current.has(bid.id)) {
          const removeTimer = window.setTimeout(() => {
            const m = bidMarkersRef.current.get(bid.id);
            if (m) {
              m.remove();
              bidMarkersRef.current.delete(bid.id);
            }
            animatedBidIdsRef.current.delete(bid.id);
            removalTimersRef.current.delete(bid.id);
            setBids((prev) => prev.filter((item) => item.id !== bid.id));
          }, 380);
          removalTimersRef.current.set(bid.id, removeTimer);
        }
      }
    });
  }, [bids, lowestBidId, selectedBidId, ridePhase, activeTab, clearBidMarkers]);

  // Show confirmed driver marker once user confirms a bid
  useEffect(() => {
    const map = mapRef.current;
    if (!map || activeTab !== 'home') return;

    if (ridePhase !== 'confirmed' || !confirmedBid) {
      clearConfirmedMarker();
      return;
    }

    if (confirmedMarkerRef.current) {
      confirmedMarkerRef.current.setLatLng([confirmedBid.lat, confirmedBid.lng]);
    } else {
      confirmedMarkerRef.current = L.marker([confirmedBid.lat, confirmedBid.lng], {
        icon: createConfirmedAutoIcon(),
        zIndexOffset: 900,
      }).addTo(map);
    }

    map.fitBounds(
      L.latLngBounds([
        [fromPlace.lat, fromPlace.lng],
        [confirmedBid.lat, confirmedBid.lng],
      ]),
      {
        paddingTopLeft: [56, 120],
        paddingBottomRight: [56, 220],
        maxZoom: 17,
        animate: true,
      },
    );
  }, [ridePhase, confirmedBid, fromPlace, activeTab, clearConfirmedMarker]);

  const handleFindAutos = () => {
    if (!toPlace) return;
    confirmLockRef.current = false;
    setIsConfirming(false);
    setConfirmedBid(null);
    setShowCancelConfirm(false);
    setActiveField(null);
    setRidePhase('bidding');
    setBiddingSession((prev) => prev + 1);
  };

  const handleRetryBidding = () => {
    confirmLockRef.current = false;
    setIsConfirming(false);
    setBiddingSession((prev) => prev + 1);
  };

  const handleExitToRoutePreview = () => {
    clearBidTimers();
    clearBidMarkers();
    clearConfirmedMarker();
    confirmLockRef.current = false;
    setIsConfirming(false);
    setShowCancelConfirm(false);
    setSelectedBidId(null);
    setConfirmedBid(null);
    setBids([]);
    setHasSearchWindowEnded(false);
    setRidePhase('idle');
  };

  const handleResetAfterRide = () => {
    handleExitToRoutePreview();
    setToPlace(null);
    setToQuery('');
    setPickupNote('');
  };

  const handleConfirmDriver = () => {
    // Atomic double-tap lock
    if (!selectedBid || confirmLockRef.current || ridePhaseRef.current !== 'bidding') return;
    confirmLockRef.current = true;
    setIsConfirming(true);

    const chosen: DriverBid = { ...selectedBid, status: 'selected' };
    clearBidTimers();
    clearBidMarkers();
    setBids([chosen]);
    setConfirmedBid(chosen);
    setSelectedBidId(null);
    setShowCancelConfirm(false);
    setRidePhase('confirmed');
    setIsConfirming(false);
    onConfirmDriver?.(chosen, pickupNote.trim());
  };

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

          {/* Top Floating Location Inputs (idle) OR Compact Live Status Bar (bidding / confirmed) */}
          {ridePhase === 'idle' ? (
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
          ) : (
            <div
              className="absolute inset-x-0 top-0 z-[500] px-3.5"
              style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}
            >
              <div className="anim-screen-in flex items-center gap-2.5 rounded-[18px] border border-[#e6e0d4] bg-white/96 px-2.5 py-2.5 shadow-[0_12px_30px_-12px_rgba(15,28,45,0.26)] backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => {
                    if (ridePhase === 'confirmed') {
                      handleExitToRoutePreview();
                    } else {
                      setShowCancelConfirm(true);
                    }
                  }}
                  aria-label={ridePhase === 'confirmed' ? 'Back to route' : 'Cancel ride request'}
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#faf8f3] text-[#0f1c2d] transition-colors hover:bg-[#f2ece0] active:scale-[0.95]"
                >
                  <ArrowLeft className="h-[18px] w-[18px]" aria-hidden="true" />
                </button>

                <div className="min-w-0 flex-1 pr-1">
                  <p className="truncate text-[13px] font-semibold leading-tight text-[#0f1c2d]">
                    {fromPlace.name} <span className="font-normal text-[#8a919c]">→</span>{' '}
                    {toPlace?.name ?? 'Destination'}
                  </p>
                  <div className="mt-1 flex items-center gap-2 text-[11.5px] leading-none">
                    <span className="inline-flex min-w-0 items-center gap-1.5 text-[#5c6572]">
                      <span
                        aria-hidden="true"
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          ridePhase === 'confirmed'
                            ? 'bg-[#1b7a43]'
                            : activeBids.length === 0 && hasSearchWindowEnded
                              ? 'bg-[#b42318]'
                              : 'anim-bid-pulse bg-[#e2a83d]'
                        }`}
                      />
                      <span className="truncate font-medium">
                        {ridePhase === 'confirmed'
                          ? 'Driver on the way'
                          : activeBids.length === 0 && hasSearchWindowEnded
                            ? 'No bids right now'
                            : 'Waiting for auto bids…'}
                      </span>
                    </span>

                    {ridePhase === 'bidding' && activeBids.length > 0 && (
                      <>
                        <span className="h-3 w-px shrink-0 bg-[#e2ddd1]" aria-hidden="true" />
                        <span className="shrink-0 font-semibold text-[#9e680a] tabular-nums">
                          {activeBids.length} {activeBids.length === 1 ? 'bid' : 'bids'} received
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {statusToast && (
                <div className="anim-screen-in mt-2 flex justify-center">
                  <div className="rounded-full border border-[#e6e0d4] bg-[#0f1c2d]/92 px-3 py-1 text-[11.5px] font-medium text-[#fcfaf4] shadow-[0_8px_18px_-8px_rgba(15,28,45,0.4)]">
                    {statusToast}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Subtle tip pill in resting state so users know they can also tap the map */}
          {ridePhase === 'idle' && !toPlace && !activeField && (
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

          {/* Searching / 0 bids yet floating pill (keeps map interactive) */}
          {ridePhase === 'bidding' && activeBids.length === 0 && !hasSearchWindowEnded && (
            <div
              className="pointer-events-none absolute inset-x-0 z-[480] flex justify-center px-4"
              style={{ bottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
            >
              <div className="anim-screen-in inline-flex items-center gap-2.5 rounded-full border border-[#e6e0d4] bg-white/96 px-4 py-2.5 text-[13px] font-medium text-[#0f1c2d] shadow-[0_12px_28px_-10px_rgba(15,28,45,0.26)] backdrop-blur-md">
                <span
                  aria-hidden="true"
                  className="anim-bid-pulse h-2.5 w-2.5 rounded-full bg-[#e2a83d] ring-4 ring-[#fdf3dc]"
                />
                <span>Finding nearby autos…</span>
              </div>
            </div>
          )}

          {/* Minimal recenter button */}
          {!activeField && !showCancelConfirm && (
            <button
              type="button"
              onClick={handleRecenter}
              aria-label="Recenter on current location"
              className={`absolute right-4 z-[450] flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#e6e0d4] bg-white/95 text-[#0f1c2d] shadow-[0_8px_20px_-8px_rgba(15,28,45,0.24)] transition-[transform,bottom] duration-200 hover:bg-white active:scale-[0.94] ${
                ridePhase === 'idle'
                  ? toPlace
                    ? 'bottom-[232px]'
                    : 'bottom-7'
                  : ridePhase === 'confirmed'
                    ? 'bottom-[238px]'
                    : selectedBid || (activeBids.length === 0 && hasSearchWindowEnded)
                      ? 'bottom-[198px]'
                      : 'bottom-16'
              }`}
            >
              <Compass
                className={`h-[18px] w-[18px] ${gpsStatus === 'live' ? 'text-[#9e680a]' : ''}`}
                aria-hidden="true"
              />
            </button>
          )}

          {/* Route details + pickup note + Find Autos card (C5 -> C6) */}
          {ridePhase === 'idle' && toPlace && tripEstimate && !activeField && (
            <div className="anim-screen-in absolute inset-x-3 bottom-3 z-[480] rounded-[20px] border border-[#e6e0d4] bg-white/98 p-4 shadow-[0_16px_38px_-14px_rgba(15,28,45,0.28)] backdrop-blur-md">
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

              {/* Optional pickup note / landmark */}
              <div className="mt-3 flex items-center gap-2 rounded-[12px] border border-[#e6e0d4] bg-[#faf8f3] px-3 py-2 focus-within:border-[#e2a83d] focus-within:bg-white">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#9e680a]" aria-hidden="true" />
                <input
                  type="text"
                  maxLength={80}
                  value={pickupNote}
                  onChange={(e) => setPickupNote(e.target.value)}
                  placeholder="Pickup note / landmark (e.g., Near main gate)"
                  aria-label="Pickup note or landmark"
                  className="w-full min-w-0 bg-transparent text-[12.5px] font-medium text-[#0f1c2d] placeholder:font-normal placeholder:text-[#8a919c] focus:outline-none"
                />
                {pickupNote && (
                  <button
                    type="button"
                    onClick={() => setPickupNote('')}
                    aria-label="Clear pickup note"
                    className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#8a919c] hover:text-[#0f1c2d]"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Primary Find Autos CTA */}
              <button
                type="button"
                onClick={handleFindAutos}
                className="mt-3 inline-flex h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-[13px] bg-[#0f1c2d] px-4 text-[14.5px] font-semibold tracking-[-0.01em] text-[#fcfaf4] shadow-[0_8px_18px_-8px_rgba(15,28,45,0.45)] transition-[transform,background-color] duration-150 hover:bg-[#18293f] active:scale-[0.985]"
              >
                <Navigation className="h-4 w-4 text-[#e2a83d]" aria-hidden="true" />
                <span>Find Autos</span>
              </button>
            </div>
          )}

          {/* No bids / retry fallback card */}
          {ridePhase === 'bidding' && activeBids.length === 0 && hasSearchWindowEnded && (
            <div
              className="anim-card-slide-up absolute inset-x-3 z-[490] rounded-[20px] border border-[#e6e0d4] bg-white/98 p-4 shadow-[0_18px_40px_-14px_rgba(15,28,45,0.3)] backdrop-blur-md"
              style={{ bottom: 'max(0.875rem, env(safe-area-inset-bottom))' }}
            >
              <div className="text-center">
                <p className="text-[15px] font-semibold text-[#0f1c2d]">No bids right now</p>
                <p className="mt-1 text-[12.5px] text-[#66707d]">
                  All nearby autos are busy. Retry to notify drivers again.
                </p>
              </div>
              <div className="mt-3.5 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleExitToRoutePreview}
                  className="inline-flex h-[44px] flex-1 cursor-pointer items-center justify-center rounded-[13px] border border-[#e6e0d4] bg-[#faf8f3] text-[13.5px] font-medium text-[#0f1c2d] transition-colors hover:bg-[#f2ece0]"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleRetryBidding}
                  className="inline-flex h-[44px] flex-[1.4] cursor-pointer items-center justify-center gap-1.5 rounded-[13px] bg-[#0f1c2d] text-[13.5px] font-semibold text-[#fcfaf4] transition-transform active:scale-[0.985]"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-[#e2a83d]" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </div>
            </div>
          )}

          {/* Selected Bid Preview Card (C8) */}
          {ridePhase === 'bidding' && selectedBid && (
            <div
              className="anim-card-slide-up absolute inset-x-3 z-[495] rounded-[22px] border border-[#e6e0d4] bg-white/98 p-4 shadow-[0_20px_44px_-14px_rgba(15,28,45,0.34)] backdrop-blur-md"
              style={{ bottom: 'max(0.875rem, env(safe-area-inset-bottom))' }}
              role="region"
              aria-label={`Selected driver ${selectedBid.driverName}`}
            >
              <button
                type="button"
                onClick={() => setSelectedBidId(null)}
                aria-label="Close driver preview"
                className="absolute right-3 top-3 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[#faf8f3] text-[#66707d] transition-colors hover:bg-[#efe9dc] hover:text-[#0f1c2d]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <div className="flex items-center gap-3 pr-7">
                {/* Left: Circular driver photo with amber/navy ring and fallback initials */}
                <DriverAvatar name={selectedBid.driverName} avatarUrl={selectedBid.avatarUrl} />

                {/* Middle: Driver name, vehicle reg #, star rating */}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold leading-tight text-[#0f1c2d]">
                    {selectedBid.driverName}
                  </p>
                  <p className="mt-1 font-mono text-[11.5px] font-medium tracking-[0.02em] text-[#5c6572] tabular-nums">
                    {selectedBid.vehicleNumber}
                  </p>
                  <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#fdf3dc] px-2 py-0.5 text-[11px] font-semibold text-[#9e680a] tabular-nums">
                    <Star className="h-3 w-3 fill-[#e2a83d] text-[#e2a83d]" aria-hidden="true" />
                    <span>{selectedBid.rating.toFixed(1)}</span>
                  </div>
                </div>

                {/* Right: Prominent quoted fare & pickup ETA */}
                <div className="shrink-0 text-right">
                  <p className="text-[22px] font-bold leading-none tracking-[-0.03em] text-[#0f1c2d] tabular-nums">
                    {formatRupees(selectedBid.farePaise)}
                  </p>
                  <p className="mt-1.5 text-[11.5px] font-medium text-[#5c6572] tabular-nums">
                    {selectedBid.etaMin} min away
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isConfirming}
                onClick={handleConfirmDriver}
                className="mt-3.5 inline-flex h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-[13px] bg-[#0f1c2d] text-[14.5px] font-semibold tracking-[-0.01em] text-[#fcfaf4] shadow-[0_8px_18px_-8px_rgba(15,28,45,0.45)] transition-[transform,background-color,opacity] duration-150 hover:bg-[#18293f] active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-70"
              >
                <span>{isConfirming ? 'Confirming…' : 'Confirm Driver'}</span>
              </button>
            </div>
          )}

          {/* Confirmed Driver / Arriving state */}
          {ridePhase === 'confirmed' && confirmedBid && (
            <div
              className="anim-card-slide-up absolute inset-x-3 z-[495] rounded-[22px] border border-[#e6e0d4] bg-white/98 p-4 shadow-[0_20px_44px_-14px_rgba(15,28,45,0.34)] backdrop-blur-md"
              style={{ bottom: 'max(0.875rem, env(safe-area-inset-bottom))' }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ebf6ef] px-2.5 py-1 text-[11.5px] font-semibold text-[#1b7a43]">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Driver Confirmed</span>
                </span>
                <span className="text-[12.5px] font-semibold text-[#0f1c2d] tabular-nums">
                  Arriving in ~{confirmedBid.etaMin} min
                </span>
              </div>

              <div className="mt-3.5 flex items-center gap-3 border-t border-[#f0ebe1] pt-3.5">
                <DriverAvatar
                  name={confirmedBid.driverName}
                  avatarUrl={confirmedBid.avatarUrl}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14.5px] font-semibold text-[#0f1c2d]">
                    {confirmedBid.driverName}
                  </p>
                  <p className="mt-0.5 font-mono text-[11.5px] text-[#5c6572] tabular-nums">
                    {confirmedBid.vehicleNumber} · ★ {confirmedBid.rating.toFixed(1)}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-[20px] font-bold leading-none text-[#0f1c2d] tabular-nums">
                    {formatRupees(confirmedBid.farePaise)}
                  </p>
                  <p className="mt-1 text-[10.5px] font-medium text-[#7c8594]">Agreed fare</p>
                </div>
              </div>

              {pickupNote.trim() && (
                <div className="mt-3 flex items-center gap-2 rounded-[10px] bg-[#faf8f3] px-3 py-2 text-[12px] text-[#5c6572]">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#9e680a]" aria-hidden="true" />
                  <span className="truncate">Pickup note: {pickupNote.trim()}</span>
                </div>
              )}

              <div className="mt-3.5 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleExitToRoutePreview}
                  className="inline-flex h-[42px] flex-1 cursor-pointer items-center justify-center rounded-[12px] border border-[#e6e0d4] bg-[#faf8f3] text-[13px] font-medium text-[#0f1c2d] transition-colors hover:bg-[#f2ece0]"
                >
                  Cancel ride
                </button>
                <button
                  type="button"
                  onClick={handleResetAfterRide}
                  className="inline-flex h-[42px] flex-[1.3] cursor-pointer items-center justify-center rounded-[12px] bg-[#0f1c2d] text-[13px] font-semibold text-[#fcfaf4] transition-transform active:scale-[0.985]"
                >
                  New ride
                </button>
              </div>
            </div>
          )}

          {/* Cancel Request tiny confirmation modal */}
          {showCancelConfirm && (
            <div className="absolute inset-0 z-[560] flex items-center justify-center bg-[#0f1c2d]/32 px-5 backdrop-blur-[2px]">
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="cancel-request-title"
                className="anim-screen-in w-full max-w-[300px] rounded-[20px] border border-[#e6e0d4] bg-white p-5 shadow-[0_24px_50px_-14px_rgba(15,28,45,0.42)]"
              >
                <h3
                  id="cancel-request-title"
                  className="text-[16px] font-semibold tracking-[-0.015em] text-[#0f1c2d]"
                >
                  Cancel ride request?
                </h3>
                <p className="mt-1.5 text-[12.5px] leading-[1.45] text-[#66707d]">
                  Your pickup, destination, and note will stay saved so you can retry anytime.
                </p>
                <div className="mt-4 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowCancelConfirm(false)}
                    className="inline-flex h-[42px] flex-1 cursor-pointer items-center justify-center rounded-[12px] border border-[#e6e0d4] bg-[#faf8f3] text-[13px] font-medium text-[#0f1c2d] transition-colors hover:bg-[#f2ece0]"
                  >
                    Keep waiting
                  </button>
                  <button
                    type="button"
                    onClick={handleExitToRoutePreview}
                    className="inline-flex h-[42px] flex-1 cursor-pointer items-center justify-center rounded-[12px] bg-[#0f1c2d] text-[13px] font-semibold text-[#fcfaf4] transition-transform active:scale-[0.98]"
                  >
                    Cancel
                  </button>
                </div>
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

      {/* 3-Tab Bottom Navigation (hidden during focused live bidding / confirmed states) */}
      {ridePhase === 'idle' && (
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
      )}
    </div>
  );
}
