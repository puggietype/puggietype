import { createMemo, createSignal } from "solid-js";
import { PageName } from "../pages/page";
import { Formatting } from "../utils/format";
import { getConfig } from "../config/store";

export const [getActivePage, setActivePage] = createSignal<PageName>("loading");
/**
 * The shown page once its content is in the DOM (lazy pages render empty
 * until their chunk loads), undefined while it is still empty.
 */
export const [getRenderedPage, setRenderedPage] = createSignal<
  PageName | undefined
>(undefined);
export const [getVersion, setVersion] = createSignal<{
  text: string;
  isNew: boolean;
}>({
  text: "",
  isNew: false,
});

export const [getThemeIndicator, setThemeIndicator] = createSignal<{
  /**
   * human readable display name, this is not the ThemeName.
   * e.g. the display is `serika dark` for the ThemeName `serika_dark`
   */
  text: string;
  isFavorite: boolean;
}>({
  text: "serika dark",
  isFavorite: false,
});

export const [getGlobalOffsetTop, setGlobalOffsetTop] = createSignal(0);
export const [getIsScreenshotting, setIsScreenshotting] = createSignal(false);

export const [getUserId, setUserId] = createSignal<string | null>(null);
export const isAuthenticated = (): boolean => getUserId() !== null;
export const [isUserVerified, setUserVerified] = createSignal(false);

export const [getSelectedProfileName, setSelectedProfileName] = createSignal<
  string | undefined
>(undefined);

export const [getCustomTextIndicator, setCustomTextIndicator] = createSignal<
  { name: string; isLong: boolean } | undefined
>(undefined);

export const getFormatting = createMemo(() => {
  return new Formatting({
    alwaysShowDecimalPlaces: getConfig.alwaysShowDecimalPlaces,
    typingSpeedUnit: getConfig.typingSpeedUnit,
  });
});
