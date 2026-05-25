import { computed } from 'vue'

function ymd(d) {
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
}

function aggregatePeriod(rows) {
  const map = new Map()
  for (const r of rows) {
    const key = `${r.帳號名稱}||${r.廣告活動名稱}`
    if (!map.has(key)) {
      map.set(key, {
        帳號名稱: r.帳號名稱, 廣告活動名稱: r.廣告活動名稱,
        目標: r.目標, 狀態: r.狀態,
        花費: 0, 曝光: 0, 點擊: 0, 轉換次數: 0, 轉換金額: 0,
      })
    }
    const e = map.get(key)
    e.花費     += r.花費
    e.曝光     += r.曝光
    e.點擊     += r.點擊
    e.轉換次數 += r.轉換次數
    e.轉換金額 += r.轉換金額
  }
  for (const [key, e] of map) {
    map.set(key, {
      ...e,
      CTR: e.曝光     > 0 ? e.點擊     / e.曝光 * 100    : 0,
      CPC: e.點擊     > 0 ? e.花費     / e.點擊           : 0,
      CPM: e.曝光     > 0 ? e.花費     / e.曝光 * 1000   : 0,
      ROAS: e.花費    > 0 ? e.轉換金額 / e.花費           : 0,
      CPA: e.轉換次數 > 0 ? e.花費     / e.轉換次數       : 0,
    })
  }
  return map
}

function calcDelta(curr, prev) {
  if (prev === 0) return null
  return (curr - prev) / Math.abs(prev) * 100
}

