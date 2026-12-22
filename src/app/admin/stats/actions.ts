"use server";

import { loadStats, type TopItem } from "@/db/stats";
import { isValidToken } from "@/lib/admin-token";
import { summarizeUsage, type UsageStats } from "@/lib/stats";
import { utcDay } from "@/lib/usage";

export type StatsState = { error: string } | { stats: UsageStats; topItems: TopItem[] } | null;

export async function statsAction(_prev: StatsState, formData: FormData): Promise<StatsState> {
  if (!isValidToken(String(formData.get("token") ?? ""))) return { error: "Wrong admin token." };
  try {
    const { rows, topItems } = await loadStats(String(formData.get("game") ?? ""));
    return { stats: summarizeUsage(rows, utcDay(new Date())), topItems };
  } catch (err) {
    console.error(err);
    return { error: "Couldn't read the stats from the database." };
  }
}
