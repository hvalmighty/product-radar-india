import { createServerFn } from "@tanstack/react-start";
import { portfolioRegionSchema, savePortfolioSchema, deletePortfolioSchema, portfolioDataSchema } from "./saved-portfolios";
import type { SavedPortfolio } from "./sample-portfolios";
import type { Json } from "@/integrations/supabase/types";

export const listSavedPortfolios = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) => portfolioRegionSchema.parse(data))
  .handler(async ({ data: region }): Promise<SavedPortfolio[]> => {
    const { portfolioOwner } = await import("./saved-portfolios.server");
    const owner = await portfolioOwner();
    if (!owner) return [];
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.from("saved_portfolios").select("id,name,saved_at,data").eq("owner_hash", owner).eq("region", region).order("saved_at", { ascending: false });
    if (error) throw new Error("Saved portfolios could not be loaded. Please try again.");
    return (data ?? []).map(row => ({ id: row.id, name: row.name, savedAt: Date.parse(row.saved_at), data: portfolioDataSchema.parse(row.data) }));
  });

export const savePortfolio = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => savePortfolioSchema.parse(data))
  .handler(async ({ data }): Promise<SavedPortfolio> => {
    const { portfolioOwner } = await import("./saved-portfolios.server");
    const owner = await portfolioOwner(true);
    if (!owner) throw new Error("Please allow cookies to save portfolios.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin.from("saved_portfolios").insert({ owner_hash: owner, region: data.region, name: data.name, data: data.data as NonNullable<Json> }).select("id,name,saved_at").single();
    if (error || !row) throw new Error("Portfolio was not saved. Please try again; your imported holdings are still here.");
    return { id: row.id, name: row.name, savedAt: Date.parse(row.saved_at), data: data.data };
  });

export const deletePortfolio = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => deletePortfolioSchema.parse(data))
  .handler(async ({ data }) => {
    const { portfolioOwner } = await import("./saved-portfolios.server");
    const owner = await portfolioOwner();
    if (!owner) throw new Error("Your saved portfolio session is unavailable.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await supabaseAdmin.from("saved_portfolios").delete().eq("id", data.id).eq("region", data.region).eq("owner_hash", owner).select("id");
    if (error || !rows?.length) throw new Error("Portfolio could not be deleted. Please refresh and try again.");
    return { id: data.id };
  });
