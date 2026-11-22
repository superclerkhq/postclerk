import { expect, test } from "bun:test"

import type { SocialAsset, SocialPost } from "../src/api/social"

// The API client reads the page's address when it loads.
Object.assign(globalThis, { window: { location: { origin: "https://postclerk.test" } } })
const { composerReducer } = await import("../src/components/social/social-composer")
const { socialDraft, socialPublishedMedia } = await import("../src/lib/social")
type State = Parameters<typeof composerReducer>[0]

const youtube = "youtube-account"
const threads = "threads-account"
const shared = [{ assetId: "video" }, { assetId: "thumbnail" }]

function post(): State {
  return {
    draft: {
      content: "Launch",
      mediaItems: shared,
      destinations: [youtube, threads].map((accountId) => ({
        accountId,
        options: {},
        customContent: null,
        mediaItems: null,
        cover: null,
        frameOf: null,
      })),
    },
    uploads: [],
  }
}

test("a thumbnail taken from YouTube's untouched copy of the media leaves the media Threads posts too", () => {
  const copied = composerReducer(post(), { type: "own-media", accountId: youtube, own: true })
  const { draft } = composerReducer(copied, {
    type: "cover",
    accountIds: [youtube],
    assetId: "thumbnail",
    media: shared,
  })
  expect(draft.mediaItems).toEqual([{ assetId: "video" }])
  const [channel] = draft.destinations
  expect(socialPublishedMedia(draft, channel!, "youtube", {}, new Set(["video"]))).toEqual(shared)
  expect(draft.destinations[1]!.mediaItems).toBeNull()
})

test("a chosen cover takes the place of a photo left beside the video", () => {
  const { draft } = post()
  const channel = { ...draft.destinations[0]!, cover: "cover" }
  expect(socialPublishedMedia(draft, channel, "youtube", {}, new Set(["video"]))).toEqual([
    { assetId: "video" },
    { assetId: "cover" },
  ])
})

test("a frame goes with its video and stays through any other change", () => {
  const framed = composerReducer(post(), {
    type: "frame",
    accountId: youtube,
    option: "thumbOffsetMs",
    ms: 1200,
    videoId: "video",
  })
  const media = (ids: string[]) =>
    composerReducer(framed, {
      type: "edit",
      update: (draft: State["draft"]) => ({ ...draft, mediaItems: ids.map((assetId) => ({ assetId })) }),
    }).draft.destinations[0]!.options
  expect(media(["thumbnail", "video"])).toEqual({ thumbOffsetMs: 1200 })
  expect(media(["thumbnail", "other-video"])).toEqual({})
})

test("a saved cover reads back as that account's own, and a saved carousel follows its media", () => {
  const asset = (id: string, contentType: SocialAsset["contentType"]) => ({
    assetId: id,
    asset: { id, contentType } as SocialAsset,
  })
  const destination = (platform: "youtube" | "instagram", data: Record<string, unknown>, own: boolean) => ({
    platform,
    accountId: `${platform}-account`,
    platformSpecificData: data,
    mediaItems: own ? [asset("video", "video/mp4"), asset("thumbnail", "image/jpeg")] : null,
    customContent: null,
  })
  const saved = socialDraft({
    content: "Launch",
    mediaItems: [asset("video", "video/mp4")],
    platforms: [destination("youtube", {}, true), destination("instagram", { format: "post" }, false)],
  } as unknown as SocialPost)
  expect(saved.destinations.map((item) => [item.mediaItems, item.cover, item.options])).toEqual([
    [null, "thumbnail", {}],
    [null, null, {}],
  ])
})