export function useGoogleAdsComparison(campaignDailyRaw, activeDateRange) {
  const previousDateRange = computed(() => {
    const { since, until } = activeDateRange.value
    const sinceDate = new Date(since)
    const untilDate = new Date(until)
    const n = Math.round((untilDate - sinceDate) / 86400000) + 1
    const prevUntil = new Date(sinceDate)
    prevUntil.setDate(prevUntil.getDate() - 1)
    const prevSince = new Date(sinceDate)
    prevSince.setDate(prevSince.getDate() - n)
    return { since: ymd(prevSince), until: ymd(prevUntil) }
  })

  const hasSufficientHistory = computed(() => {
    const { since } = previousDateRange.value
    return campaignDailyRaw.value.some(r => r.日期 >= since)
  })

  const aggregatedCurrent = computed(() => {
    const { since, until } = activeDateRange.value
    return aggregatePeriod(campaignDailyRaw.value.filter(r => r.日期 >= since && r.日期 <= until))
  })

  const aggregatedPrevious = computed(() => {
    const { since, until } = previousDateRange.value
    return aggregatePeriod(campaignDailyRaw.value.filter(r => r.日期 >= since && r.日期 <= until))
  })

  const campaignsWithDelta = computed(() => {
    const curr = aggregatedCurrent.value
    const prev = aggregatedPrevious.value
    const rows = []
    for (const [key, c] of curr) {
      const p = prev.get(key)
      const hasPrev = !!p
      rows.push({
        帳號名稱: c.帳號名稱, 廣告活動名稱: c.廣告活動名稱, 目標: c.目標, 狀態: c.狀態,
        花費: c.花費, 曝光: c.曝光, 點擊: c.點擊,
        轉換次數: c.轉換次數, 轉換金額: c.轉換金額,
        CTR: c.CTR, CPC: c.CPC, CPM: c.CPM, ROAS: c.ROAS, CPA: c.CPA,
        _hasPrev: hasPrev,
        _delta: hasPrev ? {
          花費:     calcDelta(c.花費,     p.花費),
          CPM:      calcDelta(c.CPM,      p.CPM),
          CTR:      calcDelta(c.CTR,      p.CTR),
          CPC:      calcDelta(c.CPC,      p.CPC),
          轉換次數: calcDelta(c.轉換次數, p.轉換次數),
          CPA:      calcDelta(c.CPA,      p.CPA),
          ROAS:     calcDelta(c.ROAS,     p.ROAS),
        } : {
          花費: null, CPM: null, CTR: null, CPC: null, 轉換次數: null, CPA: null, ROAS: null,
        },
      })
    }
    return rows.sort((a, b) => b.花費 - a.花費)
  })

  const accountsWithDelta = computed(() => {
    const accCurr = new Map()
    for (const [, c] of aggregatedCurrent.value) {
      const name = c.帳號名稱
      if (!accCurr.has(name)) {
        accCurr.set(name, { 帳號名稱: name, 花費: 0, 曝光: 0, 點擊: 0, 轉換次數: 0, 轉換金額: 0 })
      }
      const e = accCurr.get(name)
      e.花費     += c.花費
      e.曝光     += c.曝光
      e.點擊     += c.點擊
      e.轉換次數 += c.轉換次數
      e.轉換金額 += c.轉換金額
    }

    const accPrev = new Map()
    for (const [, p] of aggregatedPrevious.value) {
      const name = p.帳號名稱
      if (!accPrev.has(name)) {
        accPrev.set(name, { 花費: 0, 曝光: 0, 點擊: 0, 轉換次數: 0, 轉換金額: 0 })
      }
      const e = accPrev.get(name)
      e.花費     += p.花費
      e.曝光     += p.曝光
      e.點擊     += p.點擊
      e.轉換次數 += p.轉換次數
      e.轉換金額 += p.轉換金額
    }

    const rows = []
    for (const [name, c] of accCurr) {
      const p = accPrev.get(name)
      const hasPrev = !!p
      const currDerived = {
        CTR:  c.曝光     > 0 ? c.點擊     / c.曝光 * 100    : 0,
        CPC:  c.點擊     > 0 ? c.花費     / c.點擊           : 0,
        CPM:  c.曝光     > 0 ? c.花費     / c.曝光 * 1000   : 0,
        ROAS: c.花費     > 0 ? c.轉換金額 / c.花費           : 0,
        CPA:  c.轉換次數 > 0 ? c.花費     / c.轉換次數       : 0,
      }
      const prevDerived = hasPrev ? {
        CTR:  p.曝光     > 0 ? p.點擊     / p.曝光 * 100    : 0,
        CPC:  p.點擊     > 0 ? p.花費     / p.點擊           : 0,
        CPM:  p.曝光     > 0 ? p.花費     / p.曝光 * 1000   : 0,
        ROAS: p.花費     > 0 ? p.轉換金額 / p.花費           : 0,
        CPA:  p.轉換次數 > 0 ? p.花費     / p.轉換次數       : 0,
      } : null

      rows.push({
        帳號名稱: name,
        花費: c.花費, 曝光: c.曝光, 點擊: c.點擊,
        轉換次數: c.轉換次數, 轉換金額: c.轉換金額,
        ...currDerived,
        _hasPrev: hasPrev,
        _delta: hasPrev ? {
          花費:     calcDelta(c.花費,          p.花費),
          CPM:      calcDelta(currDerived.CPM,  prevDerived.CPM),
          CTR:      calcDelta(currDerived.CTR,  prevDerived.CTR),
          CPC:      calcDelta(currDerived.CPC,  prevDerived.CPC),
          轉換次數: calcDelta(c.轉換次數,       p.轉換次數),
          CPA:      calcDelta(currDerived.CPA,  prevDerived.CPA),
          ROAS:     calcDelta(currDerived.ROAS, prevDerived.ROAS),
        } : {
          花費: null, CPM: null, CTR: null, CPC: null, 轉換次數: null, CPA: null, ROAS: null,
        },
      })
    }
    return rows.sort((a, b) => b.花費 - a.花費)
  })

  return {
    previousDateRange,
    hasSufficientHistory,
    aggregatedCurrent,
    aggregatedPrevious,
    campaignsWithDelta,
    accountsWithDelta,
  }
}
