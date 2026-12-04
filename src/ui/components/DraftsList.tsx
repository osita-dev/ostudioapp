/**
 * Drafts list (M11, Flow H / FR-28 + Stage 06 screen 1): the device's
 * drafts as cards — thumbnail, date, length and the ⋮ menu with Duplicate
 * and Delete. One component, used twice: below the CREATE NEW card on Home
 * (brief: "a drafts list below") and below the NEW pill in the stage
 * overlay (reference 223252, whose "N drafts" footer this list renders
 * below the cards). Clicking a card restores that draft into the editor.
 * The list is pure store state — Home refreshes it on mount.
 */
import { useEffect, useState } from "react";
import { Image, MoreVertical } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAppStore } from "@/store/appStore";
import { getMedia, getThumbnail } from "@/storage/db";
import type { Project } from "@/engine/types";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/ui/components/dropdown-menu";

/** The card's length label — total slot time as m:ss. */
function lengthLabel(project: Project): string {
  const total = Math.max(0, Math.round(project.slots.reduce((sum, slot) => sum + slot.duration, 0)));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** The card's date label — when the draft was last written (Flow H). */
function dateLabel(project: Project): string {
  return new Date(project.updatedAt).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
}

const DraftCard = ({ project }: { project: Project }) => {
  const openDraft = useAppStore((s) => s.openDraft);
  const duplicateDraft = useAppStore((s) => s.duplicateDraft);
  const deleteDraft = useAppStore((s) => s.deleteDraft);
  const { toast } = useToast();
  const [thumb, setThumb] = useState<string | null>(null);

  // Thumbnail: the first slot's media record → its cached thumbnail blob.
  // Missing records/blobs degrade to the placeholder icon, never throw.
  useEffect(() => {
    let revoked = false;
    let url: string | null = null;
    void (async () => {
      try {
        const first = project.slots[0];
        if (!first) return;
        const media = await getMedia(first.mediaId);
        if (!media?.thumbnailKey) return;
        const blob = await getThumbnail(media.thumbnailKey);
        if (!blob || revoked) return;
        url = URL.createObjectURL(blob);
        setThumb(url);
      } catch {
        // No thumbnail: the card keeps its placeholder.
      }
    })();
    return () => {
      revoked = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [project]);

  const open = async () => {
    const result = await openDraft(project.id);
    if (!result.ok) toast({ title: "Draft could not be opened." });
  };

  return (
    <div
      data-testid="draft-card"
      role="button"
      tabIndex={0}
      aria-label={`Open draft ${project.name}`}
      onClick={() => void open()}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          void open();
        }
      }}
      className="flex cursor-pointer items-center gap-3 rounded-2xl bg-card p-3 shadow-md transition hover:shadow-lg active:scale-[0.99]"
    >
      <div className="flex h-16 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
        {thumb ? (
          <img src={thumb} alt="" className="h-full w-full object-cover" />
        ) : (
          <Image className="h-5 w-5 text-muted-foreground" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-foreground">{project.name}</p>
        <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
          <span>{dateLabel(project)}</span>
          <span aria-hidden="true">·</span>
          <span>{lengthLabel(project)}</span>
        </p>
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            data-testid="draft-menu"
            aria-label={`Options for ${project.name}`}
            onClick={(event) => event.stopPropagation()}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-accent hover:text-foreground"
          >
            <MoreVertical className="h-5 w-5" />
          </button>
        </DropdownMenuTrigger>
        {/* The content is portaled: its clicks bubble through the React tree
            to the card's onClick above. Stop them here so choosing a menu
            item never opens the draft. */}
        <DropdownMenuContent align="end" onClick={(event) => event.stopPropagation()}>
          <DropdownMenuItem
            data-testid="draft-duplicate"
            onSelect={() => void duplicateDraft(project.id)}
          >
            Duplicate
          </DropdownMenuItem>
          <DropdownMenuItem
            data-testid="draft-delete"
            onSelect={() => void deleteDraft(project.id)}
          >
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};

const DraftsList = () => {
  const drafts = useAppStore((s) => s.drafts);

  // No drafts → nothing to show (the brief's Home stays open, no fake list).
  if (drafts.length === 0) return null;

  return (
    <section aria-label="Drafts" className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {drafts.map((project) => (
          <DraftCard key={project.id} project={project} />
        ))}
      </div>
      {/* Reference 223252's footer line. */}
      <p
        data-testid="drafts-count"
        className="text-center text-sm text-muted-foreground"
      >
        {drafts.length} draft{drafts.length === 1 ? "" : "s"}
      </p>
    </section>
  );
};

export default DraftsList;
