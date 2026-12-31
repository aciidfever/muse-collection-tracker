// Checks reactions for the community posts and the gallery photos.
// one emoji only (flags, skin tones and joined emoji count as one)
export function validEmoji(value) {
  const emoji = String(value ?? "").trim();
  if (!emoji || emoji.length > 32) return "";
  if (!/^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[0-9#*]\uFE0F?\u20E3)/u.test(emoji)) return "";
  if (/[\p{L}\p{N}]/u.test(emoji.replace(/[0-9#*]\uFE0F?\u20E3/gu, ""))) return "";
  if (typeof Intl !== "undefined" && Intl.Segmenter) {
    const parts = [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(emoji)];
    if (parts.length !== 1) return "";
  }
  return emoji;
}
