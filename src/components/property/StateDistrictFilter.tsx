'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Loader2, MapPin, X } from 'lucide-react';
import {
  fetchIndiaDistricts,
  fetchIndianStates,
  type IndiaDistrictOption,
  type IndianStateOption,
} from '@/lib/api/places';

interface StateDistrictFilterProps {
  state: string;
  district: string;
  onChangeState: (nextState: string) => void;
  onChangeDistrict: (nextDistrict: string) => void;
  compact?: boolean;
}

export default function StateDistrictFilter({
  state,
  district,
  onChangeState,
  onChangeDistrict,
  compact = false,
}: StateDistrictFilterProps) {
  const [states, setStates] = useState<IndianStateOption[]>([]);
  const [stateInput, setStateInput] = useState(state);
  const [stateOpen, setStateOpen] = useState(false);
  const [stateActiveIdx, setStateActiveIdx] = useState(-1);

  const [districts, setDistricts] = useState<IndiaDistrictOption[]>([]);
  const [districtInput, setDistrictInput] = useState(district);
  const [districtOpen, setDistrictOpen] = useState(false);
  const [districtLoading, setDistrictLoading] = useState(false);
  const [districtActiveIdx, setDistrictActiveIdx] = useState(-1);

  const stateBoxRef = useRef<HTMLDivElement>(null);
  const districtBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setStateInput(state);
  }, [state]);

  useEffect(() => {
    setDistrictInput(district);
  }, [district]);

  useEffect(() => {
    let active = true;
    fetchIndianStates()
      .then((list) => {
        if (active) setStates(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const matchedState = useMemo(() => {
    const low = state.trim().toLowerCase();
    if (!low) return null;
    return (
      states.find(
        (s) => s.name.toLowerCase() === low || (s.code && s.code.toLowerCase() === low),
      ) || null
    );
  }, [states, state]);

  useEffect(() => {
    if (!state.trim()) {
      setDistricts([]);
      setDistrictLoading(false);
      return;
    }
    let active = true;
    setDistrictLoading(true);
    const timer = window.setTimeout(() => {
      fetchIndiaDistricts({
        stateId: matchedState?.id,
        state: matchedState ? undefined : state,
        limit: 200,
      })
        .then((list) => {
          if (active) setDistricts(list);
        })
        .catch(() => {
          if (active) setDistricts([]);
        })
        .finally(() => {
          if (active) setDistrictLoading(false);
        });
    }, 120);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [state, matchedState]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (stateBoxRef.current && !stateBoxRef.current.contains(e.target as Node)) {
        setStateOpen(false);
      }
      if (districtBoxRef.current && !districtBoxRef.current.contains(e.target as Node)) {
        setDistrictOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const filteredStates = useMemo(() => {
    const term = stateInput.trim().toLowerCase();
    if (!term) return states;
    return states
      .filter(
        (s) =>
          s.name.toLowerCase().includes(term) ||
          (s.code && s.code.toLowerCase() === term),
      )
      .sort((a, b) => {
        const aStarts = a.name.toLowerCase().startsWith(term) ? 0 : 1;
        const bStarts = b.name.toLowerCase().startsWith(term) ? 0 : 1;
        return aStarts - bStarts || a.name.localeCompare(b.name);
      });
  }, [states, stateInput]);

  const filteredDistricts = useMemo(() => {
    const term = districtInput.trim().toLowerCase();
    if (!term) return districts.slice(0, 60);
    return districts
      .filter((d) => d.name.toLowerCase().includes(term))
      .sort((a, b) => {
        const aStarts = a.name.toLowerCase().startsWith(term) ? 0 : 1;
        const bStarts = b.name.toLowerCase().startsWith(term) ? 0 : 1;
        return aStarts - bStarts || a.name.localeCompare(b.name);
      })
      .slice(0, 60);
  }, [districts, districtInput]);

  const selectState = (nextState: string) => {
    setStateInput(nextState);
    setStateOpen(false);
    setStateActiveIdx(-1);
    if (nextState !== state) {
      onChangeState(nextState);
      if (district) onChangeDistrict('');
      setDistrictInput('');
    }
  };

  const clearState = () => {
    setStateInput('');
    setDistrictInput('');
    setStateOpen(false);
    setDistrictOpen(false);
    onChangeState('');
    if (district) onChangeDistrict('');
  };

  const selectDistrict = (nextDistrict: string) => {
    setDistrictInput(nextDistrict);
    setDistrictOpen(false);
    setDistrictActiveIdx(-1);
    onChangeDistrict(nextDistrict);
  };

  const clearDistrict = () => {
    setDistrictInput('');
    setDistrictOpen(false);
    onChangeDistrict('');
  };

  const inputPad = compact ? 'py-1.5 pl-7 pr-7 text-xs' : 'py-2.5 pl-9 pr-8 text-xs sm:text-sm';

  return (
    <div className={compact ? 'flex flex-wrap items-center gap-2' : 'grid grid-cols-1 sm:grid-cols-2 gap-3'}>
      {/* State Autocomplete */}
      <div ref={stateBoxRef} className={`relative ${compact ? 'w-40 sm:w-44' : 'w-full'}`}>
        {!compact && (
          <label className="block text-[11px] font-bold text-slate-600 mb-1">
            State (All India if empty)
          </label>
        )}
        <div className="relative flex items-center">
          <MapPin
            size={compact ? 13 : 15}
            className="text-slate-400 absolute left-2.5 pointer-events-none"
          />
          <input
            type="text"
            value={stateInput}
            aria-label="Filter by State"
            placeholder="All India (State)"
            onFocus={() => setStateOpen(true)}
            onChange={(e) => {
              const v = e.target.value;
              setStateInput(v);
              setStateOpen(true);
              setStateActiveIdx(-1);
              if (!v.trim() && state) {
                clearState();
              }
            }}
            onKeyDown={(e) => {
              if (!stateOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
                setStateOpen(true);
                return;
              }
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setStateActiveIdx((i) => Math.min(filteredStates.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setStateActiveIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && stateOpen && stateActiveIdx >= 0 && filteredStates[stateActiveIdx]) {
                e.preventDefault();
                selectState(filteredStates[stateActiveIdx].name);
              } else if (e.key === 'Escape') {
                setStateOpen(false);
              }
            }}
            className={`w-full bg-white border border-slate-200 rounded-lg font-medium text-slate-700 placeholder:text-slate-400 focus:outline-hidden focus:border-[#087ed9] ${inputPad}`}
          />
          {stateInput || state ? (
            <button
              type="button"
              onClick={clearState}
              aria-label="Clear state filter"
              className="absolute right-2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
            >
              <X size={13} />
            </button>
          ) : (
            <ChevronDown size={13} className="text-slate-400 absolute right-2.5 pointer-events-none" />
          )}
        </div>

        {stateOpen && (
          <div className="absolute left-0 right-0 top-full mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl z-50 py-1">
            <button
              type="button"
              onClick={clearState}
              className={`w-full text-left px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                !state ? 'bg-sky-50 text-[#087ed9]' : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              All India (All States)
            </button>
            {filteredStates.length > 0 ? (
              filteredStates.map((st, idx) => {
                const selected = state.toLowerCase() === st.name.toLowerCase();
                const highlighted = idx === stateActiveIdx;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => selectState(st.name)}
                    className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between transition cursor-pointer ${
                      highlighted || selected
                        ? 'bg-sky-50 text-[#087ed9] font-semibold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="truncate">{st.name}</span>
                    {st.code && <span className="text-[10px] text-slate-400 ml-2">{st.code}</span>}
                  </button>
                );
              })
            ) : (
              <p className="px-3 py-2 text-xs text-slate-400">No matching state</p>
            )}
          </div>
        )}
      </div>

      {/* District Autocomplete (dependent on selected State) */}
      <div ref={districtBoxRef} className={`relative ${compact ? 'w-40 sm:w-44' : 'w-full'}`}>
        {!compact && (
          <label className="block text-[11px] font-bold text-slate-600 mb-1">
            District {state ? `in ${state}` : '(Select state first)'}
          </label>
        )}
        <div className="relative flex items-center">
          <MapPin
            size={compact ? 13 : 15}
            className="text-slate-400 absolute left-2.5 pointer-events-none"
          />
          <input
            type="text"
            value={districtInput}
            disabled={!state.trim()}
            aria-label="Filter by District"
            placeholder={state.trim() ? 'All Districts' : 'District (select state)'}
            onFocus={() => {
              if (state.trim()) setDistrictOpen(true);
            }}
            onChange={(e) => {
              const v = e.target.value;
              setDistrictInput(v);
              setDistrictOpen(true);
              setDistrictActiveIdx(-1);
              if (!v.trim() && district) {
                clearDistrict();
              }
            }}
            onKeyDown={(e) => {
              if (!districtOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
                setDistrictOpen(true);
                return;
              }
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setDistrictActiveIdx((i) => Math.min(filteredDistricts.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setDistrictActiveIdx((i) => Math.max(0, i - 1));
              } else if (
                e.key === 'Enter' &&
                districtOpen &&
                districtActiveIdx >= 0 &&
                filteredDistricts[districtActiveIdx]
              ) {
                e.preventDefault();
                selectDistrict(filteredDistricts[districtActiveIdx].name);
              } else if (e.key === 'Escape') {
                setDistrictOpen(false);
              }
            }}
            className={`w-full bg-white border border-slate-200 rounded-lg font-medium text-slate-700 placeholder:text-slate-400 focus:outline-hidden focus:border-[#087ed9] disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed ${inputPad}`}
          />
          {districtLoading ? (
            <Loader2 size={13} className="animate-spin text-slate-400 absolute right-2.5" />
          ) : districtInput || district ? (
            <button
              type="button"
              onClick={clearDistrict}
              aria-label="Clear district filter"
              className="absolute right-2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
            >
              <X size={13} />
            </button>
          ) : (
            <ChevronDown size={13} className="text-slate-400 absolute right-2.5 pointer-events-none" />
          )}
        </div>

        {districtOpen && state.trim() && (
          <div className="absolute left-0 right-0 top-full mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl z-50 py-1">
            <button
              type="button"
              onClick={clearDistrict}
              className={`w-full text-left px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                !district ? 'bg-sky-50 text-[#087ed9]' : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              All Districts in {state}
            </button>
            {filteredDistricts.length > 0 ? (
              filteredDistricts.map((d, idx) => {
                const selected = district.toLowerCase() === d.name.toLowerCase();
                const highlighted = idx === districtActiveIdx;
                return (
                  <button
                    key={`${d.id}-${d.name}`}
                    type="button"
                    onClick={() => selectDistrict(d.name)}
                    className={`w-full text-left px-3 py-1.5 text-xs transition cursor-pointer ${
                      highlighted || selected
                        ? 'bg-sky-50 text-[#087ed9] font-semibold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {d.name}
                  </button>
                );
              })
            ) : (
              <p className="px-3 py-2 text-xs text-slate-400">
                {districtLoading ? 'Loading districts...' : 'No matching district'}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
