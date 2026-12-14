import React, { useState, useEffect, useMemo, useRef } from 'react';
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore';
import { db } from '../firebase';
import { Race, ParticipantStatus, RenderReadyResult } from '../types';
import { useRaceKernel } from '../hooks/useRaceKernel';
import { formatMsToDisplay } from '../utils/formatters';
import { 
  Star, 
  ChevronDown, 
  Search, 
  Phone, 
  Clock, 
  X, 
  Activity,
  Timer,
  MapPin,
  QrCode
} from 'lucide-react';
import { LiveQrModal } from '../components/LiveQrModal';

// --- HOOKS ---

const useFlashUpdate = (value: number) => {
  const [flash, setFlash] = useState(false);
  const prev = useRef(value);

  useEffect(() => {
    if (prev.current !== value && value > 0) {
      setFlash(true);
      const t = setTimeout(() => setFlash(false), 2000);
      prev.current = value;
      return () => clearTimeout(t);
    }
  }, [value]);

  return flash;
};

// --- HELPERS ---

const parseDuration = (str: string): number => {
  if (!str) return 0;
  const parts = str.split(':').map(Number);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
};

const formatDuration = (seconds: number): string => {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
};

// --- COMPONENTS ---

const RaceTimer: React.FC<{ startTime?: number }> = ({ startTime }) => {
  const [elapsed, setElapsed] = useState<number>(0);

  useEffect(() => {
    if (!startTime) return;
    const interval = setInterval(() => {
      setElapsed(Date.now() - startTime);
    }, 1000);
    return () => clearInterval(interval);
  }, [startTime]);

  if (!startTime) return <span className="opacity-50">--:--:--</span>;
  // Format: HH:MM:SS
  const ms = elapsed;
  const seconds = Math.floor((ms / 1000) % 60);
  const minutes = Math.floor((ms / (1000 * 60)) % 60);
  const hours = Math.floor((ms / (1000 * 60 * 60)));

  const pad = (n: number) => n.toString().padStart(2, '0');
  return <span>{pad(hours)}:{pad(minutes)}:{pad(seconds)}</span>;
};

