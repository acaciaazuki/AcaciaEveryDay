/**
 * 是不是「App 剛更新、舊畫面要載入的檔案已經換掉」的錯誤（各瀏覽器的訊息不同）。
 * 回傳失敗的檔案網址（可能沒有），不是這類錯誤時回傳 null。
 */
export function chunkLoadFailure(error: unknown): string[] | null {
  const message = error instanceof Error ? error.message : String(error ?? '')
  if (!/Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i.test(message)) return null
  return message.match(/https?:\/\/[^\s'"]+\/assets\/[^\s'"]+/g) ?? []
}
