/** A link to `videoId`, at `startSeconds` when it's known. */
export function watchUrl(videoId: string, startSeconds: number | null): string {
  const url = `https://youtu.be/${videoId}`
  return startSeconds === null ? url : `${url}?t=${startSeconds}`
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
