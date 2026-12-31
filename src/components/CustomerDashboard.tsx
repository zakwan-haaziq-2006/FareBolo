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
  Phone,
  ReceiptText,
  Share2,
  ShieldAlert,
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

interface DriverBid {
  id: string;
  name: string;
  initials: string;
  avatarBg: string;
  avatarFg: string;
  photoUrl?: string;
  vehicleNumber: string;
  rating: number;
  tripsCount: number;
  phone: string;
  fare: number;
  etaMin: number;
  lat: number;
  lng: number;
  arrivedAt: number;
}

interface RouteData {
  coords: Array<[number, number]>;
  distanceKm: string;
  etaMin: number;
  isRoad: boolean;
}

type NavTab = 'home' | 'trips' | 'menu';
type ActiveField = 'from' | 'to' | null;
type RideStage = 'idle' | 'route_preview' | 'bidding' | 'review' | 'confirmed' | 'in_progress';

const ROUTE_BLUE = '#2563EB';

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

const CANCEL_REASONS = [
  'Driver is taking too long',
  'Changed my plans',
  'Entered wrong pickup location',
  'Found another ride',
  'Asked to pay extra',
];

const DRIVER_POOL = [
  {
    id: 'drv-1',
    name: 'Karthik Rajan',
    initials: 'KR',
    avatarBg: '#0F1C2D',
    avatarFg: '#FDF3DC',
    vehicleNumber: 'TN 73 AB 4521',
    rating: 4.8,
    tripsCount: 642,
    phone: '+91 98401 22410',
    etaMin: 3,
    dLat: 0.0024,
    dLng: -0.0028,
    fareDelta: 0,
    delayMs: 280,
  },
  {
    id: 'drv-2',
    name: 'Suresh Babu',
    initials: 'SB',
    avatarBg: '#FDF3DC',
    avatarFg: '#9E680A',
    vehicleNumber: 'TN 73 C 8842',
    rating: 4.9,
    tripsCount: 1120,
    phone: '+91 97890 55312',
    etaMin: 2,
    dLat: 0.0019,
    dLng: 0.0029,
    fareDelta: 5,
    delayMs: 850,
  },
  {
    id: 'drv-3',
    name: 'Imran Khan',
    initials: 'IK',
    avatarBg: '#EBF2FE',
    avatarFg: '#1E40AF',
    vehicleNumber: 'TN 73 D 1904',
    rating: 4.7,
    tripsCount: 418,
    phone: '+91 98945 71209',
    etaMin: 4,
    dLat: -0.0026,
    dLng: 0.0026,
    fareDelta: -5,
    delayMs: 1500,
  },
  {
    id: 'drv-4',
    name: 'Manikandan V',
    initials: 'MV',
    avatarBg: '#EEF4EC',
    avatarFg: '#275933',
    vehicleNumber: 'TN 73 E 5510',
    rating: 4.6,
    tripsCount: 305,
    phone: '+91 94432 88901',
    etaMin: 5,
    dLat: -0.0029,
    dLng: -0.0024,
    fareDelta: 10,
    delayMs: 2250,
  },
];

interface CustomerDashboardProps {
  phoneDigits: string;
  profile: CustomerProfile | null;
  onReplayOnboarding: () => void;
}

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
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

function estimateTrip(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
): { distanceKm: string; etaMin: number } {
  const roadKm = Math.max(0.4, Math.round(haversineKm(from, to) * 1.25 * 10) / 10);
  const eta = Math.max(3, Math.round(roadKm * 3.1 + 1));
  return { distanceKm: roadKm.toFixed(1), etaMin: eta };
}

function computeBaseFare(distanceKmStr: string): number {
  const km = Math.max(0.5, Number.parseFloat(distanceKmStr) || 1.5);
  return Math.max(45, Math.round((28 + km * 16) / 5) * 5);
}

function generateRideOtp(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function formatOtpSpaced(otp: string): string {
  return otp.split('').join(' ');
}

function interpolateAlongPolyline(
  coords: Array<[number, number]>,
  progress: number,
): { point: [number, number]; remaining: Array<[number, number]> } {
  if (coords.length === 0) {
    return { point: [DEFAULT_CURRENT_LOCATION.lat, DEFAULT_CURRENT_LOCATION.lng], remaining: [] };
  }
  if (coords.length === 1 || progress <= 0) {
    return { point: coords[0], remaining: coords };
  }
  if (progress >= 1) {
    const last = coords[coords.length - 1];
    return { point: last, remaining: [last] };
  }

  const segLengths: number[] = [];
  let total = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    const len = haversineKm(
      { lat: coords[i][0], lng: coords[i][1] },
      { lat: coords[i + 1][0], lng: coords[i + 1][1] },
    );
    segLengths.push(len);
    total += len;
  }

  if (total === 0) {
    return { point: coords[0], remaining: coords };
  }

  const target = total * progress;
  let accum = 0;
  for (let i = 0; i < segLengths.length; i++) {
    const next = accum + segLengths[i];
    if (target <= next || i === segLengths.length - 1) {
      const localT = segLengths[i] > 0 ? (target - accum) / segLengths[i] : 0;
      const lat = coords[i][0] + (coords[i + 1][0] - coords[i][0]) * localT;
      const lng = coords[i][1] + (coords[i + 1][1] - coords[i][1]) * localT;
      const pt: [number, number] = [lat, lng];
      return { point: pt, remaining: [pt, ...coords.slice(i + 1)] };
    }
    accum = next;
  }

  const last = coords[coords.length - 1];
  return { point: last, remaining: [last] };
}

function buildFallbackDriverRoute(
  driver: { lat: number; lng: number },
  pickup: { lat: number; lng: number },
): RouteData {
  const est = estimateTrip(driver, pickup);
  const steps = 12;
  const coords: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    coords.push([driver.lat + (pickup.lat - driver.lat) * t, driver.lng + (pickup.lng - driver.lng) * t]);
  }
  return { coords, distanceKm: est.distanceKm, etaMin: est.etaMin, isRoad: false };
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

function createBidBubbleIcon(fare: number, selected: boolean): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<div class="farebolo-bid-bubble ${selected ? 'is-selected' : ''}" role="button" aria-label="Bid of rupees ${fare}">&#8377;${fare}</div>`,
    iconSize: [60, 34],
    iconAnchor: [30, 34],
  });
}

