// Полноэкранный инфо-экран криптовалюты (в стиле бирж: цена, изменение,
// статистика, график, периоды) и контекст его открытия.
// Нижних кнопок-действий нет: только просмотр.
import React, { createContext, useContext } from 'react';

export type CryptoScreenContextValue = {
  open: (coinId: string) => void;
};

export const CryptoScreenContext = createContext<CryptoScreenContextValue>({ open: () => undefined });

export const useCryptoScreen = (): CryptoScreenContextValue => useContext(CryptoScreenContext);
