import React, { useState, useMemo, useEffect } from 'react';
import { collection, onSnapshot, doc } from 'firebase/firestore';
import { db } from '../firebase';
import { useRaceKernel } from '../hooks/useRaceKernel';
import { ParticipantStatus, Race, RaceStatus, RenderReadyResult } from '../types';
import {
  Search,
  X,
  Star,
  QrCode,
  Sun,
  Moon,
  ChevronDown,
  ChevronUp,
  Timer,
  Flag,
  Activity,
  Beer,
} from 'lucide-react';
import { LiveQrModal } from '../components/LiveQrModal';
import { useDatabase } from '../context/DatabaseContext';

const parseDuration = (str: string): number => {
  if (!str) return 0;
  const parts = str.split(':').map(Number);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
};

const formatDuration = (seconds: number): string => {
  const safe = Math.max(0, seconds);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
};

const formatElapsedMs = (ms: number): string => {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
};

const MobileLiveView: React.FC = () => {
  const { config } = useDatabase();
  const [races, setRaces] = useState<Race[]>([]);
  const [eventName, setEventName] = useState('Minguen Live');
  const [selectedRaceId, setSelectedRaceId] = useState<string>('');
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'M' | 'F'>('ALL');
  const [displayMode, setDisplayMode] = useState<'RANKING' | 'LIVE'>('RANKING');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [isLightMode, setIsLightMode] = useState(true);
  const [showQrModal, setShowQrModal] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('minguen_favorites') || '[]');
    } catch {
      return [];
    }
  });

  const mobileLiveUrl = typeof window !== 'undefined' ? window.location.href : '';

  useEffect(() => {
    const unsubRaces = onSnapshot(collection(db, 'races'), (snap) => {
      const list = snap.docs
        .map(d => ({ id: d.id, ...d.data() } as Race))
        .sort((a, b) => a.distance - b.distance);
      setRaces(list);
    });
    const unsubEvent = onSnapshot(doc(db, 'settings', 'event'), (snap) => {
      if (snap.exists() && snap.data().name) {
        setEventName(snap.data().name);
      }
    });
    return () => {
      unsubRaces();
      unsubEvent();
    };
  }, []);

  // Auto-select the most relevant race (running first, else finished, else first available)
  useEffect(() => {
    if (races.length === 0) return;
    if (selectedRaceId && races.some(r => r.id === selectedRaceId)) return;
    const running = races.find(r => r.status === RaceStatus.RUNNING);
    const finished = races.find(r => r.status === RaceStatus.FINISHED);
    setSelectedRaceId((running || finished || races[0]).id);
  }, [races, selectedRaceId]);

  const selectedRace = useMemo(
    () => races.find(r => r.id === selectedRaceId) || null,
    [races, selectedRaceId]
  );

  // Live ticker for running clock
  useEffect(() => {
    if (!selectedRace || selectedRace.status !== RaceStatus.RUNNING || !selectedRace.startTime) {
      return;
    }
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [selectedRace]);

  const { kernelResults, stats } = useRaceKernel(selectedRaceId);

  const toggleFavorite = (id: string) => {
    setFavorites(prev => {
      const updated = prev.includes(id) ? prev.filter(f => f !== id) : [...prev, id];
      localStorage.setItem('minguen_favorites', JSON.stringify(updated));
      return updated;
    });
  };

  const leaderTime = useMemo(() => {
    const leader = kernelResults.find(r => r.rank === 1);
    return leader?.netTimeMs || 0;
  }, [kernelResults]);

  const { favs, others } = useMemo(() => {
    let data = kernelResults.filter(
      r => r.netTimeMs > 0 || r.status !== ParticipantStatus.REGISTERED
    );

    if (genderFilter !== 'ALL') {
      data = data.filter(r => r.gender === genderFilter);
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      data = data.filter(
        r =>
          r.bib.toLowerCase().includes(q) ||
          r.lastName.toLowerCase().includes(q) ||
          r.firstName.toLowerCase().includes(q) ||
          (r.club && r.club.toLowerCase().includes(q))
      );
    }

    if (displayMode === 'RANKING') {
      data.sort((a, b) => a.rank - b.rank);
    } else {
      data.sort((a, b) => b.lastTimestamp - a.lastTimestamp);
    }

    return {
      favs: data.filter(r => favorites.includes(r.id)),
      others: data.filter(r => !favorites.includes(r.id)),
    };
  }, [kernelResults, genderFilter, search, displayMode, favorites]);

  const elapsedChrono = useMemo(() => {
    if (!selectedRace?.startTime) return '00:00:00';
    return formatElapsedMs(now - selectedRace.startTime);
  }, [selectedRace, now]);

  const visibleRaces = useMemo(() => {
    const active = races.filter(r => r.status !== RaceStatus.READY);
    return active.length > 0 ? active : races;
  }, [races]);

  if (config.mobileLiveLocked) {
    return (
      <div className="min-h-screen w-full bg-slate-50 text-slate-900 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white rounded-[2rem] border border-slate-200 shadow-xl p-8 text-center space-y-6">
          <div className="w-20 h-20 rounded-3xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
            <Beer size={40} />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-extrabold uppercase tracking-widest text-indigo-600">
              {eventName} · Live Smartphone
            </p>
            <h1 className="text-2xl font-black tracking-tight text-slate-900 leading-snug">
              Site bientôt accessible, le temps d’aller boire un verre au bar, et ça sera revenu
            </h1>
          </div>

          <p className="text-xs font-semibold text-slate-500">
            La page se mettra automatiquement à jour dès la réouverture du direct.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen w-full overflow-x-hidden transition-colors duration-200 ${
        isLightMode ? 'bg-slate-50 text-slate-900' : 'bg-slate-950 text-slate-100'
      }`}
    >
      {/* STICKY MOBILE HEADER */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md transition-colors ${
          isLightMode
            ? 'bg-white/95 border-slate-200'
            : 'bg-slate-950/95 border-slate-800'
        }`}
      >
        <div className="max-w-lg mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className={`text-[11px] font-extrabold uppercase tracking-wider ${
              isLightMode ? 'text-indigo-600' : 'text-indigo-400'
            }`}>
              Live Smartphone
            </p>
            <h1 className="text-lg font-black tracking-tight uppercase truncate leading-tight">
              {eventName}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsLightMode(v => !v)}
              aria-label={isLightMode ? 'Passer en mode sombre' : 'Passer en mode jour'}
              className={`min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center border transition-colors ${
                isLightMode
                  ? 'bg-slate-100 border-slate-200 text-slate-700 active:bg-slate-200'
                  : 'bg-slate-900 border-slate-800 text-amber-400 active:bg-slate-800'
              }`}
            >
              {isLightMode ? <Moon size={20} /> : <Sun size={20} />}
            </button>

            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              aria-label="Partager le QR Code"
              className="min-w-[44px] min-h-[44px] px-3 rounded-xl bg-indigo-600 text-white font-bold text-xs uppercase flex items-center gap-1.5 active:bg-indigo-700 transition-colors"
            >
              <QrCode size={18} />
              <span>QR</span>
            </button>
          </div>
        </div>

        {/* HORIZONTAL RACE SELECTOR */}
        {visibleRaces.length > 0 && (
          <div className="max-w-lg mx-auto px-4 pb-3 flex gap-2 overflow-x-auto scrollbar-hide">
            {visibleRaces.map(race => {
              const active = race.id === selectedRaceId;
              return (
                <button
                  key={race.id}
                  type="button"
                  onClick={() => {
                    setSelectedRaceId(race.id);
                    setExpandedId(null);
                  }}
                  className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-extrabold uppercase whitespace-nowrap shrink-0 transition-colors border ${
                    active
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : isLightMode
                        ? 'bg-slate-100 border-slate-200 text-slate-700'
                        : 'bg-slate-900 border-slate-800 text-slate-300'
                  }`}
                >
                  {race.name} · {race.distance} km
                </button>
              );
            })}
          </div>
        )}
      </header>

      <main className="max-w-lg mx-auto px-4 pt-3 pb-10 space-y-3">
        {/* RACE TELEMETRY SUMMARY */}
        {selectedRace && (
          <div
            className={`rounded-2xl border px-4 py-3 flex items-center justify-between gap-3 ${
              isLightMode
                ? 'bg-white border-slate-200'
                : 'bg-slate-900 border-slate-800'
            }`}
          >
            <div>
              <p
                className={`text-[11px] font-bold uppercase tracking-wider ${
                  isLightMode ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                {selectedRace.status === RaceStatus.RUNNING
                  ? 'Course en cours'
                  : selectedRace.status === RaceStatus.FINISHED
                    ? 'Course terminée'
                    : 'En attente de départ'}
              </p>
              <p
                className={`text-xs font-bold mt-0.5 tabular-nums ${
                  isLightMode ? 'text-slate-700' : 'text-slate-300'
                }`}
              >
                {stats.finishedCount} arrivés · {stats.onTrackCount} en course · {stats.totalEngaged} engagés
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className={`text-lg font-black tabular-nums tracking-tight ${
                isLightMode ? 'text-emerald-600' : 'text-emerald-400'
              }`}>
                {elapsedChrono}
              </p>
            </div>
          </div>
        )}

        {/* SEARCH & FILTERS */}
        <div className="space-y-2.5">
          <div className="relative">
            <Search
              size={18}
              className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${
                isLightMode ? 'text-slate-400' : 'text-slate-500'
              }`}
            />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Rechercher dossard, nom, club..."
              className={`w-full min-h-[44px] pl-10 pr-11 py-2.5 rounded-xl border text-sm font-semibold outline-none transition-colors ${
                isLightMode
                  ? 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500'
                  : 'bg-slate-900 border-slate-800 text-white placeholder:text-slate-500 focus:border-indigo-500'
              }`}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Effacer la recherche"
                className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div
              className={`grid grid-cols-3 p-1 rounded-xl border ${
                isLightMode
                  ? 'bg-slate-100 border-slate-200'
                  : 'bg-slate-900 border-slate-800'
              }`}
            >
              {(['ALL', 'M', 'F'] as const).map(g => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGenderFilter(g)}
                  className={`min-h-[36px] rounded-lg text-[11px] font-extrabold uppercase transition-colors ${
                    genderFilter === g
                      ? 'bg-indigo-600 text-white'
                      : isLightMode
                        ? 'text-slate-600'
                        : 'text-slate-400'
                  }`}
                >
                  {g === 'ALL' ? 'Tous' : g === 'M' ? 'H' : 'F'}
                </button>
              ))}
            </div>

            <div
              className={`grid grid-cols-2 p-1 rounded-xl border ${
                isLightMode
                  ? 'bg-slate-100 border-slate-200'
                  : 'bg-slate-900 border-slate-800'
              }`}
            >
              {(['RANKING', 'LIVE'] as const).map(mode => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setDisplayMode(mode)}
                  className={`min-h-[36px] rounded-lg text-[11px] font-extrabold uppercase transition-colors ${
                    displayMode === mode
                      ? 'bg-indigo-600 text-white'
                      : isLightMode
                        ? 'text-slate-600'
                        : 'text-slate-400'
                  }`}
                >
                  {mode === 'RANKING' ? 'Classement' : 'Direct'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* EMPTY STATE */}
        {!selectedRace || (favs.length === 0 && others.length === 0) ? (
          <div
            className={`rounded-2xl border p-10 text-center space-y-2 ${
              isLightMode
                ? 'bg-white border-slate-200 text-slate-500'
                : 'bg-slate-900 border-slate-800 text-slate-400'
            }`}
          >
            <Activity size={32} className="mx-auto opacity-40" />
            <p className="text-sm font-bold">
              {races.length === 0
                ? 'Aucune épreuve configurée'
                : search.trim()
                  ? 'Aucun coureur trouvé pour cette recherche'
                  : 'En attente des premiers passages'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* FAVORITES LIST */}
            {favs.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center gap-2 px-1">
                  <Star size={14} className="text-amber-500 fill-amber-500" />
                  <h2
                    className={`text-xs font-extrabold uppercase tracking-wider ${
                      isLightMode ? 'text-amber-700' : 'text-amber-400'
                    }`}
                  >
                    Mes favoris ({favs.length})
                  </h2>
                </div>
                <div className="space-y-2">
                  {favs.map(runner => (
                    <MobileRunnerCard
                      key={runner.id}
                      runner={runner}
                      isFav={true}
                      isExpanded={expandedId === runner.id}
                      onToggleExpand={() =>
                        setExpandedId(prev => (prev === runner.id ? null : runner.id))
                      }
                      onToggleFavorite={() => toggleFavorite(runner.id)}
                      displayMode={displayMode}
                      isLightMode={isLightMode}
                      leaderTime={leaderTime}
                      totalCheckpoints={selectedRace?.checkpoints.length || 1}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* GENERAL LIST */}
            {others.length > 0 && (
              <section className="space-y-2">
                {favs.length > 0 && (
                  <h2
                    className={`text-xs font-extrabold uppercase tracking-wider px-1 ${
                      isLightMode ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    {displayMode === 'RANKING' ? 'Classement général' : 'Derniers passages'} ({others.length})
                  </h2>
                )}
                <div className="space-y-2">
                  {others.map(runner => (
                    <MobileRunnerCard
                      key={runner.id}
                      runner={runner}
                      isFav={false}
                      isExpanded={expandedId === runner.id}
                      onToggleExpand={() =>
                        setExpandedId(prev => (prev === runner.id ? null : runner.id))
                      }
                      onToggleFavorite={() => toggleFavorite(runner.id)}
                      displayMode={displayMode}
                      isLightMode={isLightMode}
                      leaderTime={leaderTime}
                      totalCheckpoints={selectedRace?.checkpoints.length || 1}
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      <LiveQrModal
        isOpen={showQrModal}
        onClose={() => setShowQrModal(false)}
        url={mobileLiveUrl}
        title="Minguen Live Smartphone"
      />

      <style>{`
        .scrollbar-hide::-webkit-scrollbar { display: none; }
        .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
    </div>
  );
};

interface MobileRunnerCardProps {
  runner: RenderReadyResult;
  isFav: boolean;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onToggleFavorite: () => void;
  displayMode: 'RANKING' | 'LIVE';
  isLightMode: boolean;
  leaderTime: number;
  totalCheckpoints: number;
}

const MobileRunnerCard: React.FC<MobileRunnerCardProps> = ({
  runner,
  isFav,
  isExpanded,
  onToggleExpand,
  onToggleFavorite,
  displayMode,
  isLightMode,
  leaderTime,
  totalCheckpoints,
}) => {
  const speed = parseFloat(runner.displaySpeed.replace(',', '.'));
  const paceDecimal = speed > 0 ? 60 / speed : 0;
  const paceMin = Math.floor(paceDecimal);
  const paceSec = Math.round((paceDecimal - paceMin) * 60);
  const paceStr = speed > 0 ? `${paceMin}'${paceSec.toString().padStart(2, '0')}"` : '-';

  const gapMs = runner.netTimeMs > 0 && leaderTime > 0 ? runner.netTimeMs - leaderTime : 0;
  const gapStr = gapMs > 0 ? `+${formatElapsedMs(gapMs)}` : '--';

  const isPodium = displayMode === 'RANKING' && runner.rank <= 3;

  return (
    <div
      className={`rounded-2xl border transition-colors overflow-hidden ${
        isFav
          ? isLightMode
            ? 'bg-amber-50/70 border-amber-200'
            : 'bg-amber-950/20 border-amber-500/30'
          : isLightMode
            ? 'bg-white border-slate-200'
            : 'bg-slate-900 border-slate-800'
      }`}
    >
      {/* SUMMARY TAP ROW */}
      <div
        role="button"
        tabIndex={0}
        onClick={onToggleExpand}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggleExpand();
          }
        }}
        className="px-3 py-3 flex items-center gap-2.5 cursor-pointer select-none"
      >
        {/* FAVORITE BUTTON (44x44 touch target) */}
        <button
          type="button"
          onClick={e => {
            e.stopPropagation();
            onToggleFavorite();
          }}
          aria-label={isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
          className={`min-w-[44px] min-h-[44px] -ml-1 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
            isFav
              ? 'text-amber-500'
              : isLightMode
                ? 'text-slate-300 hover:text-amber-500'
                : 'text-slate-600 hover:text-amber-400'
          }`}
        >
          <Star size={20} fill={isFav ? 'currentColor' : 'none'} />
        </button>

        {/* RANK */}
        <div
          className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-sm tabular-nums shrink-0 ${
            isPodium
              ? 'bg-indigo-600 text-white'
              : isLightMode
                ? 'bg-slate-100 text-slate-700'
                : 'bg-slate-800 text-slate-200'
          }`}
        >
          {displayMode === 'RANKING' ? runner.rank : '-'}
        </div>

        {/* RUNNER IDENTITY & META */}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-black truncate leading-tight">
            <span className="uppercase">{runner.lastName}</span>{' '}
            <span className="font-bold">{runner.firstName}</span>
          </p>
          <p
            className={`text-xs font-semibold truncate mt-0.5 ${
              isLightMode ? 'text-slate-500' : 'text-slate-400'
            }`}
          >
            <span className={`font-extrabold tabular-nums ${
              isLightMode ? 'text-indigo-600' : 'text-indigo-400'
            }`}>
              #{runner.bib}
            </span>
            {' · '}
            <span>{runner.category}</span>
            {runner.lastCheckpointName ? ` · ${runner.lastCheckpointName}` : ''}
          </p>
        </div>

        {/* TIME & SPEED */}
        <div className="text-right shrink-0 pl-1">
          <p className="text-base font-black tabular-nums leading-tight">
            {runner.displayTime.split('.')[0]}
          </p>
          <p
            className={`text-[11px] font-bold tabular-nums mt-0.5 ${
              isLightMode ? 'text-slate-500' : 'text-slate-400'
            }`}
          >
            {runner.displaySpeed} km/h
          </p>
        </div>

        <div className={`shrink-0 ${isLightMode ? 'text-slate-400' : 'text-slate-500'}`}>
          {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </div>
      </div>

      {/* EXPANDED DETAILS */}
      {isExpanded && (
        <div
          className={`px-4 pb-4 pt-3 border-t space-y-4 ${
            isLightMode
              ? 'border-slate-100 bg-slate-50/70'
              : 'border-slate-800 bg-slate-950/40'
          }`}
        >
          {/* KEY METRICS */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div
              className={`p-2.5 rounded-xl border ${
                isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
              }`}
            >
              <p className="text-[10px] font-bold uppercase text-slate-400">Allure</p>
              <p className="text-sm font-black tabular-nums mt-0.5">{paceStr}/km</p>
            </div>
            <div
              className={`p-2.5 rounded-xl border ${
                isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
              }`}
            >
              <p className="text-[10px] font-bold uppercase text-slate-400">
                Rang {runner.gender === 'F' ? 'Femme' : 'Homme'}
              </p>
              <p className="text-sm font-black tabular-nums mt-0.5">#{runner.rankGender || '-'}</p>
            </div>
            <div
              className={`p-2.5 rounded-xl border ${
                isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
              }`}
            >
              <p className="text-[10px] font-bold uppercase text-slate-400">
                Cat. {runner.category}
              </p>
              <p className="text-sm font-black tabular-nums mt-0.5">#{runner.rankCategory || '-'}</p>
            </div>
          </div>

          {/* METADATA & GAP */}
          <div
            className={`flex flex-wrap items-center justify-between gap-2 text-xs font-semibold ${
              isLightMode ? 'text-slate-600' : 'text-slate-300'
            }`}
          >
            <span>
              {runner.club || 'Non licencié'}
              {runner.city ? ` · ${runner.city}` : ''}
            </span>
            <span className="tabular-nums font-bold">
              Écart 1er : {gapStr}
            </span>
          </div>

          {/* CHECKPOINT PROGRESS */}
          <div>
            <div className="flex justify-between text-[11px] font-bold uppercase text-slate-400 mb-1.5">
              <span className="flex items-center gap-1">
                <Flag size={12} /> Progression
              </span>
              <span className="tabular-nums">
                {runner.splits.length} / {Math.max(1, totalCheckpoints)} points
              </span>
            </div>
            <div className="flex gap-1 h-2">
              {Array.from({ length: Math.max(1, totalCheckpoints) }).map((_, idx) => (
                <div
                  key={idx}
                  className={`flex-1 rounded-full ${
                    idx < runner.splits.length
                      ? 'bg-indigo-600'
                      : isLightMode
                        ? 'bg-slate-200'
                        : 'bg-slate-800'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* SPLITS TIMELINE */}
          <div>
            <p className={`text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1.5 mb-2 ${
              isLightMode ? 'text-indigo-600' : 'text-indigo-400'
            }`}>
              <Timer size={13} /> Temps intermédiaires
            </p>
            {runner.splits.length === 0 ? (
              <p className="text-xs italic text-slate-400">Aucun temps intermédiaire enregistré.</p>
            ) : (
              <div className="space-y-2">
                {runner.splits.map((split, idx) => {
                  const currentSec = parseDuration(split.duration);
                  const prevSec = idx > 0 ? parseDuration(runner.splits[idx - 1].duration) : 0;
                  const segmentDuration = formatDuration(currentSec - prevSec);

                  return (
                    <div
                      key={idx}
                      className={`flex items-center justify-between px-3 py-2 rounded-xl border ${
                        isLightMode
                          ? 'bg-white border-slate-200'
                          : 'bg-slate-900 border-slate-800'
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <p className="text-xs font-extrabold uppercase truncate">{split.label}</p>
                        <p className="text-[11px] font-semibold text-slate-400 tabular-nums">
                          {split.speed} km/h · Rang {split.rankOnSegment || '-'}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-black tabular-nums">{segmentDuration}</p>
                        <p className="text-[11px] font-semibold text-slate-400 tabular-nums">
                          Cumul {split.duration}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default MobileLiveView;
