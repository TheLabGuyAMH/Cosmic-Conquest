import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "./queryClient";
import { PARTY_POLL_MS, type PartyMe, type PartySummary, type PartyView } from "@shared/party";

// The mole bounty in the browser. The server keeps every answer; the page shows the
// party as the server tells it, checks a version number every few seconds while it's
// open, and reads the whole party again only when that number moves.

export const partyKey = (code: string) => ["/api/party", code];
const versionKey = (code: string) => ["/api/party", code, "version"];
const meKey = (code: string) => ["/api/party", code, "me"];
export const PARTY_MINE_KEY = ["/api/party/mine"];

export function useParty(code: string) {
  const view = useQuery<PartyView>({ queryKey: partyKey(code) });
  const live = view.data && view.data.status !== "done";
  const version = useQuery<{ version: number }>({
    queryKey: versionKey(code),
    enabled: !!live,
    staleTime: 0,
    refetchInterval: PARTY_POLL_MS, // paused while the tab is in the background
    refetchOnWindowFocus: true,
  });
  useEffect(() => {
    if (version.data && view.data && version.data.version !== view.data.version) {
      queryClient.invalidateQueries({ queryKey: partyKey(code), exact: true });
    }
  }, [code, version.data, view.data]);
  // The asker's own role, read again whenever the round moves on
  const me = useQuery<PartyMe>({ queryKey: meKey(code), enabled: view.data?.you != null });
  const status = view.data?.status;
  useEffect(() => {
    if (status) queryClient.invalidateQueries({ queryKey: meKey(code), exact: true });
  }, [code, status]);
  return { view, me };
}

export function useMyParties(enabled: boolean) {
  return useQuery<{ parties: PartySummary[] }>({ queryKey: PARTY_MINE_KEY, enabled, staleTime: 30_000 });
}

export async function hostParty(): Promise<string> {
  const res = await apiRequest("POST", "/api/party", {});
  queryClient.invalidateQueries({ queryKey: PARTY_MINE_KEY });
  return (await res.json()).code;
}

// Every party action answers with the party as it now stands.
export async function partyAction(code: string, action: string, body: object = {}): Promise<PartyView> {
  try {
    const view: PartyView = await (await apiRequest("POST", `/api/party/${code}/${action}`, body)).json();
    queryClient.setQueryData(partyKey(code), view);
    return view;
  } catch (err) {
    // Someone may have moved first: show the party as it is now
    queryClient.invalidateQueries({ queryKey: partyKey(code), exact: true });
    throw err;
  } finally {
    queryClient.invalidateQueries({ queryKey: meKey(code), exact: true });
    queryClient.invalidateQueries({ queryKey: PARTY_MINE_KEY });
  }
}

// An invite as someone types or pastes it ("p-abcd 2345", "ABCD2345", or the whole
// link) → "P-ABCD2345".
export function tidyCode(raw: string): string {
  const upper = raw.toUpperCase();
  const linked = upper.match(/P-[A-Z0-9]{8}/);
  if (linked) return linked[0];
  const s = upper.replace(/[^A-Z0-9]/g, "");
  return `P-${s.length > 8 && s.startsWith("P") ? s.slice(1) : s}`;
}

export const inviteLink = (code: string) => `${location.origin}${location.pathname}#/party/${code}`;

// "11 h 20 min", "40 min", "under a minute"
export function timeLeft(until: number, now = Date.now()): string {
  const mins = Math.floor((until - now) / 60_000);
  if (mins < 1) return "under a minute";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}
