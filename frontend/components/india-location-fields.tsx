"use client";

import { useEffect, useId, useState } from "react";

type Option = { value: string; label: string };

export function SearchableLocation({
  label, name, options, value, onChange, className, disabled, required,
}: {
  label: string;
  name?: string;
  options: readonly Option[];
  value: string;
  onChange: (value: string) => void;
  className: string;
  disabled?: boolean;
  required?: boolean;
}) {
  const id = useId();
  const [text, setText] = useState(() => options.find((option) => option.value === value)?.label ?? "");

  return (
    <div className="min-w-0">
      <input
        list={id}
        aria-label={label}
        placeholder={label}
        autoComplete="off"
        className={`${className} w-full`}
        value={text}
        disabled={disabled}
        required={required}
        onChange={(event) => {
          const raw = event.currentTarget.value;
          const selected = options.find((option) => option.label.toLowerCase() === raw.trim().toLowerCase());
          setText(raw);
          event.currentTarget.setCustomValidity(raw.trim() && !selected ? "Choose a location from the list." : "");
          onChange(selected?.value ?? "");
        }}
      />
      <datalist id={id}>{options.map((option) => <option key={option.value} value={option.label} />)}</datalist>
      {name && <input type="hidden" name={name} disabled={disabled} value={value} />}
    </div>
  );
}

type State = { id: string; name: string; code: string };
type City = { id: string; name: string };

const root = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1").replace(/\/api\/v1\/?$/, "");

export async function fetchIndiaLocations<T>(path: string, signal: AbortSignal): Promise<T[]> {
  const response = await fetch(`${root}/api/locations/${path}`, { signal, cache: "no-store" });
  if (!response.ok) throw new Error("Locations could not be loaded");
  const data: unknown = await response.json();
  if (!Array.isArray(data)) throw new Error("Invalid location response");
  return data as T[];
}

export function IndiaAccountLocation({
  existing, fieldClass,
}: {
  existing?: { id: string; name: string; stateId: string } | null;
  fieldClass: string;
}) {
  const [states, setStates] = useState<State[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [stateId, setStateId] = useState(existing?.stateId ?? "");
  const [cityId, setCityId] = useState(existing?.id ?? "");
  const [stateStatus, setStateStatus] = useState("Loading states…");
  const [cityStatus, setCityStatus] = useState("");
  const [retry, setRetry] = useState(0);
  const selectedState = states.find((state) => state.id === stateId);

  useEffect(() => {
    const controller = new AbortController();
    fetchIndiaLocations<State>("states", controller.signal).then((result) => {
      setStates(result);
      setStateStatus(result.length ? "" : "No active states.");
    }).catch(() => {
      if (!controller.signal.aborted) setStateStatus("Could not load states.");
    });
    return () => controller.abort();
  }, [retry]);

  useEffect(() => {
    if (!selectedState) return;
    const controller = new AbortController();
    fetchIndiaLocations<City>(`cities/${encodeURIComponent(selectedState.code)}`, controller.signal).then((result) => {
      setCities(result);
      setCityStatus(result.length ? "" : "No active cities in this state.");
    }).catch(() => {
      if (!controller.signal.aborted) setCityStatus("Could not load cities.");
    });
    return () => controller.abort();
  }, [selectedState, retry]);

  return (
    <fieldset className="grid min-w-0 gap-3 sm:grid-cols-2">
      <legend className="mb-2 text-sm font-semibold">Location · India</legend>
      {existing && <p className="text-sm text-muted sm:col-span-2">Saved city: {existing.name}</p>}
      <SearchableLocation key={`state-${retry}-${states.length}`} label="Search state" className={fieldClass}
        options={states.map(({ id, name }) => ({ value: id, label: name }))}
        value={stateId} disabled={!states.length}
        onChange={(value) => {
          setStateId(value); setCityId(""); setCities([]);
          setCityStatus(value ? "Loading cities…" : "");
        }} />
      <SearchableLocation key={`city-${stateId}-${cities.length}`} label="Search city" name="cityId" className={fieldClass}
        options={cities.map(({ id, name }) => ({ value: id, label: name }))}
        value={cities.some((city) => city.id === cityId) ? cityId : ""}
        disabled={!cities.length} onChange={setCityId} />
      {(stateStatus || cityStatus) && <p role="status" className="text-sm text-muted sm:col-span-2">{stateStatus || cityStatus}</p>}
      {(stateStatus.startsWith("Could") || cityStatus.startsWith("Could")) && (
        <button type="button" className="text-left text-sm underline" onClick={() => setRetry((value) => value + 1)}>Retry locations</button>
      )}
    </fieldset>
  );
}

export function IndiaBrowseFields({
  states, className, initialState = "", initialCity = "",
}: {
  states: readonly { name: string; slug: string; cities: readonly { name: string; slug: string }[] }[];
  className: string;
  initialState?: string;
  initialCity?: string;
}) {
  const [stateSlug, setStateSlug] = useState(initialState);
  const [citySlug, setCitySlug] = useState(initialCity);
  const state = states.find((item) => item.slug === stateSlug);
  return (
    <>
      <input type="hidden" name="country" value="india" />
      <SearchableLocation name="state" label="Search state" className={className}
        value={stateSlug} options={states.map(({ slug, name }) => ({ value: slug, label: name }))}
        onChange={(value) => { setStateSlug(value); setCitySlug(""); }} />
      <SearchableLocation key={stateSlug} name="city" label="Search city" className={className}
        disabled={!state} value={citySlug}
        options={(state?.cities ?? []).map(({ slug, name }) => ({ value: slug, label: name }))}
        onChange={setCitySlug} />
    </>
  );
}
