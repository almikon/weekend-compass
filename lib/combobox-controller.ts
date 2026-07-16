export interface ComboboxKeyResult {
  activeIndex: number;
  open: boolean;
  selectIndex: number | null;
}

export function handleComboboxKey(key: string, activeIndex: number, optionCount: number): ComboboxKeyResult {
  if (key === "Escape") return { activeIndex: -1, open: false, selectIndex: null };
  if (!optionCount) return { activeIndex: -1, open: false, selectIndex: null };
  if (key === "ArrowDown") return { activeIndex: (activeIndex + 1 + optionCount) % optionCount, open: true, selectIndex: null };
  if (key === "ArrowUp") return { activeIndex: activeIndex <= 0 ? optionCount - 1 : activeIndex - 1, open: true, selectIndex: null };
  if (key === "Enter" && activeIndex >= 0) return { activeIndex, open: false, selectIndex: activeIndex };
  return { activeIndex, open: true, selectIndex: null };
}
