const percentFormat = new Intl.NumberFormat(undefined, {
  style: "percent",
  maximumFractionDigits: 0,
});

export function formatPercent(share: number): string {
  return percentFormat.format(share);
}
