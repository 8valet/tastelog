import { confirm, message } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";

import { quickAddUrl, readQuickAdd, reviewWatchlist } from "@/lib/harbor-link";
import { acceptsLocalRequests, insertReviewedLocal, watchlistHas } from "@/lib/watchlist";

const title = "Harbor · External request";
const origin = import.meta.env.VITE_TASTELOG_ORIGIN;
const replies = {
  invalid: "Unsupported watchlist request.",
  restricted:
    "External adds require one unrestricted primary profile. Use Harbor directly for shared, locked or cloud-managed profiles.",
  present: "Already on your watchlist. Nothing changed.",
  cancelled: "",
  added: "Added to the local Harbor watchlist.",
  uncertain: "Could not verify the add. Check your local watchlist before trying again.",
};

// Use one local owner only. Never infer consent from a stale active ID.
function singleOwner() {
  if (!acceptsLocalRequests()) return null;
  const state = JSON.parse(localStorage.getItem("harbor.profiles.v1") ?? "null");
  if (!Array.isArray(state?.profiles) || state.profiles.length !== 1) return null;
  const owner = state.profiles[0];
  if (
    owner?.isPrimary !== true ||
    owner.passwordHash ||
    owner.kid ||
    owner.lockedTabs ||
    owner.hideContent
  )
    return null;
  return typeof owner.id === "string" && owner.id === state.activeId ? owner.id : null;
}

let pending = false;
async function receive(raw: string) {
  const result = await reviewWatchlist(raw, {
    profile: singleOwner,
    has: watchlistHas,
    confirm: ({ name, type, id }) =>
      confirm(
        "Check the ID. Any site can suggest a title. Harbor may look it up online and display a different name.\n\n" +
          type +
          " · " +
          id +
          "\n“" +
          name +
          "”\n\nAdd to this installation’s local watchlist?",
        { title, okLabel: "Add locally", cancelLabel: "Cancel" },
      ),
    insert: insertReviewedLocal,
  });
  if (replies[result]) await message(replies[result], { title });
}

export function handleTasteLog(raw: string) {
  if (!/^tastelog-harbor:/i.test(raw)) return false;
  if (!pending) {
    pending = true;
    void receive(raw)
      .catch(() => {
        console.warn("Unable to show Harbor watchlist result");
      })
      .finally(() => {
        pending = false;
      });
  }
  return true;
}

export function tasteLogLink(id: string, type: string, name: string, anime: boolean) {
  return quickAddUrl(origin, type, id, name, anime);
}

let opening = false;
export async function sendToTasteLog(link: string) {
  if (opening) return;
  opening = true;
  try {
    const preview = readQuickAdd(origin, link);
    if (!preview) return await message("Unsupported TasteLog preview.", { title });
    const owner = singleOwner();
    if (!owner) return await message(replies.restricted, { title });
    const text =
      "Open Quick Add at " +
      origin +
      " in your browser?\n\n" +
      preview.title +
      "\n" +
      preview.category +
      " · " +
      preview.provider.toUpperCase() +
      " · " +
      preview.externalId +
      "\n\nThe address includes the title, category and catalog ID. Review it before saving.";
    if (!(await confirm(text, { title: "Harbor · TasteLog", okLabel: "Open preview" }))) return;
    if (singleOwner() !== owner)
      return await message("Harbor profile changed. Review this title again.", { title });
    await openUrl(link);
  } catch {
    await message("Could not open TasteLog. Check the configured origin and browser.", { title });
  } finally {
    opening = false;
  }
}
