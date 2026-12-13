/** A link to `videoId`, at `startSeconds` when it's known. */
export function watchUrl(videoId: string, startSeconds: number | null): string {
  const url = `https://youtu.be/${videoId}`
  return startSeconds === null ? url : `${url}?t=${startSeconds}`
}

/** A player for `videoId` that starts playing, at `startSeconds` when it's known.
 * The no-cookie domain leaves cookies unset until it plays. */
export function embedUrl(videoId: string, startSeconds: number | null): string {
  const url = `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1`
  return startSeconds === null ? url : `${url}&start=${startSeconds}`
}

/** The video's thumbnail at 320 and 480 pixels wide, for an `<img srcSet>`. */
export function thumbnailSrcSet(videoId: string): string {
  const base = `https://i.ytimg.com/vi/${videoId}`
  return `${base}/mqdefault.jpg 320w, ${base}/hqdefault.jpg 480w`
}

/** Seconds as a video shows them: 75 is "1:15", 3725 is "1:02:05". */
export function formatTime(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = String(totalSeconds % 60).padStart(2, '0')
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`
    : `${minutes}:${seconds}`
}
