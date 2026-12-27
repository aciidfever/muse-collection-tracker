// A barcode is kept as typed, like "9 770028 636161 29". Nothing typed is fine too.
export function cleanBarcode(input) {
  const barcode = String(input ?? "").replace(/\s+/g, " ").trim();
  if (barcode && (!/^[0-9A-Za-z][0-9A-Za-z -]*$/.test(barcode) || barcode.replace(/[ -]/g, "").length < 6 || barcode.length > 40)) {
    return { error: "Barcode should be the numbers under the bars, like 9 770028 636161 29." };
  }
  return { barcode };
}
