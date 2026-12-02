import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { LibraryGrid } from "@/components/media/LibraryGrid";
import { MediaUploader } from "@/components/media/MediaUploader";
import { MusicLibrary } from "@/components/media/MusicLibrary";
import { PageHeader } from "@/components/ui/Layout";
import { LoadingState } from "@/components/ui/States";
import { isAiConfigured } from "@/server/config";
import { listTracks } from "@/server/music";
import { listMedia } from "@/server/store/media";

export const metadata: Metadata = { title: "Content Library" };

async function Library() {
  await connection();
  const [media, tracks] = await Promise.all([listMedia(), listTracks()]);
  const ai = isAiConfigured();
  return (
    <>
      <MediaUploader aiConfigured={ai} />
      <div className="mt-8">
        <LibraryGrid media={media} aiConfigured={ai} />
      </div>
      <MusicLibrary tracks={tracks} />
    </>
  );
}

export default function LibraryPage() {
  return (
    <>
      <PageHeader title="Content Library" />
      <Suspense fallback={<LoadingState />}>
        <Library />
      </Suspense>
    </>
  );
}