const RunnerRow: React.FC<{
  runner: RenderReadyResult;
  isFav: boolean;
  toggleFav: (id: string) => void;
  history: number[];
  totalCheckpoints: number;
}> = ({ runner, isFav, toggleFav, history, totalCheckpoints }) => {
  const [expanded, setExpanded] = useState(false);
  const flash = useFlashUpdate(runner.lastTimestamp);

  // Calculate Pace (min/km) from speed (km/h)
  const speedNum = parseFloat(runner.displaySpeed.replace(',', '.'));
  const pace = speedNum > 0 ? (60 / speedNum) : 0;
  const paceMin = Math.floor(pace);
  const paceSec = Math.round((pace - paceMin) * 60);
  const paceDisplay = speedNum > 0 ? `${paceMin}'${paceSec.toString().padStart(2, '0')}"` : '-';

  return (
    <div className="border-b border-slate-200 last:border-b-0">
      {/* COMPACT ROW (44px+ touch target) */}
      <div 
        onClick={() => setExpanded(!expanded)}
        className={`flex items-center p-3 min-h-[60px] cursor-pointer transition-colors ${
          flash ? 'bg-green-500 text-white' : (expanded ? 'bg-slate-50' : 'bg-white active:bg-slate-100')
        }`}
      >
        {/* RANK */}
        <div className={`w-10 h-10 flex items-center justify-center rounded-full text-sm font-black mr-3 shrink-0 ${
          flash ? 'bg-white text-green-600' : 'bg-black text-white'
        }`}>
          {runner.rank}
        </div>

        {/* FAVORITE TOGGLE */}
        <button 
          onClick={(e) => { e.stopPropagation(); toggleFav(runner.id); }}
          className="p-3 -ml-2 mr-1 rounded-full hover:bg-black/5 active:bg-black/10 transition-colors"
          aria-label={isFav ? "Retirer des favoris" : "Ajouter aux favoris"}
        >
          <Star 
            size={24} 
            className={isFav ? "fill-yellow-400 text-yellow-400" : "text-slate-300"} 
          />
        </button>

        {/* BIB & NAME */}
        <div className="flex-1 min-w-0 mr-2">
          <div className="flex items-baseline gap-2">
            <span className={`text-xs font-bold ${flash ? 'text-white/80' : 'text-slate-500'}`}>
              #{runner.bib}
            </span>
          </div>
          <h3 className={`text-base font-black uppercase truncate leading-tight ${flash ? 'text-white' : 'text-black'}`}>
            {runner.lastName} <span className="font-medium">{runner.firstName}</span>
          </h3>
        </div>

        {/* TIME */}
        <div className={`text-right font-mono font-bold text-lg tracking-tight ${flash ? 'text-white' : 'text-black'}`}>
          {runner.displayTime.split('.')[0]}
        </div>
      </div>

      {/* EXPANDED DETAILS (ACCORDION) */}
      {expanded && (
        <div className="bg-slate-50 border-t border-slate-200 p-4 animate-in slide-in-from-top-2 duration-200">
          
          {/* PROGRESS BAR */}
          <div className="mb-6">
            <div className="flex justify-between text-[10px] font-black uppercase text-slate-400 mb-1">
              <span>Départ</span>
              <span>Arrivée</span>
            </div>
            <div className="flex gap-1 h-2">
              {Array.from({ length: Math.max(1, totalCheckpoints) }).map((_, i) => {
                const isCompleted = i < runner.splits.length;
                return (
                  <div 
                    key={i} 
                    className={`flex-1 rounded-full ${isCompleted ? 'bg-violet-500' : 'bg-slate-200'}`}
                  />
                );
              })}
            </div>
          </div>

          {/* BLOC 12-13: SPEED & PACE */}
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm text-center">
              <p className="text-[10px] uppercase font-bold text-slate-400 mb-1">Vitesse Moy.</p>
              <p className="text-2xl font-black text-black">{runner.displaySpeed} <span className="text-xs font-medium text-slate-400">km/h</span></p>
            </div>
            <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm text-center">
              <p className="text-[10px] uppercase font-bold text-slate-400 mb-1">Allure Moy.</p>
              <p className="text-2xl font-black text-black">{paceDisplay} <span className="text-xs font-medium text-slate-400">/km</span></p>
            </div>
          </div>

          {/* INFO */}
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-4 px-1">
            <span className="uppercase">{runner.club || 'Non licencié'}</span>
            <span>Né(e) en {runner.birthYear || '????'}</span>
          </div>

          {/* BLOC 14+: SPLITS TABLE */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="bg-slate-900 text-white px-3 py-2 flex items-center gap-2">
              <Timer size={14} />
              <span className="text-xs font-bold uppercase">Temps de Passage</span>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 border-b border-slate-200 font-bold text-slate-500 uppercase">
                <tr>
                  <th className="p-2 pl-3">Point</th>
                  <th className="p-2 text-right">T. Seg.</th>
                  <th className="p-2 text-center">Rang</th>
                  <th className="p-2 text-right pr-3">Vit. Seg.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {runner.splits.map((split, i) => {
                  const currentRank = history[i];
                  const prevRank = i > 0 ? history[i - 1] : undefined;
                  let trendIcon = <span className="text-slate-300 font-bold">-</span>;
                  let trendVal = null;

                  if (prevRank !== undefined && currentRank !== undefined) {
                    const diff = prevRank - currentRank;
                    if (diff > 0) {
                      trendIcon = <span className="text-green-500 font-bold">↑</span>;
                      trendVal = <span className="text-green-600 font-bold text-[10px] ml-0.5">{diff}</span>;
                    } else if (diff < 0) {
                      trendIcon = <span className="text-red-500 font-bold">↓</span>;
                      trendVal = <span className="text-red-600 font-bold text-[10px] ml-0.5">{Math.abs(diff)}</span>;
                    }
                  }

                  // Segment Time Calculation
                  const currentSec = parseDuration(split.duration);
                  const prevSec = i > 0 ? parseDuration(runner.splits[i-1].duration) : 0;
                  const segmentDuration = formatDuration(currentSec - prevSec);

                  return (
                    <tr key={i}>
                      <td className="p-2 pl-3 font-bold text-black">{split.label}</td>
                      <td className="p-2 text-right font-mono text-slate-500">{segmentDuration}</td>
                      <td className="p-2 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <span className="bg-slate-100 px-1.5 py-0.5 rounded text-[10px] font-bold border border-slate-200 text-black">
                            #{currentRank || '-'}
                          </span>
                          <div className="flex items-center w-6 justify-center">
                            {trendIcon}
                            {trendVal}
                          </div>
                        </div>
                      </td>
                      <td className="p-2 text-right pr-3 font-mono font-bold text-black">{split.speed}</td>
                    </tr>
                  );
                })}
                {runner.splits.length === 0 && (
                  <tr>
                    <td colSpan={4} className="p-4 text-center italic text-slate-400">Départ seulement</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

// --- MAIN VIEW ---

const SpeakerView: React.FC = () => {
  const [races, setRaces] = useState<Race[]>([]);
  const [selectedRaceId, setSelectedRaceId] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('minguen_chrono_favs') || '[]'); } catch { return []; }
  });
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isRaceSelectorOpen, setIsRaceSelectorOpen] = useState(false);
  const [isQrOpen, setIsQrOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  // Fetch Races
  useEffect(() => {
    const q = query(collection(db, 'races'), orderBy('startTime', 'asc'));
    const unsub = onSnapshot(q, snap => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as Race));
      setRaces(list);
      if (list.length > 0 && !selectedRaceId) {
        setSelectedRaceId(list[0].id);
      }
    });
    return () => unsub();
  }, [selectedRaceId]);

  const toggleFavorite = (id: string) => {
    setFavorites(prev => {
      const next = prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id];
      localStorage.setItem('minguen_chrono_favs', JSON.stringify(next));
      return next;
    });
  };

  const handleCloseSearch = () => {
    setIsSearchOpen(false);
    setSearchQuery('');
    if (listRef.current) {
      listRef.current.scrollTop = 0;
    }
  };

  const currentRace = races.find(r => r.id === selectedRaceId);
  
  // Use Kernel for Current Race
  const { kernelResults } = useRaceKernel(selectedRaceId || '');

  // Calculate Rank History (Memoized)
  const rankHistory = useMemo(() => {
    const history: Record<string, number[]> = {};
    if (!kernelResults.length) return history;

    // Find max splits
    let maxSplits = 0;
    kernelResults.forEach(r => maxSplits = Math.max(maxSplits, r.splits.length));

    for (let i = 0; i < maxSplits; i++) {
      // Get runners who have reached this split
      const runnersAtSplit = kernelResults
        .filter(r => r.splits.length > i)
        .map(r => ({
          id: r.id,
          time: parseDuration(r.splits[i].duration)
        }))
        .sort((a, b) => a.time - b.time);

      // Assign ranks
      runnersAtSplit.forEach((item, rankIndex) => {
        if (!history[item.id]) history[item.id] = [];
        history[item.id][i] = rankIndex + 1;
      });
    }
    return history;
  }, [kernelResults]);

  // Filter & Sort Logic
  const { favRunners, otherRunners } = useMemo(() => {
    if (!currentRace) return { favRunners: [], otherRunners: [] };

    let data = [...kernelResults].filter(r => r.status !== ParticipantStatus.REGISTERED || r.netTimeMs > 0);

    // Search
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      data = data.filter(r => 
        r.bib.toLowerCase().includes(q) || 
        r.lastName.toLowerCase().includes(q) || 
        r.firstName.toLowerCase().includes(q)
      );
    }

    // Sort by Rank
    data.sort((a, b) => a.rank - b.rank);

    const favs = data.filter(r => favorites.includes(r.id));
    const others = data.filter(r => !favorites.includes(r.id));

    return { favRunners: favs, otherRunners: others };
  }, [kernelResults, favorites, searchQuery, currentRace]);

  return (
    <div className="fixed inset-0 bg-white text-black font-sans flex flex-col overflow-hidden">
      
      {/* 1. HEADER (Fixed) */}
      <header className="bg-black text-white px-4 py-3 flex items-center justify-between shrink-0 z-50 shadow-md">
        <div>
          <h1 className="text-xl font-black italic tracking-tighter leading-none">
            MINGUEN <span className="text-violet-400">LIVE</span>
          </h1>
          <a href="tel:0685261222" className="flex items-center gap-1 text-[10px] font-bold text-slate-400 hover:text-white transition-colors mt-0.5">
            <Phone size={10} />
            Minguen-Chrono : 06 85 26 12 22
          </a>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setIsQrOpen(true)}
            className="p-2 rounded-full hover:bg-white/10 transition-colors"
            title="QR Code de la page"
          >
            <QrCode size={22} />
          </button>
          <button 
            onClick={() => {
              if (isSearchOpen) {
                handleCloseSearch();
              } else {
                setIsSearchOpen(true);
              }
            }}
            className={`p-2 rounded-full transition-colors ${isSearchOpen ? 'bg-white text-black' : 'hover:bg-white/10'}`}
          >
            {isSearchOpen ? <X size={24} /> : <Search size={24} />}
          </button>
        </div>
      </header>

      {/* SEARCH BAR (Overlay) */}
      {isSearchOpen && (
        <div className="bg-black p-2 px-4 pb-4 animate-in slide-in-from-top-2 z-40">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40" size={18} />
            <input 
              autoFocus
              type="text" 
              placeholder="Rechercher un dossard ou un nom..." 
              className="w-full bg-white/10 border border-white/20 rounded-lg pl-10 pr-10 py-3 text-white placeholder:text-white/40 font-bold outline-none focus:border-violet-400 transition-colors"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button 
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-white/50 hover:text-white p-1 rounded-full hover:bg-white/10 transition-colors"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* 2. RACE SELECTOR & TIMER (Fixed) */}
      <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between shadow-lg z-40 shrink-0 relative">
        
        {/* Selector */}
        <button 
          onClick={() => setIsRaceSelectorOpen(!isRaceSelectorOpen)}
          className="flex items-center gap-2 font-black uppercase text-lg hover:text-violet-300 transition-colors max-w-[60%]"
        >
          <span className="truncate">{currentRace ? currentRace.name : 'Chargement...'}</span>
          <ChevronDown size={20} className={`transition-transform ${isRaceSelectorOpen ? 'rotate-180' : ''}`} />
        </button>

        {/* Timer */}
        <div className="font-mono font-black text-xl text-green-400 tracking-widest bg-black/30 px-2 py-1 rounded">
          <RaceTimer startTime={currentRace?.startTime} />
        </div>

        {/* Dropdown Menu */}
        {isRaceSelectorOpen && (
          <div className="absolute top-full left-0 w-full bg-slate-800 border-t border-slate-700 shadow-2xl animate-in slide-in-from-top-2 z-50">
            {races.map(race => (
              <button
                key={race.id}
                onClick={() => { setSelectedRaceId(race.id); setIsRaceSelectorOpen(false); }}
                className={`w-full text-left px-4 py-4 font-bold uppercase border-b border-slate-700 last:border-0 flex justify-between items-center ${
                  selectedRaceId === race.id ? 'bg-violet-600 text-white' : 'text-slate-300 hover:bg-slate-700'
                }`}
              >
                <span>{race.name}</span>
                <span className="text-xs bg-black/20 px-2 py-1 rounded">{race.distance} KM</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 3. RUNNER LIST (Scrollable) */}
      <main ref={listRef} className="flex-1 overflow-y-auto bg-slate-100">
        
        {/* FAVORITES SECTION */}
        {favRunners.length > 0 && (
          <div className="sticky top-0 z-30 shadow-md">
            <div className="bg-yellow-400 px-4 py-2 flex items-center gap-2 border-b border-yellow-500">
              <Star size={16} className="fill-black text-black" />
              <span className="text-xs font-black uppercase tracking-widest text-black">Mes Favoris ({favRunners.length})</span>
            </div>
            <div className="bg-white">
              {favRunners.map(r => (
                <RunnerRow 
                  key={r.id} 
                  runner={r} 
                  isFav={true} 
                  toggleFav={toggleFavorite}
                  history={rankHistory[r.id] || []}
                  totalCheckpoints={currentRace?.checkpoints?.length || 0}
                />
              ))}
            </div>
          </div>
        )}

        {/* ALL RUNNERS */}
        <div className="bg-white min-h-full pb-20">
          {otherRunners.length > 0 ? (
            otherRunners.map(r => (
              <RunnerRow 
                key={r.id} 
                runner={r} 
                isFav={false} 
                toggleFav={toggleFavorite}
                history={rankHistory[r.id] || []}
                totalCheckpoints={currentRace?.checkpoints?.length || 0}
              />
            ))
          ) : (
            <div className="flex flex-col items-center justify-center py-20 opacity-40">
              {searchQuery ? (
                <>
                  <Search size={48} className="mb-4" />
                  <p className="font-bold uppercase">Aucun résultat pour "{searchQuery}"</p>
                </>
              ) : (
                <>
                  <Activity size={48} className="mb-4" />
                  <p className="font-bold uppercase">En attente de coureurs...</p>
                </>
              )}
            </div>
          )}
        </div>

      </main>

      <LiveQrModal
        isOpen={isQrOpen}
        onClose={() => setIsQrOpen(false)}
        url={typeof window !== 'undefined' ? window.location.href : ''}
        title="Minguen Live Mobile"
      />
    </div>
  );
};

export default SpeakerView;