function createAutoDriverIcon(isArriving: boolean): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<div class="farebolo-auto-marker">${
      isArriving ? '<span class="farebolo-auto-halo"></span>' : ''
    }<span class="farebolo-auto-badge ${
      isArriving ? 'is-arriving' : ''
    }"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M6 10.5C6 7.5 8.5 5.5 12 5.5C15.5 5.5 18 7.5 18 10.5L19 15.5C19 16.6 18.1 17.5 17 17.5H7C5.9 17.5 5 16.6 5 15.5L6 10.5Z" fill="#E2A83D"/><rect x="7.5" y="8" width="9" height="4" rx="1.2" fill="#0F1C2D"/><circle cx="12" cy="14.5" r="1.4" fill="#0F1C2D"/><rect x="10.2" y="17.5" width="3.6" height="2.6" rx="1.3" fill="#FDF3DC"/></svg></span></div>`,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  });
}

interface DriverAvatarProps {
  driver: Pick<DriverBid, 'name' | 'initials' | 'avatarBg' | 'avatarFg' | 'photoUrl'>;
  size?: 'sm' | 'md' | 'lg';
  overlap?: boolean;
}

function DriverAvatar({ driver, size = 'md', overlap = false }: DriverAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === 'sm'
      ? 'h-12 w-12 text-[15px]'
      : size === 'lg'
        ? 'h-[60px] w-[60px] text-[18px]'
        : 'h-14 w-14 text-[16px]';

  const overlapClass = overlap
    ? 'ring-4 ring-white shadow-[0_8px_20px_-6px_rgba(15,28,45,0.28)]'
    : 'border border-[#e6e0d4] shadow-[0_4px_12px_-6px_rgba(15,28,45,0.2)]';

  if (driver.photoUrl && !imgFailed) {
    return (
      <img
        src={driver.photoUrl}
        alt={driver.name}
        onError={() => setImgFailed(true)}
        className={`${dims} ${overlapClass} shrink-0 rounded-full object-cover`}
      />
    );
  }

  return (
    <div
      aria-label={driver.name}
      style={{ backgroundColor: driver.avatarBg, color: driver.avatarFg }}
      className={`${dims} ${overlapClass} flex shrink-0 items-center justify-center rounded-full font-semibold tracking-[-0.02em] select-none`}
    >
      {driver.initials}
    </div>
  );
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
  const [tripRoute, setTripRoute] = useState<RouteData | null>(null);
  const [isLoadingRoute, setIsLoadingRoute] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'locating' | 'live' | 'fallback'>('idle');

  // Ride flow state (C6 -> C7 -> C8 -> C9 -> C10 -> C11)
  const [rideStage, setRideStage] = useState<RideStage>('idle');
  const [bids, setBids] = useState<DriverBid[]>([]);
  const [selectedBidId, setSelectedBidId] = useState<string | null>(null);
  const [reviewDriver, setReviewDriver] = useState<DriverBid | null>(null);
  const [driverRoute, setDriverRoute] = useState<RouteData | null>(null);
  const [isLoadingDriverRoute, setIsLoadingDriverRoute] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [confirmedRide, setConfirmedRide] = useState<DriverBid | null>(null);
  const [rideOtp, setRideOtp] = useState<string | null>(null);
  const [arrivingProgress, setArrivingProgress] = useState(0);

  // Modals & toast
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState<string>(CANCEL_REASONS[0]);
  const [showSosModal, setShowSosModal] = useState(false);
  const [showOtpStartModal, setShowOtpStartModal] = useState(false);
  const [otpEntry, setOtpEntry] = useState('');
  const [otpError, setOtpError] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const fromInputRef = useRef<HTMLInputElement | null>(null);
  const toInputRef = useRef<HTMLInputElement | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const pickupMarkerRef = useRef<L.Marker | null>(null);
  const dropMarkerRef = useRef<L.Marker | null>(null);
  const driverMarkerRef = useRef<L.Marker | null>(null);
  const routeLineRef = useRef<L.Polyline | null>(null);
  const routeGlowRef = useRef<L.Polyline | null>(null);
  const bidMarkersRef = useRef<Map<string, L.Marker>>(new Map());
  const driverIconArrivingRef = useRef<boolean | null>(null);

  const rideStageRef = useRef<RideStage>(rideStage);
  rideStageRef.current = rideStage;

  const confirmingRef = useRef(false);
  const confirmTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const bidTimersRef = useRef<number[]>([]);
  const arrivingRafRef = useRef<number | null>(null);
  const fittedStageRef = useRef<string>('');

  const showToast = useCallback((message: string) => {
    setToastMsg(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  const clearBidTimers = useCallback(() => {
    bidTimersRef.current.forEach((id) => window.clearTimeout(id));
    bidTimersRef.current = [];
  }, []);

  const stopArrivingAnimation = useCallback(() => {
    if (arrivingRafRef.current !== null) {
      window.cancelAnimationFrame(arrivingRafRef.current);
      arrivingRafRef.current = null;
    }
  }, []);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      clearBidTimers();
      stopArrivingAnimation();
      if (confirmTimerRef.current !== null) window.clearTimeout(confirmTimerRef.current);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, [clearBidTimers, stopArrivingAnimation]);

  const tripEstimate = useMemo(() => {
    if (!toPlace) return null;
    return tripRoute
      ? { distanceKm: tripRoute.distanceKm, etaMin: tripRoute.etaMin }
      : estimateTrip(fromPlace, toPlace);
  }, [toPlace, tripRoute, fromPlace]);

  const suggestedFare = useMemo(() => {
    if (!tripEstimate) return 60;
    return computeBaseFare(tripEstimate.distanceKm);
  }, [tripEstimate]);

  const selectedBid = useMemo(
    () => bids.find((b) => b.id === selectedBidId) ?? null,
    [bids, selectedBidId],
  );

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

    map.on('click', (e: L.LeafletMouseEvent) => {
      const stage = rideStageRef.current;
      if (stage === 'bidding') {
        setSelectedBidId(null);
        return;
      }
      if (stage !== 'idle' && stage !== 'route_preview') {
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
      setRideStage('route_preview');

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

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    resizeObserver.observe(mapContainerRef.current);

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 320);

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

    const activeBidMarkers = bidMarkersRef.current;
    return () => {
      window.clearTimeout(resizeTimer);
      resizeObserver.disconnect();
      activeBidMarkers.clear();
      map.remove();
      mapRef.current = null;
      pickupMarkerRef.current = null;
      dropMarkerRef.current = null;
      driverMarkerRef.current = null;
      driverIconArrivingRef.current = null;
      routeLineRef.current = null;
      routeGlowRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  // Fetch road-following route (Pickup -> Destination) from OSRM
  useEffect(() => {
    if (!toPlace) {
      setTripRoute(null);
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
          setTripRoute(null);
          return;
        }
        const coords: Array<[number, number]> = route.geometry.coordinates.map(
          ([lng, lat]: [number, number]) => [lat, lng],
        );
        const km = Math.max(0.2, Math.round((route.distance / 1000) * 10) / 10);
        const eta = Math.max(2, Math.round(route.duration / 60));
        setTripRoute({ coords, distanceKm: km.toFixed(1), etaMin: eta, isRoad: true });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setTripRoute(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingRoute(false);
      });

    return () => controller.abort();
  }, [fromPlace, toPlace]);

  // Fetch road-following route (Driver -> Pickup) from OSRM for C9 (and reused in C10)
  useEffect(() => {
    if (rideStage !== 'review' || !reviewDriver) {
      return;
    }

    const controller = new AbortController();
    setIsLoadingDriverRoute(true);
    setDriverRoute(buildFallbackDriverRoute(reviewDriver, fromPlace));

    const url = `https://router.project-osrm.org/route/v1/driving/${reviewDriver.lng},${reviewDriver.lat};${fromPlace.lng},${fromPlace.lat}?overview=full&geometries=geojson`;

    fetch(url, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('OSRM failed'))))
      .then((data) => {
        const route = data?.routes?.[0];
        if (!route?.geometry?.coordinates?.length) return;
        const coords: Array<[number, number]> = route.geometry.coordinates.map(
          ([lng, lat]: [number, number]) => [lat, lng],
        );
        const km = Math.max(0.1, Math.round((route.distance / 1000) * 10) / 10);
        const eta = Math.max(1, Math.round(route.duration / 60));
        setDriverRoute({ coords, distanceKm: km.toFixed(1), etaMin: eta, isRoad: true });
      })
      .catch(() => {
        // Keep dashed fallback route if offline
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingDriverRoute(false);
      });

    return () => controller.abort();
  }, [rideStage, reviewDriver, fromPlace]);

  // Helper to update or create the blue route polyline
  const setBlueRoute = useCallback(
    (map: L.Map, latlngs: L.LatLngExpression[], isRoad: boolean) => {
      if (routeGlowRef.current) {
        routeGlowRef.current.setLatLngs(latlngs);
      } else {
        routeGlowRef.current = L.polyline(latlngs, {
          color: ROUTE_BLUE,
          weight: 9,
          opacity: 0.16,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(map);
      }

      if (routeLineRef.current) {
        routeLineRef.current.setLatLngs(latlngs);
        routeLineRef.current.setStyle({
          color: ROUTE_BLUE,
          dashArray: isRoad ? '' : '8 7',
        });
      } else {
        routeLineRef.current = L.polyline(latlngs, {
          color: ROUTE_BLUE,
          weight: 4,
          opacity: 0.95,
          dashArray: isRoad ? '' : '8 7',
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(map);
      }
    },
    [],
  );

  const clearRouteLines = useCallback(() => {
    if (routeLineRef.current) {
      routeLineRef.current.remove();
      routeLineRef.current = null;
    }
    if (routeGlowRef.current) {
      routeGlowRef.current.remove();
      routeGlowRef.current = null;
    }
  }, []);

  // Synchronize Leaflet markers and routes for C5, C6, C7, C8, C9, C10, C11
  useEffect(() => {
    const map = mapRef.current;
    if (!map || activeTab !== 'home') return;

    // Pickup GPS marker is always visible
    if (pickupMarkerRef.current) {
      pickupMarkerRef.current.setLatLng([fromPlace.lat, fromPlace.lng]);
    } else {
      pickupMarkerRef.current = L.marker([fromPlace.lat, fromPlace.lng], {
        icon: createPickupIcon(),
        zIndexOffset: 200,
      }).addTo(map);
    }

    // Clear bid bubbles whenever not on C7/C8
    if (rideStage !== 'bidding') {
      bidMarkersRef.current.forEach((marker) => marker.remove());
      bidMarkersRef.current.clear();
    }

    const showPickupDropRoute =
      (rideStage === 'route_preview' || rideStage === 'bidding' || rideStage === 'in_progress') &&
      Boolean(toPlace);

    if (showPickupDropRoute && toPlace) {
      // Drop marker visible
      if (dropMarkerRef.current) {
        dropMarkerRef.current.setLatLng([toPlace.lat, toPlace.lng]);
      } else {
        dropMarkerRef.current = L.marker([toPlace.lat, toPlace.lng], {
          icon: createDropIcon(),
          zIndexOffset: 180,
        }).addTo(map);
      }

      // Driver marker removed on route preview & bidding; shown near pickup in C11
      if (rideStage === 'in_progress' && confirmedRide) {
        if (driverMarkerRef.current) {
          driverMarkerRef.current.setLatLng([fromPlace.lat, fromPlace.lng]);
          if (driverIconArrivingRef.current !== false) {
            driverMarkerRef.current.setIcon(createAutoDriverIcon(false));
            driverIconArrivingRef.current = false;
          }
        } else {
          driverMarkerRef.current = L.marker([fromPlace.lat, fromPlace.lng], {
            icon: createAutoDriverIcon(false),
            zIndexOffset: 300,
          }).addTo(map);
          driverIconArrivingRef.current = false;
        }
      } else if (driverMarkerRef.current) {
        driverMarkerRef.current.remove();
        driverMarkerRef.current = null;
        driverIconArrivingRef.current = null;
      }

      const isRealRoad = Boolean(tripRoute?.coords?.length);
      const latlngs: L.LatLngExpression[] = isRealRoad
        ? tripRoute!.coords
        : [
            [fromPlace.lat, fromPlace.lng],
            [toPlace.lat, toPlace.lng],
          ];
      setBlueRoute(map, latlngs, isRealRoad);

      const fitKey = `${rideStage}-${fromPlace.id}-${toPlace.id}-${isRealRoad ? 'road' : 'est'}`;
      if (fittedStageRef.current !== fitKey) {
        fittedStageRef.current = fitKey;
        const paddingTop = rideStage === 'route_preview' ? 148 : 88;
        const paddingBottom = rideStage === 'bidding' ? 190 : 152;
        window.setTimeout(() => {
          map.invalidateSize({ animate: false });
          const bounds = L.latLngBounds(latlngs);
          if (rideStage === 'bidding') {
            DRIVER_POOL.forEach((d) => bounds.extend([fromPlace.lat + d.dLat, fromPlace.lng + d.dLng]));
            bids.forEach((b) => bounds.extend([b.lat, b.lng]));
          }
          map.fitBounds(bounds, {
            paddingTopLeft: [46, paddingTop],
            paddingBottomRight: [46, paddingBottom],
            maxZoom: 16,
            animate: true,
          });
        }, 60);
      }
      return;
    }

    // C9: Review & Confirm Driver — Driver -> Pickup blue route
    if (rideStage === 'review' && reviewDriver) {
      if (dropMarkerRef.current) {
        dropMarkerRef.current.remove();
        dropMarkerRef.current = null;
      }

      if (driverMarkerRef.current) {
        driverMarkerRef.current.setLatLng([reviewDriver.lat, reviewDriver.lng]);
        if (driverIconArrivingRef.current !== false) {
          driverMarkerRef.current.setIcon(createAutoDriverIcon(false));
          driverIconArrivingRef.current = false;
        }
      } else {
        driverMarkerRef.current = L.marker([reviewDriver.lat, reviewDriver.lng], {
          icon: createAutoDriverIcon(false),
          zIndexOffset: 300,
        }).addTo(map);
        driverIconArrivingRef.current = false;
      }

      const activeRoute = driverRoute ?? buildFallbackDriverRoute(reviewDriver, fromPlace);
      setBlueRoute(map, activeRoute.coords, activeRoute.isRoad);

      const fitKey = `review-${reviewDriver.id}-${activeRoute.isRoad ? 'road' : 'est'}`;
      if (fittedStageRef.current !== fitKey) {
        fittedStageRef.current = fitKey;
        window.setTimeout(() => {
          map.invalidateSize({ animate: false });
          const bounds = L.latLngBounds(activeRoute.coords);
          bounds.extend([fromPlace.lat, fromPlace.lng]);
          bounds.extend([reviewDriver.lat, reviewDriver.lng]);
          map.fitBounds(bounds, {
            paddingTopLeft: [56, 76],
            paddingBottomRight: [56, 60],
            maxZoom: 17,
            animate: true,
          });
        }, 80);
      }
      return;
    }

    // C10: Ride Confirmed & Driver Arriving — Live animated Auto -> Pickup blue route
    if (rideStage === 'confirmed' && confirmedRide) {
      if (dropMarkerRef.current) {
        dropMarkerRef.current.remove();
        dropMarkerRef.current = null;
      }

      const activeRoute = driverRoute ?? buildFallbackDriverRoute(confirmedRide, fromPlace);
      const { point, remaining } = interpolateAlongPolyline(activeRoute.coords, arrivingProgress);

      const isArriving = arrivingProgress < 1;
      if (driverMarkerRef.current) {
        driverMarkerRef.current.setLatLng(point);
        if (driverIconArrivingRef.current !== isArriving) {
          driverMarkerRef.current.setIcon(createAutoDriverIcon(isArriving));
          driverIconArrivingRef.current = isArriving;
        }
      } else {
        driverMarkerRef.current = L.marker(point, {
          icon: createAutoDriverIcon(isArriving),
          zIndexOffset: 300,
        }).addTo(map);
        driverIconArrivingRef.current = isArriving;
      }

      if (remaining.length >= 2) {
        setBlueRoute(map, remaining, activeRoute.isRoad);
      } else {
        clearRouteLines();
      }

      const fitKey = `confirmed-${confirmedRide.id}-${activeRoute.isRoad ? 'road' : 'est'}`;
      if (fittedStageRef.current !== fitKey) {
        fittedStageRef.current = fitKey;
        window.setTimeout(() => {
          map.invalidateSize({ animate: false });
          const bounds = L.latLngBounds(activeRoute.coords);
          bounds.extend([fromPlace.lat, fromPlace.lng]);
          bounds.extend([confirmedRide.lat, confirmedRide.lng]);
          map.fitBounds(bounds, {
            paddingTopLeft: [56, 78],
            paddingBottomRight: [56, 56],
            maxZoom: 17,
            animate: true,
          });
        }, 80);
      }
      return;
    }

    // C5 Idle state
    if (dropMarkerRef.current) {
      dropMarkerRef.current.remove();
      dropMarkerRef.current = null;
    }
    if (driverMarkerRef.current) {
      driverMarkerRef.current.remove();
      driverMarkerRef.current = null;
      driverIconArrivingRef.current = null;
    }
    clearRouteLines();
    if (fittedStageRef.current !== 'idle') {
      fittedStageRef.current = 'idle';
      map.flyTo([fromPlace.lat, fromPlace.lng], 15, { duration: 0.45 });
    }
  }, [
    activeTab,
    rideStage,
    fromPlace,
    toPlace,
    tripRoute,
    bids,
    reviewDriver,
    confirmedRide,
    driverRoute,
    arrivingProgress,
    setBlueRoute,
    clearRouteLines,
  ]);

  // Synchronize interactive amount-only bid bubbles on C7 & C8
  useEffect(() => {
    const map = mapRef.current;
    if (!map || activeTab !== 'home' || rideStage !== 'bidding') return;

    const currentMarkers = bidMarkersRef.current;
    const validIds = new Set(bids.map((b) => b.id));

    // Remove stale markers
    currentMarkers.forEach((marker, id) => {
      if (!validIds.has(id)) {
        marker.remove();
        currentMarkers.delete(id);
      }
    });

    // Add or update active bid bubble markers
    bids.forEach((bid) => {
      const isSelected = bid.id === selectedBidId;
      const existing = currentMarkers.get(bid.id);
      if (existing) {
        existing.setIcon(createBidBubbleIcon(bid.fare, isSelected));
        existing.setZIndexOffset(isSelected ? 600 : 400);
      } else {
        const marker = L.marker([bid.lat, bid.lng], {
          icon: createBidBubbleIcon(bid.fare, isSelected),
          zIndexOffset: isSelected ? 600 : 400,
        }).addTo(map);
        marker.on('click', (evt) => {
          L.DomEvent.stopPropagation(evt);
          setSelectedBidId(bid.id);
        });
        currentMarkers.set(bid.id, marker);
      }
    });
  }, [activeTab, rideStage, bids, selectedBidId]);

  // Gently animate live auto moving along the blue route in C10
  useEffect(() => {
    if (rideStage !== 'confirmed' || !confirmedRide) {
      stopArrivingAnimation();
      return;
    }

    const durationMs = 24000;
    const startTime = performance.now();
    setArrivingProgress(0);

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      setArrivingProgress(progress);
      if (progress < 1) {
        arrivingRafRef.current = window.requestAnimationFrame(step);
      } else {
        arrivingRafRef.current = null;
      }
    };

    arrivingRafRef.current = window.requestAnimationFrame(step);
    return stopArrivingAnimation;
  }, [rideStage, confirmedRide, stopArrivingAnimation]);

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
      setRideStage('route_preview');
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
    clearBidTimers();
    setBids([]);
    setSelectedBidId(null);
    setToPlace(null);
    setToQuery('');
    setRideStage('idle');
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

  // Transition C6 -> C7: start staggered simulated driver bids around pickup
  const handleStartBidding = () => {
    if (!toPlace) return;
    clearBidTimers();
    setBids([]);
    setSelectedBidId(null);
    setReviewDriver(null);
    setDriverRoute(null);
    setConfirmedRide(null);
    setRideOtp(null);
    setRideStage('bidding');

    const baseFare = suggestedFare;
    DRIVER_POOL.forEach((drv) => {
      const timerId = window.setTimeout(() => {
        const fare = Math.max(40, baseFare + drv.fareDelta);
        const newBid: DriverBid = {
          id: drv.id,
          name: drv.name,
          initials: drv.initials,
          avatarBg: drv.avatarBg,
          avatarFg: drv.avatarFg,
          vehicleNumber: drv.vehicleNumber,
          rating: drv.rating,
          tripsCount: drv.tripsCount,
          phone: drv.phone,
          fare,
          etaMin: drv.etaMin,
          lat: fromPlace.lat + drv.dLat,
          lng: fromPlace.lng + drv.dLng,
          arrivedAt: Date.now(),
        };
        setBids((prev) => (prev.some((b) => b.id === newBid.id) ? prev : [...prev, newBid]));
      }, drv.delayMs);
      bidTimersRef.current.push(timerId);
    });
  };

  // Transition C7 -> C6: cancel bidding and return to route preview
  const handleBackToRoutePreview = () => {
    clearBidTimers();
    setBids([]);
    setSelectedBidId(null);
    setReviewDriver(null);
    setDriverRoute(null);
    setRideStage(toPlace ? 'route_preview' : 'idle');
  };

  // Transition C8 -> C9: user taps "Select" on the Quick Bid Preview Card (NO OTP yet)
  const handleSelectDriverForReview = () => {
    if (!selectedBid) return;
    setReviewDriver(selectedBid);
    setRideStage('review');
  };

  // Transition C9 -> C7: preserve all active bids intact
  const handleBackToBids = () => {
    if (isConfirming) return;
    setRideStage('bidding');
  };

  // Transition C9 -> C10: double-tap protected atomic confirmation + generate OTP strictly here
  const handleConfirmDriver = () => {
    if (!reviewDriver || confirmingRef.current) return;
    confirmingRef.current = true;
    setIsConfirming(true);

    confirmTimerRef.current = window.setTimeout(() => {
      confirmTimerRef.current = null;
      const winningDriver = reviewDriver;
      const freshOtp = generateRideOtp();

      // Atomic transition: clear competing bids, lock winning ride, generate OTP strictly on C10
      clearBidTimers();
      setBids([]);
      setSelectedBidId(null);
      setConfirmedRide(winningDriver);
      setRideOtp(freshOtp);
      setArrivingProgress(0);
      setIsConfirming(false);
      confirmingRef.current = false;
      setRideStage('confirmed');
      showToast('Ride confirmed · OTP sent via App, WhatsApp & SMS');
    }, 550);
  };

  const handleCallDriver = () => {
    if (!confirmedRide) return;
    showToast(`Calling ${confirmedRide.name} (${confirmedRide.phone})`);
  };

  const handleShareTrip = () => {
    if (!confirmedRide || !toPlace) return;
    const shareText = `FareBolo Ride: ${confirmedRide.name} (${confirmedRide.vehicleNumber}) picking me up from ${fromPlace.name} to ${toPlace.name}. Fare: ₹${confirmedRide.fare}.`;
    if (navigator.share) {
      navigator
        .share({ title: 'My FareBolo Ride', text: shareText })
        .catch(() => {
          showToast('Trip link ready to share');
        });
    } else if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(shareText)
        .then(() => showToast('Trip details copied to clipboard'))
        .catch(() => showToast('Trip details ready to share'));
    } else {
      showToast('Trip details ready to share');
    }
  };

  const handleConfirmCancelRide = () => {
    stopArrivingAnimation();
    clearBidTimers();
    setShowCancelModal(false);
    setConfirmedRide(null);
    setReviewDriver(null);
    setDriverRoute(null);
    setRideOtp(null);
    setArrivingProgress(0);
    setBids([]);
    setSelectedBidId(null);
    setRideStage(toPlace ? 'route_preview' : 'idle');
    showToast(`Ride cancelled · ${cancelReason}`);
  };

  const handleVerifyPickupOtp = () => {
    const clean = otpEntry.replace(/\D/g, '');
    if (!rideOtp || clean !== rideOtp) {
      setOtpError('Enter the 4-digit OTP shown on screen');
      return;
    }
    stopArrivingAnimation();
    setShowOtpStartModal(false);
    setOtpEntry('');
    setOtpError('');
    setRideStage('in_progress');
    showToast('OTP verified · Trip started');
  };

  const handleFinishDemoRide = () => {
    setConfirmedRide(null);
    setReviewDriver(null);
    setDriverRoute(null);
    setRideOtp(null);
    setArrivingProgress(0);
    setToPlace(null);
    setToQuery('');
    setRideStage('idle');
    showToast('Demo trip complete · Back on Home');
  };

  const baseArrivingEta = driverRoute?.etaMin ?? confirmedRide?.etaMin ?? 3;
  const remainingEtaMin = Math.max(0, Math.ceil(baseArrivingEta * (1 - arrivingProgress)));
  const driverHasArrived = arrivingProgress >= 1 || remainingEtaMin === 0;

  const showBottomNav = rideStage === 'idle' || rideStage === 'route_preview';
  const showTopSearch = rideStage === 'idle' || rideStage === 'route_preview';

  const mapHeightClass =
    rideStage === 'review'
      ? 'h-[65%]'
      : rideStage === 'confirmed'
        ? 'h-[62%]'
        : rideStage === 'in_progress'
          ? 'h-[68%]'
          : 'flex-1';

  return (
    <div className="font-auth anim-screen-in relative flex h-full w-full flex-col overflow-hidden bg-[#faf8f3] text-[#0f1c2d]">
      {/* HOME: Live OpenStreetMap + full C5–C11 Ride Flow */}
      {activeTab === 'home' && (
        <div className="relative flex flex-1 flex-col overflow-hidden">
          {/* Map Canvas Section */}
          <div className={`relative w-full overflow-hidden transition-[height] duration-300 ${mapHeightClass}`}>
            {/* Isolated stacking context keeps Leaflet panes cleanly underneath UI overlays */}
            <div
              ref={mapContainerRef}
              aria-label="Interactive OpenStreetMap of Melvisharam"
              className="farebolo-map relative z-0 isolate h-full w-full bg-[#f2eee4]"
            />

            {/* Floating Toast Notification */}
            {toastMsg && (
              <div
                role="status"
                aria-live="polite"
                className="anim-screen-in pointer-events-none absolute inset-x-4 bottom-4 z-[35] flex justify-center"
              >
                <div className="inline-flex max-w-full items-center gap-2 rounded-full bg-[#0f1c2d] px-4 py-2 text-[12px] font-medium text-[#fcfaf4] shadow-[0_12px_28px_-8px_rgba(15,28,45,0.45)]">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#e2a83d]" />
                  <span className="truncate">{toastMsg}</span>
                </div>
              </div>
            )}

            {/* C5/C6: Top Floating Location Inputs */}
            {showTopSearch && (
              <div
                ref={searchContainerRef}
                className="absolute inset-x-0 top-0 z-20 px-4"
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
                              setRideStage('idle');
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

                {/* Temporary autocomplete dropdown */}
                {activeField && (
                  <div
                    role="listbox"
                    aria-label={
                      activeField === 'from' ? 'Pickup suggestions' : 'Destination suggestions'
                    }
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
            )}

            {/* C7/C8: Floating Back + Live Bids Header */}
            {rideStage === 'bidding' && (
              <div
                className="absolute inset-x-0 top-0 z-20 flex items-center gap-2.5 px-4"
                style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}
              >
                <button
                  type="button"
                  onClick={handleBackToRoutePreview}
                  aria-label="Back to route preview"
                  className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#e6e0d4] bg-white/95 text-[#0f1c2d] shadow-[0_8px_20px_-8px_rgba(15,28,45,0.28)] backdrop-blur-md transition-transform active:scale-[0.94]"
                >
                  <ArrowLeft className="h-[18px] w-[18px]" aria-hidden="true" />
                </button>

                <div className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-full border border-[#e6e0d4] bg-white/95 px-3.5 py-2 shadow-[0_8px_20px_-8px_rgba(15,28,45,0.24)] backdrop-blur-md">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="anim-status-dot h-2 w-2 shrink-0 rounded-full bg-[#e2a83d]" />
                    <span className="truncate text-[12.5px] font-semibold text-[#0f1c2d]">
                      {bids.length === 0
                        ? 'Finding drivers…'
                        : `${bids.length} ${bids.length === 1 ? 'driver' : 'drivers'} bidding`}
                    </span>
                  </div>
                  {tripEstimate && (
                    <span className="shrink-0 text-[11.5px] font-medium text-[#5c6572] tabular-nums">
                      {tripEstimate.distanceKm} km
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* C9: Floating Back button (returns to C7 with all active bids preserved) */}
            {rideStage === 'review' && (
              <div
                className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-4"
                style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}
              >
                <button
                  type="button"
                  onClick={handleBackToBids}
                  disabled={isConfirming}
                  aria-label="Back to live bids"
                  className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#e6e0d4] bg-white/95 text-[#0f1c2d] shadow-[0_8px_20px_-8px_rgba(15,28,45,0.28)] backdrop-blur-md transition-transform active:scale-[0.94] disabled:opacity-50"
                >
                  <ArrowLeft className="h-[18px] w-[18px]" aria-hidden="true" />
                </button>

                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#e6e0d4] bg-white/95 px-3 py-1.5 text-[11.5px] font-semibold text-[#0f1c2d] shadow-[0_8px_20px_-8px_rgba(15,28,45,0.22)] backdrop-blur-md tabular-nums">
                  <span className="h-2 w-2 rounded-full bg-[#2563eb]" />
                  <span>
                    {isLoadingDriverRoute
                      ? 'Loading route…'
                      : `${driverRoute?.distanceKm ?? '0.6'} km to pickup`}
                  </span>
                </div>
              </div>
            )}

            {/* C10: Floating status pill + top-right SOS / Emergency icon button */}
            {rideStage === 'confirmed' && confirmedRide && (
              <div
                className="absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 px-4"
                style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}
              >
                <div className="inline-flex items-center gap-2 rounded-full border border-[#e6e0d4] bg-white/98 px-3.5 py-2 shadow-[0_10px_24px_-10px_rgba(15,28,45,0.28)] backdrop-blur-md">
                  <span
                    className={`anim-status-dot h-2.5 w-2.5 shrink-0 rounded-full ${
                      driverHasArrived ? 'bg-[#1b7a43]' : 'bg-[#e2a83d]'
                    }`}
                  />
                  <span className="text-[12.5px] font-semibold text-[#0f1c2d] tabular-nums">
                    {driverHasArrived
                      ? 'Driver arrived at pickup'
                      : `Driver arriving in ${remainingEtaMin} min`}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setShowSosModal(true)}
                  aria-label="SOS Emergency"
                  className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#f5c2c0] bg-[#fff5f5] text-[#b42318] shadow-[0_8px_20px_-8px_rgba(180,35,24,0.3)] transition-transform hover:bg-[#fee4e2] active:scale-[0.94]"
                >
                  <ShieldAlert className="h-[18px] w-[18px]" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* C11: Trip in progress floating pill */}
            {rideStage === 'in_progress' && (
              <div
                className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-4"
                style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}
              >
                <div className="inline-flex items-center gap-2 rounded-full border border-[#e6e0d4] bg-white/98 px-3.5 py-2 shadow-[0_10px_24px_-10px_rgba(15,28,45,0.28)] backdrop-blur-md">
                  <span className="anim-status-dot h-2.5 w-2.5 rounded-full bg-[#1b7a43]" />
                  <span className="text-[12.5px] font-semibold text-[#0f1c2d]">
                    Trip in progress
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSosModal(true)}
                  aria-label="SOS Emergency"
                  className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#f5c2c0] bg-[#fff5f5] text-[#b42318] shadow-[0_8px_20px_-8px_rgba(180,35,24,0.3)]"
                >
                  <ShieldAlert className="h-[18px] w-[18px]" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* Resting hint pill (C5) */}
            {rideStage === 'idle' && !activeField && (
              <div className="pointer-events-none absolute inset-x-0 bottom-7 z-10 flex justify-center px-4">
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

            {/* Minimal recenter button (C5/C6) */}
            {showTopSearch && !activeField && (
              <button
                type="button"
                onClick={handleRecenter}
                aria-label="Recenter on current location"
                className={`absolute right-4 z-10 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#e6e0d4] bg-white/95 text-[#0f1c2d] shadow-[0_8px_20px_-8px_rgba(15,28,45,0.24)] transition-[transform,bottom] duration-200 hover:bg-white active:scale-[0.94] ${
                  rideStage === 'route_preview' ? 'bottom-[178px]' : 'bottom-7'
                }`}
              >
                <Compass
                  className={`h-[18px] w-[18px] ${gpsStatus === 'live' ? 'text-[#9e680a]' : ''}`}
                  aria-hidden="true"
                />
              </button>
            )}

            {/* C6: Route details card pinned above bottom navigation once destination is set */}
            {rideStage === 'route_preview' && toPlace && tripEstimate && !activeField && (
              <div className="anim-screen-in absolute inset-x-3 bottom-3 z-20 rounded-[18px] border border-[#e6e0d4] bg-white/98 p-4 shadow-[0_14px_34px_-12px_rgba(15,28,45,0.26)] backdrop-blur-md">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#2563eb]" />
                      <p className="truncate text-[15px] font-semibold leading-tight text-[#0f1c2d]">
                        {toPlace.name}
                      </p>
                    </div>
                    <p className="mt-1 truncate pl-[18px] text-[12px] text-[#66707d]">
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
                    <div className="flex items-center gap-2.5 text-[13px]">
                      <span className="font-semibold text-[#0f1c2d] tabular-nums">
                        {tripEstimate.distanceKm} km
                      </span>
                      <span className="h-3.5 w-px bg-[#e2ddd1]" aria-hidden="true" />
                      <span className="font-medium text-[#5c6572] tabular-nums">
                        ~{tripEstimate.etaMin} min
                      </span>
                      <span className="h-3.5 w-px bg-[#e2ddd1]" aria-hidden="true" />
                      <span className="font-semibold text-[#9e680a] tabular-nums">
                        Est. ₹{suggestedFare}
                      </span>
                    </div>
                  )}

                  <span
                    className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                      tripRoute ? 'bg-[#ebf2fe] text-[#1d4ed8]' : 'bg-[#faf8f3] text-[#7c8594]'
                    }`}
                  >
                    {tripRoute ? 'Road route' : 'Estimate'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleStartBidding}
                  className="mt-3 flex h-[46px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-[#0f1c2d] text-[14.5px] font-semibold text-[#fcfaf4] shadow-[0_8px_18px_-8px_rgba(15,28,45,0.45)] transition-[transform,background-color] hover:bg-[#1b2c43] active:scale-[0.985]"
                >
                  Request Auto &amp; See Bids
                </button>
              </div>
            )}

            {/* C7: Quiet bottom status sheet when live bidding with NO bubble selected */}
            {rideStage === 'bidding' && !selectedBid && (
              <div
                className="anim-screen-in absolute inset-x-3 bottom-3 z-20 rounded-[20px] border border-[#e6e0d4] bg-white/98 p-4 shadow-[0_16px_36px_-14px_rgba(15,28,45,0.3)] backdrop-blur-md"
                style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="anim-status-dot h-2 w-2 shrink-0 rounded-full bg-[#e2a83d]" />
                      <p className="text-[14.5px] font-semibold text-[#0f1c2d]">
                        {bids.length === 0
                          ? 'Waiting for nearby auto drivers…'
                          : 'Tap a fare bubble on the map'}
                      </p>
                    </div>
                    <p className="mt-1 truncate text-[12px] text-[#66707d]">
                      {bids.length === 0
                        ? `Broadcasting ${fromPlace.name} → ${toPlace?.name ?? 'Destination'}`
                        : `${bids.length} live ${bids.length === 1 ? 'bid' : 'bids'} around your pickup · Fair est. ₹${suggestedFare}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleBackToRoutePreview}
                    className="shrink-0 cursor-pointer rounded-full border border-[#e6e0d4] bg-[#faf8f3] px-3 py-1.5 text-[12px] font-semibold text-[#0f1c2d] hover:bg-[#f2ece0]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* C8: Compact Quick Bid Preview Card when user taps a bid bubble */}
            {rideStage === 'bidding' && selectedBid && (
              <div
                className="anim-screen-in absolute inset-x-3 bottom-3 z-20 rounded-[20px] border border-[#e6e0d4] bg-white p-4 shadow-[0_18px_40px_-14px_rgba(15,28,45,0.34)]"
                style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
              >
                <div className="flex items-center gap-3">
                  <DriverAvatar driver={selectedBid} size="sm" />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-[15px] font-semibold text-[#0f1c2d]">
                        {selectedBid.name}
                      </p>
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#fdf3dc] px-1.5 py-0.5 text-[11px] font-semibold text-[#9e680a] tabular-nums">
                        <Star className="h-2.5 w-2.5 fill-[#e2a83d] text-[#e2a83d]" aria-hidden="true" />
                        {selectedBid.rating.toFixed(1)}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-[11.5px] font-medium tracking-[0.02em] text-[#5c6572] tabular-nums">
                      {selectedBid.vehicleNumber}
                    </p>
                    <p className="mt-0.5 text-[12px] font-medium text-[#2563eb] tabular-nums">
                      Pickup in {selectedBid.etaMin} min
                    </p>
                  </div>

                  <div className="flex flex-col items-end">
                    <p className="text-[22px] font-bold leading-none tracking-[-0.02em] text-[#0f1c2d] tabular-nums">
                      ₹{selectedBid.fare}
                    </p>
                    <button
                      type="button"
                      onClick={() => setSelectedBidId(null)}
                      aria-label="Close preview"
                      className="mt-2 inline-flex cursor-pointer items-center gap-0.5 text-[11px] font-medium text-[#7c8594] hover:text-[#0f1c2d]"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                      Close
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSelectDriverForReview}
                  className="mt-3.5 flex h-[46px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-[#0f1c2d] text-[14.5px] font-semibold text-[#fcfaf4] shadow-[0_8px_18px_-8px_rgba(15,28,45,0.45)] transition-[transform,background-color] hover:bg-[#1b2c43] active:scale-[0.985]"
                >
                  Select
                </button>
              </div>
            )}
          </div>

          {/* C9: Bottom Card (~35% height) — Review & Confirm Driver (NO OTP) */}
          {rideStage === 'review' && reviewDriver && (
            <section
              aria-label="Review and confirm driver"
              className="anim-screen-in relative z-10 flex h-[35%] min-h-[258px] shrink-0 flex-col rounded-t-[26px] border-t border-[#e6e0d4] bg-white px-5 pb-4 pt-3 shadow-[0_-14px_36px_-18px_rgba(15,28,45,0.28)]"
              style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
            >
              {/* Overlapping circular driver photo slightly above top-left edge */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="-mt-9 shrink-0">
                    <DriverAvatar driver={reviewDriver} size="lg" overlap />
                  </div>
                  <div className="min-w-0 pt-0.5">
                    <div className="flex items-center gap-1.5">
                      <h3 className="truncate text-[17px] font-bold tracking-[-0.02em] text-[#0f1c2d]">
                        {reviewDriver.name}
                      </h3>
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#fdf3dc] px-1.5 py-0.5 text-[11px] font-semibold text-[#9e680a] tabular-nums">
                        <Star className="h-2.5 w-2.5 fill-[#e2a83d] text-[#e2a83d]" aria-hidden="true" />
                        {reviewDriver.rating.toFixed(1)}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-[12px] font-semibold tracking-[0.03em] text-[#4b5563] tabular-nums">
                      {reviewDriver.vehicleNumber}
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1 text-[12.5px] font-medium text-[#2563eb] tabular-nums">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      Arrives in {driverRoute?.etaMin ?? reviewDriver.etaMin} min
                    </p>
                  </div>
                </div>

                <div className="shrink-0 pt-0.5 text-right">
                  <p className="text-[26px] font-bold leading-none tracking-[-0.03em] text-[#0f1c2d] tabular-nums">
                    ₹{reviewDriver.fare}
                  </p>
                  <p className="mt-1 text-[11px] font-medium text-[#7c8594]">Quoted fare</p>
                </div>
              </div>

              {/* Compact route summary strip */}
              <div className="mt-3.5 flex items-center gap-2 rounded-[12px] border border-[#f0ebe1] bg-[#faf8f3] px-3 py-2 text-[12px] text-[#4b5563]">
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#e2a83d]" />
                <span className="truncate font-medium text-[#0f1c2d]">{fromPlace.name}</span>
                <span className="text-[#98a0ac]">→</span>
                <span className="truncate font-medium text-[#0f1c2d]">
                  {toPlace?.name ?? 'Destination'}
                </span>
              </div>

              {/* Actions: Double-tap protected Confirm Driver + quiet Back to Bids */}
              <div className="mt-auto flex flex-col gap-1.5 pt-3">
                <button
                  type="button"
                  onClick={handleConfirmDriver}
                  disabled={isConfirming}
                  className="flex h-[48px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-[#0f1c2d] text-[15px] font-semibold text-[#fcfaf4] shadow-[0_10px_22px_-10px_rgba(15,28,45,0.5)] transition-[transform,background-color,opacity] hover:bg-[#1b2c43] active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-75"
                >
                  {isConfirming ? 'Confirming…' : 'Confirm Driver'}
                </button>
                <button
                  type="button"
                  onClick={handleBackToBids}
                  disabled={isConfirming}
                  className="flex h-[34px] w-full cursor-pointer items-center justify-center rounded-[10px] text-[13px] font-medium text-[#5c6572] transition-colors hover:bg-[#faf8f3] hover:text-[#0f1c2d] disabled:opacity-50"
                >
                  Back to Bids
                </button>
              </div>
            </section>
          )}

          {/* C10: Bottom Card (~38% height) — Ride Confirmed & Driver Arriving (OTP shown here) */}
          {rideStage === 'confirmed' && confirmedRide && rideOtp && (
            <section
              aria-label="Ride confirmed and driver arriving"
              className="anim-screen-in relative z-10 flex h-[38%] min-h-[296px] shrink-0 flex-col rounded-t-[26px] border-t border-[#e6e0d4] bg-white px-5 pb-3.5 pt-3 shadow-[0_-14px_36px_-18px_rgba(15,28,45,0.28)]"
              style={{ paddingBottom: 'max(0.875rem, env(safe-area-inset-bottom))' }}
            >
              {/* Top Row: overlapping photo, name + rating, vehicle number, bold fare */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="-mt-8 shrink-0">
                    <DriverAvatar driver={confirmedRide} size="md" overlap />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="truncate text-[16px] font-bold tracking-[-0.02em] text-[#0f1c2d]">
                        {confirmedRide.name}
                      </h3>
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#fdf3dc] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#9e680a] tabular-nums">
                        <Star className="h-2.5 w-2.5 fill-[#e2a83d] text-[#e2a83d]" aria-hidden="true" />
                        {confirmedRide.rating.toFixed(1)}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-[12px] font-semibold tracking-[0.03em] text-[#4b5563] tabular-nums">
                      {confirmedRide.vehicleNumber}
                    </p>
                  </div>
                </div>
                <p className="shrink-0 text-[22px] font-bold leading-none tracking-[-0.02em] text-[#0f1c2d] tabular-nums">
                  ₹{confirmedRide.fare}
                </p>
              </div>

              {/* Prominent High-Contrast 4-Digit OTP Block */}
              <div className="mt-3 rounded-[16px] border-[1.5px] border-[#e2a83d] bg-[#fdf3dc] px-4 py-2.5 text-center">
                <div className="flex items-center justify-center gap-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#9e680a]">
                    Ride OTP
                  </span>
                  <span
                    data-testid="ride-otp"
                    className="font-mono text-[26px] font-bold leading-none tracking-[0.14em] text-[#0f1c2d] tabular-nums"
                  >
                    {formatOtpSpaced(rideOtp)}
                  </span>
                </div>
                <p className="mt-1.5 text-[10.5px] font-medium leading-[1.35] text-[#6d4b0f]">
                  Share this OTP with your driver to start the ride · Also sent via App / WhatsApp / SMS
                </p>
              </div>

              {/* Quick Actions Row */}
              <div className="mt-3 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={handleCallDriver}
                  className="flex h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-[12px] border border-[#e6e0d4] bg-[#faf8f3] text-[12.5px] font-semibold text-[#0f1c2d] transition-colors hover:bg-[#f2ece0] active:scale-[0.97]"
                >
                  <Phone className="h-3.5 w-3.5 text-[#0f1c2d]" aria-hidden="true" />
                  <span>Call Driver</span>
                </button>
                <button
                  type="button"
                  onClick={handleShareTrip}
                  className="flex h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-[12px] border border-[#e6e0d4] bg-[#faf8f3] text-[12.5px] font-semibold text-[#0f1c2d] transition-colors hover:bg-[#f2ece0] active:scale-[0.97]"
                >
                  <Share2 className="h-3.5 w-3.5 text-[#0f1c2d]" aria-hidden="true" />
                  <span>Share Trip</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCancelModal(true)}
                  className="flex h-[42px] cursor-pointer items-center justify-center gap-1 rounded-[12px] border border-[#f5d0ce] bg-[#fff8f7] text-[12.5px] font-semibold text-[#b42318] transition-colors hover:bg-[#feeceb] active:scale-[0.97]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
              </div>

              {/* Dev/Review progression trigger to advance cleanly to Trip In Progress (C11) */}
              <button
                type="button"
                onClick={() => {
                  setOtpEntry('');
                  setOtpError('');
                  setShowOtpStartModal(true);
                }}
                className="mt-auto flex h-[34px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border border-dashed border-[#dfd8ca] bg-[#fcfaf4] text-[11.5px] font-semibold text-[#5c6572] transition-colors hover:border-[#e2a83d] hover:text-[#0f1c2d]"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-[#9e680a]" aria-hidden="true" />
                <span>Mark Picked Up (Enter OTP)</span>
              </button>
            </section>
          )}

          {/* C11: Trip In Progress minimal continuation stub */}
          {rideStage === 'in_progress' && confirmedRide && (
            <section
              aria-label="Trip in progress"
              className="anim-screen-in relative z-10 flex h-[32%] min-h-[224px] shrink-0 flex-col rounded-t-[26px] border-t border-[#e6e0d4] bg-white px-5 pb-5 pt-4 shadow-[0_-14px_36px_-18px_rgba(15,28,45,0.28)]"
              style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <DriverAvatar driver={confirmedRide} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-bold text-[#0f1c2d]">
                      Heading to {toPlace?.name ?? 'destination'}
                    </p>
                    <p className="mt-0.5 text-[12px] text-[#5c6572]">
                      {confirmedRide.name} ·{' '}
                      <span className="font-mono tabular-nums">{confirmedRide.vehicleNumber}</span>
                    </p>
                  </div>
                </div>
                <p className="shrink-0 text-[20px] font-bold text-[#0f1c2d] tabular-nums">
                  ₹{confirmedRide.fare}
                </p>
              </div>

              <div className="mt-3 flex items-center justify-between rounded-[12px] border border-[#f0ebe1] bg-[#faf8f3] px-3.5 py-2.5 text-[12.5px]">
                <span className="font-medium text-[#5c6572]">Estimated drop</span>
                <span className="font-semibold text-[#0f1c2d] tabular-nums">
                  {tripEstimate ? `~${tripEstimate.etaMin} min · ${tripEstimate.distanceKm} km` : 'En route'}
                </span>
              </div>

              <button
                type="button"
                onClick={handleFinishDemoRide}
                className="mt-auto flex h-[46px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-[#0f1c2d] text-[14.5px] font-semibold text-[#fcfaf4] transition-transform hover:bg-[#1b2c43] active:scale-[0.985]"
              >
                Finish Demo Ride
              </button>
            </section>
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

      {/* MENU tab (clean account overview, English only) */}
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
              { label: 'Language', detail: 'English' },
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

      {/* 3-Tab Bottom Navigation (shown on C5/C6, hidden during active ride flow C7–C11) */}
      {(showBottomNav || activeTab !== 'home') && (
        <nav
          aria-label="Primary navigation"
          className="relative z-20 grid shrink-0 grid-cols-3 border-t border-[#e9e3d7] bg-white/98 px-2 pt-2 backdrop-blur-md"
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

      {/* Cancel Ride Confirmation Modal (with Reason Recording per PRD) */}
      {showCancelModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-modal-title"
          className="absolute inset-0 z-50 flex items-end justify-center bg-[#0f1c2d]/45 p-3 backdrop-blur-[2px]"
        >
          <div className="anim-screen-in w-full rounded-[24px] border border-[#e6e0d4] bg-white p-5 shadow-[0_24px_48px_-16px_rgba(15,28,45,0.4)]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 id="cancel-modal-title" className="text-[17px] font-bold text-[#0f1c2d]">
                  Cancel this ride?
                </h3>
                <p className="mt-1 text-[12.5px] text-[#5c6572]">
                  Select a reason so we can improve your FareBolo experience.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                aria-label="Close cancel dialog"
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#8a919c] hover:bg-[#faf8f3]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              {CANCEL_REASONS.map((reason) => {
                const selected = cancelReason === reason;
                return (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => setCancelReason(reason)}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-[12px] border px-3.5 py-2.5 text-left text-[13px] font-medium transition-colors ${
                      selected
                        ? 'border-[#e2a83d] bg-[#fdf3dc] text-[#0f1c2d]'
                        : 'border-[#ece6da] bg-[#faf8f3] text-[#4b5563] hover:bg-[#f4efe4]'
                    }`}
                  >
                    <span>{reason}</span>
                    <span
                      className={`h-4 w-4 rounded-full border-2 ${
                        selected ? 'border-[#0f1c2d] bg-[#e2a83d]' : 'border-[#cbd0d8]'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="flex h-[44px] cursor-pointer items-center justify-center rounded-[12px] border border-[#e6e0d4] bg-white text-[13.5px] font-semibold text-[#0f1c2d] hover:bg-[#faf8f3]"
              >
                Keep Ride
              </button>
              <button
                type="button"
                onClick={handleConfirmCancelRide}
                className="flex h-[44px] cursor-pointer items-center justify-center rounded-[12px] bg-[#b42318] text-[13.5px] font-semibold text-white hover:bg-[#991b1b]"
              >
                Cancel Ride
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SOS / Emergency Modal */}
      {showSosModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sos-modal-title"
          className="absolute inset-0 z-50 flex items-center justify-center bg-[#0f1c2d]/50 p-5 backdrop-blur-[2px]"
        >
          <div className="anim-screen-in w-full max-w-[320px] rounded-[24px] border border-[#f5d0ce] bg-white p-5 text-center shadow-[0_24px_48px_-16px_rgba(15,28,45,0.45)]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#fee4e2] text-[#b42318]">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3 id="sos-modal-title" className="mt-3 text-[17px] font-bold text-[#0f1c2d]">
              Safety &amp; SOS
            </h3>
            <p className="mt-1 text-[12.5px] leading-[1.45] text-[#5c6572]">
              Need immediate help? Contact emergency services or share your live ride location.
            </p>
            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setShowSosModal(false);
                  showToast('Emergency helpline 112 ready (simulated)');
                }}
                className="flex h-[44px] w-full cursor-pointer items-center justify-center rounded-[12px] bg-[#b42318] text-[13.5px] font-semibold text-white hover:bg-[#991b1b]"
              >
                Call Emergency (112)
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSosModal(false);
                  handleShareTrip();
                }}
                className="flex h-[42px] w-full cursor-pointer items-center justify-center rounded-[12px] border border-[#e6e0d4] bg-[#faf8f3] text-[13px] font-semibold text-[#0f1c2d]"
              >
                Share Live Location
              </button>
              <button
                type="button"
                onClick={() => setShowSosModal(false)}
                className="flex h-[36px] w-full cursor-pointer items-center justify-center text-[12.5px] font-medium text-[#5c6572]"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Simulated "Mark Picked Up (Enter OTP)" Modal -> advances to C11 */}
      {showOtpStartModal && rideOtp && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="otp-start-title"
          className="absolute inset-0 z-50 flex items-center justify-center bg-[#0f1c2d]/50 p-5 backdrop-blur-[2px]"
        >
          <div className="anim-screen-in w-full max-w-[320px] rounded-[24px] border border-[#e6e0d4] bg-white p-5 shadow-[0_24px_48px_-16px_rgba(15,28,45,0.45)]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 id="otp-start-title" className="text-[16px] font-bold text-[#0f1c2d]">
                  Mark Picked Up
                </h3>
                <p className="mt-1 text-[12px] text-[#5c6572]">
                  Simulate the driver entering your 4-digit OTP to start Trip In Progress (C11).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOtpStartModal(false)}
                aria-label="Close OTP modal"
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#8a919c] hover:bg-[#faf8f3]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4">
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={otpEntry}
                onChange={(e) => {
                  setOtpEntry(e.target.value.replace(/\D/g, '').slice(0, 4));
                  setOtpError('');
                }}
                placeholder="Enter 4-digit OTP"
                className="h-[48px] w-full rounded-[12px] border border-[#e6e0d4] bg-[#faf8f3] px-4 text-center font-mono text-[22px] font-bold tracking-[0.25em] text-[#0f1c2d] tabular-nums focus:border-[#e2a83d] focus:bg-white focus:outline-none"
              />
              {otpError && <p className="mt-1.5 text-[11.5px] font-medium text-[#b42318]">{otpError}</p>}
              <button
                type="button"
                onClick={() => {
                  setOtpEntry(rideOtp);
                  setOtpError('');
                }}
                className="mt-2 w-full cursor-pointer text-center text-[11.5px] font-semibold text-[#9e680a] hover:underline"
              >
                Auto-fill ride OTP ({formatOtpSpaced(rideOtp)})
              </button>
            </div>

            <button
              type="button"
              onClick={handleVerifyPickupOtp}
              className="mt-4 flex h-[44px] w-full cursor-pointer items-center justify-center rounded-[12px] bg-[#0f1c2d] text-[14px] font-semibold text-[#fcfaf4] hover:bg-[#1b2c43]"
            >
              Start Trip
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
