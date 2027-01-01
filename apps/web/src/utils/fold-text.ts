/** Lower case without accents, so "Ünal" matches "unal" and "Ива" matches "ива". For comparing, never for showing. */
export const foldText = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
