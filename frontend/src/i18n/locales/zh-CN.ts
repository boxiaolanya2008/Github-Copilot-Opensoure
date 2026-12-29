import type { MessageOverlay } from '../types';

/**
 * Optional outer-language overlay for zh-CN.
 * This repository never invents translations: the overlay is intentionally empty,
 * so every key falls back to the verbatim English catalog. An external
 * localization layer may supply its own overlay for these keys.
 */
export const zhCNMessages: MessageOverlay = {};
