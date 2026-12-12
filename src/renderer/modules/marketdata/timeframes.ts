import type { IssInterval, Timeframe } from '../../../shared/types.ts'

export const TIMEFRAMES: Timeframe[] = ['1m', '3m', '5m', '15m', '30m', '1H', '2H', '4H', '1D', '1W', '1M']

export interface TfSpec {
  base: IssInterval // что реально отдаёт MOEX ISS
  bucketSec: number // размер итоговой свечи
  aggregate: boolean // нужна ли агрегация из базового интервала
  sessionAnchor: boolean // привязка корзин к началу сессии 10:00 (для 2H/4H)
  lookbackDays: number // сколько дней истории грузим за один запрос
  intraday: boolean
}

// ISS поддерживает только 1, 10, 60 минут, день, неделю, месяц (31), квартал (4).
// Остальное строим агрегацией реальных свечей — ничего не выдумываем.
export const TF_SPECS: Record<Timeframe, TfSpec> = {
  '1m': { base: 1, bucketSec: 60, aggregate: false, sessionAnchor: false, lookbackDays: 5, intraday: true },
  '3m': { base: 1, bucketSec: 180, aggregate: true, sessionAnchor: false, lookbackDays: 7, intraday: true },
  '5m': { base: 1, bucketSec: 300, aggregate: true, sessionAnchor: false, lookbackDays: 10, intraday: true },
  '15m': { base: 1, bucketSec: 900, aggregate: true, sessionAnchor: false, lookbackDays: 10, intraday: true },
  '30m': { base: 10, bucketSec: 1800, aggregate: true, sessionAnchor: false, lookbackDays: 45, intraday: true },
  '1H': { base: 60, bucketSec: 3600, aggregate: false, sessionAnchor: false, lookbackDays: 180, intraday: true },
  '2H': { base: 60, bucketSec: 7200, aggregate: true, sessionAnchor: true, lookbackDays: 365, intraday: true },
  '4H': { base: 60, bucketSec: 14400, aggregate: true, sessionAnchor: true, lookbackDays: 365, intraday: true },
  '1D': { base: 24, bucketSec: 86400, aggregate: false, sessionAnchor: false, lookbackDays: 3650, intraday: false },
  '1W': { base: 7, bucketSec: 604800, aggregate: false, sessionAnchor: false, lookbackDays: 7300, intraday: false },
  '1M': { base: 31, bucketSec: 2592000, aggregate: false, sessionAnchor: false, lookbackDays: 10950, intraday: false }
}
