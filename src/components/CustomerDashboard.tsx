/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Compass,
  Flag,
  Home as HomeIcon,
  LogOut,
  MapPin,
  Menu as MenuIcon,
  Navigation,
  Phone,
  QrCode,
  ReceiptText,
  RotateCcw,
  Share2,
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

type RidePhase = 'idle' | 'bidding' | 'review' | 'arriving' | 'in_progress' | 'completed';
type PaymentMethod = 'cash' | 'upi';

interface CompletedTrip {
  id: string;
  dateLabel: string;
  fromName: string;
  toName: string;
  distanceKm: string;
  durationMin: number;
  driverName: string;
  vehicleNumber: string;
  farePaise: number;
  paymentMethod: PaymentMethod;
  rating: number | null;
  tags: string[];
  issueReported?: boolean;
}

const FEEDBACK_TAGS = ['Safe ride', 'On time', 'Polite driver', 'Clean auto'] as const;
const CANCEL_REASONS = [
  'Driver is taking too long',
  'Change of plans',
  'Entered wrong pickup',
  'Booked another auto',
] as const;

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
  size?: 'md' | 'sm' | 'lg';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const dim =
    size === 'sm'
      ? 'h-11 w-11 text-[13px]'
      : size === 'lg'
        ? 'h-[68px] w-[68px] text-[20px]'
        : 'h-12 w-12 text-[14px]';

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        onError={() => setImgFailed(true)}
        className={`${dim} shrink-0 rounded-full border-2 border-[#e2a83d]/80 object-cover ring-[3px] ring-[#0f1c2d]/8`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${dim} flex shrink-0 items-center justify-center rounded-full border-[2.5px] border-[#e2a83d] bg-gradient-to-br from-[#fff9eb] to-[#fbecc2] font-bold tracking-[-0.02em] text-[#0f1c2d] shadow-[inset_0_1px_2px_rgba(255,255,255,0.8)] ring-[3px] ring-[#0f1c2d]/6`}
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

  // Live bidding + ride lifecycle state (C7 -> C8 -> C9 -> C10/C11 -> C12)
  const [ridePhase, setRidePhase] = useState<RidePhase>('idle');
  const [biddingSession, setBiddingSession] = useState(0);
  const [bids, setBids] = useState<DriverBid[]>([]);
  const [selectedBidId, setSelectedBidId] = useState<string | null>(null);
  const [reviewBid, setReviewBid] = useState<DriverBid | null>(null);
  const [confirmedBid, setConfirmedBid] = useState<DriverBid | null>(null);
  const [rideOtp, setRideOtp] = useState<string | null>(null);
  const [autoRouteCoords, setAutoRouteCoords] = useState<Array<[number, number]>>([]);
  const [autoStepIndex, setAutoStepIndex] = useState(0);
  const [isCardCollapsed, setIsCardCollapsed] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [cancelReason, setCancelReason] = useState<string>(CANCEL_REASONS[0]);
  const [showSosConfirm, setShowSosConfirm] = useState(false);
  const [hasSearchWindowEnded, setHasSearchWindowEnded] = useState(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);

  // Completed / Pay & Review state (C12 -> C13)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [showReceipt, setShowReceipt] = useState(false);
  const [reviewRating, setReviewRating] = useState<number>(0);
  const [reviewTags, setReviewTags] = useState<string[]>([]);
  const [reviewNote, setReviewNote] = useState('');
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [issueText, setIssueText] = useState('');
  const [issueSubmitted, setIssueSubmitted] = useState(false);
  const [completedTrips, setCompletedTrips] = useState<CompletedTrip[]>([]);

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
      if (ridePhaseRef.current !== 'idle') {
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

  // Sync pickup pin, drop pin, and road route polyline cleanly with state (idle / bidding / completed)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || activeTab !== 'home') return;

    // During review, arriving, and in_progress a dedicated blue-track effect manages the route line
    if (ridePhase === 'review' || ridePhase === 'arriving' || ridePhase === 'in_progress') {
      return;
    }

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

      if (routeGlowRef.current) {
        routeGlowRef.current.setLatLngs(latlngs);
        routeGlowRef.current.setStyle({ color: ridePhase === 'completed' ? '#1f9d55' : '#0f1c2d', opacity: 0.16 });
      } else {
        routeGlowRef.current = L.polyline(latlngs, {
          color: ridePhase === 'completed' ? '#1f9d55' : '#0f1c2d',
          weight: 8,
          opacity: 0.16,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(map);
      }

      if (routeLineRef.current) {
        routeLineRef.current.setLatLngs(latlngs);
        routeLineRef.current.setStyle({
          color: ridePhase === 'completed' ? '#1f9d55' : '#0f1c2d',
          weight: 3.5,
          dashArray: isRealRoad ? '' : '7 7',
        });
      } else {
        routeLineRef.current = L.polyline(latlngs, {
          color: ridePhase === 'completed' ? '#1f9d55' : '#0f1c2d',
          weight: 3.5,
          opacity: 0.94,
          dashArray: isRealRoad ? '' : '7 7',
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(map);
      }

      if (ridePhase === 'completed') {
        map.flyTo([toPlace.lat, toPlace.lng], 16, { duration: 0.45 });
      } else {
        map.fitBounds(L.latLngBounds(latlngs), {
          paddingTopLeft: [40, ridePhase === 'idle' ? 148 : 112],
          paddingBottomRight: [40, ridePhase === 'idle' ? 210 : 148],
          maxZoom: 17,
          animate: true,
        });
      }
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
  }, [fromPlace, toPlace, realRoute, activeTab, ridePhase]);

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

  // Fetch road-following blue route from selected auto -> pickup (for C9 review & C10 arriving)
  const activeDriver = ridePhase === 'review' ? reviewBid : confirmedBid;

  useEffect(() => {
    if ((ridePhase !== 'review' && ridePhase !== 'arriving') || !activeDriver) {
      return;
    }

    const controller = new AbortController();
    const fallbackCoords: Array<[number, number]> = Array.from({ length: 16 }, (_, idx) => {
      const t = idx / 15;
      return [
        activeDriver.lat + (fromPlace.lat - activeDriver.lat) * t,
        activeDriver.lng + (fromPlace.lng - activeDriver.lng) * t,
      ];
    });
    setAutoRouteCoords(fallbackCoords);
    setAutoStepIndex(0);

    const url = `https://router.project-osrm.org/route/v1/driving/${activeDriver.lng},${activeDriver.lat};${fromPlace.lng},${fromPlace.lat}?overview=full&geometries=geojson`;

    fetch(url, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('OSRM auto route failed'))))
      .then((data) => {
        const route = data?.routes?.[0];
        if (!route?.geometry?.coordinates?.length) return;
        const coords: Array<[number, number]> = route.geometry.coordinates.map(
          ([lng, lat]: [number, number]) => [lat, lng],
        );
        setAutoRouteCoords(coords);
        setAutoStepIndex(0);
      })
      .catch(() => {
        // Keep interpolated fallbackCoords cleanly
      });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ridePhase, activeDriver?.id, fromPlace.lat, fromPlace.lng]);

  // Set up trip route coords when transitioning to IN_PROGRESS (C11)
  const activeTripRoute = useMemo<Array<[number, number]>>(() => {
    if (ridePhase === 'in_progress') {
      if (realRoute?.coords?.length) return realRoute.coords;
      if (toPlace) {
        return Array.from({ length: 20 }, (_, idx) => {
          const t = idx / 19;
          return [
            fromPlace.lat + (toPlace.lat - fromPlace.lat) * t,
            fromPlace.lng + (toPlace.lng - fromPlace.lng) * t,
          ];
        });
      }
      return [];
    }
    return autoRouteCoords;
  }, [ridePhase, realRoute, toPlace, fromPlace, autoRouteCoords]);

  // Continuously animate the auto marker step-by-step along the active blue route in arriving / in_progress
  useEffect(() => {
    if (ridePhase !== 'arriving' && ridePhase !== 'in_progress') return;
    if (activeTripRoute.length < 2) return;

    const total = activeTripRoute.length;
    const stepMs = ridePhase === 'arriving' ? 650 : 750;
    const timer = window.setInterval(() => {
      setAutoStepIndex((prev) => {
        if (prev >= total - 1) return total - 1;
        return prev + 1;
      });
    }, stepMs);

    return () => window.clearInterval(timer);
  }, [ridePhase, activeTripRoute.length]);

  // Render the blue track (#2563EB) + auto marker for C9 (review), C10 (arriving), and C11 (in_progress)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || activeTab !== 'home') return;

    if (ridePhase !== 'review' && ridePhase !== 'arriving' && ridePhase !== 'in_progress') {
      clearConfirmedMarker();
      return;
    }

    const driver = ridePhase === 'review' ? reviewBid : confirmedBid;
    if (!driver) return;

    const coords = activeTripRoute.length >= 2
      ? activeTripRoute
      : [
          [driver.lat, driver.lng] as [number, number],
          [fromPlace.lat, fromPlace.lng] as [number, number],
        ];

    const clampedIdx =
      ridePhase === 'review' ? 0 : Math.min(autoStepIndex, coords.length - 1);
    const remaining = coords.slice(clampedIdx);
    const autoPos = remaining[0] ?? [driver.lat, driver.lng];

    // Keep pickup marker in review/arriving, drop marker in in_progress
    if (ridePhase === 'review' || ridePhase === 'arriving') {
      if (dropMarkerRef.current) {
        dropMarkerRef.current.remove();
        dropMarkerRef.current = null;
      }
      if (pickupMarkerRef.current) {
        pickupMarkerRef.current.setLatLng([fromPlace.lat, fromPlace.lng]);
      } else {
        pickupMarkerRef.current = L.marker([fromPlace.lat, fromPlace.lng], {
          icon: createPickupIcon(),
        }).addTo(map);
      }
    } else if (toPlace) {
      if (pickupMarkerRef.current) {
        pickupMarkerRef.current.remove();
        pickupMarkerRef.current = null;
      }
      if (dropMarkerRef.current) {
        dropMarkerRef.current.setLatLng([toPlace.lat, toPlace.lng]);
      } else {
        dropMarkerRef.current = L.marker([toPlace.lat, toPlace.lng], {
          icon: createDropIcon(),
        }).addTo(map);
      }
    }

    // Blue route track (#2563EB) with soft glow
    const lineLatLngs: L.LatLngExpression[] =
      remaining.length >= 2 ? remaining : [autoPos, coords[coords.length - 1]];

    if (routeGlowRef.current) {
      routeGlowRef.current.setLatLngs(lineLatLngs);
      routeGlowRef.current.setStyle({ color: '#2563eb', weight: 9, opacity: 0.22 });
    } else {
      routeGlowRef.current = L.polyline(lineLatLngs, {
        color: '#2563eb',
        weight: 9,
        opacity: 0.22,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(map);
    }

    if (routeLineRef.current) {
      routeLineRef.current.setLatLngs(lineLatLngs);
      routeLineRef.current.setStyle({ color: '#2563eb', weight: 4.5, dashArray: '' });
    } else {
      routeLineRef.current = L.polyline(lineLatLngs, {
        color: '#2563eb',
        weight: 4.5,
        opacity: 0.96,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(map);
    }

    if (confirmedMarkerRef.current) {
      confirmedMarkerRef.current.setLatLng(autoPos);
    } else {
      confirmedMarkerRef.current = L.marker(autoPos, {
        icon: createConfirmedAutoIcon(),
        zIndexOffset: 900,
      }).addTo(map);
    }

    // Fit bounds cleanly when entering each phase or when route first loads (avoid fighting user pan/zoom)
    if (clampedIdx === 0) {
      map.fitBounds(L.latLngBounds(coords), {
        paddingTopLeft: [52, 108],
        paddingBottomRight: [52, isCardCollapsed ? 104 : ridePhase === 'arriving' ? 286 : 230],
        maxZoom: 17,
        animate: true,
      });
    }
  }, [
    ridePhase,
    reviewBid,
    confirmedBid,
    activeTripRoute,
    autoStepIndex,
    fromPlace,
    toPlace,
    activeTab,
    isCardCollapsed,
    clearConfirmedMarker,
  ]);

  const remainingEtaMin = useMemo(() => {
    const baseDriver = ridePhase === 'review' ? reviewBid : confirmedBid;
    const baseEta =
      ridePhase === 'in_progress'
        ? tripEstimate?.etaMin ?? 6
        : baseDriver?.etaMin ?? 3;
    if (ridePhase === 'review' || activeTripRoute.length < 2) return baseEta;
    const fractionLeft = Math.max(
      0,
      1 - autoStepIndex / Math.max(1, activeTripRoute.length - 1),
    );
    return fractionLeft <= 0.04 ? 0 : Math.max(1, Math.ceil(baseEta * fractionLeft));
  }, [ridePhase, reviewBid, confirmedBid, tripEstimate?.etaMin, activeTripRoute.length, autoStepIndex]);

  const handleFindAutos = () => {
    if (!toPlace) return;
    confirmLockRef.current = false;
    setIsConfirming(false);
    setReviewBid(null);
    setConfirmedBid(null);
    setRideOtp(null);
    setIsCardCollapsed(false);
    setShowCancelConfirm(false);
    setShowSosConfirm(false);
    setActiveField(null);
    setRidePhase('bidding');
    setBiddingSession((prev) => prev + 1);
  };

  const handleRetryBidding = () => {
    confirmLockRef.current = false;
    setIsConfirming(false);
    setBiddingSession((prev) => prev + 1);
  };

  // C8 -> C9: Select bid to review blue track & driver details (NO OTP yet)
  const handleSelectForReview = () => {
    if (!selectedBid) return;
    setReviewBid(selectedBid);
    setAutoStepIndex(0);
    setIsCardCollapsed(false);
    setRidePhase('review');
  };

  // C9 -> C7: Return to all active bids cleanly
  const handleBackToBids = () => {
    clearConfirmedMarker();
    setReviewBid(null);
    setRidePhase('bidding');
  };

  const handleExitToRoutePreview = () => {
    clearBidTimers();
    clearBidMarkers();
    clearConfirmedMarker();
    confirmLockRef.current = false;
    setIsConfirming(false);
    setShowCancelConfirm(false);
    setShowSosConfirm(false);
    setSelectedBidId(null);
    setReviewBid(null);
    setConfirmedBid(null);
    setRideOtp(null);
    setIsCardCollapsed(false);
    setAutoStepIndex(0);
    setAutoRouteCoords([]);
    setBids([]);
    setHasSearchWindowEnded(false);
    setRidePhase('idle');
  };

  const handleResetAfterRide = () => {
    handleExitToRoutePreview();
    setToPlace(null);
    setToQuery('');
    setPickupNote('');
    setPaymentMethod('cash');
    setShowReceipt(false);
    setReviewRating(0);
    setReviewTags([]);
    setReviewNote('');
    setShowIssueModal(false);
    setIssueText('');
    setIssueSubmitted(false);
  };

  // C9 -> C10: Atomic booking lock & generate 4-digit OTP strictly upon confirmation
  const handleConfirmDriver = () => {
    if (!reviewBid || confirmLockRef.current || ridePhaseRef.current !== 'review') return;
    confirmLockRef.current = true;
    setIsConfirming(true);

    const chosen: DriverBid = { ...reviewBid, status: 'selected' };
    const generatedOtp = String(Math.floor(1000 + Math.random() * 9000));
    clearBidTimers();
    clearBidMarkers();
    setBids([chosen]);
    setConfirmedBid(chosen);
    setReviewBid(null);
    setSelectedBidId(null);
    setRideOtp(generatedOtp);
    setAutoStepIndex(0);
    setIsCardCollapsed(false);
    setShowCancelConfirm(false);
    setRidePhase('arriving');
    setIsConfirming(false);
    showToast('Driver confirmed · OTP sent via App / WhatsApp / SMS');
    onConfirmDriver?.(chosen, pickupNote.trim());
  };

  // C10 -> C11: Driver verifies OTP & trip begins
  const handleStartRide = () => {
    setAutoStepIndex(0);
    setIsCardCollapsed(false);
    setRidePhase('in_progress');
    showToast('OTP verified · Heading to destination');
  };

  // C11 -> C12: Trip ends at destination
  const handleCompleteRide = () => {
    setShowSosConfirm(false);
    setIsCardCollapsed(false);
    setPaymentMethod('cash');
    setShowReceipt(false);
    setReviewRating(0);
    setReviewTags([]);
    setReviewNote('');
    setIssueSubmitted(false);
    setRidePhase('completed');
  };

  // C12 -> C13 / Home: Save trip to history & reset map
  const handleFinishReview = (skipRating = false) => {
    if (confirmedBid && toPlace) {
      const now = new Date();
      const timeText = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const newTrip: CompletedTrip = {
        id: `trip-${Date.now()}`,
        dateLabel: `Today · ${timeText}`,
        fromName: fromPlace.name,
        toName: toPlace.name,
        distanceKm: tripEstimate?.distanceKm ?? '1.5',
        durationMin: tripEstimate?.etaMin ?? 6,
        driverName: confirmedBid.driverName,
        vehicleNumber: confirmedBid.vehicleNumber,
        farePaise: confirmedBid.farePaise,
        paymentMethod,
        rating: skipRating || reviewRating === 0 ? null : reviewRating,
        tags: skipRating ? [] : reviewTags,
        issueReported: issueSubmitted,
      };
      setCompletedTrips((prev) => [newTrip, ...prev]);
    }
    showToast('Ride saved to Trips');
    handleResetAfterRide();
  };

  const toggleFeedbackTag = (tag: string) => {
    setReviewTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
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
          ) : ridePhase === 'completed' ? null : (
            <div
              className="absolute inset-x-0 top-0 z-[500] px-3.5"
              style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}
            >
              <div className="anim-screen-in flex items-center gap-2.5 rounded-[18px] border border-[#e6e0d4] bg-white/96 px-2.5 py-2.5 shadow-[0_12px_30px_-12px_rgba(15,28,45,0.26)] backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => {
                    if (ridePhase === 'review') {
                      handleBackToBids();
                    } else if (ridePhase === 'in_progress') {
                      setIsCardCollapsed((prev) => !prev);
                    } else {
                      setShowCancelConfirm(true);
                    }
                  }}
                  aria-label={
                    ridePhase === 'review'
                      ? 'Back to bids'
                      : ridePhase === 'in_progress'
                        ? isCardCollapsed
                          ? 'Show trip details'
                          : 'Hide trip details'
                        : 'Cancel ride request'
                  }
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#faf8f3] text-[#0f1c2d] transition-colors hover:bg-[#f2ece0] active:scale-[0.95]"
                >
                  <ArrowLeft className="h-[18px] w-[18px]" aria-hidden="true" />
                </button>

                <div className="min-w-0 flex-1 pr-1">
                  <p className="truncate text-[13px] font-semibold leading-tight text-[#0f1c2d]">
                    {ridePhase === 'review' || ridePhase === 'arriving'
                      ? 'Pickup · '
                      : ridePhase === 'in_progress'
                        ? 'Heading to · '
                        : ''}
                    {ridePhase === 'in_progress'
                      ? toPlace?.name ?? 'Destination'
                      : ridePhase === 'review' || ridePhase === 'arriving'
                        ? fromPlace.name
                        : `${fromPlace.name} → ${toPlace?.name ?? 'Destination'}`}
                  </p>
                  <div className="mt-1 flex items-center gap-2 text-[11.5px] leading-none">
                    <span className="inline-flex min-w-0 items-center gap-1.5 text-[#5c6572]">
                      <span
                        aria-hidden="true"
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          ridePhase === 'review' || ridePhase === 'arriving' || ridePhase === 'in_progress'
                            ? 'anim-bid-pulse bg-[#2563eb]'
                            : activeBids.length === 0 && hasSearchWindowEnded
                              ? 'bg-[#b42318]'
                              : 'anim-bid-pulse bg-[#e2a83d]'
                        }`}
                      />
                      <span className="truncate font-medium tabular-nums">
                        {ridePhase === 'review'
                          ? `Review driver · ${remainingEtaMin} min to pickup`
                          : ridePhase === 'arriving'
                            ? remainingEtaMin === 0
                              ? 'Driver has arrived at pickup'
                              : `Driver arriving in ${remainingEtaMin} min`
                            : ridePhase === 'in_progress'
                              ? remainingEtaMin === 0
                                ? 'Arriving at destination'
                                : `On the way · ${remainingEtaMin} min left`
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

                {/* Floating SOS / Emergency trigger during live tracking (C10 / C11) */}
                {(ridePhase === 'arriving' || ridePhase === 'in_progress') && (
                  <button
                    type="button"
                    onClick={() => setShowSosConfirm(true)}
                    aria-label="Emergency SOS"
                    className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#fecdca] bg-[#fef3f2] text-[#b42318] transition-colors hover:bg-[#fee4e2] active:scale-[0.95]"
                  >
                    <AlertTriangle className="h-[17px] w-[17px]" aria-hidden="true" />
                  </button>
                )}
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
          {!activeField && !showCancelConfirm && !showSosConfirm && ridePhase !== 'completed' && (
            <button
              type="button"
              onClick={handleRecenter}
              aria-label="Recenter on current location"
              className={`absolute right-4 z-[450] flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#e6e0d4] bg-white/95 text-[#0f1c2d] shadow-[0_8px_20px_-8px_rgba(15,28,45,0.24)] transition-[transform,bottom] duration-200 hover:bg-white active:scale-[0.94] ${
                ridePhase === 'idle'
                  ? toPlace
                    ? 'bottom-[232px]'
                    : 'bottom-7'
                  : ridePhase === 'review'
                    ? 'bottom-[232px]'
                    : ridePhase === 'arriving'
                      ? isCardCollapsed
                        ? 'bottom-[90px]'
                        : 'bottom-[318px]'
                      : ridePhase === 'in_progress'
                        ? isCardCollapsed
                          ? 'bottom-[90px]'
                          : 'bottom-[242px]'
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

          {/* Selected Bid Preview Card (C8) — sculpted dome arch matching handwritten sketch */}
          {ridePhase === 'bidding' && selectedBid && (
            <div
              className="anim-card-slide-up absolute inset-x-0 bottom-0 z-[495]"
              role="region"
              aria-label={`Selected driver ${selectedBid.driverName}`}
            >
              <div className="relative pt-[46px]">
                {/* Floating sculpted dome arch rising seamlessly out of the top-left of the card */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-4 top-0 z-10 h-[92px] w-[92px] rounded-full border border-[#e6e0d4] bg-white shadow-[0_-10px_28px_-12px_rgba(15,28,45,0.22)]"
                />
                {/* Soft amber arc highlight cradling the top of the dome */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-[22px] top-[6px] z-20 h-[80px] w-[80px] rounded-full border-t-2 border-[#e2a83d]/45"
                />

                {/* Main bottom card surface */}
                <div
                  className="relative z-10 rounded-t-[26px] border-t border-[#e6e0d4] bg-white/98 px-5 pt-3.5 shadow-[0_-14px_40px_-14px_rgba(15,28,45,0.26)] backdrop-blur-md"
                  style={{ paddingBottom: 'max(1.125rem, env(safe-area-inset-bottom))' }}
                >
                  {/* Seamless bridge mask blending dome base into the card top edge */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-[1px] left-[17px] h-[16px] w-[90px] bg-white"
                  />

                  {/* Circular avatar nestled proudly inside the arch */}
                  <div className="absolute -top-[34px] left-[28px] z-20 rounded-full bg-white p-0 shadow-[0_10px_22px_-8px_rgba(15,28,45,0.28)]">
                    <DriverAvatar
                      name={selectedBid.driverName}
                      avatarUrl={selectedBid.avatarUrl}
                      size="lg"
                    />
                  </div>

                  {/* Subtle close button floating on the top-right edge */}
                  <button
                    type="button"
                    onClick={() => setSelectedBidId(null)}
                    aria-label="Close driver preview"
                    className="absolute right-4 top-3.5 z-20 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[#faf8f3] text-[#66707d] transition-colors hover:bg-[#efe9dc] hover:text-[#0f1c2d]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>

                  {/* Top row beside the dome: Full driver name */}
                  <div className="flex min-h-[38px] items-center pl-[94px] pr-8">
                    <p className="text-[20px] font-bold leading-tight tracking-[-0.025em] text-[#0f1c2d]">
                      {selectedBid.driverName}
                    </p>
                  </div>

                  {/* Middle row matching sketch: Rating + Vehicle on left, Fare + ETA on right */}
                  <div className="mt-3.5 flex items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#fdf3dc] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#9e680a] tabular-nums">
                        <Star
                          className="h-3 w-3 fill-[#e2a83d] text-[#e2a83d]"
                          aria-hidden="true"
                        />
                        <span>{selectedBid.rating.toFixed(1)}</span>
                      </span>
                      <span className="rounded-md bg-[#f5f3ee] px-2 py-0.5 font-mono text-[11.5px] font-semibold tracking-[0.03em] text-[#3d4756] tabular-nums">
                        {selectedBid.vehicleNumber}
                      </span>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="text-[22px] font-bold leading-none tracking-[-0.03em] text-[#0f1c2d] tabular-nums">
                        {formatRupees(selectedBid.farePaise)}
                      </p>
                      <p className="mt-1 text-[11px] font-medium text-[#66707d] tabular-nums">
                        {selectedBid.etaMin} min away
                      </p>
                    </div>
                  </div>

                  {/* Centered sleek pill CTA matching sketch */}
                  <div className="mt-4 flex justify-center">
                    <button
                      type="button"
                      onClick={handleSelectForReview}
                      className="inline-flex h-[46px] w-[72%] max-w-[240px] cursor-pointer items-center justify-center gap-2 rounded-full bg-[#0f1c2d] px-6 text-[14.5px] font-semibold tracking-[-0.01em] text-[#fcfaf4] shadow-[0_10px_22px_-8px_rgba(15,28,45,0.48)] transition-[transform,background-color] duration-150 hover:bg-[#192b43] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e2a83d] active:scale-[0.98]"
                    >
                      <span>Select</span>
                      <ChevronRight
                        className="h-4 w-4 stroke-[2.4] text-[#e2a83d]"
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* C9 — Review & Confirm Driver (sculpted dome arch unified with C8) */}
          {ridePhase === 'review' && reviewBid && (
            <div
              className="anim-card-slide-up absolute inset-x-0 bottom-0 z-[495]"
              role="region"
              aria-label={`Review driver ${reviewBid.driverName}`}
            >
              <div className="relative pt-[46px]">
                {/* Sculpted dome arch rising seamlessly out of top-left of card */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-4 top-0 z-10 h-[92px] w-[92px] rounded-full border border-[#e6e0d4] bg-white shadow-[0_-10px_28px_-12px_rgba(15,28,45,0.22)]"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-[22px] top-[6px] z-20 h-[80px] w-[80px] rounded-full border-t-2 border-[#e2a83d]/45"
                />

                <div
                  className="relative z-10 rounded-t-[26px] border-t border-[#e6e0d4] bg-white/98 px-5 pt-3.5 shadow-[0_-14px_40px_-14px_rgba(15,28,45,0.26)] backdrop-blur-md"
                  style={{ paddingBottom: 'max(1.125rem, env(safe-area-inset-bottom))' }}
                >
                  {/* Seamless bridge mask blending dome base into card edge */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-[1px] left-[17px] h-[16px] w-[90px] bg-white"
                  />

                  {/* Circular avatar nestled inside the arch */}
                  <div className="absolute -top-[34px] left-[28px] z-20 rounded-full bg-white shadow-[0_10px_22px_-8px_rgba(15,28,45,0.28)]">
                    <DriverAvatar
                      name={reviewBid.driverName}
                      avatarUrl={reviewBid.avatarUrl}
                      size="lg"
                    />
                  </div>

                  {/* Full driver name beside the dome */}
                  <div className="flex min-h-[38px] items-center pl-[94px]">
                    <p className="text-[20px] font-bold leading-tight tracking-[-0.025em] text-[#0f1c2d]">
                      {reviewBid.driverName}
                    </p>
                  </div>

                  {/* Rating + Vehicle on left, Fare + Arrival ETA on right */}
                  <div className="mt-3.5 flex items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#fdf3dc] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#9e680a] tabular-nums">
                        <Star
                          className="h-3 w-3 fill-[#e2a83d] text-[#e2a83d]"
                          aria-hidden="true"
                        />
                        <span>{reviewBid.rating.toFixed(1)}</span>
                      </span>
                      <span className="rounded-md bg-[#f5f3ee] px-2 py-0.5 font-mono text-[11.5px] font-semibold tracking-[0.03em] text-[#3d4756] tabular-nums">
                        {reviewBid.vehicleNumber}
                      </span>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="text-[22px] font-bold leading-none tracking-[-0.03em] text-[#0f1c2d] tabular-nums">
                        {formatRupees(reviewBid.farePaise)}
                      </p>
                      <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#1d4ed8] tabular-nums">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#2563eb]" aria-hidden="true" />
                        <span>Arrives in {remainingEtaMin} min</span>
                      </p>
                    </div>
                  </div>

                  {/* Centered pill CTA + subtle back action */}
                  <div className="mt-4 flex flex-col items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isConfirming}
                      onClick={handleConfirmDriver}
                      className="inline-flex h-[46px] w-[78%] max-w-[260px] cursor-pointer items-center justify-center gap-2 rounded-full bg-[#0f1c2d] px-6 text-[14.5px] font-semibold tracking-[-0.01em] text-[#fcfaf4] shadow-[0_10px_22px_-8px_rgba(15,28,45,0.48)] transition-[transform,background-color,opacity] duration-150 hover:bg-[#192b43] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e2a83d] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      <span>{isConfirming ? 'Confirming…' : 'Confirm Driver'}</span>
                      {!isConfirming && (
                        <ChevronRight
                          className="h-4 w-4 stroke-[2.4] text-[#e2a83d]"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleBackToBids}
                      className="inline-flex h-[32px] cursor-pointer items-center justify-center rounded-full px-4 text-[12.5px] font-medium text-[#5c6572] transition-colors hover:bg-[#faf8f3] hover:text-[#0f1c2d]"
                    >
                      Back to Bids
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* C10 + C11 — Unified Continuous Live Tracking Card (collapsible ⌄ / ⌃ arrow) */}
          {(ridePhase === 'arriving' || ridePhase === 'in_progress') && confirmedBid && (
            <div
              className={`anim-card-slide-up absolute z-[495] ${
                isCardCollapsed ? 'inset-x-3' : 'inset-x-0 bottom-0'
              }`}
              style={
                isCardCollapsed
                  ? { bottom: 'max(0.875rem, env(safe-area-inset-bottom))' }
                  : undefined
              }
              role="region"
              aria-label={ridePhase === 'arriving' ? 'Driver arriving' : 'Trip in progress'}
            >
              {isCardCollapsed ? (
                /* Collapsed slim bottom bar for full-screen live map viewing */
                <div className="flex items-center gap-2.5 rounded-[22px] border border-[#e6e0d4] bg-white/98 px-3.5 py-2.5 shadow-[0_20px_44px_-14px_rgba(15,28,45,0.34)] backdrop-blur-md">
                  <DriverAvatar
                    name={confirmedBid.driverName}
                    avatarUrl={confirmedBid.avatarUrl}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-[12.5px] font-semibold text-[#0f1c2d] tabular-nums">
                      {confirmedBid.vehicleNumber}
                    </p>
                    <p className="mt-0.5 text-[11.5px] font-medium text-[#1d4ed8] tabular-nums">
                      {remainingEtaMin === 0
                        ? ridePhase === 'arriving'
                          ? 'At pickup'
                          : 'Arrived'
                        : `${remainingEtaMin} min`}
                    </p>
                  </div>

                  {ridePhase === 'arriving' && rideOtp && (
                    <span className="shrink-0 rounded-[9px] border border-[#e2a83d] bg-[#fdf3dc] px-2 py-1 font-mono text-[11.5px] font-bold tracking-[0.06em] text-[#0f1c2d] tabular-nums">
                      OTP {rideOtp}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsCardCollapsed(false)}
                    aria-label="Show driver details"
                    className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#faf8f3] text-[#0f1c2d] transition-colors hover:bg-[#efe9dc]"
                  >
                    <ChevronUp className="h-[18px] w-[18px]" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                /* Expanded live-tracking card — sculpted dome arch unified with C8 & C9 */
                <div className="relative pt-[46px]">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute left-4 top-0 z-10 h-[92px] w-[92px] rounded-full border border-[#e6e0d4] bg-white shadow-[0_-10px_28px_-12px_rgba(15,28,45,0.22)]"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute left-[22px] top-[6px] z-20 h-[80px] w-[80px] rounded-full border-t-2 border-[#e2a83d]/45"
                  />

                  <div
                    className="relative z-10 rounded-t-[26px] border-t border-[#e6e0d4] bg-white/98 px-5 pt-3.5 shadow-[0_-14px_40px_-14px_rgba(15,28,45,0.26)] backdrop-blur-md"
                    style={{ paddingBottom: 'max(1.125rem, env(safe-area-inset-bottom))' }}
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-[1px] left-[17px] h-[16px] w-[90px] bg-white"
                    />

                    <div className="absolute -top-[34px] left-[28px] z-20 rounded-full bg-white shadow-[0_10px_22px_-8px_rgba(15,28,45,0.28)]">
                      <DriverAvatar
                        name={confirmedBid.driverName}
                        avatarUrl={confirmedBid.avatarUrl}
                        size="lg"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsCardCollapsed(true)}
                      aria-label="Hide driver details"
                      className="absolute right-4 top-3.5 z-20 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[#faf8f3] text-[#0f1c2d] transition-colors hover:bg-[#efe9dc]"
                    >
                      <ChevronDown className="h-[18px] w-[18px]" aria-hidden="true" />
                    </button>

                    {/* Full driver name beside the dome */}
                    <div className="flex min-h-[38px] items-center pl-[94px] pr-10">
                      <p className="text-[20px] font-bold leading-tight tracking-[-0.025em] text-[#0f1c2d]">
                        {confirmedBid.driverName}
                      </p>
                    </div>

                    {/* Rating + Vehicle on left, Fare + Live ETA on right */}
                    <div className="mt-3 flex items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#fdf3dc] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#9e680a] tabular-nums">
                          <Star
                            className="h-3 w-3 fill-[#e2a83d] text-[#e2a83d]"
                            aria-hidden="true"
                          />
                          <span>{confirmedBid.rating.toFixed(1)}</span>
                        </span>
                        <span className="rounded-md bg-[#f5f3ee] px-2 py-0.5 font-mono text-[11.5px] font-semibold tracking-[0.03em] text-[#3d4756] tabular-nums">
                          {confirmedBid.vehicleNumber}
                        </span>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="text-[21px] font-bold leading-none tracking-[-0.03em] text-[#0f1c2d] tabular-nums">
                          {formatRupees(confirmedBid.farePaise)}
                        </p>
                        <p className="mt-1 text-[11px] font-medium text-[#1d4ed8] tabular-nums">
                          {remainingEtaMin === 0
                            ? ridePhase === 'arriving'
                              ? 'At pickup'
                              : 'Arriving'
                            : ridePhase === 'arriving'
                              ? `${remainingEtaMin} min away`
                              : `${remainingEtaMin} min left`}
                        </p>
                      </div>
                    </div>

                    {/* OTP Block — STRICTLY visible ONLY in Phase 1 (arriving) */}
                    {ridePhase === 'arriving' && rideOtp && (
                      <div className="mt-3 rounded-[14px] border border-[#e2a83d]/70 bg-[#fdf3dc] px-3.5 py-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[#9e680a]">
                            Ride-start OTP
                          </span>
                          <span className="font-mono text-[19px] font-bold tracking-[0.22em] text-[#0f1c2d] tabular-nums">
                            {rideOtp}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-[#7c5308]">
                          Share this OTP with your driver to start · Also sent via App / WhatsApp / SMS
                        </p>
                      </div>
                    )}

                    {/* Quick Actions Row */}
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => showToast(`Calling ${confirmedBid.driverName}…`)}
                        className="inline-flex h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-[11px] border border-[#e6e0d4] bg-[#faf8f3] text-[12px] font-medium text-[#0f1c2d] transition-colors hover:bg-[#f2ece0]"
                      >
                        <Phone className="h-3.5 w-3.5 text-[#5c6572]" aria-hidden="true" />
                        <span>Call</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => showToast('Live trip link copied to share')}
                        className="inline-flex h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-[11px] border border-[#e6e0d4] bg-[#faf8f3] text-[12px] font-medium text-[#0f1c2d] transition-colors hover:bg-[#f2ece0]"
                      >
                        <Share2 className="h-3.5 w-3.5 text-[#5c6572]" aria-hidden="true" />
                        <span>Share</span>
                      </button>
                      {ridePhase === 'arriving' ? (
                        <button
                          type="button"
                          onClick={() => setShowCancelConfirm(true)}
                          className="inline-flex h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-[11px] border border-[#e6e0d4] bg-[#faf8f3] text-[12px] font-medium text-[#b42318] transition-colors hover:bg-[#fef3f2]"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Cancel</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowSosConfirm(true)}
                          className="inline-flex h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-[11px] border border-[#fecdca] bg-[#fef3f2] text-[12px] font-semibold text-[#b42318] transition-colors hover:bg-[#fee4e2]"
                        >
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>SOS</span>
                        </button>
                      )}
                    </div>

                    {/* Centered sleek pill phase advance CTA */}
                    <div className="mt-3 flex justify-center">
                      <button
                        type="button"
                        onClick={ridePhase === 'arriving' ? handleStartRide : handleCompleteRide}
                        className="inline-flex h-[44px] w-[82%] max-w-[270px] cursor-pointer items-center justify-center gap-2 rounded-full bg-[#0f1c2d] px-6 text-[13.5px] font-semibold text-[#fcfaf4] shadow-[0_10px_22px_-8px_rgba(15,28,45,0.45)] transition-[transform,background-color] duration-150 hover:bg-[#192b43] active:scale-[0.98]"
                      >
                        <span>
                          {ridePhase === 'arriving' ? 'OTP Verified · Start Ride' : 'Complete Ride'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* C12 — Trip Completed: Reached Destination, Pay Directly & Review */}
          {ridePhase === 'completed' && confirmedBid && (
            <div
              className="anim-card-slide-up absolute inset-x-0 bottom-0 z-[510] flex max-h-[76%] flex-col rounded-t-[26px] border-t border-[#e6e0d4] bg-white shadow-[0_-18px_44px_-14px_rgba(15,28,45,0.28)]"
              role="region"
              aria-label="Trip completed payment and review"
            >
              <div className="flex justify-center pt-2.5" aria-hidden="true">
                <span className="h-1 w-10 rounded-full bg-[#ded7c8]" />
              </div>

              <div className="flex-1 overflow-y-auto px-5 pb-4 pt-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {/* Header */}
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#ebf6ef] text-[#1f9d55]">
                    <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-[18px] font-semibold leading-tight tracking-[-0.02em] text-[#0f1c2d]">
                      You&apos;ve reached your destination
                    </h2>
                    <p className="mt-1 truncate text-[12px] text-[#66707d]">
                      {fromPlace.name} → {toPlace?.name ?? 'Destination'} ·{' '}
                      {tripEstimate?.distanceKm ?? '1.5'} km · ~{tripEstimate?.etaMin ?? 6} min
                    </p>
                  </div>
                </div>

                {/* Fare & Direct Payment Block */}
                <div className="mt-4 rounded-[16px] border border-[#e6e0d4] bg-[#faf8f3] p-3.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <p className="text-[11.5px] font-semibold uppercase tracking-[0.03em] text-[#66707d]">
                        Pay driver directly
                      </p>
                      <p className="mt-0.5 text-[11.5px] text-[#7c8594]">
                        No booking fee · Cash or direct UPI
                      </p>
                    </div>
                    <p className="text-[28px] font-bold leading-none tracking-[-0.03em] text-[#0f1c2d] tabular-nums">
                      {formatRupees(confirmedBid.farePaise)}
                    </p>
                  </div>

                  {/* Cash | UPI segmented selector */}
                  <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-[12px] border border-[#e6e0d4] bg-white p-1">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('cash')}
                      className={`inline-flex h-[36px] cursor-pointer items-center justify-center gap-1.5 rounded-[9px] text-[13px] font-semibold transition-colors ${
                        paymentMethod === 'cash'
                          ? 'bg-[#0f1c2d] text-[#fcfaf4]'
                          : 'text-[#5c6572] hover:text-[#0f1c2d]'
                      }`}
                    >
                      <Banknote className="h-4 w-4" aria-hidden="true" />
                      <span>Cash</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('upi')}
                      className={`inline-flex h-[36px] cursor-pointer items-center justify-center gap-1.5 rounded-[9px] text-[13px] font-semibold transition-colors ${
                        paymentMethod === 'upi'
                          ? 'bg-[#0f1c2d] text-[#fcfaf4]'
                          : 'text-[#5c6572] hover:text-[#0f1c2d]'
                      }`}
                    >
                      <QrCode className="h-4 w-4" aria-hidden="true" />
                      <span>UPI</span>
                    </button>
                  </div>

                  {paymentMethod === 'upi' && (
                    <div className="mt-2.5 flex items-center justify-between gap-2 rounded-[10px] border border-[#e2a83d]/55 bg-[#fdf3dc] px-3 py-2 text-[12px] text-[#7c5308]">
                      <span className="font-medium">Pay via driver&apos;s UPI QR or app</span>
                      <button
                        type="button"
                        onClick={() => showToast('Opening driver UPI details…')}
                        className="shrink-0 cursor-pointer font-semibold text-[#0f1c2d] underline underline-offset-2"
                      >
                        Show QR
                      </button>
                    </div>
                  )}

                  {/* Expandable Receipt */}
                  <button
                    type="button"
                    onClick={() => setShowReceipt((prev) => !prev)}
                    className="mt-2.5 flex w-full cursor-pointer items-center justify-between pt-2 text-[12px] font-semibold text-[#5c6572] hover:text-[#0f1c2d]"
                  >
                    <span>{showReceipt ? 'Hide receipt' : 'View receipt'}</span>
                    {showReceipt ? (
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                  {showReceipt && (
                    <div className="mt-2 space-y-1.5 border-t border-[#e6e0d4] pt-2 text-[12px] text-[#5c6572]">
                      <div className="flex justify-between">
                        <span>Agreed auto fare</span>
                        <span className="font-medium text-[#0f1c2d] tabular-nums">
                          {formatRupees(confirmedBid.farePaise)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Distance / Duration</span>
                        <span className="tabular-nums">
                          {tripEstimate?.distanceKm ?? '1.5'} km · ~{tripEstimate?.etaMin ?? 6} min
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Vehicle</span>
                        <span className="font-mono text-[#0f1c2d]">
                          {confirmedBid.vehicleNumber}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Payment method</span>
                        <span className="font-medium capitalize text-[#0f1c2d]">
                          {paymentMethod} (direct to driver)
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Driver Summary Row */}
                <div className="mt-4 flex items-center gap-3 rounded-[14px] border border-[#f0ebe1] bg-white px-3 py-2.5">
                  <DriverAvatar
                    name={confirmedBid.driverName}
                    avatarUrl={confirmedBid.avatarUrl}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-semibold text-[#0f1c2d]">
                      {confirmedBid.driverName}
                    </p>
                    <p className="mt-0.5 font-mono text-[11.5px] text-[#5c6572]">
                      {confirmedBid.vehicleNumber}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowIssueModal(true)}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-medium text-[#66707d] transition-colors hover:bg-[#fef3f2] hover:text-[#b42318]"
                  >
                    <Flag className="h-3 w-3" aria-hidden="true" />
                    <span>{issueSubmitted ? 'Reported' : 'Report'}</span>
                  </button>
                </div>

                {/* Rate Your Auto / Driver */}
                <div className="mt-4 text-center">
                  <p className="text-[13.5px] font-semibold text-[#0f1c2d]">
                    Rate your ride
                  </p>
                  <div
                    className="mt-2 flex items-center justify-center gap-2"
                    role="radiogroup"
                    aria-label="Rate your driver"
                  >
                    {[1, 2, 3, 4, 5].map((star) => {
                      const active = star <= reviewRating;
                      return (
                        <button
                          key={star}
                          type="button"
                          role="radio"
                          aria-checked={reviewRating === star}
                          aria-label={`${star} ${star === 1 ? 'star' : 'stars'}`}
                          onClick={() => setReviewRating(star)}
                          className="cursor-pointer rounded-full p-1 transition-transform active:scale-90"
                        >
                          <Star
                            className={`h-8 w-8 transition-colors ${
                              active
                                ? 'fill-[#e2a83d] text-[#e2a83d]'
                                : 'text-[#d4cec2] hover:text-[#e2a83d]/70'
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                      );
                    })}
                  </div>

                  {reviewRating > 0 && (
                    <div className="mt-3 space-y-2.5 text-left">
                      <div className="flex flex-wrap justify-center gap-1.5">
                        {FEEDBACK_TAGS.map((tag) => {
                          const selected = reviewTags.includes(tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => toggleFeedbackTag(tag)}
                              className={`cursor-pointer rounded-full border px-3 py-1 text-[11.5px] font-medium transition-colors ${
                                selected
                                  ? 'border-[#e2a83d] bg-[#fdf3dc] text-[#0f1c2d]'
                                  : 'border-[#e6e0d4] bg-[#faf8f3] text-[#5c6572] hover:border-[#d8d0bf]'
                              }`}
                            >
                              {tag}
                            </button>
                          );
                        })}
                      </div>
                      <input
                        type="text"
                        maxLength={120}
                        value={reviewNote}
                        onChange={(e) => setReviewNote(e.target.value)}
                        placeholder="Add an optional note…"
                        aria-label="Optional ride review note"
                        className="h-[40px] w-full rounded-[12px] border border-[#e6e0d4] bg-[#faf8f3] px-3 text-[12.5px] text-[#0f1c2d] placeholder:text-[#8a919c] focus:border-[#e2a83d] focus:bg-white focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Sticky Done / Skip actions */}
              <div
                className="shrink-0 border-t border-[#f0ebe1] bg-white px-5 pt-3"
                style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
              >
                <button
                  type="button"
                  onClick={() => handleFinishReview(false)}
                  className="inline-flex h-[46px] w-full cursor-pointer items-center justify-center rounded-[13px] bg-[#0f1c2d] text-[14.5px] font-semibold text-[#fcfaf4] transition-[transform,background-color] duration-150 hover:bg-[#18293f] active:scale-[0.985]"
                >
                  {reviewRating > 0 ? 'Submit & Finish' : 'Done'}
                </button>
                {reviewRating === 0 && (
                  <button
                    type="button"
                    onClick={() => handleFinishReview(true)}
                    className="mt-1 inline-flex h-[32px] w-full cursor-pointer items-center justify-center text-[12.5px] font-medium text-[#66707d] hover:text-[#0f1c2d]"
                  >
                    Skip rating
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Cancel Request confirmation modal with reason */}
          {showCancelConfirm && (
            <div className="absolute inset-0 z-[560] flex items-center justify-center bg-[#0f1c2d]/32 px-5 backdrop-blur-[2px]">
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="cancel-request-title"
                className="anim-screen-in w-full max-w-[310px] rounded-[20px] border border-[#e6e0d4] bg-white p-5 shadow-[0_24px_50px_-14px_rgba(15,28,45,0.42)]"
              >
                <h3
                  id="cancel-request-title"
                  className="text-[16px] font-semibold tracking-[-0.015em] text-[#0f1c2d]"
                >
                  {ridePhase === 'arriving' ? 'Cancel confirmed ride?' : 'Cancel ride request?'}
                </h3>
                <p className="mt-1.5 text-[12.5px] leading-[1.45] text-[#66707d]">
                  {ridePhase === 'arriving'
                    ? 'Let us know why so we can notify the driver.'
                    : 'Your pickup, destination, and note will stay saved so you can retry anytime.'}
                </p>
                {ridePhase === 'arriving' && (
                  <div className="mt-3 space-y-1.5">
                    {CANCEL_REASONS.map((reason) => (
                      <button
                        key={reason}
                        type="button"
                        onClick={() => setCancelReason(reason)}
                        className={`flex w-full cursor-pointer items-center justify-between rounded-[10px] border px-3 py-2 text-left text-[12px] font-medium transition-colors ${
                          cancelReason === reason
                            ? 'border-[#e2a83d] bg-[#fdf3dc] text-[#0f1c2d]'
                            : 'border-[#ece6da] bg-[#faf8f3] text-[#5c6572]'
                        }`}
                      >
                        <span>{reason}</span>
                      </button>
                    ))}
                  </div>
                )}
                <div className="mt-4 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowCancelConfirm(false)}
                    className="inline-flex h-[42px] flex-1 cursor-pointer items-center justify-center rounded-[12px] border border-[#e6e0d4] bg-[#faf8f3] text-[13px] font-medium text-[#0f1c2d] transition-colors hover:bg-[#f2ece0]"
                  >
                    Keep ride
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const wasArriving = ridePhase === 'arriving';
                      handleExitToRoutePreview();
                      if (wasArriving) {
                        showToast(`Ride cancelled (${cancelReason})`);
                      }
                    }}
                    className="inline-flex h-[42px] flex-1 cursor-pointer items-center justify-center rounded-[12px] bg-[#0f1c2d] text-[13px] font-semibold text-[#fcfaf4] transition-transform active:scale-[0.98]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* SOS / Emergency Safety modal */}
          {showSosConfirm && (
            <div className="absolute inset-0 z-[570] flex items-center justify-center bg-[#0f1c2d]/40 px-5 backdrop-blur-[2px]">
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="sos-title"
                className="anim-screen-in w-full max-w-[300px] rounded-[20px] border border-[#fecdca] bg-white p-5 shadow-[0_24px_50px_-14px_rgba(15,28,45,0.45)]"
              >
                <div className="flex items-center gap-2.5 text-[#b42318]">
                  <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <h3 id="sos-title" className="text-[16px] font-semibold">
                    Emergency &amp; Safety
                  </h3>
                </div>
                <p className="mt-2 text-[12.5px] leading-[1.45] text-[#5c6572]">
                  Share your live location and vehicle number{' '}
                  <strong className="font-mono text-[#0f1c2d]">
                    {confirmedBid?.vehicleNumber ?? ''}
                  </strong>{' '}
                  with your emergency contact or call local support.
                </p>
                <div className="mt-4 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowSosConfirm(false);
                      showToast('Prototype — Emergency alert sent to contact');
                    }}
                    className="inline-flex h-[42px] w-full cursor-pointer items-center justify-center rounded-[12px] bg-[#b42318] text-[13px] font-semibold text-white"
                  >
                    Alert Emergency Contact (112)
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSosConfirm(false)}
                    className="inline-flex h-[38px] w-full cursor-pointer items-center justify-center rounded-[12px] bg-[#faf8f3] text-[13px] font-medium text-[#0f1c2d]"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Report an Issue modal (C12) */}
          {showIssueModal && (
            <div className="absolute inset-0 z-[570] flex items-center justify-center bg-[#0f1c2d]/40 px-5 backdrop-blur-[2px]">
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="issue-title"
                className="anim-screen-in w-full max-w-[308px] rounded-[20px] border border-[#e6e0d4] bg-white p-5 shadow-[0_24px_50px_-14px_rgba(15,28,45,0.45)]"
              >
                <h3 id="issue-title" className="text-[16px] font-semibold text-[#0f1c2d]">
                  Report an issue
                </h3>
                <p className="mt-1 text-[12px] text-[#66707d]">
                  Describe the problem with this ride. Our team will review it.
                </p>
                <textarea
                  rows={3}
                  maxLength={240}
                  value={issueText}
                  onChange={(e) => setIssueText(e.target.value)}
                  placeholder="e.g., Overcharged, route issue, safety concern…"
                  className="mt-3 w-full rounded-[12px] border border-[#e6e0d4] bg-[#faf8f3] p-3 text-[12.5px] text-[#0f1c2d] placeholder:text-[#8a919c] focus:border-[#e2a83d] focus:bg-white focus:outline-none"
                />
                <div className="mt-3.5 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowIssueModal(false)}
                    className="inline-flex h-[40px] flex-1 cursor-pointer items-center justify-center rounded-[12px] border border-[#e6e0d4] bg-[#faf8f3] text-[13px] font-medium text-[#0f1c2d]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIssueSubmitted(true);
                      setShowIssueModal(false);
                      showToast('Issue submitted for review');
                    }}
                    className="inline-flex h-[40px] flex-1 cursor-pointer items-center justify-center rounded-[12px] bg-[#0f1c2d] text-[13px] font-semibold text-[#fcfaf4]"
                  >
                    Submit
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TRIPS tab (C13 — completed rides & receipts) */}
      {activeTab === 'trips' && (
        <div
          className="anim-screen-in flex flex-1 flex-col overflow-hidden bg-gradient-to-b from-[#fcfaf4] via-white to-white px-5"
          style={{ paddingTop: 'max(1.5rem, env(safe-area-inset-top))' }}
        >
          <h2 className="text-[22px] font-medium tracking-[-0.025em] text-[#0f1c2d]">Trips</h2>
          <p className="mt-1 text-[13px] text-[#66707d]">Past rides and receipts</p>

          {completedTrips.length === 0 ? (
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
          ) : (
            <ul className="mt-4 flex-1 space-y-3 overflow-y-auto pb-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {completedTrips.map((trip) => (
                <li
                  key={trip.id}
                  className="rounded-[16px] border border-[#e6e0d4] bg-white p-3.5 shadow-[0_6px_16px_-12px_rgba(15,28,45,0.16)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-[#7c8594]">{trip.dateLabel}</p>
                      <p className="mt-1 truncate text-[13.5px] font-semibold text-[#0f1c2d]">
                        {trip.toName}
                      </p>
                      <p className="mt-0.5 truncate text-[11.5px] text-[#66707d]">
                        From {trip.fromName} · {trip.distanceKm} km
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[16px] font-bold text-[#0f1c2d] tabular-nums">
                        {formatRupees(trip.farePaise)}
                      </p>
                      <span className="mt-1 inline-block rounded-full bg-[#faf8f3] px-2 py-0.5 text-[10.5px] font-semibold capitalize text-[#5c6572]">
                        {trip.paymentMethod}
                      </span>
                    </div>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between border-t border-[#f0ebe1] pt-2 text-[11.5px] text-[#5c6572]">
                    <span className="truncate">
                      {trip.driverName} ·{' '}
                      <span className="font-mono">{trip.vehicleNumber}</span>
                    </span>
                    {trip.rating ? (
                      <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-[#9e680a]">
                        <Star className="h-3 w-3 fill-[#e2a83d] text-[#e2a83d]" aria-hidden="true" />
                        {trip.rating}
                      </span>
                    ) : (
                      <span className="shrink-0 text-[#8a919c]">Unrated</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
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
              { label: 'Emergency contact', detail: 'Add contact' },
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